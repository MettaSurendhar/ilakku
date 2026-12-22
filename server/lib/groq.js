// Groq client. Requests to one model run one at a time, and wait when Groq says
// a per-minute limit is reached. People waiting go ahead of background imports.

const URL = 'https://api.groq.com/openai/v1';

export const MODELS = {
  text: process.env.GROQ_MODEL || 'openai/gpt-oss-120b',
  fast: process.env.GROQ_FAST_MODEL || 'openai/gpt-oss-20b',
  vision: process.env.GROQ_VISION_MODEL || 'qwen/qwen3.8-27b',
  voice: process.env.GROQ_VOICE_MODEL || 'whisper-large-v3-turbo',
};

/** The free plan refuses picture requests expected to write more than 1,000 tokens. Raise this on a paid plan. */
export const VISION_TOKENS = Number(process.env.GROQ_VISION_TOKENS || 950);

export class AiError extends Error {
  constructor(message, { status = 502, retryAt, tooLarge = false } = {}) {
    super(message);
    this.status = status;
    /** Set when the daily quota is used up: the time at which to try again. */
    this.retryAt = retryAt;
    /** Set when the request alone is over a per-minute limit, so waiting cannot help. */
    this.tooLarge = tooLarge;
  }
}

/**
 * API keys, from GROQ_API_KEYS (separated by commas, spaces or new lines) and GROQ_API_KEY.
 * When one key reaches a limit, the next is used.
 */
export const keys = () =>
  [...new Set(`${process.env.GROQ_API_KEYS ?? ''} ${process.env.GROQ_API_KEY ?? ''}`.split(/[\s,;]+/).filter((k) => k.length > 10))];
export const hasKey = () => keys().length > 0;

/** When each key may be used again for each model; a key Groq rejected is not used again. */
const blocked = new Map();
const rejected = new Set();
const slot = (key, model) => `${key}|${model}`;
/** For tests. */
export const resetKeys = () => {
  blocked.clear();
  rejected.clear();
};
const NO_KEY = 'No Groq key is set. Add GROQ_API_KEYS to .env.local and restart the server.';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** "2m59.56s", "14m24s", "997ms" → milliseconds. */
export function parseWait(s) {
  if (!s) return undefined;
  const unit = { h: 3600e3, m: 60e3, s: 1e3, ms: 1 };
  let ms = 0;
  let found = false;
  for (const [, n, u] of String(s).matchAll(/([\d.]+)(ms|h|m|s)/g)) {
    ms += Number(n) * unit[u];
    found = true;
  }
  return found ? Math.ceil(ms) : undefined;
}

const queues = new Map();
function enqueue(model, urgent, task) {
  let q = queues.get(model);
  if (!q) queues.set(model, (q = { busy: false, urgent: [], normal: [] }));
  return new Promise((resolve, reject) => {
    (urgent ? q.urgent : q.normal).push({ task, resolve, reject });
    pump(q);
  });
}
async function pump(q) {
  if (q.busy) return;
  const next = q.urgent.shift() ?? q.normal.shift();
  if (!next) return;
  q.busy = true;
  try {
    next.resolve(await next.task());
  } catch (e) {
    next.reject(e);
  }
  q.busy = false;
  pump(q);
}

async function request(path, makeInit, { model, urgent, signal }) {
  // Someone waiting on a screen should hear quickly that the limit is reached.
  const maxWait = urgent ? 20e3 : 5 * 60e3;
  let daily = false;
  for (let attempt = 0; ; attempt++) {
    signal?.throwIfAborted();
    const usable = keys().filter((k) => !rejected.has(k));
    if (!usable.length) throw new AiError(hasKey() ? 'Groq rejected every API key. Check GROQ_API_KEYS in .env.local.' : NO_KEY, { status: hasKey() ? 401 : 503 });
    const now = Date.now();
    const key = usable.find((k) => (blocked.get(slot(k, model)) ?? 0) <= now);
    if (!key) {
      // Every key is resting: wait for the first one to be free, unless that takes too long.
      const soonest = Math.min(...usable.map((k) => blocked.get(slot(k, model)) ?? now));
      if (daily || soonest - now > maxWait || attempt >= 24) {
        throw new AiError(daily ? 'Today’s free Groq limit is used up on every key.' : 'Groq is busy with your other requests. Try again in a minute.', { status: 429, retryAt: soonest + 1000 });
      }
      await sleep(soonest - now + 300);
      continue;
    }
    let res;
    try {
      res = await fetch(URL + path, { ...makeInit(key), signal: AbortSignal.timeout(120e3) });
    } catch (e) {
      if (attempt >= 3) throw new AiError('Could not reach Groq. Check the computer’s internet connection.');
      await sleep(2000 * (attempt + 1));
      continue;
    }
    if (res.ok) return res.json();
    const body = await res.json().catch(() => ({}));
    const message = body.error?.message ?? `Groq answered ${res.status}`;
    if (process.env.GROQ_DEBUG) console.log(res.status, message.slice(0, 260));
    if (res.status === 429) {
      const [, max, asked] = /Limit (\d+),.*Requested (\d+)/.exec(message) ?? [];
      if (Number(asked) > Number(max)) throw new AiError('This part is too long for the free Groq limit.', { status: 413, tooLarge: true });
      const wait = parseWait(/try again in ([\d.hms]+)/.exec(message)?.[1]) ?? Number(res.headers.get('retry-after') ?? 20) * 1000;
      daily ||= /per day|RPD|TPD|ASD/.test(message);
      // Rest this key for this model and try the next one at once.
      blocked.set(slot(key, model), Date.now() + wait + 300);
      continue;
    }
    if (res.status === 401) {
      rejected.add(key);
      console.warn(`Groq rejected the key ending ${key.slice(-4)}. Using the others.`);
      continue;
    }
    // Structured output occasionally fails validation; the same request usually works again.
    if ((res.status >= 500 || body.error?.code === 'json_validate_failed') && attempt < 3) {
      await sleep(1500 * (attempt + 1));
      continue;
    }
    throw new AiError(message, { status: 502 });
  }
}

/** Runs a chat request. With `schema`, returns the parsed object; otherwise the text. */
export function chat({ model, messages, schema, maxTokens = 2500, effort, temperature = 0.1, urgent = false, signal }) {
  if (!hasKey()) throw new AiError(NO_KEY, { status: 503 });
  return enqueue(model, urgent, async () => {
    const json = await request(
      '/chat/completions',
      (key) => ({
        method: 'POST',
        headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model,
          messages,
          temperature,
          max_completion_tokens: maxTokens,
          ...(effort && { reasoning_effort: effort }),
          ...(schema && { response_format: { type: 'json_schema', json_schema: { name: 'result', strict: true, schema } } }),
        }),
      }),
      { model, urgent, signal },
    );
    const choice = json.choices[0];
    if (choice.finish_reason === 'length') throw new AiError('The AI answer was cut off.', { status: 502, tooLarge: true });
    return schema ? JSON.parse(choice.message.content) : choice.message.content;
  });
}

/** Whisper sometimes repeats its hint instead of what was said. */
export function echoesHint(text, hint) {
  const w = (s) => s.toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) ?? [];
  const said = w(text);
  const known = new Set(w(hint ?? ''));
  return said.length >= 8 && said.filter((x) => known.has(x)).length / said.length > 0.7;
}

export async function transcribe(audio, opts) {
  const text = await transcribeOnce(audio, opts);
  return echoesHint(text, opts.prompt) ? transcribeOnce(audio, { ...opts, prompt: undefined }) : text;
}

function transcribeOnce(audio, { filename, language, prompt }) {
  if (!hasKey()) throw new AiError(NO_KEY, { status: 503 });
  return enqueue(MODELS.voice, true, async () => {
    const json = await request(
      '/audio/transcriptions',
      (key) => {
        const form = new FormData();
        form.append('file', new Blob([audio]), filename);
        form.append('model', MODELS.voice);
        form.append('temperature', '0');
        if (language) form.append('language', language);
        if (prompt) form.append('prompt', prompt);
        return { method: 'POST', headers: { Authorization: `Bearer ${key}` }, body: form };
      },
      { model: MODELS.voice, urgent: true },
    );
    return json.text.trim();
  });
}
