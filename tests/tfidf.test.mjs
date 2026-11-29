import test from 'node:test';
import assert from 'node:assert/strict';
import { TfidfEmbedder } from '../build-test/src/core/tfidf.js';
import { cosineSimilarity } from '../build-test/src/core/vectors.js';

const LEAVE_DOC =
  'Annual leave is eighteen days per year and accrues monthly. Unused annual leave up to five days carries forward.';
const SICK_DOC =
  'Sick leave is twelve days per year and needs a medical certificate after two days.';

test('tf-idf retrieval ranks the relevant document first', () => {
  const embedder = new TfidfEmbedder();
  embedder.fit([LEAVE_DOC, SICK_DOC]);
  const [leaveVec, sickVec] = embedder.embedBatch([LEAVE_DOC, SICK_DOC]);
  const queryVec = embedder.embed('how many days of annual leave do I get?');
  const leaveScore = cosineSimilarity(queryVec, leaveVec);
  const sickScore = cosineSimilarity(queryVec, sickVec);
  assert.ok(leaveScore > sickScore, `leave ${leaveScore} should beat sick ${sickScore}`);
  assert.ok(leaveScore > 0);
});

test('tf-idf model round-trips through JSON', () => {
  const e1 = new TfidfEmbedder();
  e1.fit([LEAVE_DOC, SICK_DOC]);
  const e2 = TfidfEmbedder.fromJSON(e1.toJSON());
  const a = e1.embed('annual leave days');
  const b = e2.embed('annual leave days');
  assert.deepEqual(a, b);
});
