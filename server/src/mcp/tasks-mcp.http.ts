import * as http from 'node:http';

const API_BASE = (process.env.TASKS_API_URL || 'http://127.0.0.1:3030/api').replace(/\/+$/, '');
const PORT = Number(process.env.MCP_PORT || process.env.PORT || 4330);

function isJsonRpcNotification(payload: unknown): boolean {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return false;
  const record = payload as Record<string, unknown>;
  return record.id === undefined && typeof record.method === 'string';
}

export function createTasksMcpHttpServer(apiBase = API_BASE): http.Server {
  const normalizedBase = apiBase.replace(/\/+$/, '');

  return http.createServer(async (req, res) => {
    if (req.url === '/health' && req.method === 'GET') {
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ status: 'ok', service: 'lemon-tasks-mcp', apiBase: normalizedBase }));
      return;
    }

    if (req.url === '/mcp' && (req.method === 'GET' || req.method === 'DELETE')) {
      res.writeHead(405, { Allow: 'POST', 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ error: 'Method Not Allowed' }));
      return;
    }

    if (req.url === '/mcp' && req.method === 'POST') {
      const chunks: Buffer[] = [];
      req.on('data', (chunk: Buffer | string) => {
        chunks.push(typeof chunk === 'string' ? Buffer.from(chunk, 'utf8') : chunk);
      });
      req.on('end', async () => {
        const raw = Buffer.concat(chunks).toString('utf8');
        let parsed: unknown;
        try {
          parsed = JSON.parse(raw);
        } catch {
          res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } }));
          return;
        }

        if (isJsonRpcNotification(parsed)) {
          res.writeHead(202);
          res.end();
          return;
        }

        try {
          const upstream = await fetch(`${normalizedBase}/mcp`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json; charset=utf-8' },
            body: raw,
          });
          if (upstream.status === 202 || upstream.status === 204) {
            res.writeHead(202);
            res.end();
            return;
          }
          const text = await upstream.text();
          res.writeHead(upstream.status, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(text);
        } catch (err) {
          res.writeHead(502, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ jsonrpc: '2.0', id: null, error: { code: -32000, message: String(err) } }));
        }
      });
      return;
    }

    res.writeHead(404);
    res.end('Not Found');
  });
}

if (require.main === module) {
  const server = createTasksMcpHttpServer();
  server.listen(PORT, '0.0.0.0', () => {
    console.log(`[lemon-tasks-mcp] HTTP JSON-RPC server listening on :${PORT}/mcp -> ${API_BASE}`);
  });
}
