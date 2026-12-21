import { setAudioModeAsync } from 'expo-audio';
import * as Speech from 'expo-speech';
import { isTamil } from '../domain/voiceCommand';

const MAX_PART = 3000; // Android refuses longer pieces.

/** Splits text into pieces of one language each, so Tamil and English both get the right voice. */
export function speechParts(text: string): { text: string; language: string }[] {
  const parts: { text: string; language: string }[] = [];
  for (const sentence of text.match(/[^.?!\n]+[.?!\n]*\s*/g) ?? []) {
    const language = isTamil(sentence) ? 'ta-IN' : 'en-IN';
    const last = parts[parts.length - 1];
    if (last && last.language === language && last.text.length + sentence.length < MAX_PART) last.text += sentence;
    else for (let i = 0; i < sentence.length; i += MAX_PART) parts.push({ text: sentence.slice(i, i + MAX_PART), language });
  }
  return parts.filter((p) => /[\p{L}\p{N}]/u.test(p.text));
}

let current = 0;

/** Reads text aloud, replacing anything being read. `onEnd` is told whether it finished or was cut short. */
export async function speak(text: string, opts: { rate?: number; onEnd?: (finished: boolean) => void } = {}): Promise<void> {
  const mine = ++current;
  await Speech.stop();
  // After recording, iOS keeps sound in the quiet earpiece until this is switched back.
  await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true }).catch(() => undefined);
  if (mine !== current) return opts.onEnd?.(false);
  const parts = speechParts(text);
  if (!parts.length) return opts.onEnd?.(true);
  let ended = false;
  const end = (finished: boolean) => {
    if (ended) return;
    ended = true;
    opts.onEnd?.(finished && mine === current);
  };
  parts.forEach((p, i) =>
    Speech.speak(p.text, {
      language: p.language,
      rate: opts.rate ?? 1,
      onDone: i === parts.length - 1 ? () => end(true) : undefined,
      onStopped: () => end(false),
      onError: () => end(false),
    }),
  );
}

export function stopSpeaking(): void {
  current += 1;
  Speech.stop();
}
