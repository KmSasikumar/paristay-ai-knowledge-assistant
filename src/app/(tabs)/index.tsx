// Ask tab: chat with the AI Knowledge Assistant.
// The agent decides whether to search documents, call an MCP tool, or
// answer directly, and shows what it did under each answer.

import React, { useRef, useState } from 'react';
import {
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useApp } from '../../lib/store';
import { COLORS, styles } from '../../lib/styles';

const SUGGESTIONS = [
  'What is our annual leave policy?',
  'Create a task to review the annual leave policy tomorrow',
  'What is the current date and time?',
];

export default function AskScreen() {
  const { chat, busy, error, llmMode, docs, ask } = useApp();
  const [input, setInput] = useState('');
  const scrollRef = useRef<React.ElementRef<typeof ScrollView> | null>(null);

  const send = (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || busy) return;
    setInput('');
    void ask(trimmed);
  };

  return (
    <View style={{ flex: 1, backgroundColor: COLORS.background }}>
      <ScrollView
        ref={scrollRef}
        style={styles.screen}
        contentContainerStyle={{ paddingBottom: 12 }}
        onContentSizeChange={() => scrollRef.current?.scrollToEnd({ animated: true })}
      >
        <View
          style={[
            styles.badge,
            {
              backgroundColor: llmMode === 'qwen' ? '#dcfce7' : '#fef3c7',
            },
          ]}
        >
          <Text
            style={[
              styles.badgeText,
              { color: llmMode === 'qwen' ? COLORS.success : COLORS.warning },
            ]}
          >
            {llmMode === 'qwen'
              ? 'Qwen LLM connected'
              : 'Keyless demo mode — add a Qwen key in Settings for the full LLM'}
          </Text>
        </View>

        {docs.length === 0 && (
          <View style={styles.card}>
            <Text style={styles.bodyText}>
              No documents yet. Load the sample HR policy on the Documents tab,
              or upload a PDF or TXT file — then ask questions about it.
            </Text>
          </View>
        )}

        {chat.length === 0 && (
          <View style={styles.card}>
            <Text style={styles.bodyText}>
              Ask about your documents, create a task, or check the date and
              time. Try one of these:
            </Text>
          </View>
        )}

        {chat.map((m) => (
          <View
            key={m.id}
            style={[
              styles.card,
              {
                backgroundColor: m.role === 'user' ? '#dbeafe' : COLORS.card,
                alignSelf: m.role === 'user' ? 'flex-end' : 'stretch',
                maxWidth: '92%',
              },
            ]}
          >
            <Text style={styles.bodyText}>{m.text}</Text>
            {m.sources && m.sources.length > 0 && (
              <Text style={[styles.mutedText, { marginTop: 8 }]}>
                Sources: {m.sources.join('; ')}
              </Text>
            )}
            {m.trace && m.trace.length > 0 && (
              <Text style={[styles.mutedText, { marginTop: 6 }]}>
                Agent did: {m.trace.join(' | ')}
              </Text>
            )}
          </View>
        ))}

        {busy && (
          <Text style={[styles.mutedText, { marginBottom: 8 }]}>
            Thinking…
          </Text>
        )}
        {error && (
          <Text style={{ color: COLORS.danger, marginBottom: 8 }}>{error}</Text>
        )}
      </ScrollView>

      <View style={{ padding: 12, backgroundColor: COLORS.card, borderTopWidth: 1, borderTopColor: COLORS.border }}>
        <View style={styles.chipRow}>
          {SUGGESTIONS.map((s) => (
            <Pressable key={s} style={styles.chip} onPress={() => send(s)}>
              <Text style={styles.chipText}>{s}</Text>
            </Pressable>
          ))}
        </View>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <TextInput
            style={[styles.input, { flex: 1, marginBottom: 0 }]}
            value={input}
            onChangeText={setInput}
            placeholder="Ask a question or give an instruction…"
            placeholderTextColor={COLORS.muted}
            multiline
            editable={!busy}
            onSubmitEditing={() => send(input)}
          />
          <Pressable
            style={[styles.button, { marginBottom: 0, paddingHorizontal: 20 }]}
            onPress={() => send(input)}
            disabled={busy}
          >
            <Text style={styles.buttonText}>Send</Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}
