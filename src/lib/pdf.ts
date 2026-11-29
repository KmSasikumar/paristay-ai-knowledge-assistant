// On-device PDF text extraction with pdf.js (no server, no key needed).
// Runs with the worker disabled so it works inside the React Native runtime.

import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';

export async function extractPdfText(data: Uint8Array): Promise<string> {
  const loadingTask = pdfjsLib.getDocument({
    data,
    // No Web Worker inside React Native — run the parser on the main thread.
    disableWorker: true,
  } as never);
  const pdf = await loadingTask.promise;
  const pages: string[] = [];
  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const content = await page.getTextContent();
    const line = content.items
      .map((item) => ('str' in item ? (item as { str: string }).str : ''))
      .join(' ');
    pages.push(line);
  }
  const text = pages.join('\n').replace(/[ \t]+/g, ' ').trim();
  if (!text) {
    throw new Error(
      'No text could be extracted from this PDF. It may be a scanned image — try a text-based PDF or a .txt file.',
    );
  }
  return text;
}
