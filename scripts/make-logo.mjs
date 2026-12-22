// Makes the Ilakku logo and app icons: the letter இ (Noto Sans Tamil Bold, OFL),
// with a bullseye in the opening of its curl, since இலக்கு means "target".
//
//   node scripts/make-logo.mjs <path to a Noto Sans Tamil Bold .svg glyph file>
//
// The glyph SVG comes from scripts/glyph.py. Needs `sharp` (npm i -g sharp, or run
// from the server folder, which has it).

import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(path.resolve('server/package.json'));
const sharp = require('sharp');

const root = path.resolve(import.meta.dirname, '..');
const out = path.join(root, 'assets');
const glyph = JSON.parse(fs.readFileSync(path.join(out, 'logo', 'glyph.json'), 'utf8'));
const SIZE = 1024;
const PINK = ['#EC407A', '#AD1457'];

const defs = `<defs>
  <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${PINK[0]}"/><stop offset="1" stop-color="${PINK[1]}"/></linearGradient>
</defs>`;

/** The letter fitted into a centred box of `box` pixels. */
function letter(box, fill) {
  const [x0, y0, x1, y1] = glyph.bounds;
  const s = box / Math.max(x1 - x0, y1 - y0);
  const tx = SIZE / 2 - (x0 + (x1 - x0) / 2) * s;
  const ty = SIZE / 2 + (y0 + (y1 - y0) / 2) * s;
  return `<path transform="translate(${tx.toFixed(2)} ${ty.toFixed(2)}) scale(${s.toFixed(5)} ${(-s).toFixed(5)})" d="${glyph.d}" fill="${fill}"/>`;
}

const svg = (body, bg) => `<svg xmlns="http://www.w3.org/2000/svg" width="${SIZE}" height="${SIZE}" viewBox="0 0 ${SIZE} ${SIZE}">${defs}${bg ?? ''}${body}</svg>`;

/** Finds the opening of the curl: the enclosed hole nearest the upper middle of the letter. */
async function findCurl(box) {
  const { data, info } = await sharp(Buffer.from(svg(letter(box, 'white'), `<rect width="${SIZE}" height="${SIZE}" fill="black"/>`))).raw().toBuffer({ resolveWithObject: true });
  const W = info.width;
  const H = info.height;
  const ink = (x, y) => data[(y * W + x) * info.channels] > 128;
  const seen = new Uint8Array(W * H);
  const holes = [];
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      if (seen[y * W + x] || ink(x, y)) continue;
      const stack = [[x, y]];
      seen[y * W + x] = 1;
      let n = 0, sx = 0, sy = 0, minX = W, maxX = 0, minY = H, maxY = 0, edge = false;
      while (stack.length) {
        const [a, b] = stack.pop();
        n++; sx += a; sy += b;
        minX = Math.min(minX, a); maxX = Math.max(maxX, a); minY = Math.min(minY, b); maxY = Math.max(maxY, b);
        if (a === 0 || b === 0 || a === W - 1 || b === H - 1) edge = true;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const u = a + dx, v = b + dy;
          if (u < 0 || v < 0 || u >= W || v >= H || seen[v * W + u] || ink(u, v)) continue;
          seen[v * W + u] = 1;
          stack.push([u, v]);
        }
      }
      if (!edge) holes.push({ x: sx / n, y: sy / n, r: Math.min(maxX - minX, maxY - minY) / 2, top: minY });
    }
  // The curl's opening is the highest hole.
  return holes.sort((a, b) => a.top - b.top)[0];
}

async function main() {
  const box = 600;
  const curl = await findCurl(box);
  const eye = (r = 0.42, fill = 'white') => `<circle cx="${curl.x.toFixed(1)}" cy="${curl.y.toFixed(1)}" r="${(curl.r * r).toFixed(1)}" fill="${fill}"/>`;
  const rounded = `<rect width="${SIZE}" height="${SIZE}" rx="230" fill="url(#bg)"/>`;
  const square = `<rect width="${SIZE}" height="${SIZE}" fill="url(#bg)"/>`;
  const files = {
    // The full logo, and the app icon (stores round its corners themselves).
    'logo/logo.svg': svg(letter(box, 'white') + eye(), rounded),
    'logo/icon.svg': svg(letter(box, 'white') + eye(), square),
    // On light or dark backgrounds inside the app: pink letter, its curl a pink target.
    'logo/mark.svg': svg(letter(box, 'url(#bg)') + eye(0.42, PINK[1])),
    // Android adaptive icon: art kept in the central safe zone.
    'logo/foreground.svg': svg(letter(box * 0.78, 'white')),
    'logo/monochrome.svg': svg(letter(box * 0.78, 'black')),
    'logo/background.svg': svg('', square),
  };
  for (const [name, text] of Object.entries(files)) fs.writeFileSync(path.join(out, name), text);

  // The adaptive icon is smaller, so its curl is found again at that size.
  const small = await findCurl(box * 0.78);
  const smallEye = (fill) => `<circle cx="${small.x.toFixed(1)}" cy="${small.y.toFixed(1)}" r="${(small.r * 0.42).toFixed(1)}" fill="${fill}"/>`;
  fs.writeFileSync(path.join(out, 'logo/foreground.svg'), svg(letter(box * 0.78, 'white') + smallEye('white')));
  fs.writeFileSync(path.join(out, 'logo/monochrome.svg'), svg(letter(box * 0.78, 'black') + smallEye('black')));

  const png = (src, file, size = SIZE) => sharp(path.join(out, src)).resize(size, size).png().toFile(path.join(out, file));
  await png('logo/icon.svg', 'icon.png');
  await png('logo/foreground.svg', 'android-icon-foreground.png');
  await png('logo/monochrome.svg', 'android-icon-monochrome.png');
  await png('logo/background.svg', 'android-icon-background.png');
  await png('logo/mark.svg', 'splash-icon.png');
  await png('logo/mark.svg', 'logo-mark.png', 512);
  await png('logo/logo.svg', 'favicon.png', 48);
  console.log('Made the logo; curl opening at', Math.round(curl.x), Math.round(curl.y), 'radius', Math.round(curl.r));
}

main();
