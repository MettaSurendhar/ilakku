import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { negativeMarks } from '../../../domain/profile';
import { summarise } from '../../../domain/scoring';
import type { Question, Response } from '../../../domain/types';
import { finishSession, getQuestionsByIds, getSession, saveResponses, type SessionRecord } from '../../../data/repo';
import { Body, Button, colors, formatDuration, formatMarks, Loading, Pill, Row, space, TrustBadge } from '../../../ui/kit';

const LETTERS = 'ABCDEFGH';

function isAnswered(r?: Response): boolean {
  return !!r && (!!r.not_known || (r.selected?.length ?? 0) > 0 || !!r.text?.trim());
}

export default function TestRunner() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const db = useSQLiteContext();
  const [session, setSession] = useState<SessionRecord | null>(null);
  const [questions, setQuestions] = useState<Map<string, Question>>(new Map());
  const [index, setIndex] = useState(0);
  const [responses, setResponses] = useState<Record<string, Response>>({});
  const [now, setNow] = useState(Date.now());
  const [paletteOpen, setPaletteOpen] = useState(false);
  const enteredAt = useRef(Date.now());
  const submitting = useRef(false);

  useEffect(() => {
    (async () => {
      const s = await getSession(db, id);
      if (!s) return;
      if (s.finished_at) {
        router.replace(`/session/${id}/result`);
        return;
      }
      setQuestions(await getQuestionsByIds(db, s.paper.items.map((i) => i.question_id)));
      setResponses(s.responses);
      setSession(s);
    })();
  }, [db, id]);

  // Persist answers so a test can be resumed after the app closes.
  useEffect(() => {
    if (!session) return;
    const t = setTimeout(() => saveResponses(db, id, responses), 400);
    return () => clearTimeout(t);
  }, [responses, session, db, id]);

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  const remaining = session ? session.paper.duration_sec - (now - session.started_at) / 1000 : 1;

  /** Adds time spent on the current question before moving away. */
  const withTime = useCallback(
    (prev: Record<string, Response>): Record<string, Response> => {
      if (!session) return prev;
      const qid = session.paper.items[index]?.question_id;
      if (!qid) return prev;
      const spent = Date.now() - enteredAt.current;
      enteredAt.current = Date.now();
      const r = prev[qid] ?? {};
      return { ...prev, [qid]: { ...r, time_ms: (r.time_ms ?? 0) + spent } };
    },
    [session, index],
  );

  const goTo = (i: number) => {
    setResponses(withTime);
    setIndex(i);
    setPaletteOpen(false);
  };

  const submit = useCallback(async () => {
    if (!session || submitting.current) return;
    submitting.current = true;
    const final = withTime(responses);
    const summary = summarise(session.paper, questions, final, session.profile);
    await finishSession(db, session, final, summary);
    router.replace(`/session/${id}/result`);
  }, [session, responses, questions, db, id, withTime]);

  useEffect(() => {
    if (session && remaining <= 0) submit();
  }, [remaining, session, submit]);

  if (!session) return <Loading />;

  const items = session.paper.items;
  const item = items[index];
  const q = questions.get(item.question_id);
  const rule = session.profile.sections.find((s) => s.id === item.section_id);
  const r = responses[item.question_id] ?? {};
  const answeredCount = items.filter((it) => isAnswered(responses[it.question_id])).length;
  const isMcq = q?.type === 'mcq_single' || q?.type === 'mcq_multi';

  const update = (patch: Partial<Response>) =>
    setResponses((prev) => ({ ...prev, [item.question_id]: { ...prev[item.question_id], ...patch } }));

  const choose = (opt: number) => {
    if (!q) return;
    if (q.type === 'mcq_multi') {
      const cur = new Set(r.selected ?? []);
      cur.has(opt) ? cur.delete(opt) : cur.add(opt);
      update({ selected: [...cur].sort(), not_known: false });
    } else {
      update({ selected: r.selected?.[0] === opt ? [] : [opt], not_known: false });
    }
  };

  const confirmSubmit = () => {
    const blank = items.length - answeredCount;
    Alert.alert(
      'Submit test?',
      blank ? `${blank} question${blank === 1 ? '' : 's'} not answered.` : 'All questions answered.',
      [
        { text: 'Keep going', style: 'cancel' },
        { text: 'Submit', onPress: submit },
      ],
    );
  };

  const lowTime = remaining < 60;

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <Stack.Screen
        options={{
          title: session.paper.title,
          headerRight: () => (
            <Text style={[styles.timer, lowTime && { color: colors.danger }]} accessibilityLabel="Time left">
              {formatDuration(remaining)}
            </Text>
          ),
        }}
      />

      <ScrollView contentContainerStyle={{ padding: space(4), gap: space(4) }}>
        <Row style={{ justifyContent: 'space-between' }}>
          <Text style={styles.counter}>
            Question {index + 1} of {items.length}
          </Text>
          <Pressable onPress={() => setPaletteOpen(true)} accessibilityRole="button">
            <Text style={styles.link}>All questions ({answeredCount} answered)</Text>
          </Pressable>
        </Row>

        {rule && (
          <Row>
            <Pill text={rule.name} />
            <Pill
              text={`+${formatMarks(rule.marks_per_q)}${rule.negative_fraction > 0 ? ` / −${formatMarks(+negativeMarks(rule).toFixed(2))}` : ''}`}
              tone={rule.negative_fraction > 0 ? 'danger' : 'neutral'}
            />
            {q?.type === 'mcq_multi' && <Pill text="Select all that apply" tone="primary" />}
            {q && q.trust !== 'key_provided' && <TrustBadge trust={q.trust} />}
          </Row>
        )}

        {!q ? (
          <Body muted>This question is no longer in the bank.</Body>
        ) : (
          <>
            <Text style={styles.stem}>{q.stem}</Text>

            {isMcq &&
              q.options?.map((opt, i) => {
                const sel = r.selected?.includes(i);
                return (
                  <Pressable
                    key={i}
                    onPress={() => choose(i)}
                    accessibilityRole={q.type === 'mcq_multi' ? 'checkbox' : 'radio'}
                    accessibilityState={{ checked: sel }}
                    style={[styles.option, sel && styles.optionSelected]}
                  >
                    <Text style={[styles.letter, sel && styles.letterSelected]}>{LETTERS[i]}</Text>
                    <Text style={styles.optionText}>{opt}</Text>
                  </Pressable>
                );
              })}

            {isMcq && session.profile.not_known_option && (
              <Pressable
                onPress={() => update({ not_known: !r.not_known, selected: [] })}
                accessibilityRole="radio"
                accessibilityState={{ checked: !!r.not_known }}
                style={[styles.option, r.not_known && styles.optionSelected]}
              >
                <Text style={[styles.letter, r.not_known && styles.letterSelected]}>{LETTERS[q.options?.length ?? 4]}</Text>
                <Text style={[styles.optionText, { color: colors.muted }]}>Answer not known</Text>
              </Pressable>
            )}

            {!isMcq && (
              <TextInput
                value={r.text ?? ''}
                onChangeText={(text) => update({ text })}
                placeholder={q.type === 'fill_blank' ? 'Type the missing word or phrase' : 'Write your answer'}
                multiline={q.type !== 'fill_blank'}
                style={[styles.input, q.type !== 'fill_blank' && { minHeight: q.type === 'long_answer' ? 220 : 120, textAlignVertical: 'top' }]}
              />
            )}

            <Pressable onPress={() => update({ marked_for_review: !r.marked_for_review })} accessibilityRole="checkbox" accessibilityState={{ checked: !!r.marked_for_review }}>
              <Text style={styles.link}>{r.marked_for_review ? '★ Marked for review' : '☆ Mark for review'}</Text>
            </Pressable>
          </>
        )}
      </ScrollView>

      <View style={styles.footer}>
        <Button title="Previous" kind="secondary" disabled={index === 0} onPress={() => goTo(index - 1)} style={{ flex: 1 }} />
        {index < items.length - 1 ? (
          <Button title="Next" onPress={() => goTo(index + 1)} style={{ flex: 1 }} />
        ) : (
          <Button title="Submit" onPress={confirmSubmit} style={{ flex: 1 }} />
        )}
      </View>

      <Modal visible={paletteOpen} animationType="slide" transparent onRequestClose={() => setPaletteOpen(false)}>
        <View style={styles.sheetBackdrop}>
          <View style={styles.sheet}>
            <Row style={{ justifyContent: 'space-between' }}>
              <Text style={styles.sheetTitle}>All questions</Text>
              <Pressable onPress={() => setPaletteOpen(false)} accessibilityRole="button">
                <Text style={styles.link}>Close</Text>
              </Pressable>
            </Row>
            <Row>
              <Pill text="Answered" tone="success" />
              <Pill text="Marked" tone="warn" />
              <Pill text="Not answered" />
            </Row>
            <ScrollView contentContainerStyle={styles.grid}>
              {items.map((it, i) => {
                const rr = responses[it.question_id];
                const bg = rr?.marked_for_review ? colors.warnSoft : isAnswered(rr) ? colors.successSoft : colors.card;
                return (
                  <Pressable
                    key={it.question_id}
                    onPress={() => goTo(i)}
                    style={[styles.cell, { backgroundColor: bg }, i === index && { borderColor: colors.primary, borderWidth: 2 }]}
                    accessibilityLabel={`Question ${i + 1}`}
                  >
                    <Text style={styles.cellText}>{i + 1}</Text>
                  </Pressable>
                );
              })}
            </ScrollView>
            <Button title="Submit test" onPress={() => { setPaletteOpen(false); confirmSubmit(); }} />
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  timer: { fontSize: 16, fontWeight: '700', fontVariant: ['tabular-nums'], color: colors.text },
  counter: { fontSize: 14, color: colors.muted, fontWeight: '600' },
  link: { color: colors.primary, fontSize: 14, fontWeight: '600' },
  stem: { fontSize: 18, lineHeight: 27, color: colors.text, fontWeight: '500' },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space(3),
    padding: space(3),
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
    minHeight: 52,
  },
  optionSelected: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  letter: {
    width: 28,
    height: 28,
    borderRadius: 14,
    textAlign: 'center',
    lineHeight: 28,
    fontWeight: '700',
    color: colors.muted,
    backgroundColor: '#EEF0F3',
    overflow: 'hidden',
  },
  letterSelected: { backgroundColor: colors.primary, color: '#fff' },
  optionText: { flex: 1, fontSize: 16, color: colors.text, lineHeight: 22 },
  input: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    padding: space(3),
    fontSize: 16,
    color: colors.text,
  },
  footer: {
    flexDirection: 'row',
    gap: space(3),
    padding: space(4),
    paddingBottom: space(8),
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
    backgroundColor: colors.card,
  },
  sheetBackdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.3)' },
  sheet: { backgroundColor: colors.bg, padding: space(4), paddingBottom: space(10), gap: space(3), borderTopLeftRadius: 20, borderTopRightRadius: 20, maxHeight: '75%' },
  sheetTitle: { fontSize: 18, fontWeight: '700', color: colors.text },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space(2) },
  cell: { width: 48, height: 48, borderRadius: 10, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.border },
  cellText: { fontSize: 15, fontWeight: '600', color: colors.text },
});
