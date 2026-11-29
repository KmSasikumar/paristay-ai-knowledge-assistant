// Settings tab: Qwen API key, MCP server URL, and data controls.
// The key is stored on-device only (AsyncStorage) and never leaves the
// phone except in calls to Qwen's API.

import React, { useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { useApp } from '../../lib/store';
import { COLORS, styles } from '../../lib/styles';

export default function SettingsScreen() {
  const { settings, llmMode, mcpMode, saveSettings, testQwen, clearAll } =
    useApp();
  const [key, setKey] = useState(settings.qwenApiKey);
  const [mcpUrl, setMcpUrl] = useState(settings.mcpServerUrl);
  const [message, setMessage] = useState('');
  const [confirmClear, setConfirmClear] = useState(false);

  const onSave = async () => {
    await saveSettings({ qwenApiKey: key.trim(), mcpServerUrl: mcpUrl.trim() });
    setMessage('Settings saved.');
  };

  const onTest = async () => {
    setMessage('Testing Qwen connection…');
    setMessage(await testQwen());
  };

  const onClear = async () => {
    if (!confirmClear) {
      setConfirmClear(true);
      setMessage('Tap “Clear all data” again to confirm.');
      return;
    }
    await clearAll();
    setConfirmClear(false);
    setMessage('All documents, tasks and chat history were cleared.');
  };

  return (
    <ScrollView style={styles.screen}>
      <Text style={styles.title}>LLM — Qwen</Text>
      <Text style={styles.subtitle}>
        {llmMode === 'qwen'
          ? 'Qwen is configured. Chat, RAG answers and embeddings use your Qwen key (free quota).'
          : 'No key set — the app runs in keyless demo mode (Pollinations for chat, local TF-IDF for search). Paste a Qwen API key below for the full experience.'}
      </Text>
      <TextInput
        style={styles.input}
        value={key}
        onChangeText={setKey}
        placeholder="Qwen API key (sk-…)"
        placeholderTextColor={COLORS.muted}
        secureTextEntry
        autoCapitalize="none"
        autoCorrect={false}
      />
      <Pressable style={styles.button} onPress={onSave}>
        <Text style={styles.buttonText}>Save settings</Text>
      </Pressable>
      <Pressable
        style={[styles.button, styles.buttonSecondary]}
        onPress={onTest}
      >
        <Text style={[styles.buttonText, styles.buttonTextSecondary]}>
          Test Qwen connection
        </Text>
      </Pressable>

      <Text style={[styles.title, { marginTop: 8 }]}>MCP server</Text>
      <Text style={styles.subtitle}>
        {mcpMode === 'local'
          ? 'On-device mode: the two MCP tools run inside the app.'
          : 'Server mode: the agent calls the standalone MCP server.'}{' '}
        To use the standalone server, run it from this repo (mcp-server) and
        enter its URL here, e.g. http://192.168.1.5:3001
      </Text>
      <TextInput
        style={styles.input}
        value={mcpUrl}
        onChangeText={setMcpUrl}
        placeholder="MCP server URL (empty = on-device)"
        placeholderTextColor={COLORS.muted}
        autoCapitalize="none"
        autoCorrect={false}
      />

      <Text style={[styles.title, { marginTop: 8 }]}>About</Text>
      <View style={styles.card}>
        <Text style={styles.bodyText}>AI Knowledge Assistant — v1.0.0</Text>
        <Text style={styles.mutedText}>
          Built by Komma Sasikumar Yadav (B.Tech CSE, 2026) for the PariStay
          technical interview assignment. LLM: Qwen (qwen3.8-flash) with a
          keyless Pollinations fallback. Embeddings: Qwen
          (qwen3.7-text-embedding) with a local TF-IDF fallback. Vector
          store: on-device, AsyncStorage-backed.
        </Text>
      </View>

      <Pressable
        style={[styles.button, { backgroundColor: COLORS.danger }]}
        onPress={onClear}
      >
        <Text style={styles.buttonText}>Clear all data</Text>
      </Pressable>
      {message ? (
        <Text style={styles.mutedText}>{message}</Text>
      ) : null}
    </ScrollView>
  );
}
