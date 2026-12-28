import { router } from 'expo-router';
import React, { useDeferredValue, useMemo, useState } from 'react';
import { FlatList, Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { appearancesOf } from '../../domain/paperBuilder';
import { mistakeIds } from '../../domain/progress';
import type { Difficulty, Question } from '../../domain/types';
import { useStartTest } from '../../state/useStartTest';
import { useWorkspace } from '../../state/workspace';
import { Body, Button, Chip, EmptyState, Icon, IconButton, ListRow, makeStyles, space, subjectTint, Text, TextInput, useColors } from '../../ui/kit';
import { HAS_SERVER } from '../../features';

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
  const [filtering, setFiltering] = useState(false);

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
    { id: 'saved', label: lists.saved.length ? `Saved ${lists.saved.length}` : 'Saved' },
    { id: 'mistakes', label: lists.mistakes.length ? `Mistakes ${lists.mistakes.length}` : 'Mistakes' },
    // Only when some questions lack a confirmed answer; otherwise it is an empty list.
    ...(lists.no_answer.length ? [{ id: 'no_answer' as const, label: `To check ${lists.no_answer.length}` }] : []),
  ];
  const filters = (chosen ? 1 : 0) + (level ? 1 : 0) + (order !== 'paper' ? 1 : 0);
  const empty = {
    all: ['No questions yet', HAS_SERVER ? 'Import a question paper, or make a quiz from a book in your library.' : 'Add a ready set from Practise, and its questions show up here.'],
    saved: ['Nothing saved yet', 'Tap the bookmark on any question to keep it here.'],
    mistakes: ['No mistakes to revisit', 'Questions you get wrong in tests wait here until you get them right.'],
    no_answer: ['Everything has an answer', 'Imported questions without a confirmed answer show up here.'],
  }[show];

  return (
    <View style={{ flex: 1 }}>
      <View style={styles.top}>
        <View style={styles.searchRow}>
        <View style={styles.search}>
          <Icon name="search" size={20} />
          <TextInput value={query} onChangeText={setQuery} placeholder="Search questions" placeholderTextColor={colors.muted} accessibilityLabel="Search questions" autoCorrect={false} style={styles.input} />
          {query ? <IconButton name="close-circle" label="Clear search" size={20} color={colors.muted} onPress={() => setQuery('')} /> : null}
        </View>
        <Pressable
          onPress={() => setFiltering(true)}
          accessibilityRole="button"
          accessibilityLabel={filters ? `Filter and sort, ${filters} on` : 'Filter and sort'}
          style={({ pressed }) => [styles.filter, filters > 0 && { borderColor: colors.primary, backgroundColor: colors.primarySoft }, pressed && { opacity: 0.6 }]}
        >
          <Icon name="options-outline" size={22} color={filters ? colors.primary : colors.text} />
          {filters > 0 && (
            <View style={styles.badge}>
              <Text style={styles.badgeText}>{filters}</Text>
            </View>
          )}
        </Pressable>
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.strip} contentContainerStyle={styles.chips}>
          {chips.map((c) => (
            <Chip key={c.id} label={c.label} selected={show === c.id} onPress={() => setShow(c.id)} />
          ))}
        </ScrollView>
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
      <FilterSheet
        open={filtering}
        onClose={() => setFiltering(false)}
        subjects={subjects}
        subject={chosen}
        onSubject={setSubject}
        level={level}
        onLevel={setLevel}
        order={order}
        onOrder={setOrder}
        count={shown.length}
      />
    </View>
  );
}

/** Subject, difficulty and order in one sheet, instead of rows of chips that run off the screen. */
function FilterSheet(p: {
  open: boolean;
  onClose: () => void;
  subjects: string[];
  subject: string | null;
  onSubject: (s: string | null) => void;
  level: Difficulty | null;
  onLevel: (l: Difficulty | null) => void;
  order: Order;
  onOrder: (o: Order) => void;
  count: number;
}) {
  const styles = useStyles();
  const colors = useColors();
  const { bottom } = useSafeAreaInsets();
  return (
    <Modal visible={p.open} transparent animationType="slide" onRequestClose={p.onClose}>
      <Pressable style={styles.backdrop} onPress={p.onClose} accessibilityLabel="Close filters" />
      <View style={[styles.sheet, { paddingBottom: Math.max(bottom, space(4)) }]}>
        <View style={styles.handle} />
        <View style={styles.sheetHead}>
          <Text style={styles.sheetTitle} accessibilityRole="header">
            Filter questions
          </Text>
          <Button
            title="Clear all"
            kind="ghost"
            onPress={() => {
              p.onSubject(null);
              p.onLevel(null);
              p.onOrder('paper');
            }}
          />
        </View>
        <ScrollView style={{ flexGrow: 0 }} contentContainerStyle={{ gap: space(4) }}>
          {p.subjects.length > 1 && (
            <View style={{ gap: space(2) }}>
              <Text style={styles.sheetLabel}>Subject</Text>
              <View style={styles.wrap}>
                <Chip label="Any" selected={!p.subject} onPress={() => p.onSubject(null)} />
                {p.subjects.map((s) => (
                  <Chip key={s} label={s} selected={p.subject === s} onPress={() => p.onSubject(p.subject === s ? null : s)} />
                ))}
              </View>
            </View>
          )}
          <View style={{ gap: space(2) }}>
            <Text style={styles.sheetLabel}>Difficulty</Text>
            <View style={styles.segments} accessibilityRole="radiogroup">
              {([null, 'easy', 'medium', 'hard'] as const).map((l) => {
                const on = p.level === l;
                return (
                  <Pressable key={l ?? 'any'} onPress={() => p.onLevel(l)} accessibilityRole="radio" accessibilityState={{ checked: on }} style={[styles.segment, on && { backgroundColor: colors.card }]}>
                    <Text style={[styles.segmentText, on && { fontWeight: '700', color: colors.primary }]}>{l ? l[0].toUpperCase() + l.slice(1) : 'Any'}</Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
          <View style={{ gap: space(2) }}>
            <Text style={styles.sheetLabel}>Sort</Text>
            <View style={styles.wrap}>
              {ORDERS.map((o) => (
                <Chip key={o.id} label={o.label} selected={p.order === o.id} onPress={() => p.onOrder(o.id)} />
              ))}
            </View>
          </View>
        </ScrollView>
        <Button title={`Show ${p.count} ${p.count === 1 ? 'question' : 'questions'}`} onPress={p.onClose} />
      </View>
    </Modal>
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
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: subjectTint(colors, q.subject).bar }} />
          <Text style={styles.detail} numberOfLines={1}>
            {from?.q_no ? `Q${from.q_no} · ` : q.source.kind === 'generated' ? 'From your book · ' : ''}
            {q.subject}
          </Text>
        </View>
      }
      right={q.saved_at ? <Icon name="bookmark" size={18} color={colors.primary} label="Saved" /> : undefined}
      onPress={() => router.push({ pathname: '/question/[id]', params: { id: q.id } })}
    />
  );
});

const useStyles = makeStyles((colors) => ({
  top: { gap: space(2), paddingTop: space(3) },
  searchRow: { flexDirection: 'row', gap: space(2), marginHorizontal: space(4) },
  filter: { width: 48, height: 48, borderRadius: 14, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center' },
  badge: { position: 'absolute', top: -6, right: -6, minWidth: 20, height: 20, borderRadius: 10, paddingHorizontal: 4, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  badgeText: { color: colors.onPrimary, fontSize: 12, fontWeight: '700' },
  backdrop: { flex: 1, backgroundColor: colors.scrim },
  sheet: { backgroundColor: colors.bg, borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingHorizontal: space(5), paddingTop: space(2), gap: space(4), maxHeight: '85%' },
  handle: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: colors.border },
  sheetHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  sheetTitle: { fontSize: 20, fontWeight: '700', color: colors.text },
  sheetLabel: { fontSize: 12, fontWeight: '700', color: colors.muted, textTransform: 'uppercase', letterSpacing: 0.5 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: space(2) },
  segments: { flexDirection: 'row', backgroundColor: colors.subtle, borderRadius: 12, padding: 4, gap: 4 },
  segment: { flex: 1, minHeight: 40, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  segmentText: { fontSize: 14, color: colors.text },
  search: { flexDirection: 'row', alignItems: 'center', gap: space(2), backgroundColor: colors.card, borderRadius: 14, borderWidth: 1, borderColor: colors.border, paddingLeft: space(3), minHeight: 48, flex: 1 },
  input: { flex: 1, fontSize: 16, color: colors.text, paddingVertical: space(2) },
  strip: { flexGrow: 0 },
  chips: { gap: space(2), paddingHorizontal: space(4), paddingVertical: 2 },
  row: { backgroundColor: colors.card, borderColor: colors.border, borderTopWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  first: { borderTopLeftRadius: 14, borderTopRightRadius: 14 },
  lastRow: { borderBottomLeftRadius: 14, borderBottomRightRadius: 14 },
  detail: { color: colors.muted, fontSize: 13 },
}));
