// Finds questions and answer keys on exam pages.

import { chat, MODELS, VISION_TOKENS } from './groq.js';
import { halves, tilePages } from './extract.js';

const str = { type: 'string' };
const obj = (properties) => ({ type: 'object', additionalProperties: false, required: Object.keys(properties), properties });

const QUESTIONS = obj({
  questions: { type: 'array', items: obj({ n: { type: 'integer' }, page: { type: 'integer' }, stem: str, options: { type: 'array', items: str }, marks: { type: 'integer' } }) },
});

const rules = (lang, where) => `Transcribe every exam question exactly as printed. Rules:
- If a question is printed in both English and Tamil, give only the ${lang} version.
- page: ${where}
- options: the choices (A), (B), (C), (D) and (E) if printed, in order, without their letters. Leave out "Answer not known". Use [] when the question has no choices and needs a written answer.
- For match tables, put both columns in stem on separate lines and write each option as "(a)-1, (b)-2, (c)-3, (d)-4".
- If questions share a passage, repeat the passage at the start of each one's stem.
- Write every blank as exactly ____ (four underscores), however long it is printed.
- Keep statements and line breaks in stem. Put [square brackets] around underlined words. Describe a needed figure in words, inside [Figure: ].
- marks: the marks printed for that question, or 0.
- The text may come from character recognition: option letters can be wrong or missing, so use their order. Copy the words as they are; never translate, complete or improve them.
- Ignore handwritten ticks, instructions and page numbers. Do not answer or correct anything. If there are no questions, return an empty list.`;

/** The model sometimes keeps letters, or copies a match table's rows as bare numbers. */
export function cleanQuestion(q) {
  // Stray control characters show up as boxes on a phone.
  const plain = (t) => t.replace(/[\u0000-\u0008\u000B-\u001F]/g, '');
  let options = q.options
    .map((o) => plain(o).replace(/^\s*[([]?[A-Ea-e][)\].]\s+(?=\S)/, (m) => (/[A-E]/.test(m) ? '' : m)).trim())
    .filter((o) => o && !/^(answer not known|விடை தெரியவில்லை)\.?$/i.test(o));
  const matchTable = /^\s*\(?a\)/m.test(q.stem) && /^\s*\(?d\)/m.test(q.stem) && /^\s*\(?1[).]/m.test(q.stem);
  if (matchTable && options.length === 4 && options.every((o) => /^\d(\s*,?\s*\d){3}$/.test(o))) {
    options = options.map((o) => o.match(/\d/g).map((d, i) => `(${'abcd'[i]})-${d}`).join(', '));
  }
  return { ...q, stem: plain(q.stem).trim(), options };
}

/**
 * Repairs a repeated number (68, 68, 70 → 68, 69, 70) and marks questions that
 * may be misread. A lost option shifts the letters, so a key would then point
 * at the wrong answer: marked questions wait for a person instead.
 */
export function flagDoubtful(questions, fromScanText = false) {
  const qs = questions.map((q) => ({ ...q }));
  qs.forEach((q, i) => {
    if (i > 0 && q.n === qs[i - 1].n && qs[i + 1]?.n === q.n + 2) q.n += 1;
  });
  const counts = {};
  for (const q of qs) if (q.options.length) counts[q.options.length] = (counts[q.options.length] ?? 0) + 1;
  const usual = Number(Object.keys(counts).sort((a, b) => counts[b] - counts[a])[0] ?? 4);
  return qs.map((q, i) => ({
    ...q,
    doubtful:
      (q.options.length > 0 && (q.options.length !== usual || q.options.length < 4)) ||
      (fromScanText && q.options.length > 0) ||
      new Set(q.options.map((o) => o.toLowerCase())).size !== q.options.length ||
      q.options.some(badMatch) ||
      qs.some((o, k) => k !== i && o.n === q.n),
  }));
}

/** How much of a question's wording is really on its page, from 0 to 1. */
export function share(q, page) {
  const want = [...words(`${q.stem} ${q.options.join(' ')}`)];
  const has = words(page?.text ?? '');
  return want.length ? want.filter((w) => has.has(w)).length / want.length : 1;
}

/** Signs of a misread option: stray symbols, or a Tamil word starting with a letter no word can start with. */
export const looksGarbled = (o) => /[@®©|~<>{}\\^]/.test(o) || /(^|[\s,;–-])[க-ஹ]\u0BCD/.test(o) || (/[\u0B80-\u0BFF]/.test(o) && /(^|\s)[a-z]{2,}/.test(o)) || !/[\p{L}\p{N}]/u.test(o);

/** Match options must use each number once: "(a)-2, (b)-2" cannot be right. */
const badMatch = (o) => {
  const ds = [...o.matchAll(/\([a-e]\)\s*-\s*(\d)/g)].map((m) => m[1]);
  return ds.length >= 3 && new Set(ds).size !== ds.length;
};

const words = (s) => new Set(s.toLowerCase().match(/[\p{L}\p{M}\p{N}]{4,}/gu) ?? []);

/** The page whose text shares most words with the question. The model's own claim only breaks ties. */
export function findPage(q, pages, claimed) {
  const want = [...words(`${q.stem} ${q.options.join(' ')}`)];
  const score = (p) => {
    const has = words(p.text);
    return want.filter((w) => has.has(w)).length + (p.index === claimed ? 0.5 : 0);
  };
  return pages.map((p) => ({ i: p.index, s: score(p) })).reduce((a, b) => (b.s > a.s ? b : a)).i;
}

/** Reads questions from a few pages: `{ index, text, scanned }`. */
export async function readQuestions(file, pages, opts) {
  try {
    return await readBatch(file, pages, opts);
  } catch (e) {
    if (!e.tooLarge) throw e;
    if (pages.length === 1) {
      // A single page is rarely too long: usually the model got stuck repeating itself, and another try works.
      if (!opts.retry) return readQuestions(file, pages, { ...opts, retry: true });
      return readBatch(file, pages, { ...opts, asText: true });
    }
    const half = Math.ceil(pages.length / 2);
    return [...(await readQuestions(file, pages.slice(0, half), opts)), ...(await readQuestions(file, pages.slice(half), opts))];
  }
}

async function readBatch(file, pages, { lang, signal, asText = false, retry = false }) {
  // The picture model garbles Tamil letters, while Tesseract reads them well. For Tamil the
  // AI therefore only arranges the recognised text, and its words are checked against the page.
  const tamil = lang === 'Tamil';
  const useText = asText || tamil || pages.every((p) => !p.scanned) || !file.image;
  const content = useText
    ? `${rules(lang, 'the number after "=== PAGE" where the question starts.')}\n\n${pages.map((p) => `=== PAGE ${p.index + 1}\n${p.text}`).join('\n\n')}`
    : [
        {
          type: 'text',
          text: `The image shows exam pages, read left to right, then top to bottom. ${rules(lang, 'the position (1 to 4) in the image of the page where the question starts.')}`,
        },
        { type: 'image_url', image_url: { url: await tilePages(file, pages.map((p) => p.index)) } },
      ];
  const { questions } = await chat({
    model: useText ? MODELS.text : MODELS.vision,
    effort: useText ? 'low' : 'none',
    schema: QUESTIONS,
    temperature: retry ? 0.6 : 0.1,
    maxTokens: useText ? 5000 : VISION_TOKENS,
    messages: [{ role: 'user', content }],
    signal,
  });
  const found = questions.map(({ page, ...q }) => {
    const claimed = useText ? page - 1 : pages[page - 1]?.index;
    const clean = cleanQuestion(q);
    return { ...clean, page: findPage(clean, pages, claimed) + 1 };
  });
  const scanText = useText && pages.some((p) => p.scanned);
  return flagDoubtful(found, scanText && !tamil).map((q) => ({
    ...q,
    doubtful: q.doubtful || (scanText && (share(q, pages.find((p) => p.index === q.page - 1)) < 0.9 || q.options.some(looksGarbled))),
  }));
}

/** Adds a subject from the exam's syllabus and a difficulty to each question. */
export async function labelQuestions(questions, subjects, { signal } = {}) {
  if (!questions.length || !subjects.length) return questions.map((q) => ({ ...q, subject: subjects[0] ?? 'General', difficulty: 'medium' }));
  const schema = obj({
    labels: { type: 'array', items: obj({ i: { type: 'integer' }, subject: { type: 'string', enum: subjects }, difficulty: { type: 'string', enum: ['easy', 'medium', 'hard'] } }) },
  });
  const list = questions.map((q, i) => `${i}. ${q.stem.replace(/\s+/g, ' ').slice(0, 260)}${q.options[0] ? ` | ${q.options.join(' / ').slice(0, 120)}` : ''}`).join('\n');
  const { labels } = await chat({
    model: MODELS.fast,
    effort: 'low',
    schema,
    maxTokens: 3000,
    messages: [{ role: 'user', content: `Label each exam question with its syllabus subject and its difficulty for a typical candidate. Return one label per question.\n\n${list}` }],
    signal,
  });
  const by = new Map(labels.map((l) => [l.i, l]));
  return questions.map((q, i) => ({ ...q, subject: by.get(i)?.subject ?? subjects[0], difficulty: by.get(i)?.difficulty ?? 'medium' }));
}

/** "B" → "B", "b/c" → "BC", "ALL" → "ABCD"; undefined when the key gives no answer. */
export function normaliseKey(raw) {
  const s = raw.toUpperCase().replace(/\s/g, '');
  if (/^(ALL|\*|BONUS)$/.test(s)) return 'ABCDE';
  const found = [...new Set(s.match(/[A-E]/g) ?? [])].sort().join('');
  return /^[A-E]([/,&]?[A-E])*$/.test(s) ? found : undefined;
}

/** Picks "12 B" pairs out of a key's text. */
export function parseKey(text) {
  const answers = {};
  for (const [, n, a] of text.matchAll(/(?<![\d.])(\d{1,3})\s*[.):\-–]?\s*\(?((?:[A-E](?:\s*[/,&]\s*[A-E])*|ALL|BONUS|\*))\)?(?![A-Za-z])/g)) {
    const key = normaliseKey(a);
    if (key && !(n in answers)) answers[n] = key;
  }
  return answers;
}

/** True when the pairs look like a real key: many of them, numbered without big gaps. */
export function looksComplete(answers) {
  const ns = Object.keys(answers).map(Number);
  return ns.length >= 10 && ns.length / (Math.max(...ns) - Math.min(...ns) + 1) > 0.95;
}

const title = (text) =>
  text.split('\n').map((l) => l.replace(/^TITLE:\s*/i, '').trim()).find((l) => /subject name|subject|paper|english|tamil|studies/i.test(l))?.slice(0, 120) ?? '';

export async function readKeyPage(file, page, { signal }) {
  if (!page.scanned || !file.image) {
    const answers = parseKey(page.text);
    if (looksComplete(answers)) return { page: page.index + 1, title: title(page.text), answers, check: [] };
  }
  if (!file.image) return null;
  const read = (url) => chat({
    model: MODELS.vision,
    effort: 'none',
    maxTokens: VISION_TOKENS,
    messages: [
      {
        role: 'user',
        content: [
          {
            type: 'text',
            text: 'This is the top or bottom half of an exam answer key, laid out in columns. First line: "TITLE: " and the subject name if it is printed. Then one line per question, as "number answer", for example "7 C", "8 B/C" or "9 ALL". Copy exactly what is typed. Slanting pen strokes after the letters are ticks, not part of the answer. If the page has no answer key, reply NONE.',
          },
          { type: 'image_url', image_url: { url } },
        ],
      },
    ],
    signal,
  });
  const parts = [];
  for (const url of await halves(file, page.index)) parts.push(await read(url));
  const text = parts.join('\n');
  const answers = parseKey(text.replace(/^TITLE:.*$/gim, ''));
  if (!Object.keys(answers).length) return null;
  // The computer's own reading is a second opinion: where the two differ, a person should look.
  const second = parseKey(page.text);
  const last = Math.max(...Object.keys(answers).map(Number));
  const check = Array.from({ length: last }, (_, i) => i + 1).filter((n) => !answers[n] || answers[n].length > 1 || (second[n] && second[n] !== answers[n]));
  return { page: page.index + 1, title: title(text), answers, check };
}
