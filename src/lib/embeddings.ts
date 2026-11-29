// Embeddings: Qwen when a key is set, local TF-IDF when it is not.
// The TF-IDF vocabulary is fitted on the indexed documents and stored with
// the vector store, so searches use the same vector space as the index.

import type { Vector } from '../core/vectors.js';
import { TfidfEmbedder, type TfidfModel } from '../core/tfidf.js';
import { qwenEmbedTexts, type QwenConfig } from './qwen.js';

export interface Embedder {
  kind: 'qwen' | 'tfidf';
  dims: number;
  embed(texts: string[]): Promise<Vector[]>;
  /** TF-IDF model to persist alongside the vector store (null for Qwen). */
  serializeTfidf(): TfidfModel | null;
}

export async function createEmbedder(
  qwenConfig: QwenConfig | null,
  corpusTexts: string[],
  savedTfidf?: TfidfModel | null,
): Promise<Embedder> {
  if (qwenConfig) {
    return {
      kind: 'qwen',
      dims: 1024,
      embed: (texts) => qwenEmbedTexts(qwenConfig, texts),
      serializeTfidf: () => null,
    };
  }
  const tfidf = savedTfidf
    ? TfidfEmbedder.fromJSON(savedTfidf)
    : new TfidfEmbedder();
  if (!savedTfidf) tfidf.fit(corpusTexts);
  return {
    kind: 'tfidf',
    dims: tfidf.dims,
    embed: async (texts) => tfidf.embedBatch(texts),
    serializeTfidf: () => tfidf.toJSON(),
  };
}
