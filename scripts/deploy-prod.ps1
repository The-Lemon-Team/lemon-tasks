param(
  [string]$TargetHost = "192.168.1.100",
  [string]$SshUser = "Ilege",
  [string]$RemoteDir = "C:\Users\Ilege\projects\lemon-tasks",
  [string]$DockerContext = "",
  [string]$ComposeFile = "docker-compose.remote.yml",
  [string]$ProjectName = "lemon-tasks",
  [string]$DatabaseUrl = "",
  [switch]$SkipTests,
  [switch]$NoCache
)

$ErrorActionPreference = "Stop"
$RepoRoot = Resolve-Path (Join-Path $PSScriptRoot "..")

$env:HTTP_PROXY = $null
$env:HTTPS_PROXY = $null
$env:http_proxy = $null
$env:https_proxy = $null

$noProxyItems = @($env:NO_PROXY -split ',' | Where-Object { $_ -and $_.Trim() -ne '' })
foreach ($item in @("localhost", "127.0.0.1", $TargetHost)) {
  if ($noProxyItems -notcontains $item) { $noProxyItems += $item }
}
$env:NO_PROXY = ($noProxyItems -join ',')
$env:no_proxy = $env:NO_PROXY

if ($DatabaseUrl) {
  $env:DATABASE_URL = $DatabaseUrl
} elseif (-not $env:DATABASE_URL) {
  $env:DATABASE_URL = "postgresql://lemon:lemon_dev_password@$($TargetHost):5444/lemon_tasks_db"
}

Push-Location $RepoRoot
try {
  if (-not $SkipTests) {
    Write-Host "==> Running server & web test suites before deploy ..." -ForegroundColor Cyan
    npm run test:server
    if ($LASTEXITCODE -ne 0) { throw "Server tests failed (exit $LASTEXITCODE)" }
    npm run test:web
    if ($LASTEXITCODE -ne 0) { throw "Web tests failed (exit $LASTEXITCODE)" }
  }

  Write-Host "==> Running production build & packing Docker deps ..." -ForegroundColor Cyan
  & (Join-Path $PSScriptRoot "build-prod.ps1") -PackDeps -CleanDeps

  $dockerCmd = Get-Command docker -ErrorAction SilentlyContinue
  if ($DockerContext -and $dockerCmd) {
    Write-Host "==> Deploying via Docker context '$DockerContext' to $TargetHost ..." -ForegroundColor Cyan
    $buildArgs = @("--context", $DockerContext, "compose", "-p", $ProjectName, "-f", $ComposeFile, "build")
    if ($NoCache) { $buildArgs += "--no-cache" }
    $buildArgs += @("api", "web")
    & docker @buildArgs
    if ($LASTEXITCODE -ne 0) { throw "Remote docker compose build failed" }

    & docker --context $DockerContext compose -p $ProjectName -f $ComposeFile up -d --no-deps api mcp web
    if ($LASTEXITCODE -ne 0) { throw "Remote docker compose up failed" }
  } else {
    $sshTarget = "$SshUser@$TargetHost"
    $archivePath = Join-Path $env:TEMP "lemon-tasks-deploy.tar.gz"
    if (Test-Path $archivePath) { Remove-Item -Force $archivePath }

    Write-Host "==> Packaging clean deployment bundle for SSH transfer to $sshTarget ..." -ForegroundColor Cyan
    & tar -czf $archivePath `
      --exclude="node_modules" `
      --exclude="dist" `
      --exclude=".angular" `
      --exclude=".git" `
      --exclude="coverage" `
      --exclude="tmp" `
      --exclude=".env" `
      --exclude="server/uploads" `
      .
    if ($LASTEXITCODE -ne 0) { throw "Failed to create deployment tarball" }

    $remoteTmpTar = "lemon-tasks-deploy.tar.gz"
    Write-Host "==> Uploading deployment bundle to $sshTarget ..." -ForegroundColor Cyan
    & scp -o BatchMode=yes $archivePath "${sshTarget}:$remoteTmpTar"
    if ($LASTEXITCODE -ne 0) { throw "SCP upload to $sshTarget failed" }

    Remove-Item -Force $archivePath -ErrorAction SilentlyContinue

    $noCacheFlag = if ($NoCache) { "--no-cache" } else { "" }
    $remoteCmd = @(
      "if not exist `"$RemoteDir`" mkdir `"$RemoteDir`"",
      "if exist `"$RemoteDir\server\.docker-deps`" rmdir /s /q `"$RemoteDir\server\.docker-deps`"",
      "if exist `"$RemoteDir\web\.docker-deps`" rmdir /s /q `"$RemoteDir\web\.docker-deps`"",
      "tar -xzf `"$remoteTmpTar`" -C `"$RemoteDir`"",
      "del /q `"$remoteTmpTar`"",
      "cd /d `"$RemoteDir`"",
      "set DATABASE_URL=$($env:DATABASE_URL)",
      "docker compose -p $ProjectName -f $ComposeFile build $noCacheFlag api web",
      "docker compose -p $ProjectName -f $ComposeFile up -d --no-deps api mcp web",
      "docker compose -p $ProjectName -f $ComposeFile ps"
    ) -join " && "

    Write-Host "==> Building & starting containers on $sshTarget (external DB: $($env:DATABASE_URL)) ..." -ForegroundColor Cyan
    & ssh -o BatchMode=yes $sshTarget $remoteCmd
    if ($LASTEXITCODE -ne 0) { throw "Remote deployment command failed (exit $LASTEXITCODE)" }
  }

  Write-Host "==> Verifying production endpoints on $TargetHost ..." -ForegroundColor Cyan
  Start-Sleep -Seconds 3
  $health = Invoke-RestMethod -Uri "http://$($TargetHost):3030/api/health" -TimeoutSec 15
  Write-Host "    API /api/health: $($health | ConvertTo-Json -Compress)" -ForegroundColor Green

  $boards = Invoke-RestMethod -Uri "http://$($TargetHost):3030/api/boards" -TimeoutSec 15
  Write-Host "    API /api/boards count: $($boards.Count)" -ForegroundColor Green

  $mcpHealth = Invoke-RestMethod -Uri "http://$($TargetHost):4330/health" -TimeoutSec 15
  Write-Host "    MCP :4330/health: $($mcpHealth | ConvertTo-Json -Compress)" -ForegroundColor Green

  $webResp = Invoke-WebRequest -Uri "http://$($TargetHost):4230/" -UseBasicParsing -TimeoutSec 15
  Write-Host "    Web :4230/ status: $($webResp.StatusCode)" -ForegroundColor Green
} finally {
  Pop-Location
}
