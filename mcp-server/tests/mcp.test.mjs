// MCP protocol tests: spawn the real server (stdio + HTTP) and drive it
// with the official MCP SDK client / raw JSON-RPC. Run via `npm test` in
// mcp-server (builds first) or from the repo root `npm run test:node`.

import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SERVER_DIR = path.resolve(HERE, '..');
const STDIO_ENTRY = path.join(SERVER_DIR, 'dist', 'mcp-server', 'src', 'index.js');
const HTTP_ENTRY = path.join(SERVER_DIR, 'dist', 'mcp-server', 'src', 'http.js');

function tmpDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'aka-mcp-'));
}

test('stdio: lists both tools and calls them', async () => {
  const dir = tmpDir();
  const tasksFile = path.join(dir, 'tasks.json');
  const client = new Client({ name: 'test-client', version: '1.0.0' }, { capabilities: {} });
  const transport = new StdioClientTransport({
    command: 'node',
    args: [STDIO_ENTRY],
    env: { ...process.env, MCP_TASKS_FILE: tasksFile },
    stderr: 'ignore',
  });
  await client.connect(transport);

  const listed = await client.listTools();
  const names = listed.tools.map((t) => t.name).sort();
  assert.deepEqual(names, ['create_task', 'get_current_datetime']);

  const created = await client.callTool({
    name: 'create_task',
    arguments: { title: 'Review the annual leave policy', due: 'tomorrow' },
  });
  const createdText = created.content?.[0]?.text ?? '';
  assert.match(createdText, /Task created: "Review the annual leave policy"/);
  assert.match(createdText, /due tomorrow/);

  const persisted = JSON.parse(fs.readFileSync(tasksFile, 'utf8'));
  assert.equal(persisted.length, 1);
  assert.equal(persisted[0].title, 'Review the annual leave policy');
  assert.equal(persisted[0].done, false);

  const now = await client.callTool({ name: 'get_current_datetime', arguments: {} });
  const nowText = now.content?.[0]?.text ?? '';
  assert.match(nowText, /Current date and time:/);

  await client.close();
});

test('http: initialize + tools/call over JSON-RPC', async (t) => {
  const dir = tmpDir();
  const tasksFile = path.join(dir, 'tasks.json');
  const port = 31991;
  const proc = spawn('node', [HTTP_ENTRY], {
    env: { ...process.env, MCP_PORT: String(port), MCP_TASKS_FILE: tasksFile },
    stdio: 'ignore',
  });
  t.after(() => proc.kill());

  const base = `http://127.0.0.1:${port}`;
  // Wait for the server to answer /health.
  const deadline = Date.now() + 15000;
  for (;;) {
    try {
      const r = await fetch(`${base}/health`);
      if (r.ok) break;
    } catch {
      // not up yet
    }
    if (Date.now() > deadline) throw new Error('HTTP server did not start');
    await new Promise((r) => setTimeout(r, 200));
  }

  const rpc = async (method, params, id) => {
    const r = await fetch(`${base}/mcp`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json, text/event-stream',
      },
      body: JSON.stringify({ jsonrpc: '2.0', id, method, params }),
    });
    const text = await r.text();
    if (r.status === 202 || !text.trim()) return {};
    const ct = r.headers.get('content-type') ?? '';
    if (ct.includes('text/event-stream')) {
      const lines = text.split('\n').filter((l) => l.startsWith('data:'));
      return JSON.parse(lines[lines.length - 1].slice(5).trim());
    }
    return JSON.parse(text);
  };

  const init = await rpc(
    'initialize',
    {
      protocolVersion: '2024-11-05',
      capabilities: {},
      clientInfo: { name: 'test-client', version: '1.0.0' },
    },
    1,
  );
  assert.ok(init.result, 'initialize should return a result');
  await rpc('notifications/initialized', undefined, undefined);

  const listed = await rpc('tools/list', {}, 2);
  const names = (listed.result?.tools ?? []).map((x) => x.name).sort();
  assert.deepEqual(names, ['create_task', 'get_current_datetime']);

  const called = await rpc(
    'tools/call',
    { name: 'create_task', arguments: { title: 'HTTP task' } },
    3,
  );
  const text = called.result?.content?.[0]?.text ?? '';
  assert.match(text, /Task created: "HTTP task"/);
  const persisted = JSON.parse(fs.readFileSync(tasksFile, 'utf8'));
  assert.equal(persisted[0].title, 'HTTP task');
});
