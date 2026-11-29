import test from 'node:test';
import assert from 'node:assert/strict';
import { chunkText } from '../build-test/src/core/chunk.js';

const LONG =
  'Annual leave is eighteen days per year. ' +
  'It accrues at one and a half days per month. '.repeat(30) +
  'Sick leave is twelve days per year. '.repeat(10) +
  'Casual leave is six days per year.';

test('chunks respect the max length and cover the whole text', () => {
  const chunks = chunkText(LONG, 600);
  assert.ok(chunks.length > 1);
  for (const c of chunks) assert.ok(c.text.length <= 600, `chunk ${c.index} too long`);
  const joined = chunks.map((c) => c.text).join(' ');
  assert.ok(joined.includes('Annual leave is eighteen days per year.'));
  assert.ok(joined.includes('Casual leave is six days per year.'));
});

test('consecutive chunks share their boundary sentence', () => {
  const chunks = chunkText(LONG, 200);
  assert.ok(chunks.length > 2);
  for (let i = 1; i < chunks.length; i++) {
    const prevLast = chunks[i - 1].text.split(/(?<=[.!?])\s+/).pop();
    assert.ok(
      chunks[i].text.startsWith(prevLast),
      `chunk ${i} should start with the previous chunk's last sentence`,
    );
  }
});

test('empty text produces no chunks', () => {
  assert.deepEqual(chunkText('   \n  '), []);
});
