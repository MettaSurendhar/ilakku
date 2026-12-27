import Constants from 'expo-constants';
import type { Difficulty } from '../domain/types';
import type { AnswerKey, DocKind } from './library';

// Client for the import and AI server (server/ in this repository). In
// development it runs on the same computer as Expo, so its address is known.

const PORT = 8787;

export class ServerError extends Error {
  constructor(message: string, readonly status = 0, readonly retryAt?: number) {
    super(message);
  }
}

let override: { url: string | null; token: string | null } = { url: null, token: null };
export function setServer(url: string | null, token: string | null): void {
  override = { url: url?.trim().replace(/\/+$/, '') || null, token: token?.trim() || null };
}

export function serverUrl(): string | null {
  if (override.url) return override.url;
  // Installed builds have the hosted server's address built in.
  if (process.env.EXPO_PUBLIC_SERVER_URL) return process.env.EXPO_PUBLIC_SERVER_URL.replace(/\/+$/, '');
  const host = Constants.expoConfig?.hostUri?.split(':')[0];
  return host ? `http://${host}:${PORT}` : null;
}
const headers = () => ({ Authorization: `Bearer ${override.token ?? process.env.EXPO_PUBLIC_SERVER_TOKEN ?? ''}` });

const OFFLINE = process.env.EXPO_PUBLIC_SERVER_URL
  ? 'Can’t reach the Ilakku server. Check your internet. If it was idle, it can take a minute to wake up.'
  : __DEV__
    ? 'Can’t reach the import server. Start it on your computer with "npm run dev", and keep the phone on the same Wi-Fi.'
    : // A shared build with no server set: say what is missing, not how a developer runs it.
      'Imports, AI and voice answers aren’t available in this version. Everything else works offline.';

async function call<T>(path: string, init: RequestInit = {}, timeoutMs = 90_000): Promise<T> {
  const base = serverUrl();
  if (!base) throw new ServerError(OFFLINE);
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeoutMs);
  let status: number;
  let text: string;
  try {
    const res = await fetch(base + path, { ...init, headers: { ...headers(), ...(init.headers as Record<string, string>) }, signal: ctl.signal });
    status = res.status;
    text = await res.text();
  } catch {
    throw new ServerError(OFFLINE);
  } finally {
    clearTimeout(timer);
  }
  return parse<T>(status, text);
}

function parse<T>(status: number, text: string): T {
  let body: { error?: string; retryAt?: number } = {};
  try {
    body = JSON.parse(text);
  } catch {
    throw new ServerError('The server gave an unexpected answer.', status);
  }
  if (status < 200 || status >= 300) throw new ServerError(body.error ?? 'The server had a problem.', status, body.retryAt);
  return body as T;
}

const post = <T>(path: string, value: unknown) =>
  call<T>(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(value) });

// A free host that has gone to sleep needs time to wake, so the first check waits longer.
export const checkServer = () => call<{ ok: boolean; ai: boolean }>('/health', {}, process.env.EXPO_PUBLIC_SERVER_URL ? 60_000 : 5000);

export interface ServerQuestion {
  n: number;
  stem: string;
  options: string[];
  marks: number;
  page: number;
  subject: string;
  difficulty: Difficulty;
  doubtful?: boolean;
}

export interface ServerJob {
  id: string;
  kind: DocKind;
  status: 'running' | 'paused' | 'failed' | 'done';
  message: string;
  error: string | null;
  retryAt: number | null;
  unit: string;
  total: number;
  pagesDone: number;
  batchesDone: number;
  batchesTotal: number;
  questionsDone: number;
  pages: { page: number; text: string; scanned: boolean }[];
  questions: ServerQuestion[];
  keys: AnswerKey[];
}

/**
 * Sends a file as a form, with progress. This works in every React Native
 * version, unlike File.upload, which older Expo Go apps do not have.
 */
function sendFile(url: string, uri: string, name: string, onProgress?: (share: number) => void): Promise<{ status: number; body: string }> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', url);
    xhr.setRequestHeader('Authorization', headers().Authorization);
    xhr.timeout = 10 * 60_000;
    if (onProgress) xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(e.loaded / e.total);
    xhr.onload = () => resolve({ status: xhr.status, body: xhr.responseText });
    xhr.onerror = () => reject(new ServerError('The upload stopped. Check that the phone and computer are on the same Wi-Fi, then try again.'));
    xhr.ontimeout = () => reject(new ServerError('The upload took too long. Try a smaller file or a stronger Wi-Fi signal.'));
    const form = new FormData();
    // React Native reads the file from `uri` itself.
    form.append('file', { uri, name, type: 'application/octet-stream' } as unknown as Blob);
    xhr.send(form);
  });
}

export async function uploadFile(
  file: { uri: string; name: string },
  opts: { kind: DocKind; lang: string; questionLang: 'eng' | 'tam'; subjects: string[] },
  onProgress: (share: number) => void,
): Promise<ServerJob> {
  const base = serverUrl();
  if (!base) throw new ServerError(OFFLINE);
  // Fails within seconds when the server is off, instead of after a long upload attempt.
  await checkServer();
  const query = [
    ['kind', opts.kind], ['name', file.name], ['lang', opts.lang], ['questionLang', opts.questionLang],
    ...opts.subjects.map((s) => ['subject', s]),
  ].map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&');
  const result = await sendFile(`${base}/jobs?${query}`, file.uri, file.name, onProgress);
  return parse<ServerJob>(result.status, result.body);
}

export const getJob = (id: string, pagesFrom: number, questionsFrom: number) =>
  call<ServerJob>(`/jobs/${id}?pagesFrom=${pagesFrom}&questionsFrom=${questionsFrom}`, {}, 20_000);
export const retryJob = (id: string) => call<ServerJob>(`/jobs/${id}/retry`, { method: 'POST' }, 10_000);
export const deleteJob = (id: string) => call<{ ok: boolean }>(`/jobs/${id}`, { method: 'DELETE' }, 10_000);

export interface Passage {
  title: string;
  page: number;
  text: string;
}
type Lang = 'eng' | 'tam';

export const aiExplain = (input: {
  question: { stem: string; options?: string[]; correct?: number[]; answer?: string };
  passages: Passage[];
  lang: Lang;
}) => post<{ explanation: string; used: number[]; keyLooksWrong: boolean }>('/ai/explain', input);

export interface GeneratedQuestion {
  stem: string;
  options: string[];
  answer: number;
  explanation: string;
  source: number;
  quote: string;
  subject: string;
  difficulty: Difficulty;
}
export const aiGenerate = (input: { passages: Passage[]; count: number; difficulty?: Difficulty; subjects: string[]; lang: Lang }) =>
  post<{ questions: GeneratedQuestion[] }>('/ai/generate', input);

export const aiGrade = (input: { question: string; maxMarks: number; answer: string; passages: Passage[]; lang: Lang }) =>
  post<{
    marks: number;
    criteria: { name: string; score: number; comment: string }[];
    strengths: string[];
    improvements: string[];
    outline: string[];
    used: number[];
  }>('/ai/grade', input);

export async function transcribe(uri: string, opts: { lang?: Lang; hint?: string }): Promise<string> {
  const base = serverUrl();
  if (!base) throw new ServerError(OFFLINE);
  const query = [opts.lang && `lang=${opts.lang}`, opts.hint && `hint=${encodeURIComponent(opts.hint)}`].filter(Boolean).join('&');
  const result = await sendFile(`${base}/voice?${query}`, uri, 'speech.m4a');
  return parse<{ text: string }>(result.status, result.body).text;
}

/** Sends a batch of usage records. Short timeout: it is never worth waiting for. */
export const sendUsage = (batch: unknown) => call<{ ok: boolean }>('/usage', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(batch) }, 15_000);

/** The few usage numbers anyone may see; `ready` is false until enough people use the app. */
export interface UsageTotals {
  ready: boolean;
  showFrom?: number;
  installs?: number;
  activeWeek?: number;
  topFeatures?: string[];
}
export const getUsageTotals = () => call<UsageTotals>('/usage/totals', {}, 20_000);

/** The full usage log, for the owner. Opens only with the usage key. */
export interface UsageLog {
  totalInstalls: number;
  active: { today: number; week: number; month: number };
  events: number;
  minutes: number;
  daily: { day: string; active: number; new: number }[];
  features: { name: string; uses: number; installs: number }[];
  devices: [string, number][];
  os: [string, number][];
  versions: [string, number][];
  themes: [string, number][];
  locales: [string, number][];
  timezones: [string, number][];
  recent: { install_id: string; name: string; props: Record<string, string | number>; at: number; device: string }[];
}
const keyed = (key: string) => ({ headers: { 'X-Usage-Key': key } });
export const getUsageLog = (key: string) => call<UsageLog>('/usage/log', keyed(key), 30_000);

/** The usage log as CSV text, for keeping as proof. */
export async function getUsageCsv(key: string): Promise<string> {
  const base = serverUrl();
  if (!base) throw new ServerError(OFFLINE);
  const res = await fetch(`${base}/usage/log.csv`, { headers: { ...headers(), 'X-Usage-Key': key } }).catch(() => {
    throw new ServerError(OFFLINE);
  });
  if (!res.ok) throw new ServerError(res.status === 403 ? 'That usage key is not right.' : 'The server had a problem.', res.status);
  return res.text();
}

/** Stops counting this phone in the usage numbers, or counts it again. */
export const setUsageCounted = (installId: string, counted: boolean) => post<{ ok: boolean; counted: boolean }>('/usage/leave-out', { install_id: installId, counted });

/** The latest release of the app, as published from the Usage screen. Release 0 means none yet. */
export interface AppRelease {
  release: number;
  version: string;
  notes: string[];
  /** Set when the update needs a new APK; empty when it comes over the air. */
  apk_url: string | null;
  published_at: string | null;
}
export const getRelease = () => call<AppRelease>('/release', {}, 60_000);
/** Publishes a release to every app. Needs the usage key. */
export const publishRelease = (key: string, r: { release: number; version: string; notes: string[]; apk_url: string | null }) =>
  call<AppRelease>('/release', { method: 'POST', headers: { 'X-Usage-Key': key, 'Content-Type': 'application/json' }, body: JSON.stringify(r) }, 30_000);
