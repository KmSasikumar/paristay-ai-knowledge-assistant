// File-backed task storage for the standalone MCP server.
// Tasks live in tasks.json in the working directory (override with
// MCP_TASKS_FILE). The app uses AsyncStorage instead — same TaskStore shape.

import { promises as fs } from 'node:fs';
import path from 'node:path';
import type { TaskItem, TaskStore } from '../../src/core/mcpTools.js';

export class FileTaskStore implements TaskStore {
  private file: string;

  constructor(file?: string) {
    this.file = path.resolve(file || process.env.MCP_TASKS_FILE || 'tasks.json');
  }

  async list(): Promise<TaskItem[]> {
    try {
      const raw = await fs.readFile(this.file, 'utf8');
      const parsed: unknown = JSON.parse(raw);
      return Array.isArray(parsed) ? (parsed as TaskItem[]) : [];
    } catch {
      return [];
    }
  }

  async add(task: TaskItem): Promise<TaskItem> {
    const tasks = await this.list();
    tasks.push(task);
    await fs.writeFile(this.file, JSON.stringify(tasks, null, 2), 'utf8');
    return task;
  }
}
