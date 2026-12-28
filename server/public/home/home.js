// Ilakku download page: the latest version and its notes, the theme switch, and small motion.
// Text is set with textContent only.
(() => {
  // The latest release, as published from the owner's page.
  fetch('/home/release.json', { cache: 'no-store' })
    .then((r) => (r.ok ? r.json() : null))
    .then((r) => {
      if (!r || !r.version) return;
      const date = r.published_at ? new Date(r.published_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '';
      const line = document.querySelector('[data-version-line]');
      if (line) line.textContent = `Version ${r.version}${date ? `, ${date}` : ''}. For Android 7 and newer. Free, with no account and no ads.`;
      const hero = document.querySelector('[data-version]');
      if (hero) hero.textContent = `Version ${r.version} · Free · No sign-up · No ads · Works offline`;
      if (Array.isArray(r.notes) && r.notes.length) {
        const list = document.querySelector('[data-notes]');
        for (const n of r.notes) {
          const li = document.createElement('li');
          li.textContent = n;
          list.append(li);
        }
        document.querySelector('[data-whats-new]').hidden = false;
      }
      if (!r.apk) {
        for (const a of document.querySelectorAll('[data-download]')) {
          a.href = '#download';
          a.removeAttribute('data-download');
        }
        const fine = document.querySelector('.download-card .fine');
        if (fine) fine.textContent = 'The download link is being updated. Please check back in a little while.';
      }
    })
    .catch(() => undefined);

  // Light or dark screenshots of the four themes.
  const chips = document.querySelectorAll('.theme-switch .chip');
  for (const chip of chips) {
    chip.addEventListener('click', () => {
      const mode = chip.dataset.mode;
      for (const c of chips) {
        const on = c === chip;
        c.classList.toggle('is-on', on);
        c.setAttribute('aria-pressed', String(on));
      }
      for (const img of document.querySelectorAll('[data-theme-shot]')) img.src = `/home/shots/theme-${img.dataset.themeShot}-${mode}.webp`;
    });
  }

  // Sections fade in as they arrive; the floating button shows once the hero has gone.
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!still && 'IntersectionObserver' in window) {
    const seen = new IntersectionObserver((entries) => {
      for (const e of entries) if (e.isIntersecting) { e.target.classList.add('is-in'); seen.unobserve(e.target); }
    }, { rootMargin: '0px 0px -8% 0px' });
    for (const el of document.querySelectorAll('.feature, .theme, .p-card, .faq details, .link-card, .steps, .download-card, .video-frame')) {
      el.classList.add('reveal');
      seen.observe(el);
    }
  }
  const float = document.querySelector('[data-float]');
  const hero = document.querySelector('.hero');
  const download = document.querySelector('#download');
  if (float && hero && 'IntersectionObserver' in window) {
    let heroOut = false;
    let atDownload = false;
    const show = () => float.classList.toggle('is-shown', heroOut && !atDownload);
    new IntersectionObserver(([e]) => { heroOut = !e.isIntersecting; show(); }).observe(hero);
    new IntersectionObserver(([e]) => { atDownload = e.isIntersecting; show(); }).observe(download);
  }
})();
