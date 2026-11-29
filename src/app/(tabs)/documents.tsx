// Documents tab: upload PDF/TXT files, load the sample HR policy, and
// manage the indexed documents that RAG searches.

import React, { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { useApp } from '../../lib/store';
import { COLORS, styles } from '../../lib/styles';

export default function DocumentsScreen() {
  const { docs, busy, error, uploadDocument, loadSampleDocument, deleteDocument } =
    useApp();
  const [status, setStatus] = useState('');

  const onUpload = async () => {
    setStatus('');
    setStatus(await uploadDocument());
  };

  const onSample = async () => {
    setStatus('');
    setStatus(await loadSampleDocument());
  };

  return (
    <ScrollView style={styles.screen}>
      <Text style={styles.subtitle}>
        Upload PDF or TXT documents. The app extracts the text, splits it
        into chunks, and stores embeddings in the on-device vector store so
        you can ask questions about them.
      </Text>

      <Pressable style={styles.button} onPress={onUpload} disabled={busy}>
        <Text style={styles.buttonText}>
          {busy ? 'Working…' : 'Upload a PDF or TXT file'}
        </Text>
      </Pressable>
      <Pressable
        style={[styles.button, styles.buttonSecondary]}
        onPress={onSample}
        disabled={busy}
      >
        <Text style={[styles.buttonText, styles.buttonTextSecondary]}>
          Load sample HR policy
        </Text>
      </Pressable>

      {status ? <Text style={styles.mutedText}>{status}</Text> : null}
      {error ? (
        <Text style={{ color: COLORS.danger, marginTop: 8 }}>{error}</Text>
      ) : null}

      <Text style={[styles.title, { fontSize: 17, marginTop: 16 }]}>
        Indexed documents ({docs.length})
      </Text>
      {docs.length === 0 && (
        <Text style={styles.mutedText}>
          Nothing indexed yet. Upload a file or load the sample policy.
        </Text>
      )}
      {docs.map((d) => (
        <View key={d.id} style={styles.card}>
          <Text style={styles.bodyText}>{d.name}</Text>
          <Text style={styles.mutedText}>
            {d.chunks} chunk(s) · {(d.size / 1024).toFixed(1)} KB ·{' '}
            {new Date(d.addedAt).toLocaleDateString('en-IN')}
          </Text>
          <Pressable
            onPress={() => void deleteDocument(d.id)}
            style={{ marginTop: 8 }}
          >
            <Text style={{ color: COLORS.danger, fontWeight: '600' }}>
              Remove
            </Text>
          </Pressable>
        </View>
      ))}
    </ScrollView>
  );
}
