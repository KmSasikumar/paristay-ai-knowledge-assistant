// Shared MCP server factory: one server, two tools, from the single source
// of truth in src/core/mcpTools.ts. Used by both transports (stdio, HTTP).

import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from '@modelcontextprotocol/sdk/types.js';
import {
  MCP_TOOL_DEFS,
  callMcpTool,
  type TaskStore,
} from '../../src/core/mcpTools.js';

export function createMcpServer(store: TaskStore): Server {
  const server = new Server(
    { name: 'ai-knowledge-assistant-mcp', version: '1.0.0' },
    { capabilities: { tools: {} } },
  );

  server.setRequestHandler(ListToolsRequestSchema, async () => ({
    tools: MCP_TOOL_DEFS,
  }));

  server.setRequestHandler(CallToolRequestSchema, async (request) => {
    const { name, arguments: args } = request.params;
    const result = await callMcpTool(
      name,
      (args ?? {}) as Record<string, unknown>,
      store,
    );
    return { content: [{ type: 'text', text: result.text }] };
  });

  return server;
}
