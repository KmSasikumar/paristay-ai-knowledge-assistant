// The two MCP tools for the AI Knowledge Assistant.
// This is the single source of truth for the tool contract: the standalone
// MCP server (mcp-server/) and the in-app MCP client both use these
// definitions and handlers. Storage is injected so the same code runs
// against a JSON file (server) or AsyncStorage (app).

export interface TaskItem {
  id: string;
  title: string;
  due?: string;
  notes?: string;
  done: boolean;
  createdAt: string;
}

export interface TaskStore {
  list(): Promise<TaskItem[]>;
  add(task: TaskItem): Promise<TaskItem>;
}

export interface McpToolDef {
  name: string;
  description: string;
  inputSchema: {
    type: 'object';
    properties: { [key: string]: { type: string; description: string } };
    required: string[];
  };
}

export const MCP_TOOL_DEFS: McpToolDef[] = [
  {
    name: 'create_task',
    description:
      'Create a to-do task for the user. Use it when the user asks to create, add, or schedule a task or a reminder.',
    inputSchema: {
      type: 'object',
      properties: {
        title: { type: 'string', description: 'Short title of the task' },
        due: {
          type: 'string',
          description: 'Due date/time as the user stated it, e.g. "tomorrow" or "2026-12-01 10:00"',
        },
        notes: { type: 'string', description: 'Extra detail about the task' },
      },
      required: ['title'],
    },
  },
  {
    name: 'get_current_datetime',
    description:
      'Get the current date and time on the user device. Use it when the user asks what the date or time is, or what day it is.',
    inputSchema: {
      type: 'object',
      properties: {},
      required: [],
    },
  },
];

export interface ToolResult {
  ok: boolean;
  text: string;
  data?: unknown;
}

function newTaskId(): string {
  return `task-${Date.now()}-${Math.floor(Math.random() * 100000)}`;
}

/**
 * Execute one MCP tool by name. Returns a human-readable result string
 * (what the agent shows the user) plus structured data.
 */
export async function callMcpTool(
  name: string,
  args: Record<string, unknown>,
  store: TaskStore,
): Promise<ToolResult> {
  if (name === 'create_task') {
    const title = typeof args.title === 'string' ? args.title.trim() : '';
    if (!title) {
      return { ok: false, text: 'Could not create the task: no title was given.' };
    }
    const task: TaskItem = {
      id: newTaskId(),
      title,
      due: typeof args.due === 'string' ? args.due : undefined,
      notes: typeof args.notes === 'string' ? args.notes : undefined,
      done: false,
      createdAt: new Date().toISOString(),
    };
    await store.add(task);
    const duePart = task.due ? `, due ${task.due}` : '';
    return {
      ok: true,
      text: `Task created: "${task.title}"${duePart} (ID: ${task.id}).`,
      data: task,
    };
  }

  if (name === 'get_current_datetime') {
    const now = new Date();
    const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'local time';
    const date = now.toLocaleDateString('en-IN', {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });
    const time = now.toLocaleTimeString('en-IN', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    return {
      ok: true,
      text: `Current date and time: ${date}, ${time} (${timeZone}).`,
      data: { iso: now.toISOString(), date, time, timeZone },
    };
  }

  return { ok: false, text: `Unknown tool: ${name}.` };
}
