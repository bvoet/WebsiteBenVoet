// Sand on a plate: the tuner's page is a black plate with thousands of loose grains on it. When a
// string sounds the plate vibrates, the grains hop wherever it moves and end up where it stands
// still, so each string draws its own figure (Ernst Chladni, 1787). Used by js/tuner.js.

// Per string, low E first: how many half waves the plate has each way, and whether the two
// directions add up or cancel. Higher strings, finer figures.
const MODES = [[1, 3, 1], [2, 4, -1], [3, 5, 1], [2, 6, 1], [4, 6, -1], [3, 7, -1]];
const STILL = 0.055; // the plate has to move this much to throw a grain
const HOP = 105; // ms in the air
const FADE = 900; // ms, the string dying away
const JOLT = 300; // ms, a new figure throws the sand all over the plate first
const SHADES = [0.42, 0.62, 0.86];

/** canvas: lies behind the page. Returns { strike(i), sound(i), hush(), redraw() }. */
export function createSand(canvas) {
  const g = canvas.getContext('2d');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  let W = 0;
  let H = 0;
  let side = 1; // one plate; beyond its edges the figure goes on, mirrored
  let grains = [];
  let mode = null;
  let hit = -1e9; // when the string was last heard
  let turned = -1e9; // when the figure last changed
  let on = false; // it keeps sounding until hush()
  let raf = 0;

  // How far the plate moves at a point (about -1..1), and its slope, per px.
  const out = [0, 0, 0];
  function plate(x, y) {
    const [n, m, sign] = mode;
    const k = Math.PI / side;
    const u = (x - W / 2 + side / 2) * k;
    const v = (y - H / 2 + side / 2) * k;
    out[0] = (Math.cos(n * u) * Math.cos(m * v) + sign * Math.cos(m * u) * Math.cos(n * v)) / 2;
    out[1] = (-n * k * Math.sin(n * u) * Math.cos(m * v) - sign * m * k * Math.sin(m * u) * Math.cos(n * v)) / 2;
    out[2] = (-m * k * Math.cos(n * u) * Math.sin(m * v) - sign * n * k * Math.cos(m * u) * Math.sin(n * v)) / 2;
    return out;
  }

  function lay() {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (!w || !h || (w === W && h === H)) return;
    const dpr = Math.min(2, devicePixelRatio || 1);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const n = Math.round(Math.min(9000, Math.max(3200, (w * h) / 130)));
    for (const p of grains) { p.x *= w / W; p.y *= h / H; p.up = 0; }
    grains = Array.from({ length: n }, (_, i) => grains[i] || {
      x: Math.random() * w, y: Math.random() * h, x0: 0, y0: 0, x1: 0, y1: 0, t0: 0, up: 0, T: HOP,
      size: 0.6 + Math.random() ** 5 * 1.5, // most of it dust, a few coarse grains
    });
    W = w;
    H = h;
    side = Math.sqrt(W * H);
    if (mode && reduce.matches) settle();
    draw(performance.now());
  }

  // Where a grain comes down: partly toward the nearest still line, partly anywhere.
  function land(p, loud, jolt = 0) {
    const [f, fx, fy] = plate(p.x, p.y);
    const slope = fx * fx + fy * fy + 1e-7;
    const reach = side * 0.07;
    let dx = (-f * fx) / slope;
    let dy = (-f * fy) / slope;
    const d = Math.hypot(dx, dy);
    if (d > reach) { dx *= reach / d; dy *= reach / d; }
    if (jolt && Math.random() < 0.6) { // thrown clear across
      const r = side * 0.3 * jolt * Math.random();
      const b = Math.random() * 6.283;
      return [p.x + Math.cos(b) * r, p.y + Math.sin(b) * r, f];
    }
    const kick = Math.abs(f) * side * 0.045 * loud;
    const a = Math.random() * 6.283;
    const go = 0.35 + Math.random() * 0.6;
    return [p.x + dx * go + Math.cos(a) * kick, p.y + dy * go + Math.sin(a) * kick, f];
  }

  function draw(now) {
    g.clearRect(0, 0, W, H);
    const dark = document.body.classList.contains('is-in-tune');
    for (let s = 0; s < 3; s++) {
      g.fillStyle = dark ? `rgb(0 0 0 / ${SHADES[s]})` : `rgb(226 208 176 / ${SHADES[s]})`;
      for (let i = s; i < grains.length; i += 3) {
        const p = grains[i];
        const u = p.up ? Math.min(1, (now - p.t0) / p.T) : 1;
        if (p.up) { p.x = p.x0 + (p.x1 - p.x0) * u; p.y = p.y0 + (p.y1 - p.y0) * u; }
        const z = p.up * 4 * u * (1 - u);
        const size = p.size * (1 + z * 0.03);
        g.fillRect(p.x, p.y - z, size, size);
      }
    }
  }

  function frame(now) {
    const loud = on ? 1 : Math.min(1, Math.exp(-(now - hit - 250) / FADE));
    const jolt = Math.max(0, 1 - (now - turned) / JOLT);
    let busy = false;
    for (const p of grains) {
      if (p.up && now - p.t0 < p.T) { busy = true; continue; }
      if (p.up) { p.x = p.x1; p.y = p.y1; p.up = 0; }
      if (loud < STILL) continue;
      busy = true;
      const f = Math.abs(plate(p.x, p.y)[0]) * loud;
      if (!jolt && f < STILL * (0.6 + 0.8 * Math.random())) continue;
      const [x, y] = land(p, loud, jolt);
      p.x0 = p.x;
      p.y0 = p.y;
      p.x1 = x < 0 ? -x : x > W ? 2 * W - x : x; // the rim keeps it on
      p.y1 = y < 0 ? -y : y > H ? 2 * H - y : y;
      p.up = 3 + 13 * f + 26 * jolt * Math.random();
      p.T = HOP * (0.7 + 0.6 * Math.random()) * (1 + jolt);
      p.t0 = now;
    }
    draw(now);
    raf = busy ? requestAnimationFrame(frame) : 0;
  }

  // Reduced motion: the figure is simply there.
  function settle() {
    for (const p of grains) {
      for (let k = 0; k < 14; k++) {
        const [x, y, f] = land(p, k < 8 ? 1 : 0.2);
        if (Math.abs(f) < STILL) break;
        p.x = Math.min(W, Math.max(0, x));
        p.y = Math.min(H, Math.max(0, y));
      }
      p.up = 0;
    }
  }

  function strike(i) {
    const next = MODES[i % 6];
    const fresh = next !== mode;
    mode = next;
    hit = performance.now();
    if (fresh) turned = hit;
    if (!W) return;
    if (reduce.matches) { if (fresh) { settle(); draw(hit); } } else if (!raf) raf = requestAnimationFrame(frame);
  }

  new ResizeObserver(lay).observe(canvas);
  lay();

  return {
    strike, // a plucked string, or one that's still being heard
    sound(i) { on = true; strike(i); },
    hush() { on = false; },
    redraw() { if (!raf) draw(performance.now()); },
  };
}
