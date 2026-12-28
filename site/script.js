/**
 * ILAKKU · site behaviour
 * Reads ILAKKU_DATA (data.js) and renders every section. No content lives here.
 */
(function () {
  'use strict';

  const D = window.ILAKKU_DATA;
  if (!D) { console.error('ILAKKU_DATA is missing: data.js did not load before script.js.'); return; }
  const SHOTS = 'assets/shots/';
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Each theme's own colours, as in the app (src/ui/themes.ts).
  const THEME_COLORS = {
    iyal: { light: ['#FAF8F6', '#1F1A1D', '#B0164F', '#6B6168'], dark: ['#120D10', '#F7F0F3', '#FF85AE', '#BBAAB3'], swatch: ['#C23A66', '#2F7BC0', '#2E9A62', '#6E59C9'] },
    seyal: { light: ['#F4F1FF', '#1B1740', '#5B3BF0', '#5D5880'], dark: ['#120F24', '#F1EEFF', '#A08BFF', '#ADA7D3'], swatch: ['#2F9BFF', '#FF5C8A', '#22B573', '#FF7A1A'] },
    magil: { light: ['#FFF7E8', '#2B2233', '#C42A63', '#6A5A66'], dark: ['#1E1824', '#FFF5E8', '#FF8FB1', '#CBB9C6'], swatch: ['#FF6B6B', '#12B5A5', '#4D9DFF', '#8E5CF7'] },
    muthal: { light: ['#F7F4EC', '#111827', '#7A5C14', '#5B6270'], dark: ['#0B0F17', '#EEF1F6', '#D9B25F', '#A9B2C2'], swatch: ['#1E9A6E', '#B08A2E', '#4A74B8', '#C24A68'] },
  };

  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const icon = (n) => `<svg class="icon" aria-hidden="true"><use href="#i-${n}"/></svg>`;
  const text = (id, v) => { const n = $(id); if (n) n.textContent = v; };
  const phoneImg = (file, alt) => `<div class="phone"><img src="${SHOTS}${esc(file)}.webp" alt="${esc(alt || '')}" loading="lazy" decoding="async"></div>`;
  const chips = (list) => `<div class="step-chips">${list.map((c) => `<span class="chip">${esc(c)}</span>`).join('')}</div>`;

  // Fades through screenshots inside a phone screen.
  function cycle(screen, files, ms) {
    screen.innerHTML = files.map((f, i) => `<img src="${SHOTS}${esc(f)}.webp" alt="" ${i ? 'loading="lazy"' : ''} decoding="async">`).join('');
    const imgs = screen.querySelectorAll('img');
    imgs[0].classList.add('on');
    let i = 0, t = null;
    const stop = () => clearInterval(t);
    if (imgs.length > 1 && !still) t = setInterval(() => { imgs[i].classList.remove('on'); i = (i + 1) % imgs.length; imgs[i].classList.add('on'); }, ms);
    return { stop };
  }

  /* ---------- theme and header ---------- */
  // Light and dark: the new look spreads out in a circle from the button, slowly.
  $('themeToggle').addEventListener('click', (ev) => {
    const root = document.documentElement;
    const next = root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    const apply = () => {
      root.setAttribute('data-theme', next);
      try { localStorage.setItem('ilakku-theme', next); } catch (e) { /* storage unavailable */ }
    };
    if (still || !document.startViewTransition) {
      // Older browsers: every colour eases over instead.
      root.classList.add('theme-fade');
      apply();
      setTimeout(() => root.classList.remove('theme-fade'), 900);
      return;
    }
    const b = ev.currentTarget.getBoundingClientRect();
    const x = b.left + b.width / 2, y = b.top + b.height / 2;
    const r = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
    document.startViewTransition(apply).ready.then(() => {
      root.animate({ clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${r}px at ${x}px ${y}px)`] },
        { duration: 900, easing: 'cubic-bezier(.65, 0, .35, 1)', pseudoElement: '::view-transition-new(root)' });
    });
  });
  const nav = $('nav');
  nav.innerHTML = D.nav.map((n) => `<a href="#${n.id}" data-target="${n.id}">${esc(n.label)}</a>`).join('') + `<a class="nav-extra" href="#download">${icon('download')}<span>Download the app</span></a>`;
  const header = $('siteHeader');
  $('navToggle').addEventListener('click', (e) => { const open = document.body.classList.toggle('menu-open'); e.currentTarget.setAttribute('aria-expanded', String(open)); });
  nav.addEventListener('click', (e) => { if (e.target.closest('a')) document.body.classList.remove('menu-open'); });
  const links = Array.from(nav.querySelectorAll('a[data-target]'));
  const sections = D.nav.map((n) => $(n.id)).filter(Boolean);
  const onScroll = () => {
    header.classList.toggle('scrolled', window.scrollY > 10);
    const line = window.scrollY + window.innerHeight * 0.35;
    let cur = null;
    sections.forEach((s) => { if (s.offsetTop <= line) cur = s.id; });
    links.forEach((l) => l.classList.toggle('active', l.dataset.target === cur));
  };
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  /* ---------- hero ---------- */
  const H = D.hero;
  text('heroChip', H.chip);
  $('heroTitle').innerHTML = H.headline.map((l) => `<span class="line"><span>${esc(l).replace(/\[(.+?)\]/, '<span class="accent">$1<svg viewBox="0 0 300 24" preserveAspectRatio="none" aria-hidden="true"><use href="#squiggle"/></svg></span>')}</span></span>`).join('');
  text('heroLede', H.lede);
  document.querySelector('#heroCta .btn-label').textContent = H.ctaPrimary;
  document.querySelector('#heroDemo span').textContent = H.ctaSecondary;
  $('trust').innerHTML = H.trust.map((t) => `<li>${icon(t.icon)}<span${t.ta ? ' class="ta"' : ''}>${esc(t.text)}</span></li>`).join('');
  cycle($('heroScreen'), H.screens, 3000);
  $('heroBackL').src = `${SHOTS}${H.back[0]}.webp`;
  $('heroBackR').src = `${SHOTS}${H.back[1]}.webp`;
  document.querySelectorAll('.sticker').forEach((s, i) => {
    const k = H.stickers[i];
    if (!k) return s.remove();
    s.classList.add(k.tone);
    s.innerHTML = `<span class="dot">${icon(k.icon)}</span>${esc(k.text)}`;
  });

  /* ---------- exams marquee (two copies, for a seamless loop) ---------- */
  const once = D.exams.map((e) => `<span>${esc(e)}</span>`).join('');
  $('marquee').innerHTML = once + once;

  /* ---------- how it works: steps light up as you scroll; the phone follows ---------- */
  const W = D.how;
  text('howEyebrow', W.eyebrow);
  text('howHeading', W.heading);
  text('howIntro', W.intro);
  const stepsBox = $('howSteps');
  stepsBox.innerHTML = '<span class="how-fill" id="howFill"></span>' + W.steps.map((s, i) => `
    <li class="step" data-i="${i}">
      <span class="step-num">${i + 1}</span>
      <div>
        <h3>${esc(s.title)}</h3>
        <p>${esc(s.text)}</p>
        ${chips(s.chips)}
        <div class="step-shot">${phoneImg(s.screens[0], s.title)}</div>
      </div>
    </li>`).join('');
  const steps = Array.from(stepsBox.querySelectorAll('.step'));
  let howActive = -1, howCycle = null;
  const setStep = (i) => {
    if (i === howActive) return;
    howActive = i;
    steps.forEach((s, k) => s.classList.toggle('on', k <= i));
    if (howCycle) howCycle.stop();
    howCycle = cycle($('howScreen'), W.steps[i].screens, 2400);
  };
  const howScroll = () => {
    const mid = window.innerHeight * 0.5;
    let best = 0;
    steps.forEach((s, k) => { if (s.getBoundingClientRect().top < mid) best = k; });
    setStep(best);
    const first = steps[0].getBoundingClientRect(), last = steps[steps.length - 1].getBoundingClientRect();
    const total = last.top - first.top;
    const done = Math.max(0, Math.min(1, (mid - first.top) / (total || 1)));
    $('howFill').style.height = `${done * total}px`;
  };
  window.addEventListener('scroll', howScroll, { passive: true });
  howScroll();
  document.querySelector('.phone-tilt').addEventListener('click', () => {
    const on = $('howScreen').querySelector('img.on');
    if (on) openLightbox(on.src);
  });

  /* ---------- feature cards ---------- */
  const F = D.features;
  text('featEyebrow', F.eyebrow);
  text('featHeading', F.heading);
  text('featIntro', F.intro);
  $('featCards').innerHTML = F.cards.map((c) => `
    <article class="card tone-${c.tone} reveal">
      <div class="card-icon">${icon(c.icon)}</div>
      <h3>${esc(c.title)}</h3>
      <p>${esc(c.text)}</p>
      ${chips(c.chips)}
      <div class="peek">${phoneImg(c.shot, c.title)}</div>
    </article>`).join('');

  /* ---------- themes, each in its own colours and font ---------- */
  const T = D.themes;
  text('themesEyebrow', T.eyebrow);
  text('themesHeading', T.heading);
  text('themesIntro', T.intro);
  const moods = $('moods');
  moods.innerHTML = T.list.map((m) => `
    <article class="mood f-${m.font} reveal" data-id="${m.id}">
      <p class="mood-name">${esc(m.name)} · <span class="ta">${esc(m.ta)}</span></p>
      <h3>${esc(m.mood)}</h3>
      <p>${esc(m.why)}</p>
      <div class="swatch">${THEME_COLORS[m.id].swatch.map(() => '<i></i>').join('')}</div>
      <div class="peek"><div class="phone"><img alt="${esc(m.name)} theme" loading="lazy" decoding="async"></div></div>
    </article>`).join('');
  const paint = (mode) => {
    moods.querySelectorAll('.mood').forEach((card) => {
      const c = THEME_COLORS[card.dataset.id];
      const [bg, fg, pr, mu] = c[mode];
      card.style.setProperty('--mbg', bg);
      card.style.setProperty('--mfg', fg);
      card.style.setProperty('--mpr', pr);
      card.style.setProperty('--mmu', mu);
      card.querySelectorAll('.swatch i').forEach((s, k) => { s.style.background = c.swatch[k]; });
      const img = card.querySelector('img');
      const src = `${SHOTS}theme-${card.dataset.id}-${mode}.webp`;
      if (!img.getAttribute('src')) { img.src = src; return; }
      // Fade the screen out, swap it, and fade the new one in.
      img.classList.add('swap');
      setTimeout(() => { img.src = src; img.decode().catch(() => undefined).then(() => img.classList.remove('swap')); }, 350);
    });
  };
  paint('light');
  document.querySelectorAll('.switch-btn').forEach((b) => b.addEventListener('click', () => {
    document.querySelectorAll('.switch-btn').forEach((x) => { const on = x === b; x.classList.toggle('is-on', on); x.setAttribute('aria-pressed', String(on)); });
    paint(b.dataset.mode);
  }));

  /* ---------- demo ---------- */
  const V = D.demo;
  text('demoEyebrow', V.eyebrow);
  text('demoHeading', V.heading);
  text('demoIntro', V.intro);
  $('demoPoints').innerHTML = V.points.map((p) => `<li>${icon('check')}<span>${esc(p)}</span></li>`).join('');
  const video = $('demoVideo');
  video.poster = V.poster;
  video.src = V.video;

  /* ---------- privacy ---------- */
  const P = D.privacy;
  text('privEyebrow', P.eyebrow);
  text('privHeading', P.heading);
  text('privIntro', P.intro);
  const mark = { ok: 'check', ask: 'refresh', no: 'plus' };
  $('privFlow').innerHTML = P.flow.map((f) => `
    <div class="flow-card ${f.tone}">
      <span class="badge${f.tone === 'no' ? ' x' : ''}">${icon(mark[f.tone])}</span>
      <div class="card-icon">${icon(f.icon)}</div>
      <h3>${esc(f.title)}</h3>
      <p>${esc(f.text)}</p>
    </div>`).join('');
  $('privPoints').innerHTML = P.points.map((p) => `<div class="point reveal">${icon(p.icon)}<div><h4>${esc(p.title)}</h4><p>${esc(p.text)}</p></div></div>`).join('');

  /* ---------- download ---------- */
  const G = D.download;
  text('getEyebrow', G.eyebrow);
  text('getHeading', G.heading);
  text('getIntro', G.intro);
  text('getQr', G.qr);
  $('getBadges').innerHTML = G.badges.map((b) => `<span>${esc(b)}</span>`).join('');
  $('getSteps').innerHTML = G.steps.map((s, i) => `<li><b>${i + 1}</b><h4>${esc(s.title)}</h4><p>${esc(s.text)}</p></li>`).join('');
  $('getPhones').innerHTML = G.phones.map(([b, p]) => `<dt>${esc(b)}</dt><dd>${esc(p)}</dd>`).join('');

  /* ---------- version, notes and the APK link (live from the server) ---------- */
  const setRelease = (version, apk, notes) => {
    document.querySelectorAll('[data-apk]').forEach((a) => { a.href = apk; });
    document.querySelectorAll('[data-version-sub]').forEach((n) => { n.textContent = `v${version} · ${D.meta.minAndroid} · free`; });
    document.querySelectorAll('[data-version]').forEach((n) => { n.textContent = version; });
    if (notes && notes.length) {
      $('whatsNewList').innerHTML = notes.map((n) => `<li>${esc(n)}</li>`).join('');
      $('whatsNew').hidden = false;
    }
  };
  setRelease(D.meta.versionFallback, D.meta.apkFallback, null);
  fetch(`${D.meta.server}/release.json`, { cache: 'no-store' })
    .then((r) => (r.ok ? r.json() : null))
    .then((r) => { if (r && r.version) setRelease(r.version, r.apk_url && /^https:\/\//.test(r.apk_url) ? r.apk_url : D.meta.apkFallback, r.notes); })
    .catch(() => undefined);

  /* ---------- FAQ, creator, footer ---------- */
  $('faqList').innerHTML = D.faq.map((f) => `<details class="reveal"><summary><span>${esc(f.q)}</span><span class="pm">${icon('plus')}</span></summary><p>${esc(f.a)}</p></details>`).join('');
  const C = D.creator;
  text('creatorEyebrow', C.eyebrow);
  text('creatorName', C.name);
  text('creatorText', C.text);
  const av = $('creatorAvatar');
  const img = new Image();
  img.alt = C.name;
  img.onerror = () => { av.textContent = C.initials; };
  img.src = C.photo;
  av.appendChild(img);
  $('creatorLinks').innerHTML = C.links.map((l) => `<a href="${esc(l.url)}" target="_blank" rel="noopener">${icon(l.icon)}<span>${esc(l.label)}</span></a>`).join('');
  text('footerLine', D.footer.line);
  text('footerNote', D.footer.note);
  $('footerLinks').innerHTML = D.footer.links.map((l) => `<li><a href="${esc(l.url)}">${esc(l.label)}</a></li>`).join('');

  /* ---------- floating download button on phones, once the hero has gone ---------- */
  const float = $('floatCta');
  const hero = document.querySelector('.hero');
  const get = $('download');
  if ('IntersectionObserver' in window) {
    let heroGone = false, atGet = false;
    const show = () => float.classList.toggle('show', heroGone && !atGet);
    new IntersectionObserver(([e]) => { heroGone = !e.isIntersecting; show(); }).observe(hero);
    new IntersectionObserver(([e]) => { atGet = e.isIntersecting; show(); }).observe(get);
  }

  /* ---------- lightbox ---------- */
  function openLightbox(src) {
    $('lightboxImg').src = src;
    $('lightbox').classList.add('open');
    $('lightbox').setAttribute('aria-hidden', 'false');
  }
  const close = () => { $('lightbox').classList.remove('open'); $('lightbox').setAttribute('aria-hidden', 'true'); };
  $('lightboxClose').addEventListener('click', close);
  $('lightbox').addEventListener('click', (e) => { if (e.target.id === 'lightbox') close(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });

  /* ---------- reveal on scroll, a little staggered ---------- */
  const targets = document.querySelectorAll('.reveal');
  if (still || !('IntersectionObserver' in window)) targets.forEach((t) => t.classList.add('in'));
  else {
    const io = new IntersectionObserver((entries) => entries.forEach((e) => {
      if (!e.isIntersecting) return;
      const sibs = Array.from(e.target.parentElement.children).filter((x) => x.classList.contains('reveal'));
      e.target.style.transitionDelay = `${Math.min(sibs.indexOf(e.target), 5) * 70}ms`;
      e.target.classList.add('in');
      io.unobserve(e.target);
    }), { threshold: 0.15 });
    targets.forEach((t) => io.observe(t));
  }
})();
