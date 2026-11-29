// The agentic loop: decides whether a user request needs a document search,
// an MCP tool, or a direct answer, then executes and composes the reply.
// Pure TypeScript — the LLM, the document search and the MCP calls are all
// injected, so this can be unit-tested with mocks and reused by the app.

import { MCP_TOOL_DEFS, type McpToolDef } from './mcpTools.js';
import { buildRagContext, formatSources, type SearchHit } from './rag.js';

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string;
  toolCalls?: ToolCall[];
  toolCallId?: string;
  name?: string;
}

export interface ToolCall {
  id: string;
  name: string;
  arguments: Record<string, unknown>;
}

export interface LlmResult {
  text: string;
  toolCalls: ToolCall[];
}

export interface LlmClient {
  chat(messages: ChatMessage[], tools: McpToolDef[]): Promise<LlmResult>;
}

export const SEARCH_DOCUMENTS_TOOL: McpToolDef = {
  name: 'search_documents',
  description:
    'Search the user\'s uploaded documents for information relevant to a question. Returns matching passages with their source document and chunk number. Use it whenever the user asks about the contents of an uploaded document.',
  inputSchema: {
    type: 'object',
    properties: {
      query: {
        type: 'string',
        description: 'The search query, phrased as the question to answer from the documents',
      },
    },
    required: ['query'],
  },
};

export interface AgentContext {
  llm: LlmClient;
  searchDocuments: (query: string) => Promise<SearchHit[]>;
  callMcpTool: (name: string, args: Record<string, unknown>) => Promise<string>;
  hasDocuments: boolean;
}

export interface AgentStep {
  tool: string;
  args: Record<string, unknown>;
  result: string;
}

export interface AgentAnswer {
  answer: string;
  sources: SearchHit[];
  trace: AgentStep[];
  usedTools: string[];
}

const SYSTEM_PROMPT = `You are the AI Knowledge Assistant, a helpful mobile assistant.
You have three tools:
- search_documents: search the user's uploaded documents for facts. Use it when the user asks about the contents of an uploaded document.
- create_task: create a to-do task. Use it when the user asks to create, add, or schedule a task or reminder.
- get_current_datetime: get the current date and time. Use it when the user asks what the date or time is, or what day it is.
Decide which tool fits the request; if none fits, answer directly from your own knowledge.
When you use search_documents, base your answer ONLY on the retrieved passages and name the source document(s). If the passages do not answer the question, say so plainly instead of inventing an answer.
Keep answers short and plain.`;

/** Full agent loop with a tool-calling LLM (Qwen). */
export async function runAgent(
  userMessage: string,
  history: ChatMessage[],
  ctx: AgentContext,
): Promise<AgentAnswer> {
  const tools = [SEARCH_DOCUMENTS_TOOL, ...MCP_TOOL_DEFS];
  const messages: ChatMessage[] = [
    { role: 'system', content: SYSTEM_PROMPT },
    ...history,
    { role: 'user', content: userMessage },
  ];
  const trace: AgentStep[] = [];
  const usedTools: string[] = [];
  const sources: SearchHit[] = [];

  for (let round = 0; round < 3; round++) {
    const result = await ctx.llm.chat(messages, tools);
    if (result.toolCalls.length === 0) {
      const answer = result.text.trim() || 'I could not produce an answer.';
      return { answer, sources, trace, usedTools };
    }
    messages.push({
      role: 'assistant',
      content: result.text || '',
      toolCalls: result.toolCalls,
    });
    for (const call of result.toolCalls) {
      let toolResult: string;
      if (call.name === 'search_documents') {
        const query =
          typeof call.arguments.query === 'string'
            ? call.arguments.query
            : userMessage;
        const hits = await ctx.searchDocuments(query);
        for (const h of hits) {
          if (!sources.some((s) => s.docId === h.docId && s.chunkIndex === h.chunkIndex)) {
            sources.push(h);
          }
        }
        toolResult =
          hits.length > 0
            ? buildRagContext(hits)
            : 'No relevant passages were found in the uploaded documents.';
      } else {
        toolResult = await ctx.callMcpTool(call.name, call.arguments);
      }
      usedTools.push(call.name);
      trace.push({ tool: call.name, args: call.arguments, result: toolResult });
      messages.push({
        role: 'tool',
        content: toolResult,
        toolCallId: call.id,
        name: call.name,
      });
    }
  }
  // Ran out of rounds: answer from what was gathered.
  const answer =
    sources.length > 0
      ? `Based on your documents:\n${buildRagContext(sources)}`
      : 'I gathered some information but could not finish the answer. Please try rephrasing your question.';
  return { answer, sources, trace, usedTools };
}

const DATE_TIME_RE =
  /\b(what(?:'s| is) the (date|time|day)|current (date|time)|today'?s date|what time|what day is (it|today)|date and time)\b/i;
const TASK_RE =
  /\b(create|add|make|schedule|set up|remind me to)\b[^.]{0,80}\b(task|reminder|to-?do)\b|\b(create|add)\s+(a\s+)?task\b/i;

/**
 * Rule-based agent for the keyless path (the fallback LLM has no tool
 * calling). Same decision shape as runAgent: date/time, task, or document
 * search, with the plain-text LLM composing the final answer.
 */
export async function runAgentRuleBased(
  userMessage: string,
  ctx: Omit<AgentContext, 'llm'> & {
    answerWithTextLlm: (prompt: string) => Promise<string>;
  },
): Promise<AgentAnswer> {
  const trace: AgentStep[] = [];
  const usedTools: string[] = [];
  const sources: SearchHit[] = [];

  if (DATE_TIME_RE.test(userMessage)) {
    const result = await ctx.callMcpTool('get_current_datetime', {});
    usedTools.push('get_current_datetime');
    trace.push({ tool: 'get_current_datetime', args: {}, result });
    return { answer: result, sources, trace, usedTools };
  }

  if (TASK_RE.test(userMessage)) {
    const title = extractTaskTitle(userMessage);
    const result = await ctx.callMcpTool('create_task', { title });
    usedTools.push('create_task');
    trace.push({ tool: 'create_task', args: { title }, result });
    return { answer: result, sources, trace, usedTools };
  }

  if (ctx.hasDocuments) {
    const hits = await ctx.searchDocuments(userMessage);
    for (const h of hits) sources.push(h);
    usedTools.push('search_documents');
    trace.push({
      tool: 'search_documents',
      args: { query: userMessage },
      result:
        hits.length > 0
          ? `${hits.length} passage(s) retrieved.`
          : 'No relevant passages were found in the uploaded documents.',
    });
    if (hits.length > 0) {
      const prompt =
        'Answer the question using ONLY the passages below. ' +
        'If they do not answer it, say so plainly.\n\n' +
        `Passages:\n${buildRagContext(hits)}\n\nQuestion: ${userMessage}\nAnswer:`;
      const answer = (await ctx.answerWithTextLlm(prompt)).trim();
      return { answer: `${answer}\n\n${formatSources(hits)}`, sources, trace, usedTools };
    }
    const answer = await ctx.answerWithTextLlm(
      `No passages in the user's documents matched this question. Answer briefly from general knowledge and say the documents did not cover it.\n\nQuestion: ${userMessage}\nAnswer:`,
    );
    return { answer: answer.trim(), sources, trace, usedTools };
  }

  const answer = await ctx.answerWithTextLlm(userMessage);
  return { answer: answer.trim(), sources, trace, usedTools };
}

function extractTaskTitle(message: string): string {
  const cleaned = message.replace(/\s+/g, ' ').trim();
  const m =
    cleaned.match(/create\s+(?:a\s+)?task\s+(?:to|for|about)\s+(.+)/i) ||
    cleaned.match(/add\s+(?:a\s+)?task\s+(?:to|for|about)\s+(.+)/i) ||
    cleaned.match(/remind me to\s+(.+)/i) ||
    cleaned.match(/(?:create|add)\s+(?:a\s+)?task[:\s]+(.+)/i);
  if (m) return m[1].replace(/[.!?]+$/, '').trim();
  return cleaned;
}
