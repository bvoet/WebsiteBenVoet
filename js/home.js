// Landing page: the tool index's preview, the year in the footer.
// Every tool is a big name in one list (a row with its line and drawing on a phone or
// without JS). On desktop a preview tile sits beside the list and springs to the name you
// point at or tab to, showing that tool's drawing, line and an Open button in its colour.
// js/strings.js runs the strings, js/now-playing.js the now-playing card.

const yearEl = document.getElementById('year');
if (yearEl) yearEl.textContent = String(new Date().getFullYear());

// iOS only shows :active press states when a touch listener exists.
document.addEventListener('touchstart', () => {}, { passive: true });

const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

// Damping ratio + response, as on the Collection page. Re-targets from the current value
// and velocity, so the preview can be redirected mid-flight.
function spring(from, to, { v = 0, response = 0.4, damping = 1, onUpdate }) {
  const k = (2 * Math.PI / response) ** 2;
  const c = 4 * Math.PI * damping / response;
  let x = from;
  let vel = v;
  let last = performance.now();
  let id = 0;
  const step = (now) => {
    let dt = Math.min(0.064, (now - last) / 1000);
    last = now;
    while (dt > 0) {
      const h = Math.min(dt, 1 / 240);
      vel += (-k * (x - to) - c * vel) * h;
      x += vel * h;
      dt -= h;
    }
    if (Math.abs(vel) < 0.5 && Math.abs(x - to) < 0.2) {
      onUpdate(to);
      return;
    }
    onUpdate(x);
    id = requestAnimationFrame(step);
  };
  if (reduce) {
    onUpdate(to);
    return { stop() {}, v: 0 };
  }
  id = requestAnimationFrame(step);
  return { stop() { cancelAnimationFrame(id); }, get v() { return vel; } };
}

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
if (tools && rows.length) {
  const peek = document.createElement('a');
  peek.className = 'peek';
  peek.tabIndex = -1; // the names are the links; this repeats the one you're on
  peek.setAttribute('aria-hidden', 'true');
  peek.innerHTML = '<div class="peek__art"></div><p class="peek__line"></p><span class="peek__go"></span>';
  tools.append(peek);
  tools.classList.add('has-peek');
  const art = peek.querySelector('.peek__art');
  const line = peek.querySelector('.peek__line');
  const go = peek.querySelector('.peek__go');

  let active = null;
  let y = 0;
  let anim = null;
  let live = null; // the Synth Lab scope while it's up

  const place = (row) => {
    const max = Math.max(0, tools.querySelector('.tools__list').offsetHeight - peek.offsetHeight);
    const target = clamp(row.offsetTop + row.offsetHeight / 2 - peek.offsetHeight / 2, 0, max);
    anim?.stop();
    anim = spring(y, target, {
      v: anim?.v || 0,
      response: 0.42,
      damping: 1,
      onUpdate: (val) => {
        y = val;
        peek.style.transform = `translate3d(0, ${val}px, 0)`;
      },
    });
  };

  const show = (row) => {
    if (row === active) return;
    active?.classList.remove('is-active');
    active = row;
    row.classList.add('is-active');
    const name = row.querySelector('.tool__name').textContent;
    peek.className = `peek ${[...row.classList].find((c) => c.startsWith('t-'))}`;
    peek.href = row.getAttribute('href');
    line.textContent = row.querySelector('.tool__line').textContent;
    go.textContent = `Open ${name}`;
    live?.stop();
    live = null;
    if (row.id === 'lab') live = scope(art);
    else {
      art.replaceChildren(row.querySelector('.tool__art').cloneNode(true));
      drawIn(art.firstElementChild);
    }
    // Next frame, so the drawing starts from rest and does its move (needle, knobs, waves).
    requestAnimationFrame(() => requestAnimationFrame(() => peek.classList.add('is-on')));
    if (!reduce) {
      art.animate([{ opacity: 0, transform: 'scale(0.96)' }, { opacity: 1, transform: 'none' }], { duration: 260, easing: 'cubic-bezier(0.25, 0.8, 0.25, 1)' });
      line.animate([{ opacity: 0.2 }, { opacity: 1 }], { duration: 220, easing: 'ease-out' });
    }
    place(row);
  };

  for (const row of rows) {
    row.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') show(row); });
    row.addEventListener('focus', () => show(row));
  }

  // #<tool> on the landing URL starts the preview on that tool.
  show(rows.find((r) => `#${r.id}` === location.hash) || rows[0]);
  addEventListener('resize', () => active && place(active));
}
