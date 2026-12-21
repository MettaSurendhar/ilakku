// Starts the import server and Expo together: npm run dev

import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const server = path.join(root, 'server');
const token = path.join(root, '.env.development.local');

if (!existsSync(path.join(server, 'node_modules'))) {
  console.log('Installing the server’s packages (first run only)…');
  await new Promise((ok, no) => spawn('npm install', { cwd: server, stdio: 'inherit', shell: true }).on('exit', (c) => (c ? no(new Error('npm install failed')) : ok())));
}

const api = spawn(process.execPath, ['--env-file-if-exists=../.env.local', 'index.js'], { cwd: server, stdio: ['ignore', 'inherit', 'inherit'] });

api.on('exit', (code) => {
  if (code) console.error('The import server stopped. Studying still works; imports and AI do not.');
});

// Expo reads the token when it starts, so the server has to write it first.
for (let i = 0; i < 40 && !existsSync(token); i++) await sleep(250);

const expo = spawn(`npx expo start ${process.argv.slice(2).join(' ')}`.trim(), { cwd: root, stdio: 'inherit', shell: true });
const stop = () => api.kill();
expo.on('exit', (code) => {
  stop();
  process.exit(code ?? 0);
});
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
