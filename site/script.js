/**
 * ILAKKU · site behaviour
 * Reads ILAKKU_DATA (data.js) and renders every dynamic section.
 * No content lives here: edit data.js instead.
 */
(function () {
  'use strict';

  const D = window.ILAKKU_DATA;
  const SHOTS = 'assets/shots/';
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const icon = (name, cls) => `<svg class="icon ${cls || ''}" aria-hidden="true"><use href="#i-${name}"/></svg>`;
  const el = (tag, cls, html) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (html !== undefined) n.innerHTML = html;
    return n;
  };
  const text = (id, value) => { const n = $(id); if (n) n.textContent = value; };

  /* ================= THEME ================= */
  function initTheme() {
    $('themeToggle').addEventListener('click', () => {
      const next = document.documentElement.getAttribute('data-theme') === 'light' ? 'dark' : 'light';
      document.documentElement.setAttribute('data-theme', next);
      try { localStorage.setItem('ilakku-theme', next); } catch (e) { /* storage unavailable */ }
    });
  }

  /* ================= HEADER ================= */
  function renderNav() {
    const nav = $('chapterNav');
    D.nav.forEach((item) => {
      const a = el('a', null, esc(item.label));
      a.href = '#' + item.id;
      a.dataset.target = item.id;
      nav.appendChild(a);
    });
    const dl = el('a', 'nav-extra', `${icon('download')}<span>Download the app</span>`);
    dl.href = '#download';
    nav.appendChild(dl);
  }
  function initHeader() {
    const header = $('siteHeader');
    const onScroll = () => header.classList.toggle('scrolled', window.scrollY > 12);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    const btn = $('navToggle');
    btn.addEventListener('click', () => {
      const open = document.body.classList.toggle('menu-open');
      btn.setAttribute('aria-expanded', String(open));
    });
    $('chapterNav').addEventListener('click', (e) => { if (e.target.closest('a')) document.body.classList.remove('menu-open'); });
    const links = Array.from(document.querySelectorAll('#chapterNav a[data-target]'));
    const sections = D.nav.map((n) => $(n.id)).filter(Boolean);
    const spy = () => {
      let current = sections[0].id;
      const line = window.scrollY + window.innerHeight * 0.3;
      sections.forEach((s) => { if (s.offsetTop <= line) current = s.id; });
      links.forEach((l) => l.classList.toggle('active', l.dataset.target === current));
    };
    spy();
    window.addEventListener('scroll', spy, { passive: true });
  }

  /* ================= RELEASE: version, notes and the APK link ================= */
  function setRelease(version, apk, notes) {
    document.querySelectorAll('[data-apk]').forEach((a) => { a.href = apk; a.rel = 'noopener'; });
    document.querySelectorAll('[data-version-sub]').forEach((n) => { n.textContent = `v${version} · ${D.meta.minAndroid} · free, no account`; });
    document.querySelectorAll('[data-version]').forEach((n) => { n.textContent = version; });
    if (notes && notes.length) {
      const list = $('whatsNewList');
      list.textContent = '';
      notes.forEach((t) => { const li = document.createElement('li'); li.textContent = t; list.appendChild(li); });
      $('whatsNew').hidden = false;
    }
  }
  function loadRelease() {
    setRelease(D.meta.versionFallback, D.meta.apkFallback, null);
    fetch(D.meta.server + '/release.json', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((r) => {
        if (!r || !r.version) return;
        const apk = r.apk_url && /^https:\/\//.test(r.apk_url) ? r.apk_url : D.meta.apkFallback;
        setRelease(r.version, apk, r.notes);
      })
      .catch(() => undefined);
  }

  /* ================= PHONE SLIDES ================= */
  function slide(file, label) {
    const img = el('img', 'phone-slide');
    img.src = SHOTS + file;
    img.alt = label || 'Ilakku screen';
    img.loading = 'lazy';
    img.decoding = 'async';
    return img;
  }
  // Fades through `files` inside `screen`; returns { stop }.
  function cycle(screen, files, ms) {
    screen.textContent = '';
    files.forEach((f) => screen.appendChild(slide(f.file || f, f.label)));
    if (!screen.children.length) return { stop() {} };
    screen.children[0].classList.add('active');
    if (screen.children.length === 1 || reduceMotion) return { stop() {} };
    let i = 0;
    const t = setInterval(() => {
      screen.children[i].classList.remove('active');
      i = (i + 1) % screen.children.length;
      screen.children[i].classList.add('active');
    }, ms);
    return { stop() { clearInterval(t); } };
  }

  /* ================= HERO ================= */
  function renderHero() {
    text('heroTagline', D.hero.tagline);
    $('heroHeadline').innerHTML = esc(D.hero.headline).replace('actually', '<em>actually</em>');
    text('heroLede', D.hero.lede);
    $('heroPrimary').querySelector('.btn-label').textContent = D.hero.ctaPrimary.label;
    const sec = $('heroSecondary');
    sec.innerHTML = `${icon(D.hero.ctaSecondary.icon)}<span>${esc(D.hero.ctaSecondary.label)}</span>`;
    sec.href = D.hero.ctaSecondary.href;
    cycle($('heroPhoneScreen'), D.hero.screens.map((s) => s + '.webp'), 3200);
    // The logo writes itself, as in the app's splash screen.
    fetch('assets/logo.svg')
      .then((r) => r.text())
      .then((svg) => {
        const box = $('heroMark');
        box.innerHTML = svg;
        if (reduceMotion) return;
        const paths = box.querySelectorAll('path');
        paths.forEach((p) => {
          p.setAttribute('pathLength', '1');
          p.style.strokeDasharray = '1';
          p.style.strokeDashoffset = '1';
        });
        requestAnimationFrame(() => requestAnimationFrame(() => paths.forEach((p, i) => {
          p.style.transition = `stroke-dashoffset 1.8s cubic-bezier(.65,0,.35,1) ${0.15 + i * 0.008}s`;
          p.style.strokeDashoffset = '0';
        })));
      })
      .catch(() => { $('heroMark').innerHTML = '<img src="assets/logo.svg" alt="">'; });
  }

  /* ================= PILLARS ================= */
  function renderPillars() {
    const grid = $('pillarsGrid');
    D.pillars.forEach((p) => grid.appendChild(el('div', 'pillar reveal', `<div class="pillar-value">${esc(p.value)}</div><span class="pillar-unit">${esc(p.unit)}</span><p class="pillar-label">${esc(p.label)}</p>`)));
  }

  /* ================= WHY: sticky phone + arc ================= */
  const cardHTML = (row, n) => `<div class="oc-head"><span class="oc-icon">${icon(row.icon)}</span><div><span class="oc-num">${String(n).padStart(2, '0')}</span><span class="oc-title">${esc(row.title)}</span></div></div><p class="oc-typical">${esc(row.typical)}</p><p class="oc-ilakku">${esc(row.ilakku)}</p>`;
  const screensFor = (row) => (row.screens || []).map((k) => D.screens[k]).filter(Boolean);

  function renderWhy() {
    text('whyEyebrow', D.why.eyebrow);
    text('whyHeading', D.why.heading);
    text('whyIntro', D.why.intro);
    const rows = D.why.rows;

    // Desktop: cards trace an arc beside a still phone as the page scrolls.
    const arc = $('orbitArc');
    const outer = $('orbitOuter');
    const cards = rows.map((r, i) => { const c = el('div', 'orbit-card', cardHTML(r, i + 1)); arc.appendChild(c); return c; });
    let active = -1;
    let handle = null;
    const show = (i) => {
      if (i === active) return;
      if (cards[active]) cards[active].classList.remove('active');
      cards[i].classList.add('active');
      active = i;
      if (handle) handle.stop();
      handle = cycle($('orbitPhoneScreen'), screensFor(rows[i]), 2200);
    };
    const STEP = 128, CURVE = 90, FADE = 3.4;
    const layout = (pos) => {
      cards.forEach((c, i) => {
        const d = i - pos, a = Math.abs(d);
        c.style.transform = `translate(${(Math.min(a / 3, 1) * CURVE).toFixed(1)}px, calc(-50% + ${(d * STEP).toFixed(1)}px)) scale(${(1 - Math.min(a, 4) * 0.055).toFixed(3)})`;
        c.style.opacity = Math.max(0, 1 - a / FADE).toFixed(2);
        c.style.zIndex = String(200 - Math.round(a * 10));
      });
      show(Math.max(0, Math.min(cards.length - 1, Math.round(pos))));
    };
    layout(0);
    let ticking = false;
    const sync = () => {
      ticking = false;
      if (getComputedStyle(outer).display === 'none') return;
      const scrollable = outer.offsetHeight - window.innerHeight;
      const p = scrollable > 0 ? Math.max(0, Math.min(1, -outer.getBoundingClientRect().top / scrollable)) : 0;
      layout(p * (rows.length - 1));
    };
    const onScroll = () => { if (!ticking) { ticking = true; requestAnimationFrame(sync); } };
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    $('orbitPhone').addEventListener('click', () => {
      const s = screensFor(rows[active])[0];
      if (s) openLightbox(s, rows[active].ilakku);
    });

    // Mobile: the phone stays still and the cards swipe, playing by themselves.
    const track = $('orbitTrack');
    const dotsBox = $('orbitDots');
    const mcards = rows.map((r, i) => { const c = el('div', 'orbit-card', cardHTML(r, i + 1)); track.appendChild(c); return c; });
    let mActive = -1, mHandle = null, timer = null, resume = null, paused = false, visible = false;
    const goTo = (i) => {
      const c = mcards[i];
      track.scrollTo({ left: c.offsetLeft - (track.clientWidth - c.offsetWidth) / 2, behavior: i === 0 ? 'auto' : 'smooth' });
    };
    const dots = rows.map((_, i) => {
      const d = el('button', 'orbit-dot');
      d.type = 'button';
      d.setAttribute('aria-label', `Show ${rows[i].title}`);
      d.addEventListener('click', () => { pause(); goTo(i); resumeSoon(); });
      dotsBox.appendChild(d);
      return d;
    });
    const schedule = () => { clearTimeout(timer); if (!paused && visible && !reduceMotion) timer = setTimeout(() => goTo((mActive + 1) % mcards.length), 4200); };
    const pause = () => { paused = true; clearTimeout(timer); clearTimeout(resume); };
    const resumeSoon = () => { clearTimeout(resume); resume = setTimeout(() => { paused = false; schedule(); }, 4000); };
    ['touchstart', 'pointerdown'].forEach((e) => track.addEventListener(e, pause, { passive: true }));
    ['touchend', 'pointerup'].forEach((e) => track.addEventListener(e, resumeSoon, { passive: true }));
    const setM = (i) => {
      if (i === mActive) return;
      if (mcards[mActive]) { mcards[mActive].classList.remove('active'); dots[mActive].classList.remove('active'); }
      mcards[i].classList.add('active');
      dots[i].classList.add('active');
      mActive = i;
      if (mHandle) mHandle.stop();
      mHandle = cycle($('orbitMobileScreen'), screensFor(rows[i]), 2000);
      schedule();
    };
    let mt = false;
    track.addEventListener('scroll', () => {
      if (mt) return;
      mt = true;
      requestAnimationFrame(() => {
        mt = false;
        const centre = track.scrollLeft + track.clientWidth / 2;
        let best = 0, dist = Infinity;
        mcards.forEach((c, i) => { const d = Math.abs(c.offsetLeft + c.offsetWidth / 2 - centre); if (d < dist) { dist = d; best = i; } });
        setM(best);
      });
    }, { passive: true });
    new IntersectionObserver((e) => { visible = e[0].isIntersecting; if (visible) schedule(); else clearTimeout(timer); }, { threshold: 0.35 }).observe($('orbitMobile'));
    setM(0);
  }

  /* ================= MOODS ================= */
  function renderMoods() {
    text('moodsEyebrow', D.moods.eyebrow);
    text('moodsHeading', D.moods.heading);
    text('moodsIntro', D.moods.intro);
    const list = $('moodList');
    const screen = $('moodScreen');
    const halo = $('moodHalo');
    const moods = D.moods.list;
    screen.textContent = '';
    moods.forEach((m) => screen.appendChild(slide(m.shot, `${m.name} theme`)));
    const DWELL = 4600;
    let current = -1, timer = null, paused = false, visible = false, started = 0, raf = null;
    const items = moods.map((m, i) => {
      const b = el('button', 'mood', `<span class="mood-dot" aria-hidden="true">${m.swatch.map(() => '<i></i>').join('')}</span><span class="mood-q">${esc(m.mood)}<small>${esc(m.name)} · <span class="ta">${esc(m.ta)}</span></small></span><p class="mood-why">${esc(m.why)}</p><span class="mood-bar"><i></i></span>`);
      b.type = 'button';
      b.setAttribute('role', 'tab');
      b.style.setProperty('--mc', m.color);
      b.querySelectorAll('.mood-dot i').forEach((dot, k) => dot.style.setProperty('--sw', m.swatch[k]));
      b.addEventListener('click', () => { paused = true; select(i); clearTimeout(timer); setTimeout(() => { paused = false; schedule(); }, 12000); });
      list.appendChild(b);
      return b;
    });
    const tick = () => {
      const bar = items[current] && items[current].querySelector('.mood-bar i');
      if (bar) bar.style.width = paused || reduceMotion ? '100%' : `${Math.min(100, ((performance.now() - started) / DWELL) * 100)}%`;
      raf = requestAnimationFrame(tick);
    };
    const schedule = () => {
      clearTimeout(timer);
      started = performance.now();
      if (!paused && visible && !reduceMotion) timer = setTimeout(() => select((current + 1) % moods.length), DWELL);
    };
    function select(i) {
      if (current >= 0) { items[current].classList.remove('active'); items[current].setAttribute('aria-selected', 'false'); screen.children[current].classList.remove('active'); }
      current = i;
      items[i].classList.add('active');
      items[i].setAttribute('aria-selected', 'true');
      screen.children[i].classList.add('active');
      halo.style.setProperty('--mc', moods[i].color);
      schedule();
    }
    new IntersectionObserver((e) => {
      visible = e[0].isIntersecting;
      if (visible) { schedule(); if (!raf) tick(); } else { clearTimeout(timer); cancelAnimationFrame(raf); raf = null; }
    }, { threshold: 0.3 }).observe($('moods'));
    select(0);
    $('moodPhone').addEventListener('click', () => openLightbox({ file: moods[current].shot, label: moods[current].name }, `${moods[current].name}: ${moods[current].why}`));
  }

  /* ================= FEATURES ================= */
  function renderFeatures() {
    text('featuresEyebrow', D.features.eyebrow);
    text('featuresHeading', D.features.heading);
    text('featuresIntro', D.features.intro);
    const grid = $('bento');
    D.features.groups.forEach((g) => {
      const card = el('div', `bento-card size-${g.size}${g.illustration ? ' has-illustration' : ''} reveal`);
      if (g.illustration) card.appendChild(el('div', 'bento-illustration', `<svg viewBox="0 0 220 150" aria-hidden="true"><use href="#${g.illustration}"/></svg>`));
      const body = g.illustration ? el('div', 'bento-body') : card;
      body.appendChild(el('div', 'fg-head', `<div class="fg-icon">${icon(g.icon)}</div><h3 class="fg-title">${esc(g.title)}</h3><span class="tile-chevron">${icon('chevron')}</span>`));
      body.appendChild(el('p', 'fg-blurb', esc(g.blurb)));
      body.appendChild(el('div', 'kw-grid', g.items.map((f) => `<span class="kw-item"><span class="kw-icon">${icon(f.icon)}</span><span class="kw-text">${esc(f.text)}</span></span>`).join('')));
      if (g.illustration) card.appendChild(body);
      card.addEventListener('click', () => card.classList.toggle('open'));
      grid.appendChild(card);
    });
  }

  /* ================= DEMO ================= */
  function renderDemo() {
    text('demoEyebrow', D.demo.eyebrow);
    text('demoHeading', D.demo.heading);
    text('demoIntro', D.demo.intro);
    $('demoPoints').innerHTML = D.demo.points.map((p) => `<li>${icon('check')}<span>${esc(p)}</span></li>`).join('');
    const v = $('demoVideo');
    v.poster = D.demo.poster;
    v.src = D.demo.video;
  }

  /* ================= PRIVACY ================= */
  function renderPrivacy() {
    const P = D.privacy;
    text('vowEyebrow', P.eyebrow);
    text('vowHeading', P.heading);
    text('vowIntro', P.intro);
    $('vowQuote').innerHTML = `“${esc(P.quote)}”<span>${esc(P.quoteSource)}</span>`;
    document.querySelectorAll('#flow [data-k]').forEach((n) => { n.textContent = P.diagram[n.dataset.k]; });
    $('vowPoints').innerHTML = P.points.map((p) => `<li><span class="vp-icon">${icon(p.icon)}</span><div><h4>${esc(p.title)}</h4><p>${esc(p.detail)}</p></div></li>`).join('');
  }

  /* ================= DOWNLOAD ================= */
  function renderDownload() {
    const G = D.download;
    text('getEyebrow', G.eyebrow);
    text('getHeading', G.heading);
    text('getIntro', G.intro);
    $('getBadges').innerHTML = G.badges.map((b) => `<span class="badge"><span class="dot"></span>${esc(b)}</span>`).join('');
    $('getSteps').innerHTML = G.steps.map((s, i) => `<div class="get-step reveal"><span class="get-step-num">${i + 1}</span><h4>${esc(s.title)}</h4><p>${esc(s.detail)}</p></div>`).join('');
    $('getPhones').innerHTML = G.phones.map(([brand, path]) => `<dt>${esc(brand)}</dt><dd>${esc(path)}</dd>`).join('');
  }

  /* ================= FAQ ================= */
  function renderFaq() {
    $('faqList').innerHTML = D.faq.map((f) => `<details><summary><span>${esc(f.q)}</span>${icon('plus')}</summary><p>${esc(f.a)}</p></details>`).join('');
  }

  /* ================= CREATOR + FOOTER ================= */
  function renderCreator() {
    const C = D.creator;
    text('creatorHeading', C.heading);
    text('creatorName', C.name);
    text('creatorTagline', C.tagline);
    const avatar = $('creatorAvatar');
    const img = el('img');
    img.src = C.photo;
    img.alt = C.name;
    img.onerror = () => { avatar.textContent = C.initials; };
    avatar.appendChild(img);
    $('creatorLinks').innerHTML = C.links.map((l) => `<a class="creator-link" href="${esc(l.url)}" target="_blank" rel="noopener">${icon(l.icon)}<span>${esc(l.label)}</span></a>`).join('');
  }
  function renderFooter() {
    text('footerLine1', D.footer.line1);
    text('footerLine2', D.footer.line2);
    $('footerLinks').innerHTML = D.footer.links.map((l) => `<li><a href="${esc(l.url)}">${esc(l.label)}</a></li>`).join('');
  }

  /* ================= LIGHTBOX ================= */
  function openLightbox(s, caption) {
    $('lightboxImg').src = SHOTS + s.file;
    $('lightboxImg').alt = s.label;
    text('lightboxCaption', caption || s.label);
    $('lightbox').classList.add('open');
    $('lightbox').setAttribute('aria-hidden', 'false');
  }
  function initLightbox() {
    const box = $('lightbox');
    const close = () => { box.classList.remove('open'); box.setAttribute('aria-hidden', 'true'); };
    $('lightboxClose').addEventListener('click', close);
    box.addEventListener('click', (e) => { if (e.target === box) close(); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });
  }

  /* ================= REVEAL ================= */
  function initReveal() {
    const targets = document.querySelectorAll('.reveal');
    if (!('IntersectionObserver' in window) || reduceMotion) { targets.forEach((t) => t.classList.add('visible')); return; }
    const io = new IntersectionObserver((entries) => entries.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('visible'); io.unobserve(e.target); } }), { threshold: 0.18 });
    targets.forEach((t) => io.observe(t));
  }

  /* ================= INIT ================= */
  if (!D) { console.error('ILAKKU_DATA is missing: data.js did not load before script.js.'); return; }
  const safe = (name, fn) => { try { fn(); } catch (err) { console.error(`Ilakku site: ${name} failed`, err); } };
  safe('theme', initTheme);
  safe('nav', renderNav);
  safe('hero', renderHero);
  safe('pillars', renderPillars);
  safe('why', renderWhy);
  safe('moods', renderMoods);
  safe('features', renderFeatures);
  safe('demo', renderDemo);
  safe('privacy', renderPrivacy);
  safe('download', renderDownload);
  safe('faq', renderFaq);
  safe('creator', renderCreator);
  safe('footer', renderFooter);
  safe('header', initHeader);
  safe('release', loadRelease);
  safe('lightbox', initLightbox);
  safe('reveal', initReveal);
})();
