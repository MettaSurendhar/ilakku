// Words to look for, and where they are in a page.

const COMMON = new Set(
  `the and for are was were with that this from which following statement statements correct incorrect true false about
  choose match pair pairs option options answer answers question both only given below above has have had its into who what
  when where why how does did not one two three four consider identify assertion reason explanation passage column known
  among been being than then they their there these those will would can could should may might called`.split(/\s+/),
);

/** Splits a query into words. `significant` drops common words, for finding pages that help with a question. */
export function searchTerms(query: string, significant = false): string[] {
  const words = query.toLowerCase().normalize('NFC').match(/[\p{L}\p{M}\p{N}]+/gu) ?? [];
  const kept = significant ? words.filter((w) => w.length >= 4 && !COMMON.has(w)) : words;
  return [...new Set(kept)].slice(0, 24);
}

export interface Segment {
  text: string;
  hit: boolean;
}

/** Cuts text into matching and other parts, for highlighting. */
export function highlight(text: string, terms: string[]): Segment[] {
  const usable = terms.filter(Boolean).sort((a, b) => b.length - a.length);
  if (!usable.length) return [{ text, hit: false }];
  const re = new RegExp(`(${usable.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})`, 'giu');
  return text
    .split(re)
    .map((part, i) => ({ text: part, hit: i % 2 === 1 }))
    .filter((s) => s.text !== '');
}

/** A short piece of the page around the first match. */
export function snippet(text: string, terms: string[], length = 150): string {
  const flat = text.replace(/\s+/g, ' ').trim();
  const lower = flat.toLowerCase();
  const at = terms.map((t) => lower.indexOf(t)).filter((i) => i >= 0);
  const first = at.length ? Math.min(...at) : 0;
  let start = Math.max(0, first - Math.floor(length / 3));
  if (start > 0) start = flat.indexOf(' ', start) + 1 || start;
  const end = Math.min(flat.length, start + length);
  return `${start > 0 ? '… ' : ''}${flat.slice(start, end).trim()}${end < flat.length ? ' …' : ''}`;
}
