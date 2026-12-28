import { AudioModule, RecordingPresets, setAudioModeAsync, useAudioRecorder, useAudioRecorderState } from 'expo-audio';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { transcribe } from '../data/server';
import { track } from '../data/usage';
import { stopSpeaking } from './speech';

export type VoiceState = 'idle' | 'listening' | 'working';

interface Options {
  onText: (text: string) => void;
  onProblem: (message: string) => void;
  lang?: 'eng' | 'tam';
  /** Words likely to be said, which helps recognition. */
  hint?: string;
  /** Stops by itself when the speaker goes quiet. Off for dictation, where people pause to think. */
  autoStop?: boolean;
}

const LOUD = -38; // Decibels; quieter is treated as silence.
const QUIET_MS = 1300;
const GIVE_UP_MS = 6000;

/** Records speech and turns it into text. Use inside a small component: it re-renders while recording. */
export function useVoiceInput(options: Options) {
  const recorder = useAudioRecorder({ ...RecordingPresets.HIGH_QUALITY, numberOfChannels: 1, bitRate: 64000, isMeteringEnabled: true });
  const status = useAudioRecorderState(recorder, 200);
  const [state, setState] = useState<VoiceState>('idle');
  const latest = useRef(options);
  useLayoutEffect(() => {
    latest.current = options;
  });
  const mounted = useRef(true);
  const phase = useRef<VoiceState>('idle');
  const lastLoud = useRef<number | null>(null);

  const move = (s: VoiceState) => {
    phase.current = s;
    if (mounted.current) setState(s);
  };

  const start = useCallback(async () => {
    if (phase.current !== 'idle') return;
    move('listening');
    lastLoud.current = null;
    stopSpeaking();
    try {
      const permission = await AudioModule.requestRecordingPermissionsAsync();
      if (!permission.granted) {
        move('idle');
        latest.current.onProblem('Allow microphone access in your phone’s settings to use your voice.');
        return;
      }
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      await recorder.prepareToRecordAsync();
      if (!mounted.current || (phase.current as VoiceState) !== 'listening') return;
      recorder.record();
    } catch {
      move('idle');
      latest.current.onProblem('The microphone could not be started. Try again.');
    }
  }, [recorder]);

  /** Ends the recording. With `discard`, nothing is sent. */
  const stop = useCallback(
    async (discard = false) => {
      if (phase.current !== 'listening') return;
      move(discard ? 'idle' : 'working');
      try {
        await recorder.stop();
        await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true });
        if (discard) return;
        if (!recorder.uri) throw new Error('Nothing was recorded.');
        track('voice_answer');
        const text = await transcribe(recorder.uri, { lang: latest.current.lang, hint: latest.current.hint });
        move('idle');
        if (mounted.current) latest.current.onText(text);
      } catch (e) {
        move('idle');
        if (mounted.current && !discard) latest.current.onProblem(e instanceof Error ? e.message : 'Your voice could not be read. Try again.');
      }
    },
    [recorder],
  );

  useEffect(() => {
    if (state !== 'listening' || !status.isRecording || !options.autoStop) return;
    const t = status.durationMillis;
    if ((status.metering ?? -160) > LOUD) lastLoud.current = t;
    else if (lastLoud.current !== null && t - lastLoud.current > QUIET_MS) stop();
    else if (lastLoud.current === null && t > GIVE_UP_MS) {
      stop(true);
      latest.current.onProblem('I didn’t hear anything. Tap the microphone and speak.');
    }
    if (t > 15_000) stop();
  }, [state, status, options.autoStop, stop]);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      if (phase.current === 'listening') stop(true);
    };
  }, [stop]);

  // Metering runs from about -60 (quiet room) to 0; shown as 0 to 1.
  const level = state === 'listening' ? Math.min(1, Math.max(0, ((status.metering ?? -60) + 60) / 50)) : 0;
  return { state, start, stop, level, seconds: Math.floor(status.durationMillis / 1000) };
}
