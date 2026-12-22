// Landing page: the tools and the strings above them, the year in the footer.
// Every tool is a big name in one list (a row with its line and drawing on a phone or without
// JS). Rest on a name, or tab to it, and the six strings that make "BEN VOET" spell that tool
// instead, in its colour, with its line under them; off the names they go back. On a phone the
// strings stick under the bar and spell the row you've scrolled to.
// js/strings.js runs the strings, js/now-playing.js the record.

const yearEl = document.getElementById('year');
if (yearEl) yearEl.textContent = String(new Date().getFullYear());

// iOS only shows :active press states when a touch listener exists.
document.addEventListener('touchstart', () => {}, { passive: true });

const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

const tools = document.querySelector('.tools');
const rows = [...document.querySelectorAll('.tool')];

// The names come in one after another (css/home.css), and every line in a drawing gets
// pathLength=1 so it can draw itself.
rows.forEach((row, i) => row.style.setProperty('--i', i));
for (const el of document.querySelectorAll('.tool__art :is(path, circle, rect, line)')) el.setAttribute('pathLength', '1');

// In the preview, a drawing draws itself each time its tool comes up.
const drawIn = (svg) => {
  if (reduce) return;
  svg.querySelectorAll(':is(path, circle, rect, line):not(.dot, .scope__trace, .trace)').forEach((el, k) => {
    el.animate([{ strokeDasharray: '1 1', strokeDashoffset: 1 }, { strokeDasharray: '1 1', strokeDashoffset: 0 }], {
      duration: 700, delay: k * 60, easing: 'cubic-bezier(0.77, 0, 0.175, 1)', fill: 'backwards',
    });
  });
  svg.querySelectorAll('.dot, .glyph').forEach((el, k) => {
    el.animate([{ opacity: 0, scale: 0.3 }, { opacity: 1, scale: 1 }], {
      duration: 420, delay: 300 + k * 50, easing: 'cubic-bezier(0.34, 1.56, 0.64, 1)', fill: 'backwards',
    });
  });
};

// ── Spelling ────────────────────────────────────────────────────────────

const strings = document.getElementById('strings');
if (tools && strings && rows.length) {
  const line = document.getElementById('hero-line');
  const wide = matchMedia('(min-width: 900px)');
  tools.classList.add('has-strings');

  let active = null;
  let wait = 0;

  const say = (row, x = 0) => {
    clearTimeout(wait);
    if (row === active) return;
    active?.classList.remove('is-active');
    active = row;
    row?.classList.add('is-active');
    const color = row ? getComputedStyle(row).getPropertyValue('--accent').trim() : '';
    const word = row ? (row.dataset.word || row.querySelector('.tool__name').textContent).toUpperCase() : '';
    if (row) {
      line.textContent = row.querySelector('.tool__line').textContent;
      document.body.style.setProperty('--accent', color); // the bar's mark, and js/site.js
    } else document.body.style.removeProperty('--accent');
    document.body.classList.toggle('is-spelling', !!row);
    strings.dataset.word = word; // for js/strings.js, when a #<tool> link gets here first
    strings.dataset.color = color;
    // Down the list, up the strings: low E first.
    strings.dispatchEvent(new CustomEvent('spell', { detail: { word, color, x, string: 5 - (rows.indexOf(row) % 6) } }));
  };

  for (const row of rows) {
    // A short rest on a name first, so a sweep across the list doesn't flicker.
    row.addEventListener('pointerenter', (e) => {
      if (e.pointerType !== 'mouse' || !wide.matches) return;
      clearTimeout(wait);
      wait = setTimeout(() => say(row, e.clientX), 70);
    });
    row.addEventListener('pointerleave', (e) => {
      if (e.pointerType !== 'mouse' || !wide.matches) return;
      clearTimeout(wait);
      wait = setTimeout(say, 350, null, e.clientX);
    });
    row.addEventListener('focus', () => {
      if (!wide.matches || !row.matches(':focus-visible')) return;
      clearTimeout(wait);
      wait = setTimeout(say, 70, row, row.getBoundingClientRect().left);
    });
    row.addEventListener('blur', () => { clearTimeout(wait); wait = setTimeout(say, 100, null); });
  }

  // On a phone: the row under the strings, a little above the middle of the screen.
  const near = new Set();
  const spot = () => {
    // The name first; a tool only once you've started scrolling.
    if (!wide.matches) say((scrollY > 40 && rows.find((r) => near.has(r))) || null, innerWidth / 2);
  };
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) near[e.isIntersecting ? 'add' : 'delete'](e.target);
    spot();
  }, { rootMargin: '-44% 0px -55% 0px' });
  rows.forEach((r) => io.observe(r));

  addEventListener('scroll', spot, { passive: true });

  wide.addEventListener('change', () => say(null));
  addEventListener('pageshow', (e) => { if (e.persisted) { say(null); spot(); } }); // Back shows the name again

  // #<tool> on the landing URL starts on that tool.
  const start = wide.matches && rows.find((r) => `#${r.id}` === location.hash);
  if (start) say(start);
}
