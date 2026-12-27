// The room behind the Tuner joins in (css/site.css has it as a picture, from tools/street/): the
// clocks tick; tune a string and they all swing to the right time. It stops by itself when there
// is nothing to show.

const W = 1600; // the picture
const H = 700;
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

function layer(shaded = false) {
  const box = document.createElement('div');
  box.className = `roomfx${shaded ? ' is-shaded' : ''}`;
  box.setAttribute('aria-hidden', 'true');
  const canvas = Object.assign(document.createElement('canvas'), { width: W, height: H });
  box.append(canvas);
  document.body.append(box);
  const seen = () => { // the part of the picture a window this wide shows, left and right
    const half = Math.min(W / 2, (document.documentElement.clientWidth / 2) * (H / canvas.clientHeight));
    return [W / 2 - half, W / 2 + half];
  };
  return { g: canvas.getContext('2d'), seen };
}

const picture = async (name) => {
  const im = new Image();
  im.src = new URL(`../images/street/${name}`, import.meta.url).href;
  await im.decode();
  return im;
};

// ── Tuner: where each clock hangs, and the time it was photographed at: middle, one step right and
// one up on its face, a dark face or not, then its three hands in turns (tools/street/clocks.py) ──
const CLOCKS = [[224.7719,63.0564,0.2956,0.0,0.0,-0.2956,0,0.7136,0.481,0.5743],[493.491,403.1549,0.2562,-0.0,0.0,-0.2562,0,0.7136,0.481,0.5743],[392.7216,92.4476,0.3745,0.0,0.0,-0.3745,0,0.5906,0.9675,0.6782],[493.4915,172.2239,0.1971,0.0,0.0,-0.1971,0,0.5906,0.9675,0.6782],[669.8389,419.9499,0.2365,-0.0,0.0,-0.2365,0,0.5906,0.9675,0.6782],[1259.3481,181.8702,0.1534,-0.0234,0.0,-0.2821,0,0.5906,0.9675,0.6782],[569.0695,50.4602,0.2759,0.0,0.0,-0.2759,0,0.5162,0.5501,0.7916],[841.9878,411.5525,0.2562,-0.0,-0.0,-0.2562,0,0.5162,0.5501,0.7916],[1475.7822,314.6085,0.4702,0.0436,0.0,-0.551,0,0.5162,0.5501,0.7916],[728.6219,92.4477,0.335,0.0,-0.0,-0.335,0,0.92,0.723,0.8827],[833.5901,176.4226,0.1971,0.0,-0.0,-0.1971,0,0.92,0.723,0.8827],[904.9692,58.8576,0.3745,0.0,-0.0,-0.3745,0,0.1241,0.2801,0.4305],[409.5162,293.9875,0.2956,-0.0,0.0,-0.2956,0,0.1241,0.2801,0.4305],[1325.1018,-15.5676,0.2755,-0.1404,-0.0,-0.4282,0,0.1241,0.2801,0.4305],[585.864,243.6025,0.3548,0.0,0.0,-0.3548,0,0.947,0.0287,0.8055],[216.3738,260.3974,0.335,0.0,0.0,-0.335,1,0.3147,0.6734,0.9238],[191.1813,419.9499,0.2562,-0.0,0.0,-0.2562,1,0.3147,0.6734,0.9238],[762.211,285.5899,0.2956,0.0,0.0,-0.2956,1,0.3147,0.6734,0.9238],[342.3367,428.3473,0.2168,-0.0,0.0,-0.2168,0,0.429,0.9951,0.9165],[930.1619,268.795,0.335,-0.0,-0.0,-0.335,0,0.429,0.9951,0.9165]];

export function clockRoom() {
  if (reduce) return { tremble() {}, agree() {} };
  let g = null;
  let faces = null;
  const t0 = performance.now();
  const clocks = CLOCKS.map(([x, y, rx, ry, ux, uy, dark, h, m, s]) => ({ m6: [rx, ry, -ux, -uy, x, y], dark, h, m, s, off: 0 }));
  let shook = -1e9;
  let agreed = 0;
  const mod = (v) => ((v % 1) + 1) % 1;
  const turn = (from, to, e) => from + (mod(to - from + 0.5) - 0.5) * e; // the short way round
  let timer = 0;
  let raf = 0;
  const draw = (now) => {
    raf = 0;
    const run = (now - t0) / 1000;
    const d = new Date();
    const real = d.getHours() * 3600 + d.getMinutes() * 60 + d.getSeconds() + d.getMilliseconds() / 1000;
    const since = (now - shook) / 1000;
    const shake = since < 1.4 ? Math.exp(-since * 3.2) * Math.sin(since * 62) : 0;
    let busy = since < 1.4;
    clocks.forEach((c, i) => {
      let moves = since < 1.4;
      const a = agreed ? (now - agreed) / 1000 - i * 0.035 : 0;
      const e = a <= 0 ? 0 : a > 1.5 ? 1 : 1 - (1 - a / 1.5) ** 4;
      if (agreed && e < 1) moves = true;
      const beat = (sec) => { const u = sec % 1; if (u < 0.22) moves = true; return Math.floor(sec) - (u < 0.22 ? Math.exp(-u * 24) * Math.cos(u * 60) : 0); };
      const own = run + (i * 0.37) % 1; // they don't tick together until they agree
      const s = turn(mod(c.s + (beat(own) - Math.floor((i * 0.37) % 1)) / 60), beat(real) / 60, e);
      const m = turn(mod(c.m + run / 3600), (real / 3600) % 1, e);
      const h = turn(mod(c.h + run / 43200), (real / 43200) % 1, e);
      busy ||= moves;
      if (!moves && c.still) return; // between two ticks there is nothing to draw
      c.still = !moves;
      g.save();
      g.transform(...c.m6);
      g.beginPath(); g.arc(0, 0, 190, 0, 7); g.clip();
      const inv = new DOMMatrix(c.m6).inverse();
      g.save();
      g.transform(inv.a, inv.b, inv.c, inv.d, inv.e, inv.f);
      const [x, y] = [c.m6[4], c.m6[5]];
      g.drawImage(faces, x - 90, y - 90, 180, 180, x - 90, y - 90, 180, 180);
      g.restore();
      const hand = (at, len, tail, w, col) => { const q = at * 2 * Math.PI; g.strokeStyle = col; g.lineWidth = w; g.beginPath(); g.moveTo(-Math.sin(q) * tail, Math.cos(q) * tail); g.lineTo(Math.sin(q) * len, -Math.cos(q) * len); g.stroke(); };
      const ink = c.dark ? '#bfae7f' : '#2b2013';
      hand(h + shake * 0.006, 88, 20, 13, ink);
      hand(m + shake * 0.012, 146, 20, 8, ink);
      hand(s + shake * 0.02, 150, 0, 3.4, '#b0402a');
      g.fillStyle = ink;
      g.beginPath(); g.arc(0, 0, 10, 0, 7); g.fill();
      g.restore();
    });
    if (busy) wake();
    else { clearTimeout(timer); timer = setTimeout(wake, 40); }
  };
  const wake = () => { if (!raf && g && !document.hidden && !document.body.classList.contains('is-at-stage')) raf = requestAnimationFrame(draw); };
  document.addEventListener('visibilitychange', wake);
  Promise.all([picture('in-tuner.webp?v=20261226s'), picture('tuner-faces.webp?v=20261226u')]).then(([room, f]) => {
    faces = f;
    const l = layer(true);
    g = l.g;
    g.drawImage(room, 0, 0);
    wake();
  }).catch(() => {});
  return {
    tremble() { shook = performance.now(); wake(); },
    agree() { agreed ||= performance.now(); wake(); }, // a string was in tune: now so are they
  };
}
