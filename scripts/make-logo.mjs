// Makes the Ilakku logo: the letter இ drawn by hand with a broad pen, its top curl wound
// into the rings of a target that closes in a full circle at its centre. இலக்கு means "target".
//
//   node scripts/make-logo.mjs
//
// Writes src/ui/logoPath.ts (drawn in the app, in the theme's colours) and the app
// icons and splash image under assets/. Needs `sharp`, which the server folder has.

import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(path.resolve(import.meta.dirname, '../server/package.json'));
const sharp = require('sharp');

const root = path.resolve(import.meta.dirname, '..');
const out = path.join(root, 'assets');
const r1 = (n) => Math.round(n * 10) / 10;

// ---------- Geometry, in a 1000-unit box ----------

const PEN = 52; // the broad pen's width
const centre = { x: 420, y: 370 };

// Fixed noise, so the hand-drawn wobble is the same on every run.
let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;

/**
 * The curl: a slightly uneven spiral from the bullseye out, ending at its right side heading down.
 * It is centred under the arch and stretched wide, so its outer turn fills the letter up to the top.
 */
function curl() {
  const [rIn, rOut, turns, wobble, n] = [56, 200, 2.0, 12, 200];
  const [cx, sx] = [507, 1.42];
  const start = -turns * 2 * Math.PI;
  const pts = [];
  // The inner end closes into a full circle: the bullseye.
  for (let i = 0; i < 48; i++) {
    const t = start - 2 * Math.PI + (2 * Math.PI * i) / 48;
    pts.push([cx + rIn * Math.cos(t) * sx, centre.y + rIn * Math.sin(t)]);
  }
  for (let i = 0; i <= n; i++) {
    const f = i / n;
    const t = start * (1 - f);
    let r = rIn + (rOut - rIn) * f;
    // Steadier near the bullseye, looser further out, and exact where the curl joins the letter.
    if (i < n) r += wobble * (0.35 + 0.65 * f) * (Math.sin(t * 2.3 + 1) * 0.6 + Math.sin(t * 5.1) * 0.4);
    pts.push([cx + r * Math.cos(t) * sx, centre.y + r * Math.sin(t)]);
  }
  return pts;
}

function letterPath() {
  const p = curl();
  const [x0] = p[p.length - 1];
  const j = (v) => Math.round(v + rnd() * 14);
  return [
    `M${r1(p[0][0])} ${r1(p[0][1])}`,
    ...p.slice(1).map(([x, y]) => `L${r1(x)} ${r1(y)}`),
    // Down to the crossing, round the two loops at the foot, back up the left side,
    // over the arch and down the stem, as in the written letter.
    `C${r1(x0)} ${j(520)} ${j(560)} ${j(700)} 430 815`,
    `C${j(340)} ${j(900)} ${j(105)} ${j(905)} 92 800`,
    `C${j(82)} ${j(700)} ${j(205)} ${j(645)} 430 642`,
    `C${j(655)} ${j(645)} ${j(790)} ${j(700)} 778 800`,
    `C${j(765)} ${j(905)} ${j(520)} ${j(900)} 430 815`,
    `C${j(340)} ${j(735)} ${j(145)} ${j(575)} 145 400`,
    `C${j(145)} ${j(210)} ${j(300)} ${j(95)} 507 95`,
    `C${j(720)} ${j(95)} ${j(870)} ${j(210)} 870 420`,
    `L${j(870)} 720`,
  ].join(' ');
}

/** A broad pen held at 45°: the letter is drawn as thin strokes spread along the nib. */
const NIB = Array.from({ length: 17 }, (_, i) => {
  const k = (i / 16 - 0.5) * PEN;
  return [r1(-k * 0.7), r1(k * 0.7)];
});
const NIB_LINE = r1(PEN * 0.16);

const letter = letterPath();

/** The length of a path made of M, L and C commands, so the app can draw it on stroke by stroke. */
function pathLength(d) {
  const tokens = d.match(/[MLC]|-?[0-9.]+/g);
  let i = 0;
  let x = 0;
  let y = 0;
  let total = 0;
  const num = () => Number(tokens[i++]);
  while (i < tokens.length) {
    const cmd = tokens[i++];
    if (cmd === 'M') [x, y] = [num(), num()];
    else if (cmd === 'L') {
      const [nx, ny] = [num(), num()];
      total += Math.hypot(nx - x, ny - y);
      [x, y] = [nx, ny];
    } else if (cmd === 'C') {
      const [x1, y1, x2, y2, x3, y3] = [num(), num(), num(), num(), num(), num()];
      let [px, py] = [x, y];
      for (let k = 1; k <= 40; k++) {
        const t = k / 40;
        const u = 1 - t;
        const qx = u * u * u * x + 3 * u * u * t * x1 + 3 * u * t * t * x2 + t * t * t * x3;
        const qy = u * u * u * y + 3 * u * u * t * y1 + 3 * u * t * t * y2 + t * t * t * y3;
        total += Math.hypot(qx - px, qy - py);
        [px, py] = [qx, qy];
      }
      [x, y] = [x3, y3];
    }
  }
  return Math.ceil(total);
}
const letterLength = pathLength(letter);

// ---------- SVG ----------

/** The mark's shapes on a transparent ground. */
function mark({ ink }) {
  return NIB.map(([dx, dy]) => `<path d="${letter}" transform="translate(${dx} ${dy})" stroke="${ink}" stroke-width="${NIB_LINE}" stroke-linecap="round" stroke-linejoin="round" fill="none"/>`).join('');
}

// Finds the mark's extent by drawing it once, so it can be centred in a square.
const probe = `<svg xmlns="http://www.w3.org/2000/svg" width="1400" height="1400" viewBox="-200 -300 1400 1400">${mark({ ink: '#000' })}</svg>`;
const { info } = await sharp(Buffer.from(probe)).trim({ threshold: 1 }).toBuffer({ resolveWithObject: true });
const box = { x: -200 - info.trimOffsetLeft, y: -300 - info.trimOffsetTop, w: info.width, h: info.height };
const side = Math.max(box.w, box.h) + 20;
const VIEW = { x: Math.round(box.x + box.w / 2 - side / 2), y: Math.round(box.y + box.h / 2 - side / 2), size: Math.round(side) };
const viewBox = `${VIEW.x} ${VIEW.y} ${VIEW.size} ${VIEW.size}`;

const MAGENTA = '#B0164F';
const GOLD = '#FFC93C';
const SIZE = 1024;

/** A square image with the mark scaled to `scale` of its width, centred. */
function image({ bg, rounded, scale, ink = MAGENTA }) {
  const s = (SIZE * scale) / VIEW.size;
  const offset = (SIZE - SIZE * scale) / 2;
  const back = bg ? `<rect width="${SIZE}" height="${SIZE}" ${rounded ? 'rx="230"' : ''} fill="${bg}"/>` : '';
  const art = ink === 'none' ? '' : mark({ ink });
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${SIZE}" height="${SIZE}" viewBox="0 0 ${SIZE} ${SIZE}">${back}<g transform="translate(${r1(offset - VIEW.x * s)} ${r1(offset - VIEW.y * s)}) scale(${s.toFixed(5)})">${art}</g></svg>`;
}

const files = {
  'logo/logo.svg': image({ bg: GOLD, rounded: true, scale: 0.7 }),
  // Stores round the corners of the app icon themselves.
  'logo/icon.svg': image({ bg: GOLD, scale: 0.7 }),
  // Android adaptive icon: the art stays inside the central safe zone.
  'logo/foreground.svg': image({ scale: 0.56 }),
  'logo/monochrome.svg': image({ scale: 0.56, ink: '#000000' }),
  'logo/background.svg': image({ bg: GOLD, scale: 0.56, ink: 'none' }),
  // The phone's own splash is plain gold: the app then writes the logo on it (src/ui/Splash.tsx).
  'logo/splash.svg': image({ scale: 0.9, ink: 'none' }),
};
for (const [name, text] of Object.entries(files)) fs.writeFileSync(path.join(out, name), text);
// The owner's web page shows the same icon.
fs.writeFileSync(path.join(root, 'server/public/logo.svg'), files['logo/logo.svg']);

const png = (src, file, size = SIZE) => sharp(path.join(out, src)).resize(size, size).png().toFile(path.join(out, file));
await png('logo/icon.svg', 'icon.png');
await png('logo/foreground.svg', 'android-icon-foreground.png');
await png('logo/monochrome.svg', 'android-icon-monochrome.png');
await png('logo/background.svg', 'android-icon-background.png');
await png('logo/splash.svg', 'splash-icon.png');
await png('logo/logo.svg', 'favicon.png', 48);

// ---------- The logo writing itself, as a GIF to share ----------

{
  const word = fs.readFileSync(path.join(root, 'src/ui/wordmarkPath.ts'), 'utf8');
  const W = JSON.parse(word.match(/WORDMARK = (\{.*?\});/)[1].replace(/(\w+):/g, '"$1":').replace(/'/g, '"'));
  const DOT = JSON.parse(word.match(/WORDMARK_DOT = (\{.*?\});/)[1].replace(/(\w+):/g, '"$1":'));
  const [GW, GH] = [720, 540];
  const markSize = 330;
  const nameH = 92;
  const nameW = (nameH * W.width) / W.height;
  const markX = (GW - markSize) / 2;
  const markY = 40;
  const nameX = (GW - nameW) / 2;
  const nameY = markY + markSize + 34;
  const s = markSize / VIEW.size;
  const frame = (drawn, revealed) => {
    const dash = `stroke-dasharray="${letterLength} ${letterLength}" stroke-dashoffset="${(1 - drawn) * letterLength}"`;
    const strokes = NIB.map(([dx, dy]) => `<path d="${letter}" transform="translate(${dx} ${dy})" stroke="${MAGENTA}" stroke-width="${NIB_LINE}" stroke-linecap="round" stroke-linejoin="round" fill="none" ${dash}/>`).join('');
    const ws = nameH / W.height;
    const name =
      `<clipPath id="reveal"><rect x="0" y="0" width="${(revealed * W.width).toFixed(1)}" height="${W.height}"/></clipPath>` +
      `<g transform="translate(${nameX} ${nameY}) scale(${ws.toFixed(5)})" clip-path="url(#reveal)"><path d="${W.d}" fill="#2A1020"/>` +
      `<circle cx="${DOT.x}" cy="${DOT.y}" r="${DOT.r * 1.3}" stroke="${MAGENTA}" stroke-width="${DOT.r * 0.42}" fill="none"/><circle cx="${DOT.x}" cy="${DOT.y}" r="${DOT.r * 0.5}" fill="${MAGENTA}"/></g>`;
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${GW}" height="${GH}"><rect width="${GW}" height="${GH}" fill="${GOLD}"/><g transform="translate(${(markX - VIEW.x * s).toFixed(1)} ${(markY - VIEW.y * s).toFixed(1)}) scale(${s.toFixed(5)})">${strokes}</g>${name}</svg>`;
  };
  // Ease in and out, like a hand that speeds up mid-stroke.
  const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
  const frames = [];
  const delays = [];
  const push = async (svg, ms) => {
    frames.push(await sharp(Buffer.from(svg)).png().toBuffer());
    delays.push(ms);
  };
  await push(frame(0, 0), 300);
  for (let i = 1; i <= 36; i++) await push(frame(ease(i / 36), 0), 50);
  for (let i = 1; i <= 14; i++) await push(frame(1, ease(i / 14)), 50);
  await push(frame(1, 1), 2500);
  await sharp(frames, { join: { animated: true } }).gif({ delay: delays, loop: 0, effort: 10 }).toFile(path.join(out, 'logo/ilakku-writing.gif'));
}

// ---------- For the app ----------

fs.writeFileSync(
  path.join(root, 'src/ui/logoPath.ts'),
  `// Made by scripts/make-logo.mjs. Run it again rather than editing this file.

/** The square box the mark is drawn in. */
export const LOGO_VIEWBOX = '${viewBox}';
/** The letter இ as one line; its curl is the target. Drawn once per nib offset, each \`width\` wide, it looks written with a broad pen. */
export const LOGO_LETTER = { d: '${letter}', width: ${NIB_LINE}, length: ${letterLength}, nib: ${JSON.stringify(NIB)} as [number, number][] };
`,
);
console.log('Made the logo, the icons and src/ui/logoPath.ts; view box', viewBox);
