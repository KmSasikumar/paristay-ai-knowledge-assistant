// MCP server over stdio (the canonical MCP transport).
// Run: npm start   (or: npx aka-mcp-server)
// Tasks are stored in tasks.json in the working directory.

import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { createMcpServer } from './server.js';
import { FileTaskStore } from './fileStore.js';

async function main(): Promise<void> {
  const server = createMcpServer(new FileTaskStore());
  await server.connect(new StdioServerTransport());
  console.error('AI Knowledge Assistant MCP server running on stdio');
}

main().catch((e: unknown) => {
  console.error(e);
  process.exit(1);
});
