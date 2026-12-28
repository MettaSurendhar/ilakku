// The owner's page: usage across every install, and publishing updates.
// The usage key stays in this browser tab only (sessionStorage) and goes with each request.
// Everything shown is set as text, never as HTML: event details come from phones.

const KEY = 'ilakku-owner-key';
const $ = (id) => document.getElementById(id);
const nf = new Intl.NumberFormat('en-IN');

/** Builds an element: el('td', { class: 'num' }, 'text', child, ...). */
function el(tag, attrs = {}, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'class') n.className = v;
    // Set through the style object: the page's security policy refuses style attributes.
    else if (k === 'style') Object.assign(n.style, v);
    else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
    else n.setAttribute(k, v === true ? '' : v);
  }
  for (const k of kids.flat()) if (k !== null && k !== undefined && k !== false) n.append(k instanceof Node ? k : String(k));
  return n;
}
const svg = (tag, attrs = {}) => {
  const n = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  return n;
};

async function api(path, opts = {}) {
  const res = await fetch(`/usage/api${path}`, { ...opts, headers: { 'X-Usage-Key': sessionStorage.getItem(KEY) ?? '', ...(opts.headers ?? {}) } });
  if (res.status === 403 || res.status === 429) {
    const msg = (await res.json().catch(() => ({}))).error ?? 'That key is not right.';
    signOut(msg);
    throw new Error(msg);
  }
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? `The server answered ${res.status}.`);
  return path.endsWith('.csv') ? res.text() : res.json();
}

// ---------- Signing in ----------

function signOut(message) {
  sessionStorage.removeItem(KEY);
  $('open').hidden = true;
  $('signout').hidden = true;
  $('locked').hidden = false;
  const e = $('login-error');
  e.hidden = !message;
  e.textContent = message ?? '';
  $('key').focus();
}

async function open() {
  $('locked').hidden = true;
  $('open').hidden = false;
  $('signout').hidden = false;
  // One after the other, so a wrong key counts once.
  await loadUsage();
  await loadRelease();
}

$('login').addEventListener('submit', async (ev) => {
  ev.preventDefault();
  sessionStorage.setItem(KEY, $('key').value.trim());
  $('key').value = '';
  try {
    await open();
  } catch {
    /* api() has already gone back to the key form with the reason. */
  }
});
$('signout').addEventListener('click', () => signOut());

for (const t of document.querySelectorAll('[data-tab]')) {
  t.addEventListener('click', () => {
    for (const o of document.querySelectorAll('[data-tab]')) o.setAttribute('aria-selected', String(o === t));
    $('tab-usage').hidden = t.dataset.tab !== 'usage';
    $('tab-release').hidden = t.dataset.tab !== 'release';
  });
}

// ---------- Usage ----------

let log = null;
let dailyField = 'active';

async function loadUsage() {
  log = await api('/log');
  const t = log.totals;
  const tiles = [
    ['People who used it', nf.format(t.people)],
    ['Came back another day', nf.format(t.returning)],
    ['Opened the app', nf.format(t.opens)],
    ['Visits', nf.format(t.visits)],
    ['Tests taken', nf.format(t.tests)],
    ['Full mocks', nf.format(t.mocks)],
    ['Questions answered', nf.format(t.questions)],
    ['Time in tests', duration(t.testSeconds)],
    ['Time in Ilakku', duration(t.appSeconds)],
    ['AI help', nf.format(t.ai)],
    ['Voice answers', nf.format(t.voice)],
    ['Files added', nf.format(t.imports)],
    ['Installs, all time', nf.format(log.totalInstalls)],
    ['Active today', nf.format(log.active.today)],
  ];
  $('tiles').replaceChildren(...tiles.map(([label, value]) => el('div', { class: 'tile' }, el('div', { class: 'muted' }, label), el('div', { class: 'value' }, value))));
  drawPeople();
  drawNotCounted();
  drawDaily();
  const pairs = (list) => list.map(([label, value]) => ({ label, value }));
  const groups = [
    ['Features used, last 30 days', log.features.map((f) => ({ label: f.name.replace(/_/g, ' '), value: f.uses, extra: `${f.installs} ${f.installs === 1 ? 'install' : 'installs'}` }))],
    ['Devices', pairs(log.devices)],
    ['Android / iOS version', pairs(log.os)],
    ['App version', pairs(log.versions)],
    ['Theme in use', pairs(log.themes)],
    ['Phone language', pairs(log.locales)],
    ['Timezone', pairs(log.timezones)],
  ];
  $('ranked').replaceChildren(...groups.map(([title, rows]) => ranked(title, rows)));
  drawRecent();
}

function ranked(title, rows) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return el(
    'div',
    { class: 'card' },
    el('h2', {}, title),
    rows.length === 0
      ? el('p', { class: 'muted' }, 'Nothing yet.')
      : el(
          'div',
          { class: 'ranked' },
          rows.slice(0, 10).map((r) =>
            el(
              'div',
              { class: 'item' },
              el('span', { class: 'name', title: r.label }, r.label),
              el('span', { class: 'num' }, nf.format(r.value), r.extra ? ` · ${r.extra}` : ''),
              el('div', { class: 'track' }, el('div', { class: 'fill', style: { width: `${(r.value / max) * 100}%` } })),
            ),
          ),
        ),
  );
}

/** 0 seconds, 45 seconds, 27 min, 3 h 5 min. */
function duration(sec) {
  if (sec < 60) return `${Math.round(sec)} seconds`;
  const min = Math.round(sec / 60);
  if (min < 60) return `${min} min`;
  return `${Math.floor(min / 60)} h${min % 60 ? ` ${min % 60} min` : ''}`;
}
const when = (ms) => new Date(ms).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

/** One row per person: a short code for the install, never a name. */
function drawPeople() {
  const rows = log.people;
  const cols = [
    ['Person', (r) => r.id],
    ['Last seen', (r) => when(r.last)],
    ['Days', (r) => r.daysActive, true],
    ['Time in Ilakku', (r) => duration(r.appSeconds), true],
    ['Where (timezone)', (r) => r.timezone],
    ['Device', (r) => r.device],
    ['Tests', (r) => r.tests, true],
    ['Questions', (r) => r.questions, true],
    ['Time in tests', (r) => duration(r.testSeconds), true],
    ['AI help', (r) => r.ai, true],
    ['Voice', (r) => r.voice, true],
    ['Files', (r) => r.imports, true],
    ['', (r) => el('button', { class: 'ghost small', title: 'Leave this phone out of every number, for example your own test phone', onclick: () => setCounted(r.key, false, `${r.id}${r.device ? ` (${r.device})` : ''}`) }, 'Don’t count')],
  ];
  $('people').replaceChildren(
    rows.length === 0
      ? el('p', { class: 'muted' }, 'Nobody yet.')
      : el(
          'div',
          { class: 'scroll' },
          el(
            'table',
            {},
            el('thead', {}, el('tr', {}, cols.map(([h, , n]) => el('th', { class: n ? 'num' : null }, h)))),
            el('tbody', {}, rows.map((r) => el('tr', {}, cols.map(([, f, n]) => el('td', { class: n ? 'num' : null }, f(r)))))),
          ),
        ),
  );
}

/** Phones left out of the numbers, each with a way to count it again. */
function drawNotCounted() {
  const rows = log.notCounted ?? [];
  $('not-counted').replaceChildren(
    rows.length === 0
      ? el('p', { class: 'muted' }, 'None. Use “Don’t count” on a row above for your own phones.')
      : el('ul', { class: 'plain' }, rows.map((r) => el('li', { class: 'row spread' }, el('span', {}, `${r.id} · ${r.device || 'Unknown device'} · last seen ${when(r.last)}`), el('button', { class: 'ghost small', onclick: () => setCounted(r.key, true) }, 'Count again')))),
  );
}

async function setCounted(key, counted, label) {
  if (!counted && !confirm(`Stop counting ${label}?\n\nUse this for your own test phones. You can count it again below.`)) return;
  try {
    await api('/counted', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ key, counted }) });
    await loadUsage();
  } catch (e) {
    alert(e.message);
  }
}

const dayLabel = (d, long = false) => new Date(`${d}T00:00:00`).toLocaleDateString('en-IN', long ? { weekday: 'short', day: 'numeric', month: 'short' } : { day: 'numeric', month: 'short' });

/** One bar per day; hover a day for its count. A table of the same numbers is one tap away. */
function drawDaily() {
  const rows = log.daily;
  const unit = dailyField === 'active' ? 'active' : 'new';
  $('daily-title').textContent = dailyField === 'active' ? 'Active installs per day' : 'New installs per day';
  // As wide as the card, so text keeps its size and bars fill the width.
  const W = Math.max(320, $('daily').clientWidth || 640), H = 220, L = 30, B = 22, T = 8;
  const max = Math.max(1, ...rows.map((r) => r[dailyField]));
  const step = Math.max(1, Math.ceil(max / 4));
  const top = step * 4;
  const y = (v) => T + (H - T - B) * (1 - v / top);
  const slot = (W - L) / Math.max(1, rows.length);
  const bw = Math.max(2, Math.min(18, slot - 2));
  const s = svg('svg', { viewBox: `0 0 ${W} ${H}`, width: W, height: H, role: 'img', 'aria-label': `${$('daily-title').textContent}, last ${rows.length} days` });
  for (let v = 0; v <= top; v += step) {
    s.append(svg('line', { class: 'gridline', x1: L, x2: W, y1: y(v), y2: y(v) }));
    const t = svg('text', { class: 'axis', x: L - 6, y: y(v) + 4, 'text-anchor': 'end' });
    t.textContent = String(v);
    s.append(t);
  }
  const every = Math.ceil(rows.length / 6);
  rows.forEach((r, i) => {
    const v = r[dailyField];
    const x = L + i * slot + (slot - bw) / 2;
    const h = Math.max(0, y(0) - y(v));
    const rad = Math.min(4, bw / 2, h);
    // A bar with rounded top corners only, standing on the baseline.
    const bar = svg('path', { class: 'bar', d: h ? `M${x},${y(0)}V${y(v) + rad}Q${x},${y(v)} ${x + rad},${y(v)}H${x + bw - rad}Q${x + bw},${y(v)} ${x + bw},${y(v) + rad}V${y(0)}Z` : '' });
    const hit = svg('rect', { class: 'hit', x: L + i * slot, y: T, width: slot, height: H - T - B });
    hit.addEventListener('mousemove', (ev) => tip(ev, `${dayLabel(r.day, true)} · ${v} ${unit}`, bar));
    hit.addEventListener('mouseleave', () => tip(null, '', bar));
    s.append(hit, bar);
    if (i % every === 0 || i === rows.length - 1) {
      const t = svg('text', { class: 'axis', x: L + i * slot + slot / 2, y: H - 4, 'text-anchor': 'middle' });
      t.textContent = dayLabel(r.day);
      s.append(t);
    }
  });
  $('daily').replaceChildren(s);
  $('daily-table').replaceChildren(
    el('div', { class: 'scroll' }, el('table', {}, el('thead', {}, el('tr', {}, el('th', {}, 'Day'), el('th', { class: 'num' }, 'Active'), el('th', { class: 'num' }, 'New'))), el('tbody', {}, [...rows].reverse().map((r) => el('tr', {}, el('td', {}, dayLabel(r.day, true)), el('td', { class: 'num' }, r.active), el('td', { class: 'num' }, r.new)))))),
  );
}

function tip(ev, text, bar) {
  const t = $('tip');
  bar.classList.toggle('on', !!ev);
  if (!ev) return (t.hidden = true);
  t.textContent = text;
  t.hidden = false;
  t.style.left = `${Math.min(window.innerWidth - t.offsetWidth - 8, ev.clientX + 12)}px`;
  t.style.top = `${ev.clientY - 36}px`;
}

for (const b of document.querySelectorAll('[data-daily]')) {
  b.addEventListener('click', () => {
    dailyField = b.dataset.daily;
    for (const o of document.querySelectorAll('[data-daily]')) o.setAttribute('aria-pressed', String(o === b));
    drawDaily();
  });
}
$('daily-table-toggle').addEventListener('click', (ev) => {
  const on = $('daily-table').hidden;
  $('daily-table').hidden = !on;
  $('daily').hidden = on;
  ev.currentTarget.setAttribute('aria-pressed', String(on));
});

function drawRecent() {
  const rows = log.recent.slice(0, 40);
  $('recent').replaceChildren(
    rows.length === 0
      ? el('p', { class: 'muted' }, 'Nothing yet.')
      : el(
          'div',
          { class: 'scroll' },
          el(
            'table',
            {},
            el('thead', {}, el('tr', {}, el('th', {}, 'When'), el('th', {}, 'Action'), el('th', {}, 'Details'), el('th', {}, 'Device'))),
            el(
              'tbody',
              {},
              rows.map((e) =>
                el(
                  'tr',
                  {},
                  el('td', {}, when(e.at)),
                  el('td', {}, e.name.replace(/_/g, ' ')),
                  el('td', { class: 'muted' }, Object.entries(e.props ?? {}).map(([k, v]) => `${k}: ${v}`).join(' · ')),
                  el('td', { class: 'muted' }, e.device),
                ),
              ),
            ),
          ),
        ),
  );
}

$('csv').addEventListener('click', async () => {
  const text = await api('/log.csv');
  const a = el('a', { href: URL.createObjectURL(new Blob([text], { type: 'text/csv' })), download: `ilakku-usage-${new Date().toISOString().slice(0, 10)}.csv` });
  document.body.append(a);
  a.click();
  a.remove();
});

// ---------- Updates ----------

let live = null;

async function loadRelease() {
  live = await api('/release');
  const box = $('live');
  if (!live.release) {
    box.replaceChildren(el('p', { class: 'muted' }, 'Nothing published yet.'));
  } else {
    box.replaceChildren(
      el('p', {}, el('b', {}, `Release ${live.release} · ${live.version}`), live.required ? el('span', { class: 'tag' }, 'Required') : null, el('span', { class: 'muted' }, `  published ${new Date(live.published_at).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' })}`)),
      el('ul', { class: 'live-notes' }, live.notes.map((n) => el('li', {}, n))),
      el('p', { class: 'muted' }, live.apk_url ? `Needs a new APK: ${live.apk_url}` : 'Over the air (no APK).'),
    );
  }
  $('r-number').value = String((live.release || 1) + 1);
  preview();
}

const points = () => $('r-notes').value.split('\n').map((n) => n.replace(/^[-•*]\s*/, '').trim()).filter(Boolean);

/** The popup as phones will show it. */
function preview() {
  const list = points();
  $('preview').replaceChildren(
    el(
      'div',
      { class: 'sheet' },
      el('img', { class: 'logo', src: '/usage/logo.svg', alt: '' }),
      el('h2', {}, `What’s new in ${$('r-name').value.trim() || '…'}`),
      el('p', { class: 'muted' }, 'A new version of Ilakku is ready.'),
      list.length ? el('ul', {}, list.map((n) => el('li', {}, n))) : el('p', { class: 'muted' }, 'Your points show here.'),
      el('div', { class: 'btns' }, $('r-required').checked ? null : el('span', {}, 'Later'), el('span', { class: 'go' }, 'Update')),
    ),
  );
}
for (const id of ['r-name', 'r-notes', 'r-required']) $(id).addEventListener('input', preview);

$('publish').addEventListener('submit', async (ev) => {
  ev.preventDefault();
  const msg = $('publish-msg');
  const body = { release: Number($('r-number').value), version: $('r-name').value.trim(), notes: points(), apk_url: $('r-apk').value.trim() || null, required: $('r-required').checked };
  if (live?.release && body.release <= live.release && !confirm(`Release ${live.release} is already live. Publish ${body.release} anyway? Phones already on ${body.release} or higher won’t see it.`)) return;
  if (!confirm(`Publish release ${body.release} (${body.version}) to every app?${body.required ? '\n\nIt is REQUIRED: people can’t use the app until they update.' : ''}`)) return;
  const button = ev.submitter;
  button.disabled = true;
  try {
    const r = await api('/release', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    msg.className = 'ok';
    msg.textContent = `Release ${r.release} (${r.version}) is live. Apps below it offer the update when they open.`;
    $('r-name').value = '';
    $('r-notes').value = '';
    $('r-apk').value = '';
    $('r-required').checked = false;
    await loadRelease();
  } catch (e) {
    msg.className = 'error';
    msg.textContent = e.message;
  } finally {
    msg.hidden = false;
    button.disabled = false;
  }
});

let resizing;
window.addEventListener('resize', () => {
  clearTimeout(resizing);
  resizing = setTimeout(() => log && !$('daily').hidden && drawDaily(), 150);
});

// ---------- Start ----------

if (sessionStorage.getItem(KEY)) open().catch(() => undefined);
else signOut();
