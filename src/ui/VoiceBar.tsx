import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, StyleSheet, Text, View } from 'react-native';
import { speak, stopSpeaking } from '../voice/speech';
import { useVoiceInput } from '../voice/useVoiceInput';
import { Chip, IconButton, makeStyles, space, useColors } from './kit';

export interface VoiceReply {
  /** Said back to confirm. */
  say?: string;
  /** The question changes, so the next one is read out. */
  moves?: () => void;
  /** Ends hands-free mode. */
  stop?: boolean;
}

/**
 * Listen, speak and hands-free controls for one question. Hands-free reads the
 * question, listens for an answer, confirms it and goes on.
 */
export function VoiceBar({
  textToRead,
  questionKey,
  rate,
  hint,
  onSaid,
}: {
  textToRead: string;
  questionKey: string;
  rate: number;
  hint: string;
  /** Acts on what was said. null means it was not understood. */
  onSaid: (text: string) => VoiceReply | null;
}) {
  const styles = useStyles();
  const colors = useColors();
  const [handsFree, setHandsFree] = useState(false);
  const [reading, setReading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const misses = useRef(0);
  const hands = useRef(false);
  hands.current = handsFree;

  const endHandsFree = useCallback((why: string | null) => {
    setHandsFree(false);
    misses.current = 0;
    if (why) setMessage(why);
  }, []);

  const voice = useVoiceInput({
    autoStop: true,
    hint,
    onText: (text) => {
      const reply = onSaid(text);
      if (!reply) {
        misses.current += 1;
        setMessage(`Heard “${text}”. Try “option B”, “next” or “not known”.`);
        if (!hands.current) return;
        if (misses.current >= 3) return endHandsFree('Hands-free is off, because I couldn’t understand. Tap it to try again.');
        read('Sorry, say that again.', true);
        return;
      }
      misses.current = 0;
      setMessage(null);
      if (reply.stop) return endHandsFree(null);
      if (!hands.current) return reply.moves?.();
      read(reply.say ?? '', !reply.moves, reply.moves);
    },
    onProblem: (m) => {
      setMessage(m);
      if (hands.current) endHandsFree(m);
    },
  });
  const { start } = voice;

  const read = useCallback(
    (text: string, thenListen: boolean, then?: () => void) => {
      setReading(true);
      speak(text, {
        rate,
        onEnd: (finished) => {
          setReading(false);
          if (!finished) return;
          then?.();
          if (thenListen && hands.current) start();
        },
      });
    },
    [rate, start],
  );

  // Moving to another question stops the old one; hands-free then reads the new one.
  const text = useRef(textToRead);
  text.current = textToRead;
  useEffect(() => {
    if (handsFree) read(text.current, true);
    return () => stopSpeaking();
  }, [questionKey, handsFree, read]);
  useEffect(() => setMessage(null), [questionKey]);

  const { stop } = voice;
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s !== 'background') return;
      stopSpeaking();
      stop(true);
      setHandsFree(false);
    });
    return () => sub.remove();
  }, [stop]);

  const status =
    voice.state === 'listening' ? 'Listening… speak now' : voice.state === 'working' ? 'Working out what you said…' : reading ? 'Reading aloud…' : message;

  return (
    <View style={styles.box}>
      <View style={styles.row}>
        <IconButton
          name={reading ? 'stop-circle-outline' : 'volume-high-outline'}
          label={reading ? 'Stop reading' : 'Read the question aloud'}
          onPress={() => {
            if (!reading) return read(textToRead, false);
            stopSpeaking();
            setReading(false);
          }}
        />
        <View>
          {voice.state === 'listening' && <View style={[styles.pulse, { transform: [{ scale: 1 + voice.level * 0.5 }] }]} />}
          <IconButton
            name={voice.state === 'listening' ? 'stop' : 'mic-outline'}
            label={voice.state === 'listening' ? 'Stop listening' : 'Answer by voice'}
            color={voice.state === 'listening' ? colors.danger : colors.text}
            disabled={voice.state === 'working'}
            onPress={() => (voice.state === 'listening' ? stop() : start())}
          />
        </View>
        <View style={{ flex: 1 }} />
        <Chip
          label={handsFree ? 'Hands-free on' : 'Hands-free'}
          selected={handsFree}
          onPress={() => {
            setMessage(null);
            if (handsFree) {
              stopSpeaking();
              stop(true);
              setReading(false);
            }
            setHandsFree(!handsFree);
          }}
        />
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
  box: { backgroundColor: colors.card, borderRadius: 14, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border, paddingHorizontal: space(2), paddingVertical: space(1) },
  row: { flexDirection: 'row', alignItems: 'center', gap: space(1) },
  pulse: { position: 'absolute', width: 44, height: 44, borderRadius: 22, backgroundColor: colors.dangerSoft },
  status: { color: colors.muted, fontSize: 14, lineHeight: 20, paddingHorizontal: space(2), paddingBottom: space(2) },
}));
