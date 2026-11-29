// Tasks tab: tasks created through the MCP create_task tool.

import React from 'react';
import { Pressable, ScrollView, Text } from 'react-native';
import { useApp } from '../../lib/store';
import { COLORS, styles } from '../../lib/styles';

export default function TasksScreen() {
  const { tasks, mcpMode, settings, toggleTask } = useApp();

  return (
    <ScrollView style={styles.screen}>
      <Text style={styles.subtitle}>
        {mcpMode === 'local'
          ? 'MCP: on-device mode — tasks are created by the built-in MCP tools and stored on this phone.'
          : `MCP: server mode — tasks are created on ${settings.mcpServerUrl}. This list shows tasks stored on this phone.`}
      </Text>
      <Text style={[styles.mutedText, { marginBottom: 12 }]}>
        Ask the assistant on the Ask tab, e.g. “Create a task to review the
        annual leave policy tomorrow”.
      </Text>

      {tasks.length === 0 && (
        <Text style={styles.mutedText}>
          No tasks yet. Create one from the Ask tab.
        </Text>
      )}
      {tasks.map((t) => (
        <Pressable
          key={t.id}
          style={styles.card}
          onPress={() => void toggleTask(t.id)}
        >
          <Text
            style={[
              styles.bodyText,
              t.done
                ? { textDecorationLine: 'line-through', color: COLORS.muted }
                : null,
            ]}
          >
            {t.done ? '✓ ' : '○ '}
            {t.title}
          </Text>
          {t.due ? (
            <Text style={styles.mutedText}>Due: {t.due}</Text>
          ) : null}
          {t.notes ? (
            <Text style={styles.mutedText}>{t.notes}</Text>
          ) : null}
          <Text style={styles.mutedText}>
            Created {new Date(t.createdAt).toLocaleString('en-IN')}
          </Text>
        </Pressable>
      ))}
    </ScrollView>
  );
}
