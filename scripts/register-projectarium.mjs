#!/usr/bin/env node
/**
 * Idempotently registers the `lemon-tasks` stand and its production apps
 * in Projectarium (`http://192.168.1.100:3200` by default).
 *
 * Existing registrations matching `projectSlug` + `appName` + `port` + `host`
 * are preserved rather than duplicated.
 */

const PROJECTARIUM_URL = (process.env.PROJECTARIUM_URL || 'http://192.168.1.100:3200').replace(/\/+$/, '');
const PROD_HOST = process.env.PROD_HOST || '192.168.1.100';
const ENVIRONMENT = process.env.PROJECTARIUM_ENV || 'production';
const NETWORK_MODE = process.env.PROJECTARIUM_NETWORK_MODE || 'lan';
const MACHINE_ID = process.env.PROJECTARIUM_MACHINE_ID || `host-${PROD_HOST}`;
const MACHINE_NAME = process.env.PROJECTARIUM_MACHINE_NAME || PROD_HOST;

const STAND = {
  projectSlug: 'lemon-tasks',
  projectName: 'Lemon Tasks',
  neuronWorkspace: 'workspace.lemon-tasks',
};

const APPS = [
  {
    appName: 'Lemon Tasks API',
    preferredPort: 3030,
    healthUrl: `http://${PROD_HOST}:3030/api/health`,
    role: 'api',
    icon: 'check-square',
    framework: 'NestJS + PostgreSQL 15 + Seasons/Media/Core Neurons',
  },
  {
    appName: 'Lemon Tasks Web UI',
    preferredPort: 4230,
    healthUrl: `http://${PROD_HOST}:4230/`,
    role: 'web',
    icon: 'layout',
    framework: 'Angular 18 Standalone + Tailwind CSS + @lemon/tasks-ui',
  },
  {
    appName: 'Lemon Tasks MCP',
    preferredPort: 4330,
    healthUrl: `http://${PROD_HOST}:4330/health`,
    role: 'mcp',
    icon: 'cpu',
    framework: 'Node.js Streamable HTTP MCP',
  },
  {
    appName: 'Lemon Tasks DB',
    preferredPort: 5444,
    healthUrl: `postgresql://${PROD_HOST}:5444/lemon_tasks_db`,
    role: 'db',
    icon: 'database',
    framework: 'PostgreSQL 15',
  },
];

async function fetchPool() {
  const res = await fetch(`${PROJECTARIUM_URL}/api/projectarium/pool`);
  if (!res.ok) {
    throw new Error(`Failed to fetch Projectarium pool (${res.status})`);
  }
  const data = await res.json();
  return Array.isArray(data) ? data : (data.apps || data.pool || []);
}

async function main() {
  const pool = await fetchPool();
  const standEntries = pool.filter((item) => item.projectSlug === STAND.projectSlug);
  let projectToken = standEntries[0]?.projectToken;

  for (const app of APPS) {
    const existing = standEntries.find(
      (item) =>
        item.app?.appName === app.appName &&
        item.app?.host === PROD_HOST &&
        item.app?.port === app.preferredPort &&
        item.app?.environment === ENVIRONMENT,
    );

    if (existing) {
      console.log(
        `[projectarium] OK (already registered): ${app.appName} @ ${PROD_HOST}:${app.preferredPort} [${existing.app.status}]`,
      );
      continue;
    }

    const payload = {
      projectSlug: STAND.projectSlug,
      projectName: STAND.projectName,
      ...(projectToken ? { projectToken } : {}),
      appName: app.appName,
      host: PROD_HOST,
      preferredPort: app.preferredPort,
      environment: ENVIRONMENT,
      networkMode: NETWORK_MODE,
      machineId: MACHINE_ID,
      machineName: MACHINE_NAME,
      healthUrl: app.healthUrl,
      role: app.role,
      icon: app.icon,
      context: {
        framework: app.framework,
        neuronWorkspace: STAND.neuronWorkspace,
      },
    };

    const res = await fetch(`${PROJECTARIUM_URL}/api/projectarium/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(`Failed registering ${app.appName}: ${res.status} ${JSON.stringify(data)}`);
    }
    projectToken = projectToken || data?.project?.token || data?.projectToken;
    console.log(
      `[projectarium] REGISTERED: ${app.appName} @ ${PROD_HOST}:${data?.allocatedApp?.port} [${data?.allocatedApp?.status}]`,
    );
  }
}

main().catch((err) => {
  console.error('[projectarium] Error:', err.message);
  process.exit(1);
});
