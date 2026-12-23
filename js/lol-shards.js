// Switching champion on the matchups page: the picture at the head of the answer cracks like glass
// from where their face is, the shards fly out of it, turn over, and land as the new one. The
// answer itself is already on the page; nobody waits for this. js/lol.js starts it.

const CRACK = 130; // ms the cracks take to run
const FLY = 820; // ms a shard is loose
const LATE = 170; // ms the furthest shard leaves later

const ease = (u) => (u < 0.5 ? 4 * u * u * u : 1 - (-2 * u + 2) ** 3 / 2);

// What a .versus shows right now, as a picture (css/lol.css draws the same one).
export function photo(head, dpr = Math.min(2, devicePixelRatio || 1)) {
  const box = head.getBoundingClientRect();
  const c = document.createElement('canvas');
  c.width = Math.round(box.width * dpr);
  c.height = Math.round(box.height * dpr);
  const g = c.getContext('2d');
  g.scale(dpr, dpr);
  const pane = parseFloat(getComputedStyle(head.closest('.lol__pane') || head).borderTopLeftRadius) || 0;
  g.beginPath();
  if (g.roundRect) g.roundRect(0, 0, box.width, box.height, [pane, pane, 0, 0]);
  else g.rect(0, 0, box.width, box.height);
  g.clip();
  g.fillStyle = '#000';
  g.fillRect(0, 0, box.width, box.height);
  for (const side of head.querySelectorAll('.versus__side')) {
    const w = side.offsetWidth;
    const h = side.offsetHeight;
    const me = side.classList.contains('versus__side--me');
    g.save();
    g.translate(me ? 0 : box.width - w, 0);
    g.beginPath();
    for (const [x, y] of me ? [[0, 0], [1, 0], [0.724, 1], [0, 1]] : [[0.276, 0], [1, 0], [1, 1], [0, 1]]) g.lineTo(x * w, y * h);
    g.clip();
    const i = side.querySelector('img');
    if (i.complete && i.naturalWidth) {
      const k = Math.max(w / i.naturalWidth, h / i.naturalHeight); // object-fit: cover at 55% 18%
      g.drawImage(i, (w - i.naturalWidth * k) * 0.55, (h - i.naturalHeight * k) * 0.18, i.naturalWidth * k, i.naturalHeight * k);
    }
    const shade = g.createLinearGradient(0, h * 0.45, 0, h);
    shade.addColorStop(0, 'rgb(0 0 0 / 0)');
    shade.addColorStop(1, 'rgb(0 0 0 / 0.72)');
    g.fillStyle = shade;
    g.fillRect(0, h * 0.45, w, h);
    const name = side.querySelector('.versus__name');
    const css = getComputedStyle(name);
    g.font = `${css.fontWeight} ${css.fontSize} ${css.fontFamily}`;
    if ('letterSpacing' in g) g.letterSpacing = css.letterSpacing;
    g.fillStyle = css.color;
    g.textBaseline = 'middle';
    g.fillText(name.textContent, name.offsetLeft, name.offsetTop + name.offsetHeight / 2);
    g.restore();
  }
  return c;
}

// Broken glass: rays from the blow, crossed by rings, each a bit off.
function shatter(w, h, [hx, hy]) {
  const rays = 13;
  const far = Math.hypot(w, h);
  const turn = Math.random() * 6.28;
  const angle = Array.from({ length: rays }, (_, i) => turn + ((i + (Math.random() - 0.5) * 0.7) / rays) * 2 * Math.PI);
  const radii = [0, 0.09, 0.2, 0.36, 0.58, 1.3];
  const at = radii.map((r) => angle.map((a) => {
    const d = r * far * (r === 0 || r > 1 ? 1 : 0.78 + Math.random() * 0.44);
    return [hx + Math.cos(a) * d, hy + Math.sin(a) * d];
  }));
  const shards = [];
  for (let k = 0; k < radii.length - 1; k++) {
    for (let i = 0; i < rays; i++) {
      const j = (i + 1) % rays;
      const poly = clip(k ? [at[k][i], at[k + 1][i], at[k + 1][j], at[k][j]] : [at[1][i], at[1][j], at[0][0]], w, h);
      if (poly.length < 3) continue;
      const x = poly.reduce((s, p) => s + p[0], 0) / poly.length;
      const y = poly.reduce((s, p) => s + p[1], 0) / poly.length;
      const out = Math.atan2(y - hy, x - hx);
      shards.push({
        poly, x, y,
        far: Math.hypot(x - hx, y - hy) / far,
        dx: Math.cos(out) * (30 + Math.random() * 150),
        dy: Math.sin(out) * (24 + Math.random() * 120) - 26 * Math.random(),
        up: 0.25 + Math.random() * 0.75, // how close to you it comes
        axis: Math.random() * Math.PI, // the line it turns over
        spin: (Math.random() - 0.5) * 0.9,
        flips: Math.random() < 0.3 ? 3 : 1,
      });
    }
  }
  return shards.sort((a, b) => a.up - b.up); // the closest one is drawn last
}

// Cut a polygon off at the picture's edges.
function clip(poly, w, h) {
  for (const [axis, edge, keep] of [[0, 0, 1], [0, w, -1], [1, 0, 1], [1, h, -1]]) {
    const out = [];
    poly.forEach((p, i) => {
      const q = poly[(i + 1) % poly.length];
      const a = (p[axis] - edge) * keep;
      const b = (q[axis] - edge) * keep;
      if (a >= 0) out.push(p);
      if (a * b < 0) out.push([p[0] + ((q[0] - p[0]) * a) / (a - b), p[1] + ((q[1] - p[1]) * a) / (a - b)]);
    });
    poly = out;
    if (!poly.length) break;
  }
  return poly;
}

let end = null; // the one on screen, if any
export const mend = () => end?.();

/** head: the new .versus, already on the page. old: photo() of the last one. ready: its art. */
export function shards(head, old, ready) {
  mend();
  const box = head.getBoundingClientRect();
  const dpr = Math.min(2, devicePixelRatio || 1);
  const room = Math.min(260, innerWidth * 0.3); // how far they fly past the picture
  const left = Math.max(0, box.left - room);
  const top = Math.max(0, box.top - room);
  const W = Math.min(document.documentElement.clientWidth, box.right + room) - left;
  const H = Math.min(innerHeight, box.bottom + room) - top;
  if (W < 10 || H < 10) return;
  const canvas = document.createElement('canvas');
  canvas.className = 'shards';
  canvas.setAttribute('aria-hidden', 'true');
  canvas.width = Math.round(W * dpr);
  canvas.height = Math.round(H * dpr);
  Object.assign(canvas.style, { left: `${left}px`, top: `${top}px`, width: `${W}px`, height: `${H}px` });
  document.body.append(canvas);
  const g = canvas.getContext('2d');
  const [w, h] = [box.width, box.height];
  const hit = [w * (0.66 + Math.random() * 0.12), h * (0.3 + Math.random() * 0.14)]; // their face
  const glass = shatter(w, h, hit);

  let raf = 0;
  let next = null; // the new picture, once it's there
  let loose = 0; // when the shards let go
  const t0 = performance.now();
  const stop = () => {
    cancelAnimationFrame(raf);
    canvas.remove();
    head.style.visibility = '';
    for (const type of ['scroll', 'resize']) removeEventListener(type, moved, true);
    if (end === stop) end = null;
  };
  // It's drawn where the picture was. On a phone the page has only just jumped there itself.
  const moved = (e) => { if (e.type === 'resize' || Math.abs(head.getBoundingClientRect().top - box.top) > 2) stop(); };
  end = stop;
  for (const type of ['scroll', 'resize']) addEventListener(type, moved, { capture: true, passive: true });
  head.style.visibility = 'hidden';
  ready.then(() => { next = photo(head); }, stop); // no art: the page simply has the new one

  const trace = (poly, x, y) => {
    g.beginPath();
    for (const p of poly) g.lineTo(p[0] - x, p[1] - y);
    g.closePath();
  };

  const frame = (now) => {
    if (!head.isConnected) { stop(); return; }
    const t = now - t0;
    if (!loose && t >= CRACK && next) loose = now;
    if (loose && now - loose >= FLY + LATE + 160) { stop(); return; }
    raf = requestAnimationFrame(frame);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, W, H);
    g.translate(box.left - left, box.top - top);

    if (!loose) { // the blow: cracks run out from it
      g.drawImage(old, 0, 0, w, h);
      g.save();
      g.beginPath();
      g.arc(...hit, Math.max(1, (t / CRACK) * Math.hypot(w, h)), 0, 7);
      g.clip();
      g.strokeStyle = 'rgb(255 255 255 / 0.75)';
      g.lineWidth = 0.8;
      for (const s of glass) { trace(s.poly, 0, 0); g.stroke(); }
      g.restore();
      return;
    }

    for (const s of glass) {
      const u = Math.min(1, Math.max(0, (now - loose - s.far * LATE) / FLY));
      const e = ease(u);
      const away = Math.sin(Math.PI * Math.min(1, u ** 0.8)); // out and back
      const face = Math.cos(Math.PI * s.flips * e);
      const near = 1 + away * s.up * 0.7;
      g.save();
      g.translate(s.x + s.dx * away * s.up * 1.5, s.y + s.dy * away * s.up * 1.5);
      g.rotate(s.spin * away);
      g.scale(near, near);
      g.rotate(s.axis);
      g.scale(1, Math.max(0.015, Math.abs(face)));
      g.rotate(-s.axis);
      trace(s.poly, s.x, s.y);
      g.save();
      g.clip();
      g.drawImage(face > 0 ? old : next, -s.x, -s.y, w, h);
      // The light catches it as it turns.
      const lit = Math.max(0, 1 - Math.abs(Math.abs(face) - 0.55) * 4) * away;
      const dim = (1 - Math.abs(face)) * 0.55 * away;
      if (dim > 0.02) { g.fillStyle = `rgb(0 0 0 / ${dim})`; g.fill(); }
      if (lit > 0.02) { g.fillStyle = `rgb(255 255 255 / ${lit * 0.45})`; g.fill(); }
      g.restore();
      const seam = u < 1 ? 0.7 : 0.7 * Math.max(0, 1 - (now - loose - s.far * LATE - FLY) / 160);
      g.strokeStyle = `rgb(255 255 255 / ${seam})`;
      g.lineWidth = 0.8;
      g.stroke();
      g.restore();
    }
    if (now - loose > FLY + LATE) { // whole again: the seams close over the real thing
      head.style.visibility = '';
      canvas.style.opacity = String(Math.max(0, 1 - (now - loose - FLY - LATE) / 160));
    }
  };
  frame(t0);
}
