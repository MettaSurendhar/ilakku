import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { AppState, View } from 'react-native';
import { askQuestion, type QuizEffect, voiceTurn } from '../domain/voiceQuiz';
import { speak, stopSpeaking } from '../voice/speech';
import { useVoiceInput } from '../voice/useVoiceInput';
import { Button, IconButton, makeStyles, Text, useColors } from './kit';
import { HAS_SERVER } from '../features';

const HINT = 'A, B, C, D. Yes. No. Next. Previous. Not known. Repeat. Submit.';

/**
 * Voice controls for one question. "Voice quiz" runs the whole test by voice:
 * it asks, listens, repeats the answer back, and moves on once you say yes.
 */
export function VoiceBar({
  n,
  count,
  stem,
  options,
  questionKey,
  rate,
  canSayNotKnown,
  autoStart,
  onEffect,
}: {
  n: number;
  count: number;
  stem: string;
  options: string[];
  questionKey: string;
  rate: number;
  canSayNotKnown: boolean;
  autoStart?: boolean;
  /** `advance`: the voice quiz moves to the next question after an answer. */
  onEffect: (effect: QuizEffect, advance: boolean) => void;
}) {
  const styles = useStyles();
  const colors = useColors();
  const [quiz, setQuiz] = useState(!!autoStart && HAS_SERVER);
  const [reading, setReading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const on = useRef(quiz);
  const turn = useRef({ pending: null as number | null, confirmingSubmit: false, misses: 0, asked: false });
  const latest = useRef({ n, count, stem, options, canSayNotKnown, onEffect });
  useLayoutEffect(() => {
    on.current = quiz;
    latest.current = { n, count, stem, options, canSayNotKnown, onEffect };
  });

  const stopQuiz = useCallback((why: string | null) => {
    setQuiz(false);
    turn.current = { ...turn.current, pending: null, confirmingSubmit: false, misses: 0 };
    setMessage(why);
  }, []);

  const voice = useVoiceInput({
    autoStop: true,
    hint: HINT,
    onText: (text) => {
      const q = latest.current;
      const r = voiceTurn(text, { index: q.n - 1, count: q.count, options: q.options, pending: turn.current.pending, confirmingSubmit: turn.current.confirmingSubmit, canSayNotKnown: q.canSayNotKnown });
      if (!r) {
        turn.current.misses += 1;
        setMessage(`Heard “${text}”`);
        if (!on.current) return;
        if (turn.current.misses >= 3) return stopQuiz('Paused: I couldn’t understand. Tap Voice quiz to carry on.');
        return say('Sorry, I didn’t catch that. Say a letter, or next.', true);
      }
      turn.current = { ...turn.current, pending: r.pending, confirmingSubmit: r.confirmingSubmit, misses: 0 };
      setMessage(null);
      if (!on.current) {
        // A single tap: act at once, without asking to confirm.
        if (r.pending !== null) return q.onEffect({ type: 'answer', option: r.pending }, false);
        if (r.effect && r.effect.type !== 'submit') q.onEffect(r.effect, false);
        if (r.confirmingSubmit) q.onEffect({ type: 'submit' }, false);
        return;
      }
      if (r.effect?.type === 'stop') {
        stopQuiz(null);
        return say(r.say, false);
      }
      const repeat = r.effect?.type === 'move' && r.effect.to === q.n - 1;
      const apply = () => r.effect && !repeat && q.onEffect(r.effect, true);
      if (repeat) return ask();
      if (!r.say) return apply();
      say(r.say, r.listen, apply);
    },
    onProblem: (m) => {
      setMessage(m);
      if (on.current) stopQuiz(m);
    },
  });
  const { start, stop } = voice;

  const say = useCallback(
    (text: string, thenListen: boolean, then?: () => void) => {
      setReading(true);
      speak(text, {
        rate,
        onEnd: (finished) => {
          setReading(false);
          if (!finished) return;
          then?.();
          if (thenListen && on.current) start();
        },
      });
    },
    [rate, start],
  );

  const ask = () => {
    const q = latest.current;
    turn.current = { ...turn.current, pending: null, confirmingSubmit: false };
    say(askQuestion(q.n, q.count, q.stem, q.options, !turn.current.asked), true);
    turn.current.asked = true;
  };
  // The effect below asks with the latest settings, but only when the question or the quiz changes.
  const asker = useRef(ask);
  useLayoutEffect(() => {
    asker.current = ask;
  });

  // A new question is asked as soon as it appears.
  useEffect(() => {
    if (quiz) asker.current();
    return () => stopSpeaking();
  }, [questionKey, quiz]);
  // A new question clears the last message.
  const [messageFor, setMessageFor] = useState(questionKey);
  if (messageFor !== questionKey) {
    setMessageFor(questionKey);
    setMessage(null);
  }

  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s !== 'background') return;
      stopSpeaking();
      stop(true);
      setQuiz(false);
    });
    return () => sub.remove();
  }, [stop]);

  const status =
    voice.state === 'listening' ? 'Listening… speak now' : voice.state === 'working' ? 'Working out what you said…' : reading ? (quiz ? 'Speaking…' : 'Reading aloud…') : message;

  return (
    <View style={[styles.box, (quiz || status) && styles.boxOn, quiz && { borderColor: colors.primary, backgroundColor: colors.primarySoft }]}>
      <View style={styles.row}>
        {!quiz && (
          <IconButton
            name={reading ? 'stop-circle-outline' : 'volume-high-outline'}
            label={reading ? 'Stop reading' : 'Read the question aloud'}
            onPress={() => {
              if (!reading) return say(askQuestion(n, count, stem, options), false);
              stopSpeaking();
              setReading(false);
            }}
          />
        )}
        {HAS_SERVER && <View>
          {voice.state === 'listening' && <View style={[styles.pulse, { transform: [{ scale: 1 + voice.level * 0.5 }] }]} />}
          <IconButton
            name={voice.state === 'listening' ? 'stop' : 'mic-outline'}
            label={voice.state === 'listening' ? 'Stop listening' : 'Answer by voice'}
            color={voice.state === 'listening' ? colors.danger : colors.text}
            disabled={voice.state === 'working'}
            onPress={() => (voice.state === 'listening' ? stop() : start())}
          />
        </View>}
        {quiz ? (
          <>
            <View style={{ flex: 1 }} />
            <Button
              title="Stop voice quiz"
              icon="stop-circle-outline"
              kind="secondary"
              onPress={() => {
                setMessage(null);
                stopSpeaking();
                stop(true);
                setReading(false);
                stopQuiz(null);
              }}
            />
          </>
        ) : HAS_SERVER && (
          <IconButton
            name="headset-outline"
            label="Start a voice quiz"
            onPress={() => {
              setMessage(null);
              setQuiz(true);
            }}
          />
        )}
      </View>
      {status ? (
        <Text style={styles.status} accessibilityLiveRegion="polite">
          {status}
        </Text>
      ) : null}
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  // Quiet, just icons, until voice is in use; then a box that says what is happening.
  box: { borderRadius: 14, borderWidth: 1, borderColor: 'transparent', marginHorizontal: -8 },
  boxOn: { backgroundColor: colors.card, borderColor: colors.border, paddingHorizontal: 8, paddingVertical: 4, marginHorizontal: 0 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  pulse: { position: 'absolute', width: 44, height: 44, borderRadius: 22, backgroundColor: colors.dangerSoft },
  status: { color: colors.muted, fontSize: 13, lineHeight: 18, paddingHorizontal: 8, paddingBottom: 8 },
}));
