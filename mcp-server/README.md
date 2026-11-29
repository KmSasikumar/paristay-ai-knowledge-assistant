# AI Knowledge Assistant — MCP Server

Standalone [Model Context Protocol](https://modelcontextprotocol.io/) server for the AI Knowledge Assistant (PariStay technical interview assignment). It exposes exactly two tools — the same two the mobile app's agent uses:

| Tool | Description |
| --- | --- |
| `create_task` | Create a to-do task (`title`, optional `due`, `notes`). Stored in `tasks.json`. |
| `get_current_datetime` | Return the current date and time. |

The tool definitions and handlers live in `../src/core/mcpTools.ts` — the single source of truth shared with the app. The app talks to this server over HTTP when a server URL is set in Settings; without one it runs the same tools on-device.

## Run (stdio — for Claude Desktop, IDEs, MCP clients)

```bash
npm install
npm start
```

## Run (HTTP — for the mobile app)

```bash
npm run start:http   # http://localhost:3001/mcp (MCP_PORT to change)
```

Check it: `curl http://localhost:3001/health`

## Test

```bash
npm test   # builds, then runs the MCP protocol tests (stdio + HTTP)
```

## Use with the app

1. Start the HTTP server on a machine on the same network as the phone.
2. In the app: Settings → MCP server URL → `http://<your-computer-ip>:3001`
3. Ask the assistant to create a task or tell the time — the agent calls this server.
