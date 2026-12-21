import { router } from 'expo-router';
import React, { useDeferredValue, useMemo, useState } from 'react';
import { FlatList, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { appearancesOf } from '../../domain/paperBuilder';
import { mistakeIds } from '../../domain/progress';
import type { Difficulty, Question } from '../../domain/types';
import { useStartTest } from '../../state/useStartTest';
import { useWorkspace } from '../../state/workspace';
import { Body, Button, Chip, EmptyState, Icon, IconButton, ListRow, makeStyles, space, useColors } from '../../ui/kit';
import { SortButton } from '../SortButton';

type Show = 'all' | 'saved' | 'mistakes' | 'no_answer';
type Order = 'paper' | 'newest' | 'hard' | 'easy' | 'subject';
const ORDERS: { id: Order; label: string }[] = [
  { id: 'paper', label: 'Paper order' },
  { id: 'newest', label: 'Newest first' },
  { id: 'hard', label: 'Hardest first' },
  { id: 'easy', label: 'Easiest first' },
  { id: 'subject', label: 'Subject A–Z' },
];
const RANK = { easy: 0, medium: 1, hard: 2 };

export default function Questions() {
  const styles = useStyles();
  const colors = useColors();
  const { ws, questions, attempts } = useWorkspace();
  const { start, starting } = useStartTest(ws.id);
  const [show, setShow] = useState<Show>('all');
  const [order, setOrder] = useState<Order>('paper');
  const [level, setLevel] = useState<Difficulty | null>(null);
  const [subject, setSubject] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const search = useDeferredValue(query.trim().toLowerCase());

  const mistakes = useMemo(() => new Set(mistakeIds(attempts)), [attempts]);
  const lists = useMemo(
    () => ({
      all: questions,
      saved: questions.filter((q) => q.saved_at),
      mistakes: questions.filter((q) => mistakes.has(q.id)),
      no_answer: questions.filter((q) => q.trust === 'unverified'),
    }),
    [questions, mistakes],
  );
  const subjects = useMemo(() => [...new Set(lists[show].map((q) => q.subject))].sort(), [lists, show]);
  const chosen = subject && subjects.includes(subject) ? subject : null;
  const shown = useMemo(() => {
    const list = lists[show].filter(
      (q) => (!chosen || q.subject === chosen) && (!level || q.difficulty === level) && (!search || `${q.stem} ${(q.options ?? []).join(' ')}`.toLowerCase().includes(search)),
    );
    // The bank is stored in the order questions were added, which keeps each paper in its own order.
    if (order === 'newest') return list.reverse();
    if (order === 'hard' || order === 'easy') return list.sort((a, b) => (RANK[b.difficulty] - RANK[a.difficulty]) * (order === 'hard' ? 1 : -1));
    if (order === 'subject') return list.sort((a, b) => a.subject.localeCompare(b.subject));
    return list;
  }, [lists, show, chosen, level, search, order]);
  const chips: { id: Show; label: string }[] = [
    { id: 'all', label: `All ${lists.all.length}` },
    { id: 'saved', label: `Saved ${lists.saved.length}` },
    { id: 'mistakes', label: `Mistakes ${lists.mistakes.length}` },
    { id: 'no_answer', label: `To check ${lists.no_answer.length}` },
  ];
  const empty = {
    all: ['No questions yet', 'Import a question paper, or make a quiz from a book in your library.'],
    saved: ['Nothing saved yet', 'Tap the bookmark on any question to keep it here.'],
    mistakes: ['No mistakes to revisit', 'Questions you get wrong in tests wait here until you get them right.'],
    no_answer: ['Everything has an answer', 'Imported questions without a confirmed answer show up here.'],
  }[show];

  return (
    <View style={{ flex: 1 }}>
      <View style={styles.top}>
        <View style={styles.search}>
          <Icon name="search" size={20} />
          <TextInput value={query} onChangeText={setQuery} placeholder="Search questions" placeholderTextColor={colors.muted} accessibilityLabel="Search questions" autoCorrect={false} style={styles.input} />
          {query ? <IconButton name="close-circle" label="Clear search" size={20} color={colors.muted} onPress={() => setQuery('')} /> : null}
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.strip} contentContainerStyle={styles.chips}>
          {chips.map((c) => (
            <Chip key={c.id} label={c.label} selected={show === c.id} onPress={() => setShow(c.id)} />
          ))}
        </ScrollView>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.strip} contentContainerStyle={styles.chips}>
          <SortButton options={ORDERS} value={order} onChange={setOrder} />
          {(['easy', 'medium', 'hard'] as const).map((l) => (
            <Chip key={l} label={l[0].toUpperCase() + l.slice(1)} selected={level === l} onPress={() => setLevel(level === l ? null : l)} />
          ))}
        </ScrollView>
        {subjects.length > 1 && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.strip} contentContainerStyle={styles.chips}>
            <Chip label="Any subject" selected={!chosen} onPress={() => setSubject(null)} />
            {subjects.map((s) => (
              <Chip key={s} label={s} selected={chosen === s} onPress={() => setSubject(s)} />
            ))}
          </ScrollView>
        )}
      </View>
      <FlatList
        data={shown}
        keyExtractor={(q) => q.id}
        renderItem={({ item, index }) => (
          <View style={[styles.row, index === 0 && styles.first, index === shown.length - 1 && styles.lastRow]}>
            <QuestionRow q={item} />
          </View>
        )}
        contentContainerStyle={{ padding: space(4), paddingTop: space(2) }}
        keyboardShouldPersistTaps="handled"
        ListEmptyComponent={search ? <EmptyState icon="search" title="No match" text="Try a different word, or clear the filters." /> : <EmptyState icon="file-tray-outline" title={empty[0]} text={empty[1]} />}
        ListHeaderComponent={
          shown.length && (show !== 'all' || chosen || search) && show !== 'no_answer' ? (
            <Button
              title={`Practise ${shown.length > 20 ? '20 of these' : shown.length === 1 ? 'this question' : `these ${shown.length}`}`}
              icon="play"
              loading={starting}
              onPress={() => start(shown.map((q) => q.id), show === 'saved' ? 'Saved questions' : show === 'mistakes' ? 'Past mistakes' : `${chosen ?? 'Chosen'} questions`, { count: 20 })}
              style={{ marginBottom: space(3) }}
            />
          ) : show === 'no_answer' && shown.length ? (
            <Body muted style={{ marginBottom: space(3) }}>
              These have no confirmed answer, so they never affect your score. Add the paper’s answer key, or open one to set its answer.
            </Body>
          ) : undefined
        }
      />
    </View>
  );
}

const QuestionRow = React.memo(function QuestionRow({ q }: { q: Question }) {
  const styles = useStyles();
  const colors = useColors();
  const from = appearancesOf(q)[0];
  return (
    <ListRow
      title={q.stem.replace(/\s+/g, ' ')}
      lines={2}
      detail={
        <Text style={styles.detail} numberOfLines={1}>
          {q.subject}
          {from ? ` · ${from.paper_label}${from.q_no ? `, Q${from.q_no}` : ''}` : q.source.kind === 'generated' ? ' · Made from your book' : ''}
        </Text>
      }
      right={q.saved_at ? <Icon name="bookmark" size={18} color={colors.primary} label="Saved" /> : undefined}
      onPress={() => router.push({ pathname: '/question/[id]', params: { id: q.id } })}
    />
  );
});

const useStyles = makeStyles((colors) => ({
  top: { gap: space(2), paddingTop: space(3) },
  search: { flexDirection: 'row', alignItems: 'center', gap: space(2), backgroundColor: colors.card, borderRadius: 14, borderWidth: 1, borderColor: colors.border, paddingLeft: space(3), minHeight: 48, marginHorizontal: space(4) },
  input: { flex: 1, fontSize: 16, color: colors.text, paddingVertical: space(2) },
  strip: { flexGrow: 0 },
  chips: { gap: space(2), paddingHorizontal: space(4), paddingVertical: 2 },
  row: { backgroundColor: colors.card, borderColor: colors.border, borderTopWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  first: { borderTopLeftRadius: 14, borderTopRightRadius: 14 },
  lastRow: { borderBottomLeftRadius: 14, borderBottomRightRadius: 14 },
  detail: { color: colors.muted, fontSize: 13 },
}));
