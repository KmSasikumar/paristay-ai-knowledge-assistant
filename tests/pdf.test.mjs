// PDF extraction test: the same pdf.js code the app uses, run in Node
// against the sample PDF shipped in assets/sample-docs/.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { extractPdfText } from '../build-test/src/lib/pdf.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SAMPLE_PDF = path.join(HERE, '..', 'assets', 'sample-docs', 'hr-leave-policy.pdf');

test('pdf.js extracts text from the sample PDF', async () => {
  const data = new Uint8Array(fs.readFileSync(SAMPLE_PDF));
  const text = await extractPdfText(data);
  assert.match(text, /Annual leave/);
  assert.match(text, /18 days/);
  assert.match(text, /Sick leave/);
});
