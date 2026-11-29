// Local persistence (AsyncStorage). Everything the app stores lives on the
// device: documents, the vector store, tasks, chat history and settings.
// No data leaves the device except the API calls the user triggers
// (Qwen / Pollinations) and the optional MCP server URL they configure.

import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Vector } from '../core/vectors.js';
import type { TfidfModel } from '../core/tfidf.js';
import type { TaskItem } from '../core/mcpTools.js';

export interface DocMeta {
  id: string;
  name: string;
  mimeType: string;
  chunks: number;
  addedAt: string;
  size: number;
  /** Full text is kept so the TF-IDF index can be rebuilt after an app update. */
  text: string;
}

export interface StoredVector {
  id: string;
  docId: string;
  docName: string;
  chunkIndex: number;
  text: string;
  vector: Vector;
}

export interface VectorStoreData {
  kind: 'qwen' | 'tfidf';
  dims: number;
  tfidf?: TfidfModel;
  items: StoredVector[];
}

export interface ChatMsg {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  sources?: string[];
  trace?: string[];
  at: string;
}

export interface Settings {
  /** Qwen API key pasted by the user. Stored on-device only, never committed. */
  qwenApiKey: string;
  /** Optional MCP server URL, e.g. http://192.168.1.5:3001. Empty = on-device mode. */
  mcpServerUrl: string;
}

const KEYS = {
  docs: '@aka/docs',
  vectors: '@aka/vectors',
  tasks: '@aka/tasks',
  chat: '@aka/chat',
  settings: '@aka/settings',
};

async function loadJson<T>(key: string, fallback: T): Promise<T> {
  try {
    const raw = await AsyncStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

async function saveJson(key: string, value: unknown): Promise<void> {
  await AsyncStorage.setItem(key, JSON.stringify(value));
}

export const store = {
  loadDocs: () => loadJson<DocMeta[]>(KEYS.docs, []),
  saveDocs: (docs: DocMeta[]) => saveJson(KEYS.docs, docs),
  loadVectors: () => loadJson<VectorStoreData | null>(KEYS.vectors, null),
  saveVectors: (v: VectorStoreData | null) => saveJson(KEYS.vectors, v),
  loadTasks: () => loadJson<TaskItem[]>(KEYS.tasks, []),
  saveTasks: (t: TaskItem[]) => saveJson(KEYS.tasks, t),
  loadChat: () => loadJson<ChatMsg[]>(KEYS.chat, []),
  saveChat: (c: ChatMsg[]) => saveJson(KEYS.chat, c),
  loadSettings: () =>
    loadJson<Settings>(KEYS.settings, { qwenApiKey: '', mcpServerUrl: '' }),
  saveSettings: (s: Settings) => saveJson(KEYS.settings, s),
  clearAll: () =>
    Promise.all(Object.values(KEYS).map((k) => AsyncStorage.removeItem(k))).then(
      () => undefined,
    ),
};
