import { router } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import React, { useState } from 'react';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { setSaved } from '../data/repo';
import { ServerError } from '../data/server';
import { explainQuestion } from '../data/study';
import type { Question, QuestionResult, Response, ResultStatus } from '../domain/types';
import { questionToSpeech } from '../domain/voiceCommand';
import { useSettings } from '../state/settings';
import { speak, stopSpeaking } from '../voice/speech';
import { Body, Button, Card, formatMarks, Icon, IconButton, makeStyles, Notice, Pill, Row, space, TrustBadge, useColors } from './kit';

export const LETTERS = 'ABCDEFGH';

const STATUS: Record<ResultStatus, { label: string; tone: 'success' | 'danger' | 'warn' | 'neutral' | 'primary' }> = {
  correct: { label: 'Correct', tone: 'success' },
  partial: { label: 'Partly correct', tone: 'primary' },
  wrong: { label: 'Wrong', tone: 'danger' },
  unanswered: { label: 'Not answered', tone: 'neutral' },
  not_known: { label: 'Answer not known', tone: 'neutral' },
  pending_review: { label: 'Not scored yet', tone: 'warn' },
};

export const openPage = (documentId: string, page?: number, find?: string) =>
  router.push({ pathname: '/document/[id]/read', params: { id: documentId, ...(page && { page: String(page) }), ...(find && { find }) } });

/** A question with its answer, source and help. Used in results and in the question bank. */
export const QuestionCard = React.memo(function QuestionCard({
  q: initial,
  workspaceId,
  n,
  result,
  given,
  onChanged,
}: {
  q: Question;
  workspaceId: string;
  n?: number;
  result?: QuestionResult;
  given?: Response;
  onChanged?: (q: Question) => void;
}) {
  const styles = useStyles();
  const colors = useColors();
  const db = useSQLiteContext();
  const { settings } = useSettings();
  // Changes made here show at once; a new `q` from the parent takes over.
  const [local, setLocal] = useState<{ from: Question; q: Question }>({ from: initial, q: initial });
  const q = local.from === initial ? local.q : initial;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reading, setReading] = useState(false);

  const change = (next: Question) => {
    setLocal({ from: initial, q: next });
    onChanged?.(next);
  };
  const correct = new Set(q.correct_options ?? []);
  const chosen = new Set(given?.selected ?? []);
  const st = result && STATUS[result.status];
  const cite = q.citation;

  const explain = async () => {
    setBusy(true);
    setError(null);
    try {
      change(await explainQuestion(db, workspaceId, q));
    } catch (e) {
      setError(e instanceof ServerError ? e.message : 'The explanation could not be made. Try again.');
    } finally {
      setBusy(false);
    }
  };
  const save = async () => {
    await setSaved(db, q.id, !q.saved_at);
    change({ ...q, saved_at: q.saved_at ? undefined : Date.now() });
  };
  const read = () => {
    if (reading) {
      stopSpeaking();
      return setReading(false);
    }
    setReading(true);
    const answer = [...correct].map((i) => `Option ${LETTERS[i]}, ${q.options?.[i]}`).join(', or ');
    const parts = [questionToSpeech(n ?? 1, q.stem, q.options), answer && `The answer is ${answer}.`, q.ai_explanation?.text ?? q.explanation];
    speak(parts.filter(Boolean).join(' '), { rate: settings.voiceRate, onEnd: () => setReading(false) });
  };

  return (
    <Card>
      <View style={styles.head}>
        <Row style={{ flex: 1 }}>
          {n !== undefined && <Text style={styles.number}>Q{n}</Text>}
          {st && <Pill text={st.label} tone={st.tone} />}
          {result?.counted && <Pill text={`${result.marks > 0 ? '+' : ''}${formatMarks(+result.marks.toFixed(2))}`} />}
          {given?.marked_for_review && <Pill text="Marked" tone="warn" />}
        </Row>
        <IconButton name={reading ? 'stop-circle-outline' : 'volume-high-outline'} label={reading ? 'Stop reading' : 'Read aloud'} onPress={read} />
        <IconButton name={q.saved_at ? 'bookmark' : 'bookmark-outline'} label={q.saved_at ? 'Remove from saved' : 'Save this question'} selected={!!q.saved_at} onPress={save} />
      </View>
      <Text style={styles.stem}>{q.stem}</Text>

      {q.options?.map((o, i) => {
        const right = correct.has(i);
        const mine = chosen.has(i);
        return (
          <View key={i} style={[styles.option, right ? { backgroundColor: colors.successSoft } : mine ? { backgroundColor: colors.dangerSoft } : null]}>
            <Text style={styles.letter}>{LETTERS[i]}</Text>
            <Text style={styles.optionText}>
              {o}
              {mine ? <Text style={styles.note}>{'  '}Your answer</Text> : null}
            </Text>
            {right ? <Icon name="checkmark-circle" size={20} color={colors.success} label="Correct answer" /> : mine && correct.size ? <Icon name="close-circle" size={20} color={colors.danger} label="Wrong" /> : null}
          </View>
        );
      })}
      {q.type === 'fill_blank' && (
        <Body>
          {given ? `Your answer: ${given.text || '—'}. ` : ''}Accepted: {(q.accepted_answers ?? []).join(', ')}
        </Body>
      )}
      {(q.type === 'short_answer' || q.type === 'long_answer') && given && <Body muted>Your answer: {given.text || '—'}</Body>}
      {q.options && !correct.size && (
        <Notice tone="warn">
          {q.doubtful ? 'This may have been misread from the scan. Compare it with the page below, then edit it and set the answer.' : 'No answer yet. Add this paper’s answer key, or edit the question to set the answer.'}
        </Notice>
      )}

      {q.explanation ? <Body>{q.explanation}</Body> : null}

      {q.ai_explanation && (
        <View style={styles.ai}>
          <Row>
            <Icon name="sparkles-outline" size={18} color={colors.primary} />
            <Text style={styles.aiTitle}>AI explanation</Text>
          </Row>
          <Body>{q.ai_explanation.text}</Body>
          {q.ai_explanation.key_doubt && <Notice tone="warn">The AI doubts the official answer. Check it in a trusted book before you rely on either.</Notice>}
          {q.ai_explanation.citations.length > 0 ? (
            q.ai_explanation.citations.map((c, i) => <SourceLink key={i} text={`${c.title}, page ${c.page}`} onPress={() => openPage(c.document_id, c.page)} />)
          ) : (
            <Text style={styles.small}>From general knowledge, not from your books. AI can be wrong.</Text>
          )}
        </View>
      )}
      {error && <Notice tone="danger">{error}</Notice>}

      {cite && (
        <View style={styles.cite}>
          {cite.document_id ? (
            <SourceLink text={`${cite.title}${cite.locator ? `, ${cite.locator}` : ''}${cite.page && !/page|slide|part/.test(cite.locator ?? '') ? `, page ${cite.page}` : ''}`} onPress={() => openPage(cite.document_id!, cite.page)} />
          ) : (
            <Text style={styles.small}>
              {cite.kind === 'computed' ? 'Working' : 'Source'}: {[cite.title, cite.locator, cite.date].filter(Boolean).join(' · ')}
            </Text>
          )}
          {cite.excerpt ? <Text style={[styles.small, { fontStyle: 'italic' }]}>“{cite.excerpt}”</Text> : null}
          {cite.url ? <SourceLink text="Open original" icon="open-outline" onPress={() => Linking.openURL(cite.url!)} /> : null}
        </View>
      )}

      <Row>
        <TrustBadge trust={q.trust} />
        <Pill text={q.subject} />
        {given?.time_ms ? <Pill text={`${Math.max(1, Math.round(given.time_ms / 1000))} s`} /> : null}
      </Row>
      <Button
        title={busy ? 'Thinking…' : q.ai_explanation ? 'Explain again' : 'Explain with AI'}
        icon="sparkles-outline"
        kind={q.ai_explanation ? 'ghost' : 'secondary'}
        loading={busy}
        onPress={explain}
      />
    </Card>
  );
});

export function SourceLink({ text, onPress, icon = 'book-outline' }: { text: string; onPress: () => void; icon?: 'book-outline' | 'open-outline' }) {
  const styles = useStyles();
  const colors = useColors();
  return (
    <Pressable onPress={onPress} accessibilityRole="link" hitSlop={6} style={({ pressed }) => [styles.source, pressed && { opacity: 0.6 }]}>
      <Icon name={icon} size={18} color={colors.primary} />
      <Text style={styles.sourceText}>{text}</Text>
    </Pressable>
  );
}

const useStyles = makeStyles((colors) => ({
  head: { flexDirection: 'row', alignItems: 'center', marginRight: -space(2), marginTop: -space(1) },
  number: { color: colors.muted, fontWeight: '700', fontSize: 15 },
  stem: { fontSize: 16, lineHeight: 25, color: colors.text, fontWeight: '500' },
  option: { flexDirection: 'row', gap: space(2), paddingHorizontal: space(3), paddingVertical: space(2), borderRadius: 10, alignItems: 'center' },
  letter: { fontWeight: '700', color: colors.muted, width: 16 },
  optionText: { flex: 1, color: colors.text, fontSize: 15, lineHeight: 22 },
  note: { color: colors.muted, fontSize: 13, fontWeight: '600' },
  ai: { backgroundColor: colors.primarySoft, borderRadius: 12, padding: space(3), gap: space(2) },
  aiTitle: { color: colors.primary, fontWeight: '700', fontSize: 14 },
  small: { color: colors.muted, fontSize: 13, lineHeight: 19 },
  cite: { gap: space(1) },
  source: { flexDirection: 'row', alignItems: 'center', gap: space(2), minHeight: 36 },
  sourceText: { flex: 1, color: colors.primary, fontSize: 14, fontWeight: '600' },
}));
