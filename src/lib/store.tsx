// App state: documents, vector index, tasks, chat and settings, plus the
// actions the screens call. The agent wiring lives here: it builds the
// search function, the MCP client and the LLM from the current settings,
// then runs the agentic loop from src/core/agent.ts.

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  runAgent,
  runAgentRuleBased,
  type ChatMessage,
} from '../core/agent.js';
import type { TaskItem } from '../core/mcpTools.js';
import { createQwenLlm, qwenTestConnection, type QwenConfig } from './qwen.js';
import { askPollinations } from './pollinations.js';
import { createMcpClient } from './mcpClient.js';
import {
  ingestDocument,
  pickAndReadDocument,
  rebuildVectorStore,
  removeDocument,
  resolveQwenConfig,
  searchDocuments,
} from './documents.js';
import { SAMPLE_DOC_NAME, SAMPLE_HR_POLICY } from './sampleDocs.js';
import {
  store,
  type ChatMsg,
  type DocMeta,
  type Settings,
  type VectorStoreData,
} from './storage.js';

export type LlmMode = 'qwen' | 'keyless';

interface AppContextValue {
  settings: Settings;
  docs: DocMeta[];
  vectorStore: VectorStoreData | null;
  tasks: TaskItem[];
  chat: ChatMsg[];
  busy: boolean;
  error: string | null;
  llmMode: LlmMode;
  mcpMode: 'local' | 'remote';
  ask: (question: string) => Promise<void>;
  uploadDocument: () => Promise<string>;
  loadSampleDocument: () => Promise<string>;
  deleteDocument: (docId: string) => Promise<void>;
  toggleTask: (taskId: string) => Promise<void>;
  saveSettings: (next: Settings) => Promise<void>;
  testQwen: () => Promise<string>;
  clearAll: () => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}

function newId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.floor(Math.random() * 100000)}`;
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<Settings>({
    qwenApiKey: '',
    mcpServerUrl: '',
  });
  const [docs, setDocs] = useState<DocMeta[]>([]);
  const [vectorStore, setVectorStore] = useState<VectorStoreData | null>(null);
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [chat, setChat] = useState<ChatMsg[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const loadedRef = useRef(false);

  useEffect(() => {
    if (loadedRef.current) return;
    loadedRef.current = true;
    (async () => {
      const [s, d, v, t, c] = await Promise.all([
        store.loadSettings(),
        store.loadDocs(),
        store.loadVectors(),
        store.loadTasks(),
        store.loadChat(),
      ]);
      setSettings(s);
      setDocs(d);
      setVectorStore(v);
      setTasks(t);
      setChat(c);
    })();
  }, []);

  const qwenConfig: QwenConfig | null = useMemo(
    () => resolveQwenConfig(settings),
    [settings],
  );
  const llmMode: LlmMode = qwenConfig ? 'qwen' : 'keyless';
  const mcpMode: 'local' | 'remote' = settings.mcpServerUrl.trim()
    ? 'remote'
    : 'local';

  const persistChat = useCallback(async (next: ChatMsg[]) => {
    setChat(next);
    await store.saveChat(next);
  }, []);

  /** Rebuild the index if the embedding space changed (key added/removed). */
  const ensureIndexMatches = useCallback(
    async (
      currentDocs: DocMeta[],
      currentStore: VectorStoreData | null,
      config: QwenConfig | null,
    ): Promise<VectorStoreData | null> => {
      const wantKind = config ? 'qwen' : 'tfidf';
      if (!currentStore) return null;
      if (currentStore.kind === wantKind) return currentStore;
      if (currentDocs.length === 0) return null;
      const rebuilt = await rebuildVectorStore(currentDocs, config, currentStore);
      setVectorStore(rebuilt);
      await store.saveVectors(rebuilt);
      return rebuilt;
    },
    [],
  );

  const ask = useCallback(
    async (question: string) => {
      const trimmed = question.trim();
      if (!trimmed || busy) return;
      setBusy(true);
      setError(null);
      const userMsg: ChatMsg = {
        id: newId('m'),
        role: 'user',
        text: trimmed,
        at: new Date().toISOString(),
      };
      const chatWithUser = [...chat, userMsg];
      await persistChat(chatWithUser);
      try {
        const config = resolveQwenConfig(settings);
        const index = await ensureIndexMatches(docs, vectorStore, config);
        const mcp = createMcpClient(settings.mcpServerUrl);
        const history: ChatMessage[] = chatWithUser
          .slice(-6)
          .map((m) => ({ role: m.role, content: m.text }));
        const baseCtx = {
          hasDocuments: docs.length > 0,
          searchDocuments: (q: string) => searchDocuments(q, index, config, 4),
          callMcpTool: (name: string, args: Record<string, unknown>) =>
            mcp.callTool(name, args),
        };
        const result = config
          ? await runAgent(trimmed, history, {
              ...baseCtx,
              llm: createQwenLlm(config),
            })
          : await runAgentRuleBased(trimmed, {
              ...baseCtx,
              answerWithTextLlm: (prompt: string) => askPollinations(prompt),
            });
        const assistantMsg: ChatMsg = {
          id: newId('m'),
          role: 'assistant',
          text: result.answer,
          sources: result.sources.map(
            (s) => `${s.docName} (chunk ${s.chunkIndex + 1})`,
          ),
          trace: result.trace.map((t) => `${t.tool}: ${t.result}`),
          at: new Date().toISOString(),
        };
        await persistChat([...chatWithUser, assistantMsg]);
        // A tool may have created a task (local mode) — refresh the list.
        setTasks(await store.loadTasks());
      } catch (e) {
        const message = e instanceof Error ? e.message : 'Something went wrong.';
        setError(message);
        const errMsg: ChatMsg = {
          id: newId('m'),
          role: 'assistant',
          text: `I could not finish that: ${message}`,
          at: new Date().toISOString(),
        };
        await persistChat([...chatWithUser, errMsg]);
      } finally {
        setBusy(false);
      }
    },
    [busy, chat, docs, ensureIndexMatches, persistChat, settings, vectorStore],
  );

  const uploadDocument = useCallback(async (): Promise<string> => {
    setBusy(true);
    setError(null);
    try {
      const picked = await pickAndReadDocument();
      if (!picked) return 'No file chosen.';
      const config = resolveQwenConfig(settings);
      const { doc, docs: nextDocs, vectorStore: nextStore } =
        await ingestDocument(picked, docs, vectorStore, config);
      setDocs(nextDocs);
      setVectorStore(nextStore);
      await store.saveDocs(nextDocs);
      await store.saveVectors(nextStore);
      return `Added "${doc.name}" — ${doc.chunks} chunk(s) indexed.`;
    } catch (e) {
      const message = e instanceof Error ? e.message : 'Could not read that file.';
      setError(message);
      return message;
    } finally {
      setBusy(false);
    }
  }, [docs, settings, vectorStore]);

  const loadSampleDocument = useCallback(async (): Promise<string> => {
    if (docs.some((d) => d.name === SAMPLE_DOC_NAME)) {
      return 'The sample HR policy is already loaded.';
    }
    setBusy(true);
    setError(null);
    try {
      const config = resolveQwenConfig(settings);
      const { doc, docs: nextDocs, vectorStore: nextStore } =
        await ingestDocument(
          {
            name: SAMPLE_DOC_NAME,
            mimeType: 'text/plain',
            size: SAMPLE_HR_POLICY.length,
            text: SAMPLE_HR_POLICY,
          },
          docs,
          vectorStore,
          config,
        );
      setDocs(nextDocs);
      setVectorStore(nextStore);
      await store.saveDocs(nextDocs);
      await store.saveVectors(nextStore);
      return `Added "${doc.name}" — ${doc.chunks} chunk(s) indexed. Try asking: "What is our annual leave policy?"`;
    } catch (e) {
      const message = e instanceof Error ? e.message : 'Could not load the sample.';
      setError(message);
      return message;
    } finally {
      setBusy(false);
    }
  }, [docs, settings, vectorStore]);

  const deleteDocument = useCallback(
    async (docId: string) => {
      const config = resolveQwenConfig(settings);
      const { docs: nextDocs, vectorStore: nextStore } = await removeDocument(
        docId,
        docs,
        vectorStore,
        config,
      );
      setDocs(nextDocs);
      setVectorStore(nextStore);
      await store.saveDocs(nextDocs);
      await store.saveVectors(nextStore);
    },
    [docs, settings, vectorStore],
  );

  const toggleTask = useCallback(
    async (taskId: string) => {
      const next = tasks.map((t) =>
        t.id === taskId ? { ...t, done: !t.done } : t,
      );
      setTasks(next);
      await store.saveTasks(next);
    },
    [tasks],
  );

  const saveSettings = useCallback(async (next: Settings) => {
    setSettings(next);
    await store.saveSettings(next);
  }, []);

  const testQwen = useCallback(async (): Promise<string> => {
    const config = resolveQwenConfig(settings);
    if (!config) return 'No Qwen API key is set.';
    try {
      const reply = await qwenTestConnection(config);
      return `Qwen is reachable (model ${config.chatModel}, reply: ${reply}).`;
    } catch (e) {
      return e instanceof Error ? `Qwen check failed: ${e.message}` : 'Qwen check failed.';
    }
  }, [settings]);

  const clearAll = useCallback(async () => {
    await store.clearAll();
    setDocs([]);
    setVectorStore(null);
    setTasks([]);
    setChat([]);
    setError(null);
  }, []);

  const value: AppContextValue = {
    settings,
    docs,
    vectorStore,
    tasks,
    chat,
    busy,
    error,
    llmMode,
    mcpMode,
    ask,
    uploadDocument,
    loadSampleDocument,
    deleteDocument,
    toggleTask,
    saveSettings,
    testQwen,
    clearAll,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export type { AppContextValue };
