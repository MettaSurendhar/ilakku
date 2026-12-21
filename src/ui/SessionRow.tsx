import { router } from 'expo-router';
import React from 'react';
import type { SessionListItem } from '../data/repo';
import { Body, ListRow, Pill } from './kit';

export function SessionRow({ s }: { s: SessionListItem }) {
  const when = new Date(s.started_at).toLocaleDateString(undefined, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
  return (
    <ListRow
      title={s.title}
      detail={when}
      onPress={() => router.push(s.finished_at ? `/session/${s.id}/result` : `/session/${s.id}`)}
      right={
        !s.finished_at ? (
          <Pill text="In progress" tone="warn" />
        ) : s.max_score ? (
          <Body style={{ fontWeight: '700' }}>{Math.round(((s.score ?? 0) / s.max_score) * 100)}%</Body>
        ) : (
          <Body muted>Not scored</Body>
        )
      }
    />
  );
}
