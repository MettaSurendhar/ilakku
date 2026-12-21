import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, AppState, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { type Clock, pauseClock, readClock, resumeClock } from '../../../domain/clock';
import { negativeMarks } from '../../../domain/profile';
import { summarise } from '../../../domain/scoring';
import type { Question, Response } from '../../../domain/types';
import { finishSession, getQuestionsByIds, getSession, saveProgress, type SessionRecord } from '../../../data/repo';
import { Body, Button, colors, formatDuration, formatMarks, Loading, Pill, Row, space, TrustBadge } from '../../../ui/kit';

const LETTERS = 'ABCDEFGH';

function isAnswered(r?: Response): boolean {
  return !!r && (!!r.not_known || (r.selected?.length ?? 0) > 0 || !!r.text?.trim());
}

/** How often progress is saved while nothing changes, so a killed app loses little time. */
const AUTOSAVE_MS = 5000;

function addTime(responses: Record<string, Response>, qid: string | undefined, ms: number): Record<string, Response> {
  if (!qid) return responses;
  const r = responses[qid] ?? {};
  return { ...responses, [qid]: { ...r, time_ms: (r.time_ms ?? 0) + ms } };
}

export default function TestRunner() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const db = useSQLiteContext();
  const [session, setSession] = useState<SessionRecord | null>(null);
  const [questions, setQuestions] = useState<Map<string, Question>>(new Map());
  const [index, setIndex] = useState(0);
  const [responses, setResponses] = useState<Record<string, Response>>({});
  const [elapsedMs, setElapsedMs] = useState(0);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [submitFailed, setSubmitFailed] = useState(false);
  const clock = useRef<Clock>({ elapsedMs: 0, runningSince: null });
  /** Test time at which the current question was opened. */
  const enteredAt = useRef(0);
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
      clock.current = resumeClock({ elapsedMs: s.elapsed_ms, runningSince: null }, Date.now());
      enteredAt.current = s.elapsed_ms;
      setElapsedMs(s.elapsed_ms);
      setResponses(s.responses);
      setSession(s);
    })();
  }, [db, id]);

  const currentQid = session?.paper.items[index]?.question_id;

  /** Answers so far, including the time spent on the question now open. */
  const snapshot = useCallback(() => {
    const at = readClock(clock.current, Date.now());
    return { at, responses: addTime(responses, currentQid, at - enteredAt.current) };
  }, [responses, currentQid]);

  const persist = useCallback(() => {
    if (!session || submitting.current) return;
    const s = snapshot();
    // A failed save is retried by the next one; submitting reports its own errors.
    saveProgress(db, id, s.responses, s.at).catch((e) => console.warn('Could not save progress', e));
  }, [session, snapshot, db, id]);

  // Effects below that must not restart on every answer read the latest version from here.
  const persistRef = useRef(persist);
  useEffect(() => {
    persistRef.current = persist;
  }, [persist]);

  // Persist answers so a test can be resumed after the app closes.
  useEffect(() => {
    const t = setTimeout(persist, 400);
    return () => clearTimeout(t);
  }, [persist]);

  useEffect(() => {
    if (!session) return;
    const tick = setInterval(() => setElapsedMs(readClock(clock.current, Date.now())), 1000);
    const autosave = setInterval(() => persistRef.current(), AUTOSAVE_MS);
    // The clock stops while the app is in the background.
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'background') {
        clock.current = pauseClock(clock.current, Date.now());
        persistRef.current();
      } else if (state === 'active') {
        clock.current = resumeClock(clock.current, Date.now());
      }
    });
    return () => {
      clearInterval(tick);
      clearInterval(autosave);
      sub.remove();
      persistRef.current();
    };
  }, [session]);

  const remaining = session ? session.paper.duration_sec - elapsedMs / 1000 : 1;
  const timeUp = remaining <= 0;

  const goTo = (i: number) => {
    const s = snapshot();
    enteredAt.current = s.at;
    setResponses(s.responses);
    setIndex(i);
    setPaletteOpen(false);
  };

  const submit = useCallback(async () => {
    if (!session || submitting.current) return;
    submitting.current = true;
    setSubmitFailed(false);
    try {
      const final = snapshot();
      const summary = summarise(session.paper, questions, final.responses, session.profile);
      await finishSession(db, session, final.responses, summary, final.at);
      router.replace(`/session/${id}/result`);
    } catch (e) {
      submitting.current = false;
      setSubmitFailed(true);
      Alert.alert('Could not submit the test', `Your answers are still here. Tap Submit to try again.\n\n${String(e)}`);
    }
  }, [session, snapshot, questions, db, id]);

  // After a failed submit the user retries by hand, so the error does not repeat every second.
  useEffect(() => {
    if (session && timeUp && !submitFailed) submit();
  }, [timeUp, session, submitFailed, submit]);

  if (!session) return <Loading />;

  const items = session.paper.items;
  const item = items[index];
  const q = questions.get(item.question_id);
  const rule = session.profile.sections.find((s) => s.id === item.section_id);
  const r = responses[item.question_id] ?? {};
  const answeredCount = items.filter((it) => isAnswered(responses[it.question_id])).length;
  const isMcq = q?.type === 'mcq_single' || q?.type === 'mcq_multi';

  const update = (patch: Partial<Response>) => {
    if (timeUp) return;
    setResponses((prev) => ({ ...prev, [item.question_id]: { ...prev[item.question_id], ...patch } }));
  };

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
