import { router } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { type LibraryDoc, type PageHit, searchPages } from '../../../../data/library';
import { highlight, searchTerms, snippet } from '../../../../domain/search';
import { useImports } from '../../../../state/imports';
import { useWorkspace } from '../../../../state/workspace';
import { Body, Button, Card, EmptyState, Icon, IconButton, ListRow, makeStyles, Notice, ProgressBar, RowGroup, Screen, SectionTitle, space, type IconName, useColors } from '../../../../ui/kit';
import { openPage } from '../../../../ui/QuestionCard';

export const DOC_ICON: Record<LibraryDoc['kind'], IconName> = { paper: 'document-text-outline', key: 'key-outline', book: 'book-outline' };
const GROUPS: { kind: LibraryDoc['kind']; title: string }[] = [
  { kind: 'book', title: 'Books and notes' },
  { kind: 'paper', title: 'Question papers' },
  { kind: 'key', title: 'Answer keys' },
];

export default function Library() {
  const styles = useStyles();
  const colors = useColors();
  const { ws, docs } = useWorkspace();
  const { offline } = useImports();
  const db = useSQLiteContext();
  const [query, setQuery] = useState('');
  const [hits, setHits] = useState<PageHit[] | null>(null);
  const terms = searchTerms(query);
  const add = () => router.push(`/workspace/${ws.id}/import`);
  const active = docs.some((d) => d.status === 'importing' || d.status === 'paused');

  useEffect(() => {
    if (query.trim().length < 2) return setHits(null);
    let stale = false;
    const t = setTimeout(async () => {
      const found = await searchPages(db, ws.id, query, { all: true }).catch(() => []);
      if (!stale) setHits(found);
    }, 250);
    return () => {
      stale = true;
      clearTimeout(t);
    };
  }, [query, db, ws.id, docs]);

  if (!docs.length) {
    return (
      <Screen>
        <Card>
          <EmptyState icon="library-outline" title="Your study shelf" text="Add previous-year papers, answer keys, textbooks and guides. The text is kept on this phone, page by page, so you can read and search it anywhere.">
            <Button title="Add a file" icon="add" onPress={add} />
          </EmptyState>
        </Card>
      </Screen>
    );
  }

  return (
    <Screen>
      <View style={styles.search}>
        <Icon name="search" size={20} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Search inside your files"
          placeholderTextColor={colors.muted}
          accessibilityLabel="Search inside your files"
          returnKeyType="search"
          autoCorrect={false}
          style={styles.input}
        />
        {query ? <IconButton name="close-circle" label="Clear search" size={20} color={colors.muted} onPress={() => setQuery('')} /> : null}
      </View>

      {hits ? (
        <>
          <Body muted>{hits.length ? `${hits.length === 30 ? 'First 30' : hits.length} matching ${hits.length === 1 ? 'page' : 'pages'}` : 'No page has all of these words. Try fewer words.'}</Body>
          {hits.length > 0 && (
            <RowGroup>
              {hits.map((h) => (
                <ListRow
                  key={`${h.document_id}:${h.page}`}
                  icon={DOC_ICON[h.kind]}
                  title={`${h.title}, ${h.unit} ${h.page}`}
                  onPress={() => openPage(h.document_id, h.page, query)}
                  detail={
                    <Text style={styles.snippet} numberOfLines={3}>
                      {highlight(snippet(h.text, terms), terms).map((s, i) => (
                        <Text key={i} style={s.hit && styles.hit}>
                          {s.text}
                        </Text>
                      ))}
                    </Text>
                  }
                />
              ))}
            </RowGroup>
          )}
        </>
      ) : (
        <>
          {offline && active && <Notice tone="warn">The import server can’t be reached. Imports continue when your computer is running it on the same Wi-Fi.</Notice>}
          <Button title="Add a file" icon="add" onPress={add} />
          {GROUPS.map(({ kind, title }) => {
            const list = docs.filter((d) => d.kind === kind);
            if (!list.length) return null;
            return (
              <React.Fragment key={kind}>
                <SectionTitle title={title} />
                <RowGroup>
                  {list.map((d) => (
                    <DocRow key={d.id} d={d} />
                  ))}
                </RowGroup>
              </React.Fragment>
            );
          })}
        </>
      )}
    </Screen>
  );
}

export function docSummary(d: LibraryDoc): string {
  const pages = d.pages_total ? `${d.pages_total} ${d.unit}${d.pages_total === 1 ? '' : 's'}` : '';
  const extra =
    d.kind === 'paper' ? `${d.questions} questions` : d.kind === 'key' ? `${d.keys.reduce((n, k) => n + Object.keys(k.answers).length, 0)} answers` : d.last_page ? `last read: ${d.unit} ${d.last_page}` : '';
  return [d.year, pages, extra].filter(Boolean).join(' · ');
}

function DocRow({ d }: { d: LibraryDoc }) {
  const styles = useStyles();
  const colors = useColors();
  const waiting = d.status === 'importing' || d.status === 'paused';
  return (
    <ListRow
      icon={DOC_ICON[d.kind]}
      title={d.title}
      onPress={() => router.push(`/document/${d.id}`)}
      detail={
        waiting ? (
          <View style={{ gap: 6 }}>
            <Text style={styles.snippet}>{d.status === 'paused' ? 'Waiting for today’s free limit to reset' : `${d.message ?? 'Reading'}, ${Math.round(d.progress * 100)}%`}</Text>
            <ProgressBar value={d.progress} tone={d.status === 'paused' ? 'warn' : 'primary'} label={`${d.title} import`} />
          </View>
        ) : d.status === 'failed' ? (
          <Text style={[styles.snippet, { color: colors.danger }]}>{d.message ?? 'The import did not finish'}</Text>
        ) : (
          docSummary(d)
        )
      }
    />
  );
}

const useStyles = makeStyles((colors) => ({
  search: { flexDirection: 'row', alignItems: 'center', gap: space(2), backgroundColor: colors.card, borderRadius: 14, borderWidth: 1, borderColor: colors.border, paddingLeft: space(3), minHeight: 48 },
  input: { flex: 1, fontSize: 16, color: colors.text, paddingVertical: space(2) },
  snippet: { color: colors.muted, fontSize: 13, lineHeight: 19 },
  hit: { backgroundColor: colors.highlight, color: colors.text, fontWeight: '600' },
}));
