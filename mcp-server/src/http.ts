// MCP server over Streamable HTTP, so the mobile app can reach it.
// Run: npm run start:http   (default port 3001, override with MCP_PORT)
// Endpoints: POST /mcp (JSON-RPC), GET /health.
// The phone app calls this when a server URL is set in Settings; without
// one, the app uses the same tools on-device instead.

import http from 'node:http';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { createMcpServer } from './server.js';
import { FileTaskStore } from './fileStore.js';

const PORT = Number(process.env.MCP_PORT || 3001);
const store = new FileTaskStore();

function readJsonBody(req: http.IncomingMessage): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    req.on('data', (c: Buffer) => chunks.push(c));
    req.on('end', () => {
      const text = Buffer.concat(chunks).toString('utf8').trim();
      if (!text) return resolve(undefined);
      try {
        resolve(JSON.parse(text) as unknown);
      } catch (e) {
        reject(e);
      }
    });
    req.on('error', reject);
  });
}

const httpServer = http.createServer(async (req, res) => {
  if (req.url === '/health' && req.method === 'GET') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(
      JSON.stringify({
        status: 'ok',
        tools: ['create_task', 'get_current_datetime'],
      }),
    );
    return;
  }

  if (req.url === '/mcp' && req.method === 'POST') {
    try {
      const body = await readJsonBody(req);
      // Stateless mode: a fresh server + transport per request. Task data
      // is shared through the file store.
      const transport = new StreamableHTTPServerTransport({
        sessionIdGenerator: undefined,
      });
      const server = createMcpServer(store);
      await server.connect(transport);
      await transport.handleRequest(req, res, body);
    } catch (e) {
      console.error('MCP HTTP error:', e);
      if (!res.headersSent) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Internal server error' }));
      }
    }
    return;
  }

  res.writeHead(404, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ error: 'Not found' }));
});

httpServer.listen(PORT, () => {
  console.error(`AI Knowledge Assistant MCP server on http://localhost:${PORT}/mcp`);
});
