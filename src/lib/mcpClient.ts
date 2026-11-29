// MCP client used by the app's agent.
// Two transports, one interface:
// - Local (default): the two tools run on-device against AsyncStorage.
// - Remote: the tools are called over MCP Streamable HTTP on the server URL
//   the user enters in Settings (the standalone mcp-server in this repo).

import { callMcpTool, type TaskStore } from '../core/mcpTools.js';
import { store } from './storage.js';

export interface McpClient {
  mode: 'local' | 'remote';
  callTool(name: string, args: Record<string, unknown>): Promise<string>;
}

class AsyncStorageTaskStore implements TaskStore {
  async list() {
    return store.loadTasks();
  }
  async add(task: Parameters<TaskStore['add']>[0]) {
    const tasks = await store.loadTasks();
    tasks.push(task);
    await store.saveTasks(tasks);
    return task;
  }
}

interface JsonRpcResponse {
  result?: { content?: { type?: string; text?: string }[] };
  error?: { message?: string };
}

async function postJsonRpc(
  url: string,
  method: string,
  params: Record<string, unknown> | undefined,
  id: number | undefined,
): Promise<JsonRpcResponse> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 30000);
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json, text/event-stream',
      },
      body: JSON.stringify({ jsonrpc: '2.0', id, method, params }),
      signal: controller.signal,
    });
    const text = await res.text();
    if (res.status === 202 || !text.trim()) return {};
    const contentType = res.headers.get('content-type') ?? '';
    if (contentType.includes('text/event-stream')) {
      // Streamable HTTP may answer as SSE: take the last data: payload.
      const dataLines = text
        .split('\n')
        .filter((l) => l.startsWith('data:'))
        .map((l) => l.slice(5).trim())
        .filter(Boolean);
      const last = dataLines[dataLines.length - 1];
      if (!last) return {};
      return JSON.parse(last) as JsonRpcResponse;
    }
    return JSON.parse(text) as JsonRpcResponse;
  } finally {
    clearTimeout(timer);
  }
}

function createRemoteClient(baseUrl: string): McpClient {
  const endpoint = `${baseUrl.replace(/\/+$/, '')}/mcp`;
  let initPromise: Promise<void> | null = null;

  const ensureInit = () => {
    if (!initPromise) {
      initPromise = (async () => {
        await postJsonRpc(endpoint, 'initialize', {
          protocolVersion: '2024-11-05',
          capabilities: {},
          clientInfo: { name: 'ai-knowledge-assistant', version: '1.0.0' },
        }, 1);
        // Notification: no id, no response expected.
        await postJsonRpc(endpoint, 'notifications/initialized', undefined, undefined);
      })();
    }
    return initPromise;
  };

  return {
    mode: 'remote',
    async callTool(name, args) {
      await ensureInit();
      const res = await postJsonRpc(
        endpoint,
        'tools/call',
        { name, arguments: args },
        2,
      );
      if (res.error) throw new Error(`MCP server error: ${res.error.message}`);
      const text = res.result?.content?.[0]?.text;
      if (!text) throw new Error('MCP server returned an empty result.');
      return text;
    },
  };
}

export function createMcpClient(mcpServerUrl: string): McpClient {
  const url = mcpServerUrl.trim();
  if (!url) {
    const taskStore = new AsyncStorageTaskStore();
    return {
      mode: 'local',
      callTool: (name, args) =>
        callMcpTool(name, args, taskStore).then((r) => r.text),
    };
  }
  return createRemoteClient(url);
}
