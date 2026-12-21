import { useKeepAwake } from 'expo-keep-awake';
import * as Haptics from 'expo-haptics';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, AppState, KeyboardAvoidingView, PanResponder, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { type Clock, pauseClock, readClock, resumeClock } from '../../../domain/clock';
import { negativeMarks } from '../../../domain/profile';
import { summarise } from '../../../domain/scoring';
import type { Question, Response } from '../../../domain/types';
import { finishSession, getQuestionsByIds, getSession, saveProgress, setSaved, type SessionRecord } from '../../../data/repo';
import { parseVoiceCommand, questionToSpeech } from '../../../domain/voiceCommand';
import { useSettings } from '../../../state/settings';
import { Body, BottomBar, Button, Chip, formatDuration, formatMarks, Icon, IconButton, Loading, makeStyles, Pill, ProgressBar, Row, space, TrustBadge, useColors } from '../../../ui/kit';
import { DictateButton } from '../../../ui/DictateButton';
import { LETTERS } from '../../../ui/QuestionCard';
import { VoiceBar, type VoiceReply } from '../../../ui/VoiceBar';

type SheetFilter = 'all' | 'marked' | 'open';
const tap = () => Haptics.selectionAsync().catch(() => undefined);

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
  const styles = useStyles();
  const colors = useColors();
  useKeepAwake();
  const { settings } = useSettings();
  const { bottom } = useSafeAreaInsets();
  const [sheet, setSheet] = useState<SheetFilter | null>(null);
  const [confirming, setConfirming] = useState(false);
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const { id } = useLocalSearchParams<{ id: string }>();
  const db = useSQLiteContext();
  const [session, setSession] = useState<SessionRecord | null>(null);
  const [questions, setQuestions] = useState<Map<string, Question>>(new Map());
  const [index, setIndex] = useState(0);
  const [responses, setResponses] = useState<Record<string, Response>>({});
  const [elapsedMs, setElapsedMs] = useState(0);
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

  // Swiping left or right moves between questions, like turning pages.
  const swipe = useRef({ prev: () => {}, next: () => {} });
  const pan = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_e, g) => Math.abs(g.dx) > 24 && Math.abs(g.dx) > Math.abs(g.dy) * 2,
      onPanResponderRelease: (_e, g) => {
        if (g.dx < -60) swipe.current.next();
        else if (g.dx > 60) swipe.current.prev();
      },
    }),
  ).current;

  const goTo = (i: number) => {
    const s = snapshot();
    enteredAt.current = s.at;
    setResponses(s.responses);
    setIndex(i);
    setSheet(null);
    setConfirming(false);
    scroll.current?.scrollTo({ y: 0, animated: false });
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
    tap();
    if (q.type === 'mcq_multi') {
      const cur = new Set(r.selected ?? []);
      if (!cur.delete(opt)) cur.add(opt);
      update({ selected: [...cur].sort(), not_known: false });
    } else {
      update({ selected: r.selected?.[0] === opt ? [] : [opt], not_known: false });
    }
  };
  const last = index === items.length - 1;
  swipe.current = { prev: () => index > 0 && goTo(index - 1), next: () => !last && goTo(index + 1) };
  const markedCount = items.filter((it) => responses[it.question_id]?.marked_for_review).length;
  const openCount = items.length - answeredCount;
  const canSkipKnown = isMcq && !!session.profile.not_known_option;

  const toggleSaved = async () => {
    if (!q) return;
    tap();
    await setSaved(db, q.id, !q.saved_at);
    setQuestions((m) => new Map(m).set(q.id, { ...q, saved_at: q.saved_at ? undefined : Date.now() }));
  };

  const askSubmit = () => {
    setSheet(null);
    setConfirming(true);
  };

  /** Hands-free moves on by itself after an answer; the user can always say "previous". */
  const onSaid = (text: string): VoiceReply | null => {
    const c = parseVoiceCommand(text, isMcq ? q?.options : []);
    if (!c) return null;
    const forward = last ? undefined : () => goTo(index + 1);
    const end = 'That was the last question. Say submit, or previous.';
    switch (c.type) {
      case 'choose':
        update(q?.type === 'mcq_multi' ? { selected: [...new Set([...(r.selected ?? []), c.option])].sort(), not_known: false } : { selected: [c.option], not_known: false });
        tap();
        return { say: `Option ${LETTERS[c.option]}.${last ? ` ${end}` : ''}`, moves: forward };
      case 'not_known':
        if (!canSkipKnown) return { say: 'Skipped.', moves: forward };
        update({ not_known: true, selected: [] });
        return { say: `Answer not known.${last ? ` ${end}` : ''}`, moves: forward };
      case 'next':
        return last ? { say: end } : { say: '', moves: forward };
      case 'previous':
        return index > 0 ? { say: '', moves: () => goTo(index - 1) } : { say: 'This is the first question.' };
      case 'go':
        return c.question >= 1 && c.question <= items.length ? { say: '', moves: () => goTo(c.question - 1) } : { say: `There are ${items.length} questions.` };
      case 'mark':
        update({ marked_for_review: true });
        return { say: 'Marked for review.' };
      case 'repeat':
        return { say: q ? questionToSpeech(index + 1, q.stem, q.options) : '' };
      case 'submit':
        // Submitting always needs a tap, so a misheard word cannot end a test.
        askSubmit();
        return { stop: true };
      case 'stop':
        return { stop: true };
    }
  };

  const lowTime = remaining < 60;
  const optionStyle = (on: boolean) => ({ pressed }: { pressed: boolean }) => [styles.option, on && styles.optionSelected, pressed && { opacity: 0.75 }];
  const sheetItems = items
    .map((it, i) => ({ it, i, rr: responses[it.question_id] }))
    .filter(({ rr }) => (sheet === 'marked' ? rr?.marked_for_review : sheet === 'open' ? !isAnswered(rr) : true));

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={96} style={{ flex: 1, backgroundColor: colors.bg }}>
      <Stack.Screen options={{ title: session.paper.title }} />
      <ProgressBar value={answeredCount / items.length} label={`${answeredCount} of ${items.length} answered`} />

      <ScrollView ref={scroll} {...pan.panHandlers} contentContainerStyle={{ padding: space(4), gap: space(3) }} keyboardShouldPersistTaps="handled">
        <Row style={{ justifyContent: 'space-between' }}>
          <View style={{ gap: 2 }}>
            <Text style={styles.counter}>
              Question {index + 1} of {items.length}
            </Text>
            <View style={styles.timerBox} accessible accessibilityLabel={`Time left ${formatDuration(remaining)}`}>
              <Icon name="time-outline" size={16} color={lowTime ? colors.danger : colors.muted} />
              <Text style={[styles.timer, lowTime && { color: colors.danger }]}>{formatDuration(remaining)}</Text>
            </View>
          </View>
          <Row style={{ gap: 0 }}>
            <IconButton
              name={r.marked_for_review ? 'flag' : 'flag-outline'}
              label={r.marked_for_review ? 'Remove review mark' : 'Mark for review'}
              selected={!!r.marked_for_review}
              onPress={() => {
                tap();
                update({ marked_for_review: !r.marked_for_review });
              }}
            />
            <IconButton name={q?.saved_at ? 'bookmark' : 'bookmark-outline'} label={q?.saved_at ? 'Remove from saved' : 'Save for later'} selected={!!q?.saved_at} onPress={toggleSaved} />
            <IconButton name="grid-outline" label="See all questions" onPress={() => setSheet('all')} />
          </Row>
        </Row>

        {q && (
          <VoiceBar
            textToRead={questionToSpeech(index + 1, q.stem, q.options)}
            questionKey={q.id}
            rate={settings.voiceRate}
            hint="Option A, option B, option C, option D, next, previous, not known, mark for review, repeat, submit."
            onSaid={onSaid}
          />
        )}

        {!q ? (
          <Body muted>This question is no longer in the bank.</Body>
        ) : (
          <>
            <Text style={styles.stem}>{q.stem}</Text>
            {q.type === 'mcq_multi' && <Body muted>Select all that apply.</Body>}

            {isMcq &&
              q.options?.map((opt, i) => {
                const sel = !!r.selected?.includes(i);
                return (
                  <Pressable key={i} onPress={() => choose(i)} accessibilityRole={q.type === 'mcq_multi' ? 'checkbox' : 'radio'} accessibilityState={{ checked: sel }} style={optionStyle(sel)}>
                    <Text style={[styles.letter, sel && styles.letterSelected]}>{LETTERS[i]}</Text>
                    <Text style={styles.optionText}>{opt}</Text>
                  </Pressable>
                );
              })}

            {canSkipKnown && (
              <Pressable
                onPress={() => {
                  tap();
                  update({ not_known: !r.not_known, selected: [] });
                }}
                accessibilityRole="radio"
                accessibilityState={{ checked: !!r.not_known }}
                style={optionStyle(!!r.not_known)}
              >
                <Text style={[styles.letter, r.not_known && styles.letterSelected]}>{LETTERS[q.options?.length ?? 4]}</Text>
                <Text style={[styles.optionText, { color: colors.muted }]}>Answer not known</Text>
              </Pressable>
            )}

            {!isMcq && (
              <View style={{ gap: space(2) }}>
                <TextInput
                  value={r.text ?? ''}
                  onChangeText={(text) => update({ text })}
                  placeholder={q.type === 'fill_blank' ? 'Type the missing word or phrase' : 'Write your answer'}
                  placeholderTextColor={colors.muted}
                  accessibilityLabel="Your answer"
                  multiline={q.type !== 'fill_blank'}
                  style={[styles.input, q.type !== 'fill_blank' && { minHeight: q.type === 'long_answer' ? 220 : 120, textAlignVertical: 'top' }]}
                />
                <DictateButton onText={(t) => update({ text: r.text ? `${r.text.trimEnd()} ${t}` : t })} />
              </View>
            )}
          </>
        )}

        {rule && (
          <Row style={{ marginTop: space(2) }}>
            <Pill text={rule.name} />
            <Pill
              text={`+${formatMarks(rule.marks_per_q)}${rule.negative_fraction > 0 ? ` / −${formatMarks(+negativeMarks(rule).toFixed(2))}` : ''}`}
              tone={rule.negative_fraction > 0 ? 'danger' : 'neutral'}
            />
            {q && q.trust !== 'key_provided' && <TrustBadge trust={q.trust} />}
          </Row>
        )}
      </ScrollView>

      <BottomBar>
        <Button title="Previous" kind="secondary" disabled={index === 0} onPress={() => goTo(index - 1)} style={{ flex: 1 }} />
        <Button title={last ? 'Finish' : 'Next'} onPress={last ? askSubmit : () => goTo(index + 1)} style={{ flex: 1.4 }} />
      </BottomBar>

      <Modal visible={sheet !== null} animationType="slide" transparent onRequestClose={() => setSheet(null)}>
        <View style={styles.sheetBackdrop}>
          <Pressable style={{ flex: 1 }} onPress={() => setSheet(null)} accessibilityLabel="Close" />
          <View style={[styles.sheet, { paddingBottom: Math.max(bottom, space(4)) }]}>
            <Row style={{ justifyContent: 'space-between' }}>
              <Text style={styles.sheetTitle}>Questions</Text>
              <IconButton name="close" label="Close" onPress={() => setSheet(null)} />
            </Row>
            <Row>
              <Chip label={`All ${items.length}`} selected={sheet === 'all'} onPress={() => setSheet('all')} />
              <Chip label={`Marked ${markedCount}`} selected={sheet === 'marked'} onPress={() => setSheet('marked')} />
              <Chip label={`Not answered ${openCount}`} selected={sheet === 'open'} onPress={() => setSheet('open')} />
            </Row>
            <ScrollView contentContainerStyle={styles.grid}>
              {sheetItems.map(({ it, i, rr }) => {
                const done = isAnswered(rr);
                return (
                  <Pressable
                    key={it.question_id}
                    onPress={() => goTo(i)}
                    style={({ pressed }) => [styles.cell, done && styles.cellDone, i === index && styles.cellCurrent, pressed && { opacity: 0.6 }]}
                    accessibilityRole="button"
                    accessibilityLabel={`Question ${i + 1}, ${done ? 'answered' : 'not answered'}${rr?.marked_for_review ? ', marked for review' : ''}${i === index ? ', current' : ''}`}
                  >
                    <Text style={[styles.cellText, done && { color: colors.primary }]}>{i + 1}</Text>
                    {rr?.marked_for_review && (
                      <View style={styles.cellFlag}>
                        <Icon name="flag" size={12} color={colors.warn} />
                      </View>
                    )}
                  </Pressable>
                );
              })}
              {sheetItems.length === 0 && <Body muted>{sheet === 'marked' ? 'No questions are marked for review.' : 'Every question is answered.'}</Body>}
            </ScrollView>
            <Row style={{ gap: space(4) }}>
              <Text style={styles.legend}>Blue: answered</Text>
              <Row style={{ gap: 4 }}>
                <Icon name="flag" size={12} color={colors.warn} />
                <Text style={styles.legend}>Marked</Text>
              </Row>
            </Row>
            <Button title="Finish test" kind="secondary" onPress={askSubmit} />
          </View>
        </View>
      </Modal>

      <Modal visible={confirming} animationType="fade" transparent onRequestClose={() => setConfirming(false)}>
        <View style={[styles.sheetBackdrop, { justifyContent: 'center', padding: space(5) }]}>
          <View style={[styles.sheet, { borderRadius: 20, paddingBottom: space(4) }]} accessibilityViewIsModal>
            <Text style={styles.sheetTitle}>Finish this test?</Text>
            <Body>
              {answeredCount} of {items.length} answered.
              {openCount || markedCount ? ' You can still go back.' : ' Nothing is left open.'}
            </Body>
            {openCount > 0 && (
              <Button
                title={`Go to ${openCount} not answered`}
                kind="secondary"
                icon="ellipse-outline"
                onPress={() => {
                  setConfirming(false);
                  setSheet('open');
                }}
              />
            )}
            {markedCount > 0 && (
              <Button
                title={`Check ${markedCount} marked for review`}
                kind="secondary"
                icon="flag-outline"
                onPress={() => {
                  setConfirming(false);
                  setSheet('marked');
                }}
              />
            )}
            <Button
              title="Submit"
              onPress={() => {
                setConfirming(false);
                submit();
              }}
            />
            <Button title="Keep going" kind="ghost" onPress={() => setConfirming(false)} />
          </View>
        </View>
      </Modal>
    </KeyboardAvoidingView>
  );
}

const useStyles = makeStyles((colors) => ({
  timerBox: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  legend: { color: colors.muted, fontSize: 13 },
  timer: { fontSize: 16, fontWeight: '700', fontVariant: ['tabular-nums'], color: colors.text },
  counter: { fontSize: 14, color: colors.muted, fontWeight: '600' },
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
    minHeight: 56,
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
    backgroundColor: colors.subtle,
    overflow: 'hidden',
  },
  letterSelected: { backgroundColor: colors.primary, color: colors.onPrimary },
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
  sheetBackdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: colors.scrim },
  sheet: { backgroundColor: colors.card, padding: space(4), gap: space(3), borderTopLeftRadius: 20, borderTopRightRadius: 20, maxHeight: '80%' },
  sheetTitle: { fontSize: 18, fontWeight: '700', color: colors.text },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space(2) },
  cell: { width: 48, height: 48, borderRadius: 10, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card },
  cellDone: { backgroundColor: colors.primarySoft, borderColor: colors.primarySoft },
  cellCurrent: { borderColor: colors.primary, borderWidth: 2 },
  cellFlag: { position: 'absolute', top: 3, right: 4 },
  cellText: { fontSize: 15, fontWeight: '600', color: colors.text },
}));
