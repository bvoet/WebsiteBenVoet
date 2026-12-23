// The big kana turns. Its strokes hang loose in space, each at its own depth and slanting away,
// and only seen straight from the front do they close into the character. Drag it round; let go
// and it comes back to the front, a flick turns it a few times first. At rest you see the
// character itself, in its own font: the strokes only take over while it's turned, laid exactly
// over it and as heavy as its lines.

import { pointsOf } from './kana-order.js?v=20261228a';

const FAR = 3; // the eye, in heights of the character
const TAU = Math.PI * 2;
const reduce = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

/** Where point i of n on stroke s of m hangs, in heights: the first strokes in front, and every
 *  stroke slanting the other way than the one before it. */
export function depthOf(s, m, i, n) {
  const along = i / (n - 1) - 0.5;
  return m === 1 ? along * 1.1 : (0.5 - s / (m - 1)) * 0.75 + along * (s % 2 ? 0.45 : -0.45);
}

/** The point that covers x, y (from the middle, in heights) seen from the front, turned: its spot
 *  on screen, how large it is there, and how near. */
export function turned(x, y, z, yaw, pitch) {
  const k = 1 - z / FAR; // pushed in, so its depth doesn't show from the front
  const [px, py] = [x * k, y * k];
  const x1 = px * Math.cos(yaw) + z * Math.sin(yaw);
  const z1 = z * Math.cos(yaw) - px * Math.sin(yaw);
  const y1 = py * Math.cos(pitch) - z1 * Math.sin(pitch);
  const z2 = z1 * Math.cos(pitch) + py * Math.sin(pitch);
  const s = FAR / (FAR - z2);
  return { x: x1 * s, y: y1 * s, s, near: z2 };
}

// Three times the points along a stroke (a flat list), on a curve through the ones it has.
function smooth(s) {
  const out = [];
  const n = s.length / 2;
  const at = (i, o) => s[clamp(i, 0, n - 1) * 2 + o];
  for (let i = 0; i < n - 1; i++) {
    for (const t of [0, 1 / 3, 2 / 3]) {
      for (const o of [0, 1]) {
        const [a, b, c, d] = [at(i - 1, o), at(i, o), at(i + 1, o), at(i + 2, o)];
        out.push(b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a))));
      }
    }
  }
  out.push(at(n - 1, 0), at(n - 1, 1));
  return out;
}

export function createTurn(card, prompt) {
  const canvas = document.createElement('canvas');
  canvas.className = 'card__turn';
  canvas.setAttribute('aria-hidden', 'true');
  canvas.hidden = true;
  card.append(canvas);
  const g = canvas.getContext('2d');
  let char = '';
  let fit = null; // { lines, h, x, y, w }: the strokes laid over the printed character
  let yaw = 0;
  let pitch = 0;
  let vYaw = 0;
  let vPitch = 0;
  let home = 0; // the front it comes back to, whole turns included
  let drag = null;
  let raf = 0;
  let last = 0;

  // Reads the character off the page's own font: where its ink is, and how thick its lines are.
  function measure() {
    const css = getComputedStyle(prompt);
    const r = prompt.getBoundingClientRect();
    const box = card.getBoundingClientRect();
    const size = parseFloat(css.fontSize);
    const q = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
    const k = 110 / size;
    q.canvas.width = Math.ceil(r.width * k) + 40;
    q.canvas.height = Math.ceil(r.height * k) + 40;
    q.setTransform(k, 0, 0, k, 20, 20);
    q.font = `${css.fontWeight} ${css.fontSize} ${css.fontFamily}`;
    const m = q.measureText(char);
    q.fillText(char, 0, (r.height - m.fontBoundingBoxAscent - m.fontBoundingBoxDescent) / 2 + m.fontBoundingBoxAscent);
    const { width, height } = q.canvas;
    const { data } = q.getImageData(0, 0, width, height);
    let [x0, y0, x1, y1, ink] = [width, height, 0, 0, 0];
    for (let i = 3, p = 0; i < data.length; i += 4, p++) {
      if (data[i] < 120) continue;
      ink++;
      x0 = Math.min(x0, p % width); x1 = Math.max(x1, p % width);
      y0 = Math.min(y0, Math.floor(p / width)); y1 = Math.max(y1, Math.floor(p / width));
    }
    if (!ink) return null;
    const strokes = pointsOf(char).map(smooth);
    const xs = strokes.flatMap((s) => s.filter((_, i) => i % 2 === 0));
    const ys = strokes.flatMap((s) => s.filter((_, i) => i % 2));
    const [a0, a1, b0, b1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    // The lines' own thickness sticks out of the box around their middles.
    let w = 8;
    let sx = 1;
    let sy = 1;
    for (let i = 0; i < 4; i++) {
      sx = (x1 - x0 + 1 - w) / Math.max(1, a1 - a0);
      sy = (y1 - y0 + 1 - w) / Math.max(1, b1 - b0);
      let long = 0;
      for (const s of strokes) for (let j = 2; j < s.length; j += 2) long += Math.hypot((s[j] - s[j - 2]) * sx, (s[j + 1] - s[j - 1]) * sy);
      w = clamp(ink / long, 4, 16);
    }
    const h = size; // px
    return {
      h, w: w / k,
      x: r.left - box.left + ((x0 + x1 + 1) / 2 - 20) / k,
      y: r.top - box.top + ((y0 + y1 + 1) / 2 - 20) / k,
      lines: strokes.map((s, n) => Array.from({ length: s.length / 2 }, (_, i) => [
        ((s[i * 2] - (a0 + a1) / 2) * sx) / k / h, ((s[i * 2 + 1] - (b0 + b1) / 2) * sy) / k / h, depthOf(n, strokes.length, i, s.length / 2),
      ])),
    };
  }

  function open() {
    fit ||= measure();
    if (!fit) return false;
    const dpr = Math.min(2, devicePixelRatio || 1);
    const side = Math.min(fit.h * 2, document.documentElement.clientWidth); // never wider than the page
    const high = fit.h * 1.7;
    canvas.width = Math.round(side * dpr);
    canvas.height = Math.round(high * dpr);
    Object.assign(canvas.style, { width: `${side}px`, height: `${high}px`, left: `${fit.x - side / 2}px`, top: `${fit.y - high / 2}px` });
    g.setTransform(dpr, 0, 0, dpr, (side / 2) * dpr, (high / 2) * dpr);
    g.lineCap = 'round';
    canvas.hidden = false;
    return true;
  }

  function draw() {
    // Within a few degrees of the front the printed character takes over again.
    const off = Math.hypot(((yaw + Math.PI) % TAU + TAU) % TAU - Math.PI, pitch);
    const loose = clamp(off / 0.09, 0, 1);
    prompt.style.opacity = 1 - loose;
    canvas.style.opacity = Math.min(1, loose * 1.6);
    g.clearRect(-canvas.width, -canvas.height, canvas.width * 2, canvas.height * 2);
    const rgb = getComputedStyle(prompt).color.match(/[\d.]+/g).slice(0, 3).map(Number);
    const bits = [];
    for (const line of fit.lines) {
      let a = null;
      for (const p of line) {
        const b = turned(...p, yaw, pitch);
        if (a) bits.push([a, b]);
        a = b;
      }
    }
    bits.sort((a, b) => a[0].near + a[1].near - b[0].near - b[1].near);
    for (const [a, b] of bits) {
      const lit = 1 - loose * clamp(0.32 - (a.near + b.near) * 0.38, 0, 0.62); // what's far away is dimmer
      g.strokeStyle = `rgb(${rgb.map((v) => Math.round(v * lit)).join(' ')})`;
      g.lineWidth = fit.w * (a.s + b.s) * 0.5;
      g.beginPath();
      g.moveTo(a.x * fit.h, a.y * fit.h);
      g.lineTo(b.x * fit.h, b.y * fit.h);
      g.stroke();
    }
  }

  function step(now) {
    raf = 0;
    let dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (!drag) {
      const k = 46;
      const c = 9.5;
      for (; dt > 0; dt -= 1 / 240) {
        const h = Math.min(dt, 1 / 240);
        vYaw += (k * (home - yaw) - c * vYaw) * h;
        vPitch += (-k * pitch - c * vPitch) * h;
        yaw += vYaw * h;
        pitch += vPitch * h;
      }
      if (Math.abs(home - yaw) + Math.abs(pitch) < 0.004 && Math.abs(vYaw) + Math.abs(vPitch) < 0.03) { stop(); return; }
    }
    draw();
    if (!drag) raf = requestAnimationFrame(step);
  }
  const run = () => {
    last = performance.now();
    raf ||= requestAnimationFrame(step);
  };

  /** Back to the plain character at once. */
  function stop() {
    cancelAnimationFrame(raf);
    raf = 0;
    if (drag) card.classList.remove('is-turning');
    drag = null;
    yaw = pitch = vYaw = vPitch = home = 0;
    canvas.hidden = true;
    prompt.style.opacity = '';
  }

  /** The kana on the card, or '' when there's none to turn. The same one again goes on turning. */
  function show(next) {
    if (next === char && next) { fit = drag || raf ? fit : null; return; }
    stop();
    char = next;
    fit = null;
    card.classList.toggle('can-turn', !!char);
  }

  /** Comes round to the front, once, so you see that it can turn. */
  function hint() {
    if (!char || reduce?.matches || drag || raf || !open()) return;
    yaw = -1.25;
    pitch = 0.25;
    draw();
    run();
  }

  card.addEventListener('pointerdown', (e) => {
    if (!char || e.button || drag || !open()) return;
    for (const a of prompt.getAnimations()) a.finish(); // still forming out of the ink (kana-ink.js)
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, yaw, pitch, hist: [[e.clientX, e.clientY, e.timeStamp]] };
    card.setPointerCapture(e.pointerId);
    card.classList.add('is-turning');
  });
  // The field you're typing in keeps the keyboard.
  card.addEventListener('mousedown', (e) => { if (char) e.preventDefault(); });
  card.addEventListener('pointermove', (e) => {
    if (drag?.id !== e.pointerId) return;
    const turn = Math.PI / (fit.h * 1.5); // half a turn is one and a half characters
    yaw = drag.yaw + (e.clientX - drag.x) * turn;
    pitch = clamp(drag.pitch - (e.clientY - drag.y) * turn, -1.2, 1.2);
    drag.hist.push([e.clientX, e.clientY, e.timeStamp]);
    if (drag.hist.length > 6) drag.hist.shift();
    raf ||= requestAnimationFrame(step);
  });
  const drop = (e) => {
    if (drag?.id !== e.pointerId) return;
    const [a, b] = [drag.hist[0], drag.hist.at(-1)];
    const dt = Math.max(8, b[2] - a[2]) / 1000;
    const turn = Math.PI / (fit.h * 1.5);
    const still = e.timeStamp - b[2] > 80;
    vYaw = still ? 0 : clamp(((b[0] - a[0]) / dt) * turn, -22, 22);
    vPitch = still ? 0 : clamp((-(b[1] - a[1]) / dt) * turn, -8, 8);
    drag = null;
    card.classList.remove('is-turning');
    if (reduce?.matches) { stop(); return; }
    home = Math.round((yaw + vYaw * 0.32) / TAU) * TAU; // where the flick would carry it
    run();
  };
  card.addEventListener('pointerup', drop);
  card.addEventListener('pointercancel', drop);
  addEventListener('resize', () => { stop(); fit = null; });

  return { show, hint, stop };
}
