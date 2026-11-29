// Qwen chat completions + embeddings over the OpenAI-compatible API.
// Used when the user has a Qwen API key (Settings screen). The key is sent
// only to Qwen's Singapore endpoint, never logged and never committed.

import type { ChatMessage, LlmClient, ToolCall } from '../core/agent.js';
import type { McpToolDef } from '../core/mcpTools.js';

export interface QwenConfig {
  apiKey: string;
  baseUrl: string;
  chatModel: string;
  embedModel: string;
}

async function postJson(
  url: string,
  apiKey: string,
  body: Record<string, unknown>,
  timeoutMs = 60000,
): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    const text = await res.text();
    if (!res.ok) {
      throw new Error(`Qwen API ${res.status}: ${text.slice(0, 300)}`);
    }
    return JSON.parse(text) as unknown;
  } finally {
    clearTimeout(timer);
  }
}

function toOpenAiMessages(messages: ChatMessage[]): Record<string, unknown>[] {
  return messages.map((m) => {
    if (m.role === 'tool') {
      return { role: 'tool', tool_call_id: m.toolCallId, content: m.content };
    }
    if (m.role === 'assistant' && m.toolCalls) {
      return {
        role: 'assistant',
        content: m.content || null,
        tool_calls: m.toolCalls.map((t) => ({
          id: t.id,
          type: 'function',
          function: { name: t.name, arguments: JSON.stringify(t.arguments) },
        })),
      };
    }
    return { role: m.role, content: m.content };
  });
}

function parseToolCalls(message: Record<string, unknown>): ToolCall[] {
  const raw = message.tool_calls;
  if (!Array.isArray(raw)) return [];
  const out: ToolCall[] = [];
  for (const item of raw) {
    const fn = (item as Record<string, unknown>).function as
      | Record<string, unknown>
      | undefined;
    if (!fn || typeof fn.name !== 'string') continue;
    let args: Record<string, unknown> = {};
    if (typeof fn.arguments === 'string' && fn.arguments.trim()) {
      try {
        args = JSON.parse(fn.arguments) as Record<string, unknown>;
      } catch {
        args = {};
      }
    }
    out.push({
      id: typeof item.id === 'string' ? item.id : `call-${out.length}`,
      name: fn.name,
      arguments: args,
    });
  }
  return out;
}

export function createQwenLlm(config: QwenConfig): LlmClient {
  return {
    async chat(messages: ChatMessage[], tools: McpToolDef[]) {
      const body: Record<string, unknown> = {
        model: config.chatModel,
        messages: toOpenAiMessages(messages),
        temperature: 0.3,
      };
      if (tools.length > 0) {
        body.tools = tools.map((t) => ({
          type: 'function',
          function: {
            name: t.name,
            description: t.description,
            parameters: t.inputSchema,
          },
        }));
        body.tool_choice = 'auto';
      }
      const out = (await postJson(
        `${config.baseUrl}/chat/completions`,
        config.apiKey,
        body,
      )) as { choices?: { message?: Record<string, unknown> }[] };
      const message = out.choices?.[0]?.message ?? {};
      const text = typeof message.content === 'string' ? message.content : '';
      return { text, toolCalls: parseToolCalls(message) };
    },
  };
}

export async function qwenEmbedTexts(
  config: QwenConfig,
  texts: string[],
): Promise<number[][]> {
  const out = (await postJson(`${config.baseUrl}/embeddings`, config.apiKey, {
    model: config.embedModel,
    input: texts,
  })) as { data?: { embedding?: number[]; index?: number }[] };
  const rows = (out.data ?? []).slice().sort((a, b) => (a.index ?? 0) - (b.index ?? 0));
  return rows.map((r) => r.embedding ?? []);
}

/** Cheap connectivity check for the Settings screen. */
export async function qwenTestConnection(config: QwenConfig): Promise<string> {
  const out = (await postJson(
    `${config.baseUrl}/chat/completions`,
    config.apiKey,
    {
      model: config.chatModel,
      messages: [{ role: 'user', content: 'Reply with the single word OK.' }],
      temperature: 0,
      max_tokens: 10,
    },
    30000,
  )) as { choices?: { message?: { content?: string } }[] };
  return (out.choices?.[0]?.message?.content ?? '').trim() || 'OK';
}
