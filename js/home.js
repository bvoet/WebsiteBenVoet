// Landing page: the tools' colours, the year in the footer.
// Every tool is a big name in one list (a row with its line and drawing on a phone or
// without JS). On desktop, resting on a name (or tabbing to it) floods the whole page with
// that tool's flat colour from the pointer: the type turns black, the strings white, and the
// record shows the tool's drawing. Off the names it drains away again. On a phone a tap
// floods the page as the tool opens. js/site.js carries the colour into the tool's page.
// js/strings.js runs the strings, js/now-playing.js the record.

const yearEl = document.getElementById('year');
if (yearEl) yearEl.textContent = String(new Date().getFullYear());

// iOS only shows :active press states when a touch listener exists.
document.addEventListener('touchstart', () => {}, { passive: true });

const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

// Synth Lab's preview: a scope on a synth voice playing an arpeggio. Two detuned saws through
// a resonant low-pass whose envelope snaps open on each note and closes as it decays, so the
// trace goes from buzzy with a resonant ripple to round, and drops flat between notes.
const ARP = [0, 7, 12, 3, 10, 7]; // semitones
const STEP = 0.46; // s a note
function scope(host) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 480 220');
  svg.setAttribute('aria-hidden', 'true');
  svg.innerHTML = '<path class="grid scope__grid" d="M0 110h480M120 20v180M240 20v180M360 20v180" /><path class="scope__trace" />';
  host.replaceChildren(svg);
  const trace = svg.querySelector('.scope__trace');
  const N = 240;
  const H = 28; // harmonics
  const s = new Float32Array(N + 1);
  const t0 = performance.now();
  let id = 0;
  const frame = (now) => {
    const T = Math.max(0, now - t0) / 1000; // a frame can be stamped before t0
    const step = Math.floor(T / STEP);
    const t = T - step * STEP; // time since note on
    const ratio = 2 ** (ARP[step % ARP.length] / 12);
    const gate = 0.3;
    const amp = t < 0.012 ? t / 0.012
      : t < gate ? 0.55 + 0.45 * Math.exp(-(t - 0.012) / 0.12)
        : (0.55 + 0.45 * Math.exp(-(gate - 0.012) / 0.12)) * Math.exp(-(t - gate) / 0.045);
    const fc = (1.3 + 11 * Math.exp(-t / 0.11)) * (1 + 0.25 * Math.sin(2 * Math.PI * 0.17 * T));
    const q = 3.2;
    const drift = 2 * Math.PI * 0.6 * T; // the second saw slides against the first
    const cycles = 1.6 * ratio;
    let peak = 0.0001;
    for (let i = 0; i <= N; i++) {
      const ph = 2 * Math.PI * (i / N) * cycles;
      let v = 0;
      for (let n = 1; n <= H; n++) {
        const r = n / fc;
        const g = 1 / Math.sqrt((1 - r * r) ** 2 + (r / q) ** 2);
        v += (g / n) * (Math.sin(n * ph) + 0.8 * Math.sin(n * (ph + drift)));
      }
      s[i] = v;
      peak = Math.max(peak, Math.abs(v));
    }
    let d = '';
    for (let i = 0; i <= N; i++) d += `${i ? 'L' : 'M'}${(i * 2).toFixed(1)} ${(110 - (s[i] / peak) * 82 * amp).toFixed(1)}`;
    trace.setAttribute('d', d);
    if (!reduce) id = requestAnimationFrame(frame);
  };
  frame(t0 + 60);
  return { stop() { cancelAnimationFrame(id); } };
}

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

// ── The flood ───────────────────────────────────────────────────────────

const EASE = 'cubic-bezier(0.23, 1, 0.32, 1)';
let sea = null; // the colours on screen, newest on top
let from = { x: 0, y: 0 }; // where the last one came from

const circle = (r) => `circle(${r}px at ${from.x}px ${from.y}px)`;
const reach = () => Math.hypot(Math.max(from.x, innerWidth - from.x), Math.max(from.y, innerHeight - from.y));

function flood(color, x, y) {
  if (!sea) {
    sea = document.createElement('div');
    sea.className = 'flood';
    sea.setAttribute('aria-hidden', 'true');
    document.body.prepend(sea);
  }
  const wave = document.createElement('div');
  wave.style.background = color;
  sea.append(wave);
  from = { x, y };
  document.body.style.setProperty('--accent', color); // the bar's mark, and js/site.js
  document.body.classList.add('is-flooded');
  const a = reduce
    ? wave.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 250, easing: 'ease' })
    : wave.animate([{ clipPath: circle(0) }, { clipPath: circle(reach()) }], { duration: 650, easing: EASE });
  // Once it covers the page, the colours under it can go.
  a.finished.then(() => { while (wave.previousSibling) wave.previousSibling.remove(); }, () => {});
}

function drain(now) {
  if (!sea) return;
  const old = sea;
  sea = null;
  document.body.classList.remove('is-flooded');
  document.body.style.removeProperty('--accent');
  if (now) { old.remove(); return; }
  const a = reduce
    ? old.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 250, easing: 'ease' })
    : old.animate([{ clipPath: circle(reach()) }, { clipPath: circle(0) }], { duration: 450, easing: EASE });
  a.finished.then(() => old.remove(), () => old.remove());
}

if (tools && rows.length) {
  const strings = document.getElementById('strings');
  const line = document.getElementById('hero-line');
  const wide = matchMedia('(min-width: 900px)');
  const peek = document.createElement('a');
  peek.className = 'peek';
  peek.tabIndex = -1; // the names are the links; this repeats the one you're on
  peek.setAttribute('aria-hidden', 'true');
  peek.innerHTML = '<div class="peek__art"></div>';
  strings.append(peek);
  tools.classList.add('has-peek');
  const art = peek.querySelector('.peek__art');

  let active = null;
  let live = null; // the Synth Lab scope while it's up
  let wait = 0;
  const colorOf = (row) => getComputedStyle(row).getPropertyValue('--accent').trim();
  const ring = (on, i) => strings.dispatchEvent(new CustomEvent('flood', { detail: { on, string: i } }));

  const show = (row, x, y) => {
    clearTimeout(wait);
    if (row === active) return;
    active?.classList.remove('is-active');
    active = row;
    row.classList.add('is-active');
    peek.className = `peek ${[...row.classList].find((c) => c.startsWith('t-'))}`;
    peek.href = row.getAttribute('href');
    line.textContent = row.querySelector('.tool__line').textContent;
    live?.stop();
    live = null;
    if (row.id === 'lab') live = scope(art);
    else {
      art.replaceChildren(row.querySelector('.tool__art').cloneNode(true));
      drawIn(art.firstElementChild);
    }
    // Next frame, so the drawing starts from rest and does its move (needle, knobs, waves).
    requestAnimationFrame(() => requestAnimationFrame(() => peek.classList.add('is-on')));
    flood(colorOf(row), x, y);
    // Down the list, up the strings: low E first.
    ring(true, 5 - (rows.indexOf(row) % 6));
  };

  const hide = (now) => {
    clearTimeout(wait);
    if (!active) return;
    active.classList.remove('is-active');
    active = null;
    live?.stop();
    live = null;
    drain(now === true);
    ring(false);
  };

  // A short rest on a name before it floods, so a sweep down the list doesn't flash.
  const over = (row, e) => {
    if (e.pointerType !== 'mouse' || !wide.matches) return;
    clearTimeout(wait);
    if (row === active) return;
    let { clientX: x, clientY: y } = e;
    const track = (m) => { x = m.clientX; y = m.clientY; };
    row.addEventListener('pointermove', track);
    wait = setTimeout(() => show(row, x, y), 90);
    row.addEventListener('pointerleave', () => row.removeEventListener('pointermove', track), { once: true });
  };
  const leave = (e) => {
    if (e.pointerType !== 'mouse') return;
    clearTimeout(wait);
    wait = setTimeout(hide, 450); // time to cross to the record or back
  };

  for (const row of rows) {
    row.addEventListener('pointerenter', (e) => over(row, e));
    row.addEventListener('pointerleave', leave);
    row.addEventListener('focus', () => {
      if (!wide.matches || !row.matches(':focus-visible')) return;
      clearTimeout(wait);
      const r = row.getBoundingClientRect();
      wait = setTimeout(() => show(row, r.left, r.top + r.height / 2), 90); // holding Tab doesn't flash either
    });
    row.addEventListener('blur', () => { clearTimeout(wait); wait = setTimeout(hide, 100); });
    row.addEventListener('click', (e) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey) return;
      if (wide.matches) { show(row, e.clientX, e.clientY); return; } // a tap on a tablet
      flood(colorOf(row), e.clientX, e.clientY);
      ring(true, 5 - (rows.indexOf(row) % 6));
    });
  }
  peek.addEventListener('pointerenter', () => clearTimeout(wait));
  peek.addEventListener('pointerleave', leave);

  // The colour belongs to the first screen: scrolling on, the page is black again.
  addEventListener('scroll', () => { if (active && scrollY > 80) hide(); }, { passive: true });
  wide.addEventListener('change', () => hide(true));
  // Coming back with the Back button, the page starts black.
  addEventListener('pagehide', () => { hide(true); drain(true); ring(false); });

  // #<tool> on the landing URL starts on that tool.
  const start = wide.matches && rows.find((r) => `#${r.id}` === location.hash);
  if (start) {
    const r = start.getBoundingClientRect();
    show(start, r.left, r.top + r.height / 2);
  }
}
