// Stroke order: a kana that writes itself (in the chart) or bends into its katakana, and a
// lesson on the paper where you write it stroke by stroke. The strokes come from KanjiVG
// (js/kana-strokes.js).

import { STROKES } from './kana-strokes.js?v=20261224c';

const BOX = 109; // KanjiVG's square
const STEP = 88; // きゃ is two of them, a little closer together
const reduce = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');

const strokesOf = (char) => [...char].flatMap((c, i) => STROKES[c].map((d) => ({ d, x: i * STEP })));
const widthOf = (char) => ([...char].length > 1 ? 180 : BOX);

// ── In the chart ───────────────────────────────────────────────────────

/** The kana as an SVG of its strokes. */
export function strokeSvg(char) {
  const paths = strokesOf(char).map(({ d, x }) => `<path d="${d}" pathLength="1"${x ? ` transform="translate(${x} 0)"` : ''}/>`).join('');
  return `<svg class="ord" viewBox="0 0 ${widthOf(char)} ${BOX}" aria-hidden="true">${paths}</svg>`;
}

/** Writes an SVG from strokeSvg() in stroke order. `trace` keeps the whole kana faintly
 *  visible and the stroke being written in the accent colour. Resolves when it's written. */
export function writeSvg(svg, { delay = 0, rate = 1, trace = false } = {}) {
  svg.settle?.();
  for (const a of svg.writing || []) a.cancel();
  svg.querySelector('.ord__ghost')?.remove();
  svg.writing = [];
  if (reduce?.matches) return Promise.resolve();
  const paths = [...svg.querySelectorAll('path')];
  if (trace) {
    const ghost = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    ghost.setAttribute('class', 'ord__ghost');
    ghost.append(...paths.map((p) => p.cloneNode()));
    svg.prepend(ghost);
  }
  const accent = getComputedStyle(svg).getPropertyValue('--accent').trim();
  let t = delay;
  for (const p of paths) {
    const duration = (170 + p.getTotalLength() * 4) / rate;
    const lit = trace ? { stroke: accent } : {};
    // The round cap would show as a dot before the stroke starts, so it waits unseen.
    svg.writing.push(p.animate([
      { strokeDasharray: '1 1', strokeDashoffset: 1, opacity: 0, ...lit },
      { strokeDasharray: '1 1', strokeDashoffset: 0.99, opacity: 1, offset: 0.01, ...lit },
      { strokeDasharray: '1 1', strokeDashoffset: 0, opacity: 1, ...lit },
    ], { duration, delay: t, easing: 'cubic-bezier(0.45, 0, 0.4, 1)', fill: 'backwards' }));
    t += duration + 110 / rate;
  }
  const mine = svg.writing;
  return Promise.all(mine.map((a) => a.finished)).then(() => {
    if (svg.writing === mine) svg.querySelector('.ord__ghost')?.remove();
  }, () => {}); // started again meanwhile
}

// ── Hiragana into katakana ─────────────────────────────────────────────

/** Which stroke of the old kana becomes which of the new one: in order, and with every stroke
 *  of both used, so where one has more, several run together or one splits. */
export function pairs(n, m) {
  const k = Math.max(n, m);
  return Array.from({ length: k }, (_, i) => [Math.floor((i * n) / k), Math.floor((i * m) / k)]);
}

const POINTS = 22;
const morphs = new Set();
let frame = 0;

function step(now) {
  frame = 0;
  for (const m of [...morphs]) {
    const u = Math.min(1, Math.max(0, (now - m.t0) / m.ms));
    const e = u < 0.5 ? 4 * u ** 3 : 1 - (-2 * u + 2) ** 3 / 2;
    if (u > 0) {
      m.now = m.lines.map(([a, b]) => a.map((v, i) => v + (b[i] - v) * e));
      m.now.forEach((pts, i) => m.paths[i].setAttribute('d', dOf(pts)));
    }
    if (u === 1) m.svg.settle();
  }
  if (morphs.size) frame ||= requestAnimationFrame(step);
}

const dOf = (pts) => {
  let d = `M${pts[0].toFixed(1)} ${pts[1].toFixed(1)}`;
  for (let i = 2; i < pts.length; i += 2) d += `L${pts[i].toFixed(1)} ${pts[i + 1].toFixed(1)}`;
  return d;
};

// A kana's strokes as flat lists of points, off a path that's never drawn.
const probe = globalThis.document?.createElementNS('http://www.w3.org/2000/svg', 'path');
const sampled = new Map();
export function pointsOf(char) {
  if (!sampled.has(char)) {
    sampled.set(char, strokesOf(char).map(({ d, x }) => {
      probe.setAttribute('d', d);
      const total = probe.getTotalLength();
      return Array.from({ length: POINTS }, (_, i) => probe.getPointAtLength((total * i) / (POINTS - 1))).flatMap((p) => [p.x + x, p.y]);
    }));
  }
  return sampled.get(char);
}

/** Bends the strokes of kana `from` into those of `to`, the one the SVG is of. `from` can also be
 *  what an earlier, unfinished morph had on screen (its svg.shape()). Resolves when it's there. */
export function morphSvg(svg, from, to, { delay = 0, ms = 620 } = {}) {
  svg.settle?.();
  if (reduce?.matches) return Promise.resolve();
  const old = typeof from === 'string' ? pointsOf(from) : from;
  const next = pointsOf(to);
  const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
  const lines = pairs(old.length, next.length).map(([a, b]) => [old[a], next[b]]);
  const paths = lines.map(([a]) => {
    const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    p.setAttribute('d', dOf(a));
    return p;
  });
  g.append(...paths);
  svg.append(g);
  svg.classList.add('is-morphing');
  return new Promise((done) => {
    const m = { svg, lines, paths, ms, now: lines.map(([a]) => a), t0: performance.now() + delay };
    svg.shape = () => m.now;
    svg.settle = () => {
      morphs.delete(m);
      g.remove();
      svg.classList.remove('is-morphing');
      svg.settle = svg.shape = null;
      done();
    };
    morphs.add(m);
    frame ||= requestAnimationFrame(step);
  });
}

// ── Judging one stroke ─────────────────────────────────────────────────

const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const lengthOf = (pts) => pts.reduce((n, p, i) => (i ? n + dist(pts[i - 1], p) : 0), 0);

/** n points at equal distances along a line. */
export function resample(pts, n = 24) {
  const total = lengthOf(pts);
  const out = [];
  let i = 1;
  let done = 0; // length up to pts[i - 1]
  for (let k = 0; k < n; k++) {
    const want = (total * k) / (n - 1);
    while (i < pts.length - 1 && done + dist(pts[i - 1], pts[i]) < want) { done += dist(pts[i - 1], pts[i]); i++; }
    const a = pts[i - 1];
    const b = pts[i] || a;
    const u = Math.min(1, (want - done) / (dist(a, b) || 1));
    out.push({ x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u });
  }
  return out;
}

const centre = (pts) => ({ x: pts.reduce((n, p) => n + p.x, 0) / pts.length, y: pts.reduce((n, p) => n + p.y, 0) / pts.length });

// How a stroke compares with a model, both resampled: the shape (mean distance once both are
// centred, as a part of the model's size) and how far off its place it is.
function compare(ink, model) {
  const a = centre(ink);
  const b = centre(model);
  const xs = model.map((p) => p.x);
  const ys = model.map((p) => p.y);
  const size = Math.max(0.12, Math.hypot(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)));
  const shape = ink.reduce((n, p, i) => n + Math.hypot(p.x - a.x - model[i].x + b.x, p.y - a.y - model[i].y + b.y), 0) / ink.length / size;
  return { shape, off: dist(a, b) };
}

/** Was that stroke `i` of `models` (point lists in paper units)? Returns 'ok', 'reversed',
 *  a number (it was that stroke instead) or 'no'. */
export function judge(pts, models, i) {
  const ink = resample(pts);
  const len = lengthOf(pts);
  const fit = (k, turned) => {
    const model = resample(models[k]);
    const ratio = (len + 0.06) / (lengthOf(models[k]) + 0.06);
    if (ratio < 0.4 || ratio > 2.4) return null;
    const c = compare(turned ? [...ink].reverse() : ink, model);
    return c.shape < 0.2 && c.off < 0.2 ? c : null;
  };
  const right = fit(i);
  let other = -1;
  let best = Infinity;
  for (let k = i + 1; k < models.length; k++) {
    const c = fit(k);
    if (!c || c.off >= best) continue;
    // Two alike, like the bars of き: it has to be clearly the other one.
    if (right && c.off > right.off - Math.min(0.06, dist(centre(models[i]), centre(models[k])) / 3)) continue;
    best = c.off;
    other = k;
  }
  if (other >= 0) return other;
  if (right) return 'ok';
  return fit(i, true) ? 'reversed' : 'no';
}

// ── The lesson ─────────────────────────────────────────────────────────

const BRUSH = 0.058; // of the paper, for a kana on its own

// Every stroke of a kana as points on the paper (0..1), with the brush's width.
function modelsOf(char) {
  const W = widthOf(char);
  const k = (W > BOX ? 0.95 : 0.86) / W;
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  return strokesOf(char).map(({ d, x }) => {
    path.setAttribute('d', d);
    const total = path.getTotalLength();
    const n = 48;
    return Array.from({ length: n }, (_, i) => {
      const u = i / (n - 1);
      const p = path.getPointAtLength(total * u);
      return {
        x: (p.x + x - W / 2) * k + 0.5,
        y: (p.y - BOX / 2) * k + 0.5,
        w: BRUSH * k * BOX * (1 - 0.3 * Math.sin(Math.PI * Math.min(1, u * 1.15)) - (u > 0.85 ? (u - 0.85) * 3 : 0)),
      };
    });
  });
}

/** Runs one kana on the paper. `on.step({ i, n, guided, why })` says where it is, `on.done({
 *  guided, misses })` that the last stroke is down. */
export function createLesson(brush, on) {
  let L = null;
  let raf = 0;

  const colour = () => getComputedStyle(document.body).getPropertyValue('--accent').trim();
  // Runs paint(0..1) for ms, then `then`; one at a time.
  const run = (ms, paint, then) => {
    cancelAnimationFrame(raf);
    const mine = L;
    const t0 = performance.now();
    const step = (now) => {
      if (L !== mine) return;
      const u = Math.min(1, Math.max(0, (now - t0) / ms));
      paint(u);
      brush.redraw();
      if (u < 1) raf = requestAnimationFrame(step);
      else then?.();
    };
    if (reduce?.matches) { paint(1); brush.redraw(); then?.(); } else raf = requestAnimationFrame(step);
  };

  const step = (why) => on.step({ i: L.i, n: L.models.length, guided: L.guided, why });

  // Shows the next stroke: where it starts, and which way it goes.
  function hint() {
    L.hint = 0;
    const m = L.models[L.i];
    run(320 + lengthOf(m) * 700, (u) => { L.hint = 1 - (1 - u) ** 2; });
  }

  // Under the ink: the whole kana when it's guided, and the stroke that's being shown.
  brush.under = (ctx, S) => {
    if (!L) return;
    if (L.guided) { ctx.fillStyle = '#d1d1d6'; for (const m of L.models) brush.line(m); }
    const shown = L.show >= 0 ? L.show : L.hint >= 0 ? L.i + L.hint : -1;
    if (shown < 0) return;
    const first = L.show >= 0 ? 0 : L.i;
    for (let k = first; k < L.models.length && k < shown; k++) {
      const m = L.models[k];
      ctx.fillStyle = colour();
      ctx.globalAlpha = 0.55;
      brush.line(m.slice(0, Math.max(1, Math.ceil(m.length * Math.min(1, shown - k)))));
      ctx.globalAlpha = 1;
    }
  };
  // Over it: the numbers where strokes start, and a stroke that wasn't right, fading.
  brush.over = (ctx, S) => {
    if (!L) return;
    if (L.wrong) {
      ctx.fillStyle = '#ff3b30';
      ctx.globalAlpha = L.wrong.a;
      brush.line(L.wrong.pts);
      ctx.globalAlpha = 1;
    }
    const all = L.show >= 0;
    if (!all && !(L.hint >= 0)) return;
    for (let k = all ? 0 : L.i; k < L.models.length && k <= (all ? L.show : L.i); k++) {
      const [p, , , q] = L.models[k];
      const r = S * 0.03;
      const d = Math.hypot(q.x - p.x, q.y - p.y) || 1;
      // Just before the start, so it doesn't hide it.
      const x = Math.max(r, Math.min(S - r, (p.x - ((q.x - p.x) / d) * 0.045) * S));
      const y = Math.max(r, Math.min(S - r, (p.y - ((q.y - p.y) / d) * 0.045) * S));
      ctx.fillStyle = colour();
      ctx.beginPath();
      ctx.arc(x, y, r, 0, 7);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.font = `700 ${r * 1.35}px Inter, system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(k + 1, x, y + r * 0.07);
      ctx.textAlign = 'start';
      ctx.textBaseline = 'alphabetic';
    }
  };

  brush.onStroke = (pts) => {
    if (!L || L.i >= L.models.length) return;
    if (L.i) brush.swap(L.i - 1, L.models[L.i - 1]); // if the last one was still settling
    if (lengthOf(pts) < 0.012) { brush.drop(); brush.redraw(); return; } // a tap
    const verdict = judge(pts, L.models, L.i);
    L.show = -1;
    if (verdict !== 'ok') {
      brush.drop();
      L.misses++;
      L.stuck++;
      L.wrong = { pts, a: 1 };
      step(verdict);
      const help = L.guided || L.stuck > 1;
      if (help) L.hint = -1;
      run(420, (u) => { L.wrong = u < 1 ? { pts, a: 1 - u } : null; }, () => { if (help) hint(); });
      return;
    }
    // Right: the ink settles onto the real stroke.
    const to = L.models[L.i];
    const from = resample(pts, to.length).map((p, i) => ({ ...p, w: pts[Math.min(pts.length - 1, Math.round((i / (to.length - 1)) * (pts.length - 1)))].w }));
    const at = L.i++;
    L.stuck = 0;
    L.hint = -1;
    L.wrong = null;
    const last = L.i === L.models.length;
    if (last) brush.locked = true;
    else step();
    run(200, (u) => {
      const e = 1 - (1 - u) ** 3;
      brush.swap(at, to.map((p, i) => ({ x: from[i].x + (p.x - from[i].x) * e, y: from[i].y + (p.y - from[i].y) * e, w: from[i].w + (p.w - from[i].w) * e })));
    }, () => {
      if (last) on.done({ guided: L.guided, misses: L.misses });
      else if (L.guided) hint();
    });
  };

  return {
    start(char, guided) {
      cancelAnimationFrame(raf);
      L = { models: modelsOf(char), i: 0, guided, misses: 0, stuck: 0, hint: -1, show: -1, wrong: null };
      brush.clear();
      brush.locked = false;
      step();
      if (guided) hint();
    },
    stop() { cancelAnimationFrame(raf); L = null; brush.locked = false; },
    /** Writes the whole kana in order, then takes it away again. Counts as a miss. */
    show() {
      if (!L || L.i >= L.models.length) return;
      if (!L.guided) L.misses++;
      L.hint = -1;
      const n = L.models.length;
      const mine = L;
      run(n * 620, (u) => { L.show = u * n; }, () => setTimeout(() => {
        if (L !== mine || L.show < 0) return;
        L.show = -1;
        if (L.guided) hint();
        else brush.redraw();
      }, 1100));
    },
    get state() { return L; },
  };
}
