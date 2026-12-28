// The shopkeeper of the record shop puts the record you opened on (images/record/, rendered by
// tools/street/record.py): 87 frames until the needle is down, then one turn round and round. The
// sleeve against the till is white paper in the film; the album's own cover is laid over it, with
// where its corners are in every frame from corners.json.

const V = '?v=20261226a';
const base = new URL('../images/record/', import.meta.url);
const still = matchMedia('(prefers-reduced-motion: reduce)');
const DOWN = 87; // the frame at which the camera has come to rest and the turn begins
let corners = null;

// The matrix that lays a 100 x 100 square over four corners (top left, top right, bottom right, bottom left).
function onto([[x0, y0], [x1, y1], [x2, y2], [x3, y3]]) {
  const [ax, bx, sx] = [x1 - x2, x3 - x2, x0 - x1 + x2 - x3];
  const [ay, by, sy] = [y1 - y2, y3 - y2, y0 - y1 + y2 - y3];
  const d = ax * by - bx * ay;
  const g = (sx * by - bx * sy) / d;
  const h = (ax * sy - sx * ay) / d;
  const m = [x1 - x0 + g * x1, y1 - y0 + g * y1, 0, g, x3 - x0 + h * x3, y3 - y0 + h * y3, 0, h, 0, 0, 1, 0, x0, y0, 0, 1];
  return `matrix3d(${m.map((v, i) => +(i < 8 && i % 4 !== 2 ? v / 100 : v).toFixed(7)).join()})`;
}

export function recordDeck(coverUrl) {
  if (navigator.connection?.saveData) return null;
  const small = innerWidth * devicePixelRatio < 1100 ? '-s' : '';
  const film = (name, more) => Object.assign(document.createElement('video'), { muted: true, playsInline: true, preload: 'auto', src: new URL(`${name}${small}.mp4${V}`, base).href, ...more });
  const box = Object.assign(document.createElement('div'), { className: 'deck' });
  box.setAttribute('aria-hidden', 'true');
  const on = film('record');
  const round = film('turn', { loop: true });
  round.className = 'is-off';
  const sleeve = Object.assign(new Image(100, 100), { className: 'deck__cover', decoding: 'async', alt: '' });
  box.append(on, round, sleeve);
  box.hidden = true;

  let f = 0;
  const lay = () => {
    const q = corners?.[Math.min(f, DOWN)];
    if (!q || !box.clientWidth) return;
    const [w, h] = [box.clientWidth, box.clientHeight];
    sleeve.style.transform = onto([q[3], q[2], q[1], q[0]].map(([x, y]) => [x * w, y * h]));
  };
  const follow = () => {
    if (!box.isConnected || on.ended) return;
    lay();
    if (on.requestVideoFrameCallback) on.requestVideoFrameCallback((_, m) => { f = Math.round(m.mediaTime * 24); follow(); });
    else requestAnimationFrame(() => { f = Math.floor(on.currentTime * 24); follow(); });
  };
  const turn = () => {
    f = DOWN;
    lay();
    const show = () => { round.classList.remove('is-off'); };
    if (still.matches) { show(); return; }
    round.play().then(show, () => {});
  };
  on.addEventListener('ended', turn, { once: true });

  const ready = (v) => new Promise((ok, no) => { if (v.readyState > 3) ok(); else { v.load(); v.addEventListener('canplaythrough', ok, { once: true }); v.addEventListener('error', no, { once: true }); } });
  const got = corners ? Promise.resolve() : fetch(new URL(`corners.json${V}`, base)).then((r) => { if (!r.ok) throw new Error('corners'); return r.json(); }).then((j) => { corners = j; });
  if (coverUrl) sleeve.src = coverUrl; else sleeve.remove();
  Promise.all([got, ready(still.matches ? round : on), coverUrl ? sleeve.decode().catch(() => sleeve.remove()) : 0]).then(() => {
    if (!box.isConnected) return;
    box.hidden = false;
    new ResizeObserver(lay).observe(box);
    if (still.matches) { turn(); return; }
    // It waits until you can see it, and rests when you can't.
    new IntersectionObserver(([e]) => {
      const v = on.ended ? round : on;
      if (e.isIntersecting) v.play().then(() => { if (v === on) follow(); }, () => {}); else v.pause();
    }, { threshold: 0.35 }).observe(box);
  }, () => {}); // no film: the sheet as it was
  // Its cover came later than the record did.
  box.wear = (url) => {
    if (sleeve.src === url) return;
    sleeve.src = url;
    sleeve.decode().then(() => box.append(sleeve), () => {});
  };
  return box;
}
