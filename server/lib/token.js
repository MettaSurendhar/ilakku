// The app and the server share a random token, so other devices on the Wi-Fi
// cannot spend your Groq quota. It is kept in .env.development.local, which git
// ignores and Expo reads.

import { randomBytes } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';

const FILE = path.resolve(import.meta.dirname, '../../.env.development.local');
const NAME = 'EXPO_PUBLIC_SERVER_TOKEN';

export async function accessToken() {
  if (process.env.SERVER_TOKEN) return process.env.SERVER_TOKEN;
  const text = await fs.readFile(FILE, 'utf8').catch(() => '');
  const found = new RegExp(`^${NAME}=(\\S+)`, 'm').exec(text)?.[1];
  if (found) return found;
  const token = randomBytes(24).toString('hex');
  await fs.writeFile(FILE, `${text}${text && !text.endsWith('\n') ? '\n' : ''}# Made by the import server. Development only.\n${NAME}=${token}\n`);
  return token;
}
