// Document pipeline: pick a PDF/TXT, extract text, chunk, embed and store.
// Rebuilds the vector index when the embedding space changes (TF-IDF refit
// or a Qwen key added/removed) so search always uses one consistent space.

import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';
import { chunkText } from '../core/chunk.js';
import { cosineSimilarity, type Vector } from '../core/vectors.js';
import type { SearchHit } from '../core/rag.js';
import { extractPdfText } from './pdf.js';
import { createEmbedder, type Embedder } from './embeddings.js';
import {
  type DocMeta,
  type Settings,
  type StoredVector,
  type VectorStoreData,
} from './storage.js';
import { QWEN_BASE_URL, QWEN_CHAT_MODEL, QWEN_EMBED_MODEL } from './config.js';
import type { QwenConfig } from './qwen.js';

export function resolveQwenConfig(settings: Settings): QwenConfig | null {
  const key = settings.qwenApiKey.trim() || process.env.EXPO_PUBLIC_QWEN_API_KEY?.trim();
  if (!key) return null;
  return {
    apiKey: key,
    baseUrl: QWEN_BASE_URL,
    chatModel: QWEN_CHAT_MODEL,
    embedModel: QWEN_EMBED_MODEL,
  };
}

export interface PickedDocument {
  name: string;
  mimeType: string;
  size: number;
  text: string;
}

/** Open the system picker and read the chosen PDF or TXT file as text. */
export async function pickAndReadDocument(): Promise<PickedDocument | null> {
  const result = await DocumentPicker.getDocumentAsync({
    type: ['application/pdf', 'text/plain'],
    copyToCacheDirectory: true,
  });
  if (result.canceled || !result.assets?.length) return null;
  const asset = result.assets[0];
  const file = new File(asset.uri);
  const isPdf =
    asset.mimeType === 'application/pdf' ||
    asset.name.toLowerCase().endsWith('.pdf');
  const text = isPdf
    ? await extractPdfText(await file.bytes())
    : await file.text();
  return {
    name: asset.name,
    mimeType: asset.mimeType ?? (isPdf ? 'application/pdf' : 'text/plain'),
    size: asset.size ?? text.length,
    text,
  };
}

function newDocId(): string {
  return `doc-${Date.now()}-${Math.floor(Math.random() * 100000)}`;
}

async function buildEmbedder(
  qwenConfig: QwenConfig | null,
  docs: DocMeta[],
  savedTfidf?: VectorStoreData['tfidf'],
): Promise<Embedder> {
  return createEmbedder(
    qwenConfig,
    docs.map((d) => d.text),
    savedTfidf ?? null,
  );
}

/** (Re)build the whole vector store from the document list. */
export async function rebuildVectorStore(
  docs: DocMeta[],
  qwenConfig: QwenConfig | null,
  previous?: VectorStoreData | null,
): Promise<VectorStoreData> {
  const embedder = await buildEmbedder(qwenConfig, docs, previous?.tfidf);
  const items: StoredVector[] = [];
  for (const doc of docs) {
    const chunks = chunkText(doc.text);
    const vectors = await embedder.embed(chunks.map((c) => c.text));
    chunks.forEach((chunk, i) => {
      items.push({
        id: `${doc.id}-c${chunk.index}`,
        docId: doc.id,
        docName: doc.name,
        chunkIndex: chunk.index,
        text: chunk.text,
        vector: vectors[i],
      });
    });
  }
  return {
    kind: embedder.kind,
    dims: embedder.dims,
    tfidf: embedder.serializeTfidf() ?? undefined,
    items,
  };
}

export async function ingestDocument(
  picked: PickedDocument,
  docs: DocMeta[],
  vectorStore: VectorStoreData | null,
  qwenConfig: QwenConfig | null,
): Promise<{ doc: DocMeta; docs: DocMeta[]; vectorStore: VectorStoreData }> {
  const chunks = chunkText(picked.text);
  if (chunks.length === 0) {
    throw new Error('No readable text was found in this file.');
  }
  const doc: DocMeta = {
    id: newDocId(),
    name: picked.name,
    mimeType: picked.mimeType,
    chunks: chunks.length,
    addedAt: new Date().toISOString(),
    size: picked.size,
    text: picked.text,
  };
  const nextDocs = [...docs, doc];
  // TF-IDF refits on the whole corpus, so rebuild; Qwen embeddings are
  // stable, so appending is enough — but a rebuild keeps one code path and
  // the corpus is small, so rebuild in both cases.
  const nextStore = await rebuildVectorStore(nextDocs, qwenConfig, vectorStore);
  return { doc, docs: nextDocs, vectorStore: nextStore };
}

export async function removeDocument(
  docId: string,
  docs: DocMeta[],
  vectorStore: VectorStoreData | null,
  qwenConfig: QwenConfig | null,
): Promise<{ docs: DocMeta[]; vectorStore: VectorStoreData | null }> {
  const nextDocs = docs.filter((d) => d.id !== docId);
  if (nextDocs.length === 0) return { docs: nextDocs, vectorStore: null };
  const nextStore = await rebuildVectorStore(nextDocs, qwenConfig, vectorStore);
  return { docs: nextDocs, vectorStore: nextStore };
}

/** Embed the query and return the most similar chunks. */
export async function searchDocuments(
  query: string,
  vectorStore: VectorStoreData | null,
  qwenConfig: QwenConfig | null,
  topK = 4,
): Promise<SearchHit[]> {
  if (!vectorStore || vectorStore.items.length === 0) return [];
  const embedder = await buildEmbedder(
    qwenConfig,
    [],
    vectorStore.tfidf ?? undefined,
  );
  // If the stored index was built with a different embedder kind, the
  // caller must rebuild it first; guard anyway.
  if (embedder.kind !== vectorStore.kind) return [];
  const [queryVector] = await embedder.embed([query]);
  const scored = vectorStore.items.map((item) => ({
    docId: item.docId,
    docName: item.docName,
    chunkIndex: item.chunkIndex,
    text: item.text,
    score: cosineSimilarity(queryVector as Vector, item.vector),
  }));
  return scored
    .filter((s) => s.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, topK);
}
