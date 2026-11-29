// Text chunking for the RAG pipeline.
// Pure TypeScript — no React Native / Expo imports, so it can be unit-tested in Node.

export interface TextChunk {
  index: number;
  text: string;
}

/**
 * Split text into overlapping chunks at sentence boundaries.
 * Each chunk is at most `maxChars` long; consecutive chunks share their
 * boundary sentence so context is not lost at a cut point.
 */
export function chunkText(text: string, maxChars = 600): TextChunk[] {
  const clean = text
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t]+/g, ' ')
    .trim();
  if (!clean) return [];

  const sentences = clean
    .split(/(?<=[.!?])\s+|\n+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const chunks: TextChunk[] = [];
  let current = '';
  let carry = ''; // last sentence of the previous chunk, for overlap

  const push = (value: string) => {
    const trimmed = value.trim();
    if (trimmed) chunks.push({ index: chunks.length, text: trimmed });
  };

  for (const sentence of sentences) {
    if (sentence.length > maxChars) {
      // A single very long sentence: hard-split it.
      if (current) {
        push(current);
        carry = '';
        current = '';
      }
      for (let i = 0; i < sentence.length; i += maxChars) {
        push(sentence.slice(i, i + maxChars));
      }
      continue;
    }
    const candidate = current ? `${current} ${sentence}` : sentence;
    if (candidate.length > maxChars && current) {
      push(current);
      carry = lastSentence(current);
      current = carry ? `${carry} ${sentence}` : sentence;
    } else {
      current = candidate;
    }
  }
  if (current) push(current);
  return chunks;
}

function lastSentence(text: string): string {
  const parts = text.split(/(?<=[.!?])\s+/).map((s) => s.trim()).filter(Boolean);
  return parts.length ? parts[parts.length - 1] : '';
}
