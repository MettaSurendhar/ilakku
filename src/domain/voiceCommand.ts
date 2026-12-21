// Turns what someone said during a test into an action. Speech recognition
// writes single letters as words ("bee", "see"), so those are accepted too.

export type VoiceCommand =
  | { type: 'choose'; option: number }
  | { type: 'not_known' | 'next' | 'previous' | 'repeat' | 'mark' | 'submit' | 'stop' }
  | { type: 'go'; question: number };

const LETTER_WORDS: string[][] = [
  ['a', 'ay', 'hey', 'eh', 'aye', 'ஏ', 'first', 'one', '1'],
  ['b', 'be', 'bee', 'bi', 'பி', 'second', 'two', '2'],
  ['c', 'see', 'sea', 'si', 'சி', 'third', 'three', '3'],
  ['d', 'dee', 'di', 'the', 'டி', 'fourth', 'four', '4'],
];
/** Said alone, these are everyday words rather than letters, so they need "option" in front. */
const NEEDS_OPTION = new Set(['the', 'first', 'second', 'third', 'fourth']);

const PHRASES: [Exclude<VoiceCommand['type'], 'choose' | 'go'>, RegExp][] = [
  ['not_known', /\b(answer )?not known\b|\b(i )?(don'?t|do not) know\b|தெரியவில்லை|தெரியாது/],
  ['previous', /\b(previous|go back|back|last question)\b|முந்தைய|பின்னால்/],
  ['mark', /\b(mark|bookmark|review later|for review)\b|குறி/],
  ['submit', /\b(submit|finish)( the| my)?( test| exam)?\b|சமர்ப்பி/],
  ['repeat', /\b(repeat|again|read (it|that|again)|say (it|that) again)\b|மீண்டும்|திரும்ப/],
  ['next', /\b(next|skip|continue|go on)\b|அடுத்த/],
  ['stop', /\b(stop|pause|quiet|voice off)\b|நிறுத்து/],
];

const clean = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFC')
    .replace(/[’]/g, "'")
    .replace(/[^\p{L}\p{M}\p{N}' ]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();

function letterIndex(word: string, count: number): number {
  return LETTER_WORDS.findIndex((words, i) => i < count && words.includes(word));
}

export function parseVoiceCommand(said: string, options: string[] = []): VoiceCommand | null {
  const text = clean(said);
  if (!text) return null;

  // Saying an option's own words picks it. This goes first, so an option such as "Stop" still works.
  const spoken = options.map(clean);
  const exact = spoken.findIndex((o) => o === text);
  if (exact >= 0 && text.length > 1) return { type: 'choose', option: exact };

  const go = /\b(?:question|go to|number)(?: number)? (\d{1,3})\b|கேள்வி (\d{1,3})/.exec(text);
  if (go) return { type: 'go', question: Number(go[1] ?? go[2]) };

  const named = /(?:\b(?:option|answer|answer is|choose|select)|விருப்பம்|விடை) (?:is |letter )?([\p{L}\p{M}\p{N}]+)$/u.exec(text);
  if (named) {
    const i = letterIndex(named[1], options.length);
    if (i >= 0) return { type: 'choose', option: i };
  }

  const meant = PHRASES.filter(([, re]) => re.test(text));
  // Several commands at once is background talk or a recognition slip, so nothing is done.
  if (meant.length > 2) return null;
  if (meant.length) return { type: meant[0][0] };

  const alone = letterIndex(text, options.length);
  if (alone >= 0 && !NEEDS_OPTION.has(text)) return { type: 'choose', option: alone };

  // Part of exactly one option, such as "Jupiter" for "The planet Jupiter".
  if (text.length >= 4) {
    const hits = spoken.flatMap((o, i) => (o.includes(text) || (o.length >= 4 && text.includes(o)) ? [i] : []));
    if (hits.length === 1) return { type: 'choose', option: hits[0] };
  }
  return null;
}

const LETTERS = 'ABCDEFGH';

/** Makes printed text sound right: blanks, brackets and match pairs are said in words. */
export function toSpeech(text: string): string {
  return text
    .replace(/_{2,}/g, ' blank ')
    .replace(/\[(?=\p{L}{2,})([^\]]+)\]/gu, '$1')
    .replace(/\[([A-Z])\]/g, '$1')
    .replace(/\(([a-e])\)\s*-\s*(\d)/g, '$1 with $2')
    .replace(/\s[–—-]\s/g, ', ')
    .replace(/Rs\.\s?/g, 'rupees ')
    .replace(/\n+/g, '. ')
    .replace(/([.:?!,])\s*\./g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

export function questionToSpeech(n: number, stem: string, options: string[] = []): string {
  return [`Question ${n}.`, toSpeech(stem), ...options.map((o, i) => `Option ${LETTERS[i]}. ${toSpeech(o)}.`)].join(' ');
}

export const isTamil = (text: string) => /[\u0B80-\u0BFF]/.test(text);
