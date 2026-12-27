// The room behind a tool joins in (css/site.css has it as a picture, from tools/street/). Synth
// Lab's modular wall shows the sound: every lamp on it is a band of the spectrum, low notes left.
// In Fretboard a lamp falls on a guitar for every note, further along the wall for a higher one,
// and the guitar trembles on its hook. In Tuner the clocks tick; tune a string and they all
// swing to the right time. Each stops by itself when there is nothing to show.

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

// ── Synth Lab: [x, y, 1 red, 2 yellow, 3 green] ──
const LEDS = [[250,250,2],[303,272,2],[303,396,2],[320,126,3],[340,104,1],[340,228,1],[356,148,2],[357,104,2],[357,250,2],[373,250,3],[393,104,1],[394,250,1],[427,104,3],[480,149,3],[480,272,3],[500,373,1],[501,228,1],[517,395,2],[534,149,3],[554,351,1],[608,351,1],[624,148,2],[624,250,2],[625,395,2],[640,351,3],[641,396,3],[661,149,1],[661,373,1],[694,126,3],[694,228,3],[695,374,3],[715,104,1],[731,126,2],[768,250,1],[785,228,2],[801,228,3],[801,250,3],[822,228,1],[822,373,1],[838,250,2],[855,127,3],[892,126,2],[892,250,2],[974,149,1],[1007,104,3],[1027,126,1],[1028,228,1],[1028,272,1],[1060,104,3],[1060,126,3],[1061,272,3],[1097,395,2],[1114,395,3],[1188,126,1],[1242,126,1],[1242,396,1],[1274,395,3],[1294,373,1],[1295,104,1],[1295,149,1],[1328,250,3],[1328,373,3],[1348,126,1],[1349,104,1],[1349,373,1],[1349,396,1],[1365,126,2],[1366,351,2],[1382,149,3],[1382,272,3],[1382,373,3],[1462,301,2],[1476,302,3],[1477,419,3],[1510,129,2],[1510,252,2],[1510,278,2],[1510,402,2],[1526,253,3],[1526,406,3],[1547,124,1],[1547,281,1],[1563,253,2]];

export function labRoom(engine) {
  if (reduce) return;
  const { g, seen } = layer();
  const glow = [null, [255, 74, 40], [255, 206, 70], [70, 255, 160]].map((c) => {
    if (!c) return null;
    const s = Object.assign(document.createElement('canvas'), { width: 96, height: 96 });
    const q = s.getContext('2d');
    const f = q.createRadialGradient(48, 48, 0, 48, 48, 48);
    const [r, v, b] = c;
    for (const [at, col] of [[0, 'rgb(255 255 255)'], [0.07, `rgb(${(r + 255) / 2} ${(v + 255) / 2} ${(b + 255) / 2})`], [0.12, `rgb(${r} ${v} ${b} / 0.75)`], [0.3, `rgb(${r} ${v} ${b} / 0.2)`], [1, `rgb(${r} ${v} ${b} / 0)`]]) f.addColorStop(at, col);
    q.fillStyle = f;
    q.fillRect(0, 0, 96, 96);
    return s;
  });
  const lamps = LEDS.map(([x, y, k], i) => ({ x, y, k, v: 0, need: 0.16 + 0.5 * ((i * 0.618) % 1) }));
  let bins = null;
  let drawn = false;
  const tick = () => {
    const a = engine.analyser;
    let loud = 0;
    if (a && engine.running && !document.hidden) {
      bins ||= new Uint8Array(a.frequencyBinCount);
      a.getByteFrequencyData(bins);
      const hz = engine.ctx.sampleRate / a.fftSize;
      const [x0, x1] = seen();
      for (const l of lamps) {
        const f = 55 * 90 ** ((l.x - x0) / (x1 - x0)); // 55 Hz to 5 kHz over what you see of it
        const n = Math.max(1, Math.round(f / hz));
        const wide = Math.max(1, Math.round(n * 0.05));
        let m = 0;
        for (let i = Math.max(1, n - wide); i <= n + wide && i < bins.length; i++) m = Math.max(m, bins[i]);
        const v = Math.min(1, Math.max(0, (m / 255 - l.need) * 3.2));
        l.v = v > l.v ? l.v + (v - l.v) * 0.6 : l.v * 0.9;
        loud = Math.max(loud, l.v);
      }
    } else for (const l of lamps) { l.v *= 0.9; loud = Math.max(loud, l.v); }
    if (loud > 0.01 || drawn) {
      g.clearRect(0, 0, W, H);
      g.globalCompositeOperation = 'lighter';
      for (const l of lamps) {
        if (l.v < 0.01) continue;
        g.globalAlpha = l.v;
        const s = 56 + 34 * l.v;
        g.drawImage(glow[l.k], l.x - s / 2, l.y - s / 2, s, s);
      }
      g.globalAlpha = 1;
      drawn = loud > 0.01;
    }
    if (drawn) requestAnimationFrame(tick);
    else setTimeout(tick, 90); // quiet: only listen now and then
  };
  tick();
}

// ── Fretboard: the guitars on the wall, [middle, top, bottom, half their width, how much its lamp adds] ──
const GUITARS = [[265, 0, 470, 86], [492, 0, 384, 74, 0.1], [627, 0, 362, 82], [767, 0, 388, 80], [910, 0, 366, 80], [1045, 0, 384, 82], [1185, 0, 362, 80], [1325, 0, 404, 86], [1465, 0, 388, 86]];

export function guitarRoom() {
  let room = null;
  let lit = null;
  const ready = picture('in-fretboard.webp?v=20261226s').then((im) => {
    lit = GUITARS.map(([x, top, bottom, half, gain = 0.7]) => { // a guitar under its lamp, cut out softly
      const [x0, w, h] = [x - half * 1.5, half * 3, bottom - top + 70];
      const c = Object.assign(document.createElement('canvas'), { width: w, height: h });
      const q = c.getContext('2d');
      q.drawImage(im, x0, top, w, h, 0, 0, w, h);
      q.globalCompositeOperation = 'lighter';
      q.globalAlpha = gain;
      q.drawImage(im, x0, top, w, h, 0, 0, w, h);
      q.globalAlpha = 1;
      q.globalCompositeOperation = 'destination-in';
      q.translate(w / 2, bottom - 110);
      q.scale(1, 1.55);
      const f = q.createRadialGradient(0, 0, half * 0.55, 0, 0, half * 1.45);
      f.addColorStop(0, '#000');
      f.addColorStop(0.45, 'rgb(0 0 0 / 0.72)');
      f.addColorStop(1, 'transparent');
      q.fillStyle = f;
      q.fillRect(-w, -h, w * 2, h * 2);
      return { c, x, x0, top, w, h, half, t: -1e9, vel: 0 };
    });
    room = layer();
  }).catch(() => {});
  let raf = 0;
  const draw = (now) => {
    const { g } = room;
    g.clearRect(0, 0, W, H);
    let busy = false;
    for (const s of lit) {
      const a = (now - s.t) / 1000;
      const v = Math.min(1, a / 0.03) * Math.exp(-a * 1.7) * s.vel;
      if (v < 0.01 || a < 0) continue;
      busy = true;
      g.save();
      g.globalAlpha = v * 0.85;
      g.translate(s.x, -70); // its hook
      if (!reduce) g.rotate(0.011 * Math.exp(-a * 2.6) * Math.sin(a * 44) * s.vel);
      g.drawImage(s.c, s.x0 - s.x, s.top + 70);
      g.restore();
    }
    raf = busy ? requestAnimationFrame(draw) : 0;
  };
  /** A note sounds: its guitar lights up. */
  return (midi, vel = 1) => ready.then(() => {
    if (!room) return;
    const [x0, x1] = room.seen();
    const there = lit.filter((s) => s.x - s.half * 0.6 > x0 && s.x + s.half * 0.6 < x1);
    const s = there[Math.min(there.length - 1, Math.max(0, Math.floor(((midi - 40) / 40) * there.length)))];
    if (!s) return;
    s.t = performance.now();
    s.vel = Math.min(1, vel);
    if (!raf) raf = requestAnimationFrame(draw);
  });
}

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
