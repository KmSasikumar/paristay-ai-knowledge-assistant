// Generates assets/sample-docs/hr-leave-policy.pdf — a minimal valid PDF
// carrying the first part of the sample HR policy, for the PDF extraction
// test and for trying the PDF upload flow in the app.
// Run: node scripts/make-sample-pdf.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const lines = [
  'PariStay - Employee Leave Policy (fictional sample)',
  '',
  '1. Annual leave',
  'Every full-time employee is entitled to 18 days of paid annual leave per calendar year.',
  'Annual leave accrues at 1.5 days per month.',
  'Unused annual leave up to 5 days may be carried forward to the next calendar year;',
  'any balance above 5 days lapses on 31 December.',
  'Annual leave of more than 3 consecutive days needs approval from the reporting',
  'manager at least 7 days in advance.',
  '',
  '2. Sick leave',
  'Employees are entitled to 12 days of paid sick leave per calendar year.',
];

const esc = (s) => s.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');

const contentLines = ['BT /F1 11 Tf 50 750 Td'];
lines.forEach((line, i) => {
  if (i > 0) contentLines.push('0 -16 Td');
  if (line) contentLines.push(`(${esc(line)}) Tj`);
});
contentLines.push('ET');
const stream = contentLines.join('\n');

const objects = [
  '<< /Type /Catalog /Pages 2 0 R >>',
  '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
  '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
  '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  `<< /Length ${Buffer.byteLength(stream)} >>\nstream\n${stream}\nendstream`,
];

let pdf = '%PDF-1.4\n';
const offsets = [0];
for (let i = 0; i < objects.length; i++) {
  offsets.push(Buffer.byteLength(pdf));
  pdf += `${i + 1} 0 obj\n${objects[i]}\nendobj\n`;
}
const xrefOffset = Buffer.byteLength(pdf);
pdf += `xref\n0 ${objects.length + 1}\n`;
pdf += '0000000000 65535 f \n';
for (let i = 1; i <= objects.length; i++) {
  pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
}
pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;

const outPath = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  '..',
  'assets',
  'sample-docs',
  'hr-leave-policy.pdf',
);
fs.writeFileSync(outPath, pdf);
console.log('wrote', outPath, `(${Buffer.byteLength(pdf)} bytes)`);
