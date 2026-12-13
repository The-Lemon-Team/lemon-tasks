import * as readline from 'node:readline';

const API_BASE = (process.env.TASKS_API_URL || 'http://127.0.0.1:3030/api').replace(/\/+$/, '');
const SUPPORTED_PROTOCOL_VERSIONS = new Set(['2025-03-26', '2024-11-05']);

function toAsciiJson(value: unknown): string {
  return JSON.stringify(value).replace(/[^\x00-\x7F]/g, (ch) =>
    `\\u${ch.charCodeAt(0).toString(16).padStart(4, '0')}`,
  );
}

function isNotification(rpc: unknown): boolean {
  if (!rpc || typeof rpc !== 'object' || Array.isArray(rpc)) return false;
  const record = rpc as Record<string, unknown>;
  return record.id === undefined && typeof record.method === 'string';
}

async function forwardRpc(rpc: Record<string, unknown>): Promise<unknown | null> {
  if (isNotification(rpc)) return null;

  if (rpc.method === 'ping') {
    return { jsonrpc: '2.0', id: rpc.id ?? null, result: {} };
  }

  const res = await fetch(`${API_BASE}/mcp`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
    body: toAsciiJson(rpc),
  });

  if (res.status === 202 || res.status === 204) return null;

  const text = await res.text();
  if (!text.trim()) return null;

  const parsed = JSON.parse(text) as Record<string, any>;

  if (rpc.method === 'initialize' && parsed?.result && typeof parsed.result === 'object') {
    const requestedVersion =
      rpc.params && typeof rpc.params === 'object'
        ? String((rpc.params as Record<string, unknown>).protocolVersion ?? '')
        : '';
    if (SUPPORTED_PROTOCOL_VERSIONS.has(requestedVersion)) {
      parsed.result.protocolVersion = requestedVersion;
    }
  }

  return parsed;
}

const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
rl.on('line', async (line) => {
  const trimmed = line.trim();
  if (!trimmed) return;
  let rpcId: unknown = null;
  try {
    const rpc = JSON.parse(trimmed) as Record<string, unknown>;
    rpcId = rpc?.id ?? null;
    const out = await forwardRpc(rpc);
    if (out !== null) {
      process.stdout.write(`${JSON.stringify(out)}\n`);
    }
  } catch (err) {
    process.stdout.write(
      `${JSON.stringify({ jsonrpc: '2.0', id: rpcId, error: { code: -32603, message: String(err) } })}\n`,
    );
  }
});
