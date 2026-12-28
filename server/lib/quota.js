// Fair use: how many AI answers, voice answers and imports one phone may ask for in a day.
// The app sends its random install id (X-Install-Id); the server keeps only counts, in memory,
// under a one-way code of that id, and forgets them after a day. Older apps without the id, or
// anyone sending made-up ids, are also held to a larger limit per network address.
import { createHash } from 'node:crypto';

const DAY = 86_400_000;
const n = (name, fallback) => {
  const v = Number(process.env[name]);
  return Number.isFinite(v) && v > 0 ? Math.floor(v) : fallback;
};

/** Requests a day, per phone and per network address. A shared Wi-Fi or mobile network can hold many phones. */
export const LIMITS = {
  ai: { phone: n('LIMIT_AI_PER_DAY', 60), address: n('LIMIT_AI_PER_ADDRESS', 300), what: 'AI answers' },
  voice: { phone: n('LIMIT_VOICE_PER_DAY', 150), address: n('LIMIT_VOICE_PER_ADDRESS', 600), what: 'voice answers' },
  import: { phone: n('LIMIT_IMPORTS_PER_DAY', 10), address: n('LIMIT_IMPORTS_PER_ADDRESS', 40), what: 'imports' },
};

export class QuotaError extends Error {
  constructor(message, retryAt) {
    super(message);
    this.status = 429;
    this.retryAt = retryAt;
  }
}

const code = (s) => createHash('sha256').update(`quota:${s}`).digest('hex').slice(0, 24);
/** A valid install id from the request, or null. */
export const installIdOf = (req) => {
  const id = String(req.headers['x-install-id'] ?? '');
  return /^[a-zA-Z0-9-]{8,64}$/.test(id) ? id : null;
};

/** Counts per key: the times of requests within the last day. */
export function createQuota(limits = LIMITS) {
  const seen = new Map();
  let lastSweep = 0;

  const sweep = (now) => {
    if (now - lastSweep < 10 * 60_000) return;
    lastSweep = now;
    for (const [k, times] of seen) {
      const kept = times.filter((t) => t > now - DAY);
      if (kept.length) seen.set(k, kept);
      else seen.delete(k);
    }
  };
  const recent = (k, now) => (seen.get(k) ?? []).filter((t) => t > now - DAY);

  /** Counts one request of this kind, or throws a QuotaError when the day's limit is used up. */
  function take(kind, { installId, address }, now = Date.now()) {
    const limit = limits[kind];
    if (!limit) return;
    sweep(now);
    const keys = [];
    if (installId) keys.push([`${kind}:p:${code(installId)}`, limit.phone]);
    keys.push([`${kind}:a:${code(address || '?')}`, installId ? limit.address : limit.phone]);
    for (const [k, max] of keys) {
      const times = recent(k, now);
      if (times.length >= max) {
        const retryAt = times[0] + DAY;
        const at = new Date(retryAt).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' });
        throw new QuotaError(`You’ve used today’s ${limit.what} (${max} a day, so everyone gets a fair share). Try again after ${at}.`, retryAt);
      }
    }
    for (const [k] of keys) seen.set(k, [...recent(k, now), now]);
  }

  return { take, size: () => seen.size };
}
