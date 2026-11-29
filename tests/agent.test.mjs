// Agent tests with mocked LLMs: verify the decision loop (search vs tool
// vs direct answer) and the rule-based fallback for the keyless path.

import test from 'node:test';
import assert from 'node:assert/strict';
import { runAgent, runAgentRuleBased } from '../build-test/src/core/agent.js';
import { callMcpTool } from '../build-test/src/core/mcpTools.js';

function memoryStore() {
  const tasks = [];
  return {
    tasks,
    async list() {
      return tasks;
    },
    async add(task) {
      tasks.push(task);
      return task;
    },
  };
}

class MockLlm {
  constructor(responses) {
    this.responses = responses;
    this.calls = 0;
  }
  async chat() {
    const r = this.responses[Math.min(this.calls, this.responses.length - 1)];
    this.calls++;
    return r;
  }
}

const HIT = {
  docId: 'doc-1',
  docName: 'hr-leave-policy.txt',
  chunkIndex: 0,
  text: 'Annual leave is 18 days per year.',
  score: 0.9,
};

test('agent searches documents for a document question', async () => {
  const llm = new MockLlm([
    {
      text: '',
      toolCalls: [
        {
          id: 'c1',
          name: 'search_documents',
          arguments: { query: 'annual leave policy' },
        },
      ],
    },
    { text: 'You get 18 days of annual leave per year.', toolCalls: [] },
  ]);
  let searched = '';
  const answer = await runAgent(
    'What is our annual leave policy?',
    [],
    {
      llm,
      hasDocuments: true,
      searchDocuments: async (q) => {
        searched = q;
        return [HIT];
      },
      callMcpTool: async () => 'unused',
    },
  );
  assert.equal(searched, 'annual leave policy');
  assert.match(answer.answer, /18 days/);
  assert.equal(answer.sources.length, 1);
  assert.equal(answer.sources[0].docName, 'hr-leave-policy.txt');
  assert.deepEqual(answer.usedTools, ['search_documents']);
});

test('agent creates a task through the MCP tool', async () => {
  const store = memoryStore();
  const llm = new MockLlm([
    {
      text: '',
      toolCalls: [
        {
          id: 'c1',
          name: 'create_task',
          arguments: { title: 'Review the annual leave policy', due: 'tomorrow' },
        },
      ],
    },
    { text: 'Done — task created for tomorrow.', toolCalls: [] },
  ]);
  const answer = await runAgent(
    'Create a task to review the annual leave policy tomorrow',
    [],
    {
      llm,
      hasDocuments: true,
      searchDocuments: async () => [],
      callMcpTool: (name, args) => callMcpTool(name, args, store).then((r) => r.text),
    },
  );
  assert.equal(store.tasks.length, 1);
  assert.equal(store.tasks[0].title, 'Review the annual leave policy');
  assert.equal(store.tasks[0].due, 'tomorrow');
  assert.match(answer.answer, /task created/i);
  assert.deepEqual(answer.usedTools, ['create_task']);
});

test('agent answers date/time through the MCP tool', async () => {
  const llm = new MockLlm([
    {
      text: '',
      toolCalls: [{ id: 'c1', name: 'get_current_datetime', arguments: {} }],
    },
    { text: 'It is ...', toolCalls: [] },
  ]);
  const answer = await runAgent(
    'What is the current date and time?',
    [],
    {
      llm,
      hasDocuments: false,
      searchDocuments: async () => [],
      callMcpTool: (name, args) =>
        callMcpTool(name, args, memoryStore()).then((r) => r.text),
    },
  );
  assert.deepEqual(answer.usedTools, ['get_current_datetime']);
  assert.match(answer.trace[0].result, /Current date and time:/);
});

test('rule-based agent routes the three assignment scenarios', async () => {
  const store = memoryStore();
  const ctx = {
    hasDocuments: true,
    searchDocuments: async () => [HIT],
    callMcpTool: (name, args) => callMcpTool(name, args, store).then((r) => r.text),
    answerWithTextLlm: async (prompt) =>
      prompt.includes('18 days') ? 'You get 18 days of annual leave per year.' : 'generic answer',
  };

  const taskAnswer = await runAgentRuleBased(
    'Create a task to review the annual leave policy tomorrow',
    ctx,
  );
  assert.match(taskAnswer.answer, /Task created/);
  assert.equal(store.tasks.length, 1);

  const timeAnswer = await runAgentRuleBased('What is the current date and time?', ctx);
  assert.match(timeAnswer.answer, /Current date and time:/);

  const docAnswer = await runAgentRuleBased('What is our annual leave policy?', ctx);
  assert.match(docAnswer.answer, /18 days/);
  assert.match(docAnswer.answer, /Sources:/);
  assert.match(docAnswer.answer, /hr-leave-policy\.txt/);
});
