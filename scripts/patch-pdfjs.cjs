// Patch pdfjs-dist so the bundle compiles under Hermes.
//
// Problem: pdfjs-dist/legacy/build/pdf.mjs loads its worker with a dynamic
// `await import(this.workerSrc)`. Hermes (React Native's JS engine) cannot
// parse dynamic `import()` at all, so `expo export` / EAS builds fail with
// "Invalid expression encountered" at that line — even though the app never
// uses a real worker (PDF parsing runs with `disableWorker: true`, which
// uses the "fake worker" on the main thread).
//
// Fix: statically import the worker module (it has no imports of its own,
// so there is no cycle) and use it in place of the dynamic import. The
// fake-worker path then works exactly as before, on the main thread.
//
// This runs on `postinstall` (see package.json) so a fresh `npm install`
// — including the one EAS runs — applies it. It is idempotent: if the
// marker is already present it does nothing. It fails loudly if the
// expected source text is not found (e.g. after a pdfjs-dist upgrade),
// so a stale patch can never silently ship a broken bundle.
const fs = require('fs');
const path = require('path');

const TARGET = path.join(
  __dirname,
  '..',
  'node_modules',
  'pdfjs-dist',
  'legacy',
  'build',
  'pdf.mjs',
);
const MARKER = '__akaPdfWorker';
const DYNAMIC_IMPORT = 'await import(/*webpackIgnore: true*/this.workerSrc)';
const STATIC_IMPORT = `import * as ${MARKER} from "./pdf.worker.mjs";\n`;

function fail(message) {
  console.error(`patch-pdfjs: ${message}`);
  process.exit(1);
}

if (!fs.existsSync(TARGET)) {
  // pdfjs-dist not installed (e.g. `npm install --ignore-scripts` in a
  // context that does not need the app bundle) — nothing to patch.
  console.log('patch-pdfjs: pdfjs-dist not found, skipping.');
  process.exit(0);
}

const src = fs.readFileSync(TARGET, 'utf8');
if (src.includes(MARKER)) {
  console.log('patch-pdfjs: already patched, skipping.');
  process.exit(0);
}
if (!src.includes(DYNAMIC_IMPORT)) {
  fail(
    'expected dynamic-import text not found in pdf.mjs — ' +
      'pdfjs-dist may have changed; update scripts/patch-pdfjs.cjs.',
  );
}

const patched =
  STATIC_IMPORT + src.replace(DYNAMIC_IMPORT, MARKER);
fs.writeFileSync(TARGET, patched);
console.log('patch-pdfjs: patched pdf.mjs (dynamic import -> static worker import).');
