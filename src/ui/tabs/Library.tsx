import { router } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { type LibraryDoc, type PageHit, searchPages } from '../../data/library';
import { highlight, searchTerms, snippet } from '../../domain/search';
import { useImports } from '../../state/imports';
import { useWorkspace } from '../../state/workspace';
import { Body, Button, Card, Chip, EmptyState, Icon, IconButton, type IconName, ListRow, makeStyles, Notice, ProgressBar, Row, RowGroup, Screen, SectionTitle, space, Text, TextInput, useColors } from '../../ui/kit';
import { openPage } from '../../ui/QuestionCard';
import { SortButton } from '../SortButton';
import { HAS_SERVER } from '../../features';

export const DOC_ICON: Record<LibraryDoc['kind'], IconName> = { paper: 'document-text-outline', key: 'key-outline', book: 'book-outline' };
const GROUPS: { kind: LibraryDoc['kind']; title: string; short: string }[] = [
  { kind: 'book', title: 'Books and notes', short: 'Books' },
  { kind: 'paper', title: 'Question papers', short: 'Papers' },
  { kind: 'key', title: 'Answer keys', short: 'Keys' },
];

export default function Library() {
  const styles = useStyles();
  const colors = useColors();
  const { ws, docs } = useWorkspace();
  const { offline } = useImports();
  const db = useSQLiteContext();
  const [query, setQuery] = useState('');
  const [kind, setKind] = useState<LibraryDoc['kind'] | null>(null);
  const [order, setOrder] = useState<'recent' | 'name' | 'added'>('recent');
  const named = query.trim().length >= 2 ? docs.filter((d) => `${d.title} ${d.file_name}`.toLowerCase().includes(query.trim().toLowerCase())) : [];
  const sorted = [...docs].sort((a, b) =>
    order === 'name' ? a.title.localeCompare(b.title) : order === 'added' ? b.created_at - a.created_at : (b.opened_at ?? b.created_at) - (a.opened_at ?? a.created_at),
  );
  const [found, setHits] = useState<PageHit[] | null>(null);
  const searching = query.trim().length >= 2;
  const hits = searching ? found : null;
  const terms = searchTerms(query);
  const add = () => router.push(`/workspace/${ws.id}/import`);
  const active = docs.some((d) => d.status === 'importing' || d.status === 'paused');

  useEffect(() => {
    if (!searching) return;
    let stale = false;
    const t = setTimeout(async () => {
      const found = await searchPages(db, ws.id, query, { all: true }).catch(() => []);
      if (!stale) setHits(found);
    }, 250);
    return () => {
      stale = true;
      clearTimeout(t);
    };
  }, [searching, query, db, ws.id, docs]);

  if (!docs.length) {
    return (
      <Screen>
        <Card>
          <EmptyState icon="library-outline" title="Your study shelf" text="Papers, keys, books and guides. Read and search them offline.">
            {HAS_SERVER && <Button title="Add a file" icon="add" onPress={add} />}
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
          {named.length > 0 && (
            <RowGroup>
              {named.map((d) => (
                <DocRow key={d.id} d={d} />
              ))}
            </RowGroup>
          )}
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
          {offline && active && <Notice tone="warn">Server offline. Imports resume when it’s back.</Notice>}
          {HAS_SERVER && <Button title="Add a file" icon="add" onPress={add} />}
          <Row>
            <SortButton
              options={[
                { id: 'recent', label: 'Recently read' },
                { id: 'added', label: 'Recently added' },
                { id: 'name', label: 'Name A–Z' },
              ]}
              value={order}
              onChange={setOrder}
            />
            {GROUPS.filter((g) => docs.some((d) => d.kind === g.kind)).map((g) => (
              <Chip key={g.kind} label={g.short} selected={kind === g.kind} onPress={() => setKind(kind === g.kind ? null : g.kind)} />
            ))}
          </Row>
          {GROUPS.filter((g) => !kind || g.kind === kind).map(({ kind, title }) => {
            const list = sorted.filter((d) => d.kind === kind);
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
            <Text style={styles.snippet}>{d.status === 'paused' ? 'Paused: daily limit' : `${d.message ?? 'Reading'}, ${Math.round(d.progress * 100)}%`}</Text>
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
