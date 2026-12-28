// Usage records sent to the Ilakku server: which features are used, on what kind of device.
// Anonymous: a random id made on this phone, no names, answers or question text. Can be
// turned off in Settings, which also drops anything not yet sent. PRIVACY.md says the same for users.
import Constants from 'expo-constants';
import * as Device from 'expo-device';
import type { SQLiteDatabase } from 'expo-sqlite';
import { AppState, Platform } from 'react-native';
import { getSetting, setSetting } from './library';
import { sendUsage, setInstallId } from './server';

type Props = Record<string, string | number | boolean>;
interface Pending {
  name: string;
  props: Props;
  at: number;
}

const MAX_QUEUE = 300;
const FLUSH_MS = 20_000;

let db: SQLiteDatabase | null = null;
let installId: string | null = null;
let queue: Pending[] = [];
let enabled = true;
let theme = '';
let timer: ReturnType<typeof setTimeout> | null = null;
let sending = false;
/** When the app last came to the front, for time spent in it. */
let frontSince = Date.now();

const newId = () => 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (ch) => ((ch === 'x' ? Math.random() * 16 : (Math.random() * 4) | 8) | 0).toString(16));

/** Starts usage records for this launch. Call once, after settings are loaded. */
export async function startUsage(database: SQLiteDatabase, options: { enabled: boolean; theme: string }): Promise<void> {
  db = database;
  enabled = options.enabled;
  theme = options.theme;
  installId = await getSetting(database, 'install_id');
  if (!installId) {
    installId = newId();
    await setSetting(database, 'install_id', installId);
  }
  setInstallId(installId);
  try {
    queue = JSON.parse((await getSetting(database, 'usage_queue')) ?? '[]');
  } catch {
    queue = [];
  }
  frontSince = Date.now();
  AppState.addEventListener('change', (s) => {
    if (s === 'active') frontSince = Date.now();
    if (s === 'background') {
      const seconds = Math.round((Date.now() - frontSince) / 1000);
      if (seconds >= 2) track('app_session', { seconds });
      flush();
    }
  });
  track('app_open');
}

export function setUsageEnabled(on: boolean): void {
  enabled = on;
  if (!on) {
    queue = [];
    save();
  }
}

/** This phone's random install id, made on first launch. */
export const getInstallId = () => installId;

export function setUsageTheme(t: string): void {
  theme = t;
}

/** Notes that a feature was used. Details are short values only, never what the learner wrote. */
export function track(name: string, props: Props = {}): void {
  if (!enabled) return;
  queue.push({ name, props, at: Date.now() });
  if (queue.length > MAX_QUEUE) queue = queue.slice(-MAX_QUEUE);
  save();
  if (!timer) timer = setTimeout(flush, FLUSH_MS);
}

function save() {
  if (db) setSetting(db, 'usage_queue', JSON.stringify(queue)).catch(() => undefined);
}

function device() {
  return {
    os: Platform.OS,
    os_version: Device.osVersion ?? String(Platform.Version),
    brand: Device.brand ?? Device.manufacturer ?? '',
    model: Device.modelName ?? '',
    kind: Device.deviceType === Device.DeviceType.TABLET ? 'tablet' : Device.deviceType === Device.DeviceType.PHONE ? 'phone' : 'other',
    real_device: Device.isDevice,
    app_version: Constants.expoConfig?.version ?? '',
    theme,
    locale: Intl.DateTimeFormat().resolvedOptions().locale,
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
  };
}

/** Sends what is waiting. Kept for later when the server cannot be reached. */
export async function flush(): Promise<void> {
  if (timer) clearTimeout(timer);
  timer = null;
  if (!enabled || sending || !installId || queue.length === 0) return;
  sending = true;
  const batch = queue.slice(0, 200);
  try {
    await sendUsage({ install_id: installId, device: device(), events: batch });
    queue = queue.slice(batch.length);
    save();
  } catch {
    // Offline or the server is asleep: try again with the next record.
  } finally {
    sending = false;
  }
}
