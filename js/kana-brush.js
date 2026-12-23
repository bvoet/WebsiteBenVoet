// A sheet of paper and a brush: write a kana from memory, then lay the real one under it.
// The brush is thick when it's slow and thin when it's quick, and a fast lift leaves a tail.
// Strokes are kept in paper units (0..1), so they survive a resize. Nothing is recognised or
// stored: compare() only measures how well the ink covers the printed shape. js/kana-order.js
// draws under and over the ink and takes every stroke as it's lifted (under, over, onStroke).

const THICK = 0.078; // of the paper
const THIN = 0.026;
const INK = '#111';

export function createBrush(canvas, onInk) {
  const ctx = canvas.getContext('2d');
  let strokes = []; // [[{ x, y, w }]]
  let model = null; // { char, font, color, box } once it's shown
  let live = null;
  let S = 1;
  const api = { under: null, over: null, onStroke: null, locked: false };

  const dab = (a, b) => {
    const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 0.004));
    for (let i = 1; i <= n; i++) {
      const u = i / n;
      ctx.beginPath();
      ctx.arc((a.x + (b.x - a.x) * u) * S, (a.y + (b.y - a.y) * u) * S, ((a.w + (b.w - a.w) * u) * S) / 2, 0, 7);
      ctx.fill();
    }
  };

  const line = (s) => {
    if (s.length) dab(s[0], s[0]);
    for (let i = 1; i < s.length; i++) dab(s[i - 1], s[i]);
  };

  function redraw() {
    S = canvas.width;
    ctx.clearRect(0, 0, S, S);
    api.under?.(ctx, S);
    if (model) {
      const { char, font, color, box } = model;
      const g = glyph(char, font);
      ctx.fillStyle = color;
      ctx.font = `600 ${g.size}px ${font}`;
      const k = (Math.max(box.w, box.h) * S) / Math.max(g.box.w, g.box.h);
      ctx.save();
      ctx.translate((box.x + box.w / 2) * S, (box.y + box.h / 2) * S);
      ctx.scale(k, k);
      ctx.fillText(char, g.ox - g.box.x - g.box.w / 2, g.oy - g.box.y - g.box.h / 2);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
    ctx.fillStyle = INK;
    for (const s of strokes) line(s);
    api.over?.(ctx, S);
    ctx.fillStyle = INK; // for the stroke being written
  }

  const point = (e) => {
    const r = canvas.getBoundingClientRect();
    return { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height, t: e.timeStamp };
  };

  canvas.addEventListener('pointerdown', (e) => {
    if (e.button || live || model || api.locked) return;
    e.preventDefault();
    canvas.setPointerCapture(e.pointerId);
    const p = { ...point(e), w: THICK * 0.7 };
    live = { id: e.pointerId, pts: [p], v: 0 };
    strokes.push(live.pts);
    ctx.fillStyle = INK;
    dab(p, p);
    onInk?.(true);
  });

  canvas.addEventListener('pointermove', (e) => {
    if (!live || e.pointerId !== live.id) return;
    for (const ev of e.getCoalescedEvents?.().length ? e.getCoalescedEvents() : [e]) {
      const a = live.pts.at(-1);
      const p = point(ev);
      const d = Math.hypot(p.x - a.x, p.y - a.y);
      if (d < 0.003) continue;
      const v = d / Math.max(1, p.t - a.t); // papers per ms
      live.v += (v - live.v) * 0.35;
      const want = Math.max(THIN, THICK - live.v * 22 * THICK);
      p.w = a.w + (want - a.w) * Math.min(1, d * 18); // the bristles take a moment to follow
      live.pts.push(p);
      dab(a, p);
    }
  });

  const lift = (e) => {
    if (!live || e.pointerId !== live.id) return;
    const { pts, v } = live;
    const b = pts.at(-1);
    const a = pts.at(-4) || pts[0];
    const d = Math.hypot(b.x - a.x, b.y - a.y);
    if (d > 0.004 && v > 0.0009) { // still moving: the tail of the stroke
      const len = Math.min(0.09, v * 38);
      const end = { x: b.x + ((b.x - a.x) / d) * len, y: b.y + ((b.y - a.y) / d) * len, w: 0.003, t: b.t };
      pts.push(end);
      dab(b, end);
    }
    live = null;
    api.onStroke?.(pts);
  };
  canvas.addEventListener('pointerup', lift);
  canvas.addEventListener('pointercancel', lift);

  new ResizeObserver(() => {
    const px = Math.round(canvas.clientWidth * Math.min(2, devicePixelRatio || 1));
    if (!px || px === canvas.width) return;
    canvas.width = px;
    canvas.height = px;
    redraw();
  }).observe(canvas);

  Object.assign(api, {
    line,
    redraw,
    drop() { strokes.pop(); },
    swap(i, pts) { strokes[i] = pts; },
    clear() { strokes = []; model = null; live = null; redraw(); onInk?.(false); },
    undo() { if (!model) { strokes.pop(); redraw(); onInk?.(strokes.length > 0); } },
    /** Lay the printed kana under the ink, at the ink's own size and place. Returns 0..100,
     *  or null on an empty sheet, where it just shows the kana. */
    reveal(char, font, color) {
      if (!strokes.length) {
        model = { char, font, color, box: { x: 0.18, y: 0.18, w: 0.64, h: 0.64 } };
        redraw();
        return null;
      }
      const ink = raster((g, n) => {
        g.fillStyle = '#000';
        for (const s of strokes) for (const p of s) { g.beginPath(); g.arc(p.x * n, p.y * n, Math.max(0.6, (p.w * n) / 2), 0, 7); g.fill(); }
        for (const s of strokes) for (let i = 1; i < s.length; i++) { g.lineWidth = Math.max(1, s[i].w * n); g.beginPath(); g.moveTo(s[i - 1].x * n, s[i - 1].y * n); g.lineTo(s[i].x * n, s[i].y * n); g.stroke(); }
      });
      const b = bounds(ink);
      model = { char, font, color, box: { x: b.x / N, y: b.y / N, w: b.w / N, h: b.h / N } };
      redraw();
      return compare(ink, b, char, font);
    },
  });
  return api;
}

// ── Measuring ──────────────────────────────────────────────────────────

const N = 128;

function raster(paint) {
  const c = document.createElement('canvas');
  c.width = N;
  c.height = N;
  const g = c.getContext('2d', { willReadFrequently: true });
  paint(g, N);
  const px = g.getImageData(0, 0, N, N).data;
  const out = new Uint8Array(N * N);
  for (let i = 0; i < out.length; i++) out[i] = px[i * 4 + 3] > 100 ? 1 : 0;
  return out;
}

function bounds(m) {
  let x0 = N;
  let y0 = N;
  let x1 = 0;
  let y1 = 0;
  for (let i = 0; i < m.length; i++) {
    if (!m[i]) continue;
    const x = i % N;
    const y = (i / N) | 0;
    x0 = Math.min(x0, x);
    x1 = Math.max(x1, x);
    y0 = Math.min(y0, y);
    y1 = Math.max(y1, y);
  }
  return x1 < x0 ? { x: 0, y: 0, w: 1, h: 1 } : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}

function glyph(char, font) {
  const size = 92 / [...char].length; // きゃ is two
  const ox = 18;
  const oy = 98;
  const m = raster((g) => { g.font = `600 ${size}px ${font}`; g.fillText(char, ox, oy); });
  return { size, ox, oy, m, box: bounds(m) };
}

// Both shapes at one size, centred: how much of the printed one has ink near it, and how much of
// the ink is near the printed one. Both have to be high, so neither a dot nor a blot scores.
function compare(ink, b, char, font) {
  const g = glyph(char, font);
  const fit = (m, box) => {
    const k = (N * 0.8) / Math.max(box.w, box.h);
    const pts = [];
    const grid = new Uint8Array(N * N);
    for (let y = 0; y < N; y++) {
      for (let x = 0; x < N; x++) {
        const sx = Math.round((x - N / 2) / k + box.x + box.w / 2);
        const sy = Math.round((y - N / 2) / k + box.y + box.h / 2);
        if (sx < 0 || sy < 0 || sx >= N || sy >= N || !m[sy * N + sx]) continue;
        grid[y * N + x] = 1;
        pts.push([x, y]);
      }
    }
    return { grid, pts };
  };
  const A = fit(ink, b);
  const B = fit(g.m, g.box);
  const R = 5;
  const near = (from, to) => {
    let hit = 0;
    for (const [x, y] of from.pts) {
      let ok = false;
      for (let dy = -R; dy <= R && !ok; dy++) {
        for (let dx = -R; dx <= R; dx++) {
          const X = x + dx;
          const Y = y + dy;
          if (dx * dx + dy * dy <= R * R && X >= 0 && Y >= 0 && X < N && Y < N && to.grid[Y * N + X]) { ok = true; break; }
        }
      }
      hit += ok;
    }
    return from.pts.length ? hit / from.pts.length : 0;
  };
  const r = near(B, A);
  const p = near(A, B);
  return r + p ? Math.round((200 * r * p) / (r + p)) : 0;
}
