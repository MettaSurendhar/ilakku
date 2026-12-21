import { parseVoiceCommand, toSpeech } from './voiceCommand';

// One turn of a quiz taken by voice: the app asks, the user answers, the app
// repeats the answer back and waits for "yes" before moving on.

const LETTERS = 'ABCDEFGH';

export interface QuizTurn {
  index: number;
  count: number;
  options: string[];
  /** The option heard but not yet confirmed. */
  pending: number | null;
  /** Waiting for "yes" to submit the test. */
  confirmingSubmit: boolean;
  canSayNotKnown: boolean;
}

export type QuizEffect =
  | { type: 'answer'; option: number }
  | { type: 'not_known' | 'mark' | 'submit' | 'stop' }
  | { type: 'move'; to: number };

export interface QuizReply {
  /** Said aloud. */
  say: string;
  /** What to do, after confirmation where needed. */
  effect: QuizEffect | null;
  pending: number | null;
  confirmingSubmit: boolean;
  /** False when the turn ends without listening again (the question changes, or the quiz stops). */
  listen: boolean;
}

const YES = /\b(yes|yeah|yep|yup|correct|right|confirm|okay|ok|sure|done)\b|ஆம்|ஆமாம்|சரி/;
const NO = /\b(no|nope|wrong|change|not that)\b|இல்லை|வேண்டாம்/;

export function askQuestion(n: number, count: number, stem: string, options: string[], first = false): string {
  const parts = [`Question ${n} of ${count}.`, toSpeech(stem), ...options.map((o, i) => `${LETTERS[i]}. ${toSpeech(o)}.`)];
  parts.push(first ? 'Say the letter of your answer, or not known, or next.' : 'Your answer?');
  return parts.join(' ');
}

/** Decides what to do with what was said. Returns null when it was not understood. */
export function voiceTurn(said: string, t: QuizTurn): QuizReply | null {
  const text = said.toLowerCase();
  const base = { pending: null, confirmingSubmit: false };
  const last = t.index === t.count - 1;
  const after = last ? ' That was the last question. Say submit to finish, or previous.' : '';
  const next: QuizEffect | null = last ? null : { type: 'move', to: t.index + 1 };

  if (t.confirmingSubmit) {
    if (YES.test(text)) return { ...base, say: 'Submitting your test.', effect: { type: 'submit' }, listen: false };
    if (NO.test(text)) return { ...base, say: 'Okay, not submitted.', effect: null, listen: true };
  }

  if (t.pending !== null) {
    if (YES.test(text) && !NO.test(text)) {
      return { ...base, say: last ? after.trim() : 'Saved.', effect: { type: 'answer', option: t.pending }, listen: last };
    }
    if (NO.test(text)) {
      // "No, C" changes the answer; a plain "no" asks again.
      const rest = text.replace(NO, ' ').replace(/^[\s,.]+/, '');
      if (!parseVoiceCommand(rest, t.options)) return { ...base, say: 'Okay. Say your answer again.', effect: null, listen: true };
      said = rest;
    }
  }

  const c = parseVoiceCommand(said, t.options);
  if (!c) return null;
  switch (c.type) {
    case 'choose':
      return {
        ...base,
        pending: c.option,
        say: `${LETTERS[c.option]}, ${toSpeech(t.options[c.option] ?? '')}. Is that right? Say yes, or another letter.`,
        effect: null,
        listen: true,
      };
    case 'not_known':
      return { ...base, say: t.canSayNotKnown ? `Answer not known.${after}` : `Skipped.${after}`, effect: t.canSayNotKnown ? { type: 'not_known' } : next, listen: last };
    case 'next':
      return last ? { ...base, say: after.trim(), effect: null, listen: true } : { ...base, say: '', effect: next, listen: false };
    case 'previous':
      return t.index > 0 ? { ...base, say: '', effect: { type: 'move', to: t.index - 1 }, listen: false } : { ...base, say: 'This is the first question.', effect: null, listen: true };
    case 'go':
      return c.question >= 1 && c.question <= t.count
        ? { ...base, say: '', effect: { type: 'move', to: c.question - 1 }, listen: false }
        : { ...base, say: `There are ${t.count} questions.`, effect: null, listen: true };
    case 'mark':
      return { ...base, pending: t.pending, say: 'Marked for review.', effect: { type: 'mark' }, listen: true };
    case 'repeat':
      return { ...base, say: '', effect: { type: 'move', to: t.index }, listen: false };
    case 'submit':
      return { ...base, confirmingSubmit: true, say: 'Submit the test now? Say yes or no.', effect: null, listen: true };
    case 'stop':
      return { ...base, say: 'Voice quiz paused. Tap the microphone to carry on.', effect: { type: 'stop' }, listen: false };
  }
}
