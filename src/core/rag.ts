// RAG helpers: format retrieved chunks as context for the LLM and as
// source references shown under an answer. Pure TypeScript.

export interface SearchHit {
  docId: string;
  docName: string;
  chunkIndex: number;
  text: string;
  score: number;
}

/** Render retrieved chunks as labelled context for the LLM prompt. */
export function buildRagContext(hits: SearchHit[]): string {
  return hits
    .map(
      (h, i) =>
        `[Source ${i + 1}: ${h.docName}, chunk ${h.chunkIndex + 1}]\n${h.text}`,
    )
    .join('\n\n');
}

/** Render the "Sources:" list shown under an answer. */
export function formatSources(hits: SearchHit[]): string {
  const seen = new Map<string, SearchHit>();
  for (const h of hits) {
    const key = `${h.docName}#${h.chunkIndex}`;
    if (!seen.has(key)) seen.set(key, h);
  }
  const lines = [...seen.values()].map(
    (h, i) => `${i + 1}. ${h.docName} (chunk ${h.chunkIndex + 1})`,
  );
  return `Sources:\n${lines.join('\n')}`;
}
