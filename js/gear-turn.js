// A guitar from the gear list in your hands: photographed all round by tools/street/axe.py
// (images/gear/<name>/, a picture every few degrees, lit by the record shop itself). It gets up
// off its drawing in the list; drag to turn it, sweep across the strings to play them, zoom in
// for the details. The pictures come in coarse first, so it turns before all of them are there.

import { wake } from './strum.js?v=20261224a';

const V = '?v=20261227c';
// `foot` and `top` are the low E at the saddle and at the nut, `gap` how far the next string lies
// from it at each end, `up` how much higher it was held for the camera; all in metres.
const MADE = [
  { name: 'thinline', is: /thin\s*line/i, finish: /^$|natural/i, foot: [-0.027, -0.0135, 0], top: [-0.0174, -0.0115, 0.648], gap: [0.0108, 0.00696], up: 0 },
  { name: 'lespaul', is: /les\s*paul/i, finish: /^$|black|ebony/i, foot: [-0.026, -0.0236, 0], top: [-0.0174, 0.0108, 0.628], gap: [0.0104, 0.00696], up: 0.075 }, // tools/street/lp.py
];
const NOTES = [40, 45, 50, 55, 59, 64];
const ASPECT = 0.42; // of a picture, width by height
const still = matchMedia('(prefers-reduced-motion: reduce)');
const el = (tag, className, text = '') => Object.assign(document.createElement(tag), { className, textContent: text });
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

/** The pictures of this guitar, if it has any. */
export const turns = (g) => MADE.find((m) => m.is.test(g.model || '') && m.finish.test((g.finish || '').trim())) || null;

// What only stands there: one picture each (tools/street/onbench.py), of the finish it comes in.
const STILL = [
  { file: 'vox.webp', is: /\bvox\b.*pathfinder/i, finish: /^$|black/i },
  { file: 'gp200.webp', is: /gp-?\s?200\b/i, finish: /^$|black|gr[ae]y/i },
];

/** Its picture in the list, if it has one: `src`, `width` and `height`. */
export const photo = (g) => {
  const m = turns(g);
  const still = !m && STILL.find((x) => x.is.test(`${g.make} ${g.model}`) && x.finish.test(g.finish || ''));
  if (!m && !still) return null;
  return { src: new URL(`../images/gear/${m ? `${m.name}/lying.webp` : still.file}${V}`, import.meta.url).href, width: m ? 1600 : 1200, height: m ? 672 : 800 };
};

// Where a spot on the guitar (metres: across, from its top into the body, up from the saddles)
// lands in a picture, in shares of its height from the middle: axe.py's camera.
const PITCH = Math.atan2(0.062, 3.6);
function onPicture(x, y, z, deg) {
  const a = (deg * Math.PI) / 180;
  const X = x * Math.cos(a) + y * Math.sin(a);
  const Y = -x * Math.sin(a) + y * Math.cos(a) + 3.6;
  const Z = z - 0.42;
  const far = Y * Math.cos(PITCH) - Z * Math.sin(PITCH);
  return [(3.25 * X) / far, (-3.25 * (Z * Math.cos(PITCH) + Y * Math.sin(PITCH))) / far];
}

let open = null;

/** Pick up `g` from its drawing `from`; `more` is what Take it apart does. */
export function pickUp(g, from, more) {
  const made = turns(g);
  if (!made || open) return;
  const small = Math.min(screen.width, screen.height, innerWidth) < 760 || matchMedia('(pointer: coarse)').matches || navigator.connection?.saveData; // a phone would hold 600 MB of the big ones
  const count = small ? 72 : 144;
  const box = el('dialog', 'apart held');
  box.setAttribute('aria-label', `${g.make} ${g.model}`);
  const ground = el('div', 'apart__ground');
  const stage = el('canvas', 'held__stage');
  stage.tabIndex = 0;
  stage.setAttribute('role', 'img');
  stage.setAttribute('aria-label', `${g.make} ${g.model}. Arrow keys turn it, plus and minus zoom, space strums.`);
  const head = el('div', 'apart__head');
  head.append(
    el('h2', 'apart__name', `${g.make || ''} ${g.model || ''}`.trim()),
    el('p', 'apart__facts', [g.year, g.finish].filter(Boolean).join(', ')),
    el('p', 'apart__hint', 'Drag to turn it. Sweep the strings to play.'),
  );
  const foot = el('div', 'held__foot');
  const closer = el('button', 'held__do', 'Zoom in');
  const pieces = el('button', 'held__do', 'Take it apart');
  closer.type = pieces.type = 'button';
  foot.append(closer, pieces);
  const shut = el('button', 'sheet__close');
  shut.type = 'button';
  shut.setAttribute('aria-label', 'Put it back');
  shut.innerHTML = '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M1.5 1.5l9 9M10.5 1.5l-9 9" /></svg>';
  box.append(ground, stage, head, foot, shut);
  document.body.append(box);
  box.showModal();
  stage.focus({ preventScroll: true });
  const ink = stage.getContext('2d');

  // ── The pictures ──
  const shots = [];
  const fine = {}; // on a phone, the big picture of where it has come to rest
  let gone = false;
  const load = (i) => new Promise((ok) => {
    if (gone || shots[i]) { ok(); return; }
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => { shots[i] = img; draw(); ok(); };
    img.onerror = () => ok();
    img.src = new URL(`../images/gear/${made.name}/${small ? 's/' : ''}${String(i).padStart(3, '0')}.webp${V}`, import.meta.url).href;
  });
  (async () => {
    await load(0);
    if (gone) return;
    if (!shots[0]) { leave(); more(); return; } // no pictures: the drawing still comes apart
    begin();
    for (const step of [8, 4, 2, 1]) {
      const row = [];
      for (let i = 0; i < count; i += step) if (!shots[i]) row.push(i);
      await Promise.all(Array.from({ length: 6 }, async () => { while (row.length && !gone) await load(row.shift()); }));
    }
  })();
  let resting = 0;
  const sharpen = () => {
    if (!small || navigator.connection?.saveData || gone || closing) return;
    const i = nearest(turn.at);
    if (i < 0 || fine.at === i) return;
    const img = new Image();
    img.onload = () => { if (!gone && nearest(turn.at) === i) { fine.at = i; fine.img = img; draw(); } };
    img.src = new URL(`../images/gear/${made.name}/${String(i * 2).padStart(3, '0')}.webp${V}`, import.meta.url).href;
  };
  const nearest = (deg) => {
    const i = ((Math.round((deg / 360) * count) % count) + count) % count;
    for (let d = 0; d <= count / 2; d++) {
      if (shots[(i + d) % count]) return (i + d) % count;
      if (shots[(i - d + count) % count]) return (i - d + count) % count;
    }
    return -1;
  };

  // ── Where it is ──
  const spring = (at = 0, to = at) => ({ at, v: 0, to });
  const up = spring(0, 0);
  const zoom = spring(1);
  const slide = spring(0); // how far it's moved up or down while zoomed in, in shares of its height
  const turn = spring(0, 0);
  let free = 0; // degrees a millisecond, once you let go
  let w = 0;
  let h = 0;
  let tall = 0;
  let home = null;
  const step = (s, dt, k) => {
    s.v += (k * (s.to - s.at) - 2 * Math.sqrt(k) * s.v) * dt;
    s.at += s.v * dt;
    if (Math.abs(s.to - s.at) < 0.0005 && Math.abs(s.v) < 0.005) { s.at = s.to; s.v = 0; }
  };
  const measure = () => {
    const dpr = Math.min(2, devicePixelRatio || 1);
    w = innerWidth;
    h = innerHeight;
    stage.width = Math.round(w * dpr);
    stage.height = Math.round(h * dpr);
    ink.setTransform(dpr, 0, 0, dpr, 0, 0);
    ink.imageSmoothingQuality = 'high';
    tall = Math.min(h * (w < 760 ? 0.86 : 0.98), w / ASPECT);
    const r = from.getBoundingClientRect();
    home = { x: r.left + r.width / 2, y: r.top + r.height / 2, tall: r.width };
  };
  const middle = () => [w / 2, h * (w < 760 ? 0.53 : 0.5) + slide.at * tall * zoom.at];
  const spot = (x, y, z, deg) => { const [a, b] = onPicture(x, y, z, deg); const [cx, cy] = middle(); const k = tall * zoom.at; return [cx + a * k, cy + b * k]; };

  // ── The strings: from the saddles to the nut ──
  const strings = NOTES.map((midi, i) => ({ midi, i, t0: -1e9, vel: 0, foot: [made.foot[0] + i * made.gap[0], made.foot[1], made.foot[2] + made.up], top: [made.top[0] + i * made.gap[1], made.top[1], made.top[2] + made.up] }));
  const facing = () => Math.cos((turn.at * Math.PI) / 180) > 0.45;
  const ends = (s, deg) => [spot(...s.foot, deg), spot(...s.top, deg)];
  const across = (s, y) => { const [a, b] = ends(s, turn.at); return a[0] + ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]); };
  const onStrings = (x, y) => {
    if (!facing() || up.at < 0.9) return false;
    const [a, b] = ends(strings[0], turn.at);
    if (y > a[1] || y < b[1]) return false;
    const [l, r] = [across(strings[0], y), across(strings[5], y)];
    return x > Math.min(l, r) - 9 && x < Math.max(l, r) + 9;
  };
  const pick = (s, vel, delay = 0) => {
    const { engine, guitar } = wake();
    if (guitar) {
      const t = engine.ctx.currentTime + 0.01 + delay;
      guitar.noteOn(s.midi, vel, t);
      guitar.noteOff(s.midi, t + 2.6);
    }
    s.t0 = performance.now() + delay * 1000;
    s.vel = vel;
    run();
  };
  const strum = () => strings.forEach((s, k) => pick(s, 0.7, k * 0.03));

  // ── Drawing ──
  function draw() {
    if (!home) return;
    const o = up.at;
    const i = nearest(turn.at);
    ground.style.opacity = clamp(o * 1.3, 0, 1).toFixed(3);
    head.style.opacity = (clamp(o * 2 - 1, 0, 1) * clamp(2 - zoom.at, 0, 1)).toFixed(3);
    foot.style.opacity = shut.style.opacity = clamp(o * 2 - 1, 0, 1).toFixed(3);
    ink.clearRect(0, 0, w, h);
    if (i < 0) return;
    const [mx, my] = middle();
    const k = home.tall + (tall * zoom.at - home.tall) * o;
    ink.save();
    ink.globalAlpha = clamp(o * 5, 0, 1);
    ink.translate(home.x + (mx - home.x) * o, home.y + (my - home.y) * o);
    ink.rotate((Math.PI / 2) * (1 - o)); // it lies in the list, head to the right
    ink.drawImage(fine.at === i ? fine.img : shots[i], (-k * ASPECT) / 2, -k / 2, k * ASPECT, k);
    ink.restore();
    if (still.matches || !facing()) return;
    const now = performance.now();
    const deg = (i / count) * 360;
    for (const s of strings) {
      const t = (now - s.t0) / 1000;
      if (t < 0 || t > 1.6) continue;
      const amp = tall * zoom.at * 0.0042 * s.vel * Math.exp(-t * 3) * Math.cos((deg * Math.PI) / 180);
      const [a, b] = ends(s, deg);
      ink.lineWidth = Math.max(0.7, tall * zoom.at * 0.0011 * (1 - s.i * 0.1));
      ink.strokeStyle = `rgb(240 234 218 / ${(0.75 * Math.exp(-t * 2)).toFixed(3)})`;
      const dx = amp * Math.sin(t * 2 * Math.PI * (9 + s.i));
      for (const f of [dx, -dx]) {
        ink.beginPath();
        ink.moveTo(...a);
        ink.quadraticCurveTo((a[0] + b[0]) / 2 + 2 * f, (a[1] + b[1]) / 2, ...b);
        ink.stroke();
      }
    }
  }

  let raf = 0;
  let before = 0;
  let closing = false;
  let hold = null;
  const frame = (now) => {
    raf = 0;
    const ms = Math.min(32, now - before || 16);
    before = now;
    step(up, ms / 1000, closing ? 170 : 70);
    step(zoom, ms / 1000, 130);
    step(slide, ms / 1000, 200);
    if (free && !hold) {
      turn.at = turn.to += free * ms;
      turn.v = 0;
      free *= 0.998 ** ms;
      if (Math.abs(free) < 0.004) free = 0;
    } else step(turn, ms / 1000, closing ? 150 : hold ? 900 : 60);
    draw();
    if (closing && up.at < 0.01) { leave(); return; }
    const ring = !still.matches && strings.some((s) => now - s.t0 < 1650);
    if ((free && !hold) || ring || [up, zoom, slide, turn].some((s) => s.at !== s.to || s.v)) run();
    else { clearTimeout(resting); resting = setTimeout(sharpen, 120); }
  };
  const run = () => { if (!raf && !gone) { before = performance.now(); raf = requestAnimationFrame(frame); } };
  const begin = () => {
    from.style.visibility = 'hidden';
    up.to = 1;
    turn.to = 27.5;
    if (still.matches) { up.at = 1; turn.at = 27.5; }
    run();
  };
  const leave = () => {
    if (gone) return;
    gone = true;
    cancelAnimationFrame(raf);
    clearTimeout(resting);
    removeEventListener('resize', resized);
    from.style.visibility = '';
    box.close();
    box.remove();
    open = null;
    (from.closest('button') || document.body).focus({ preventScroll: true });
  };
  const close = () => {
    if (closing) return;
    closing = true;
    if (still.matches || !from.isConnected || !shots[0]) { leave(); return; }
    measure();
    free = 0;
    up.to = 0;
    zoom.to = 1;
    slide.to = 0;
    turn.to = Math.round(turn.at / 360) * 360; // its face up, the short way round
    run();
  };
  const resized = () => { measure(); draw(); };
  const zoomTo = (k) => {
    zoom.to = clamp(k, 1, 3);
    const room = (zoom.to - 1) / (2 * zoom.to) + (zoom.to > 1 ? 0.06 : 0);
    slide.to = clamp(slide.to, -room, room);
    closer.textContent = zoom.to > 1.05 ? 'Zoom out' : 'Zoom in';
    if (still.matches) { zoom.at = zoom.to; slide.at = slide.to; }
    run();
  };

  // ── Hands ──
  const fingers = new Map();
  let pinch = 0;
  stage.addEventListener('pointerdown', (e) => {
    if (e.button || closing) return;
    stage.setPointerCapture(e.pointerId);
    fingers.set(e.pointerId, [e.clientX, e.clientY]);
    if (fingers.size === 2) {
      const [a, b] = [...fingers.values()];
      pinch = Math.hypot(a[0] - b[0], a[1] - b[1]) / zoom.to;
      hold = null;
      return;
    }
    free = 0;
    turn.to = turn.at;
    turn.v = 0;
    hold = { x: e.clientX, y: e.clientY, x0: e.clientX, t: e.timeStamp, play: onStrings(e.clientX, e.clientY), hit: false };
    if (hold.play) wake();
    stage.classList.toggle('is-held', !hold.play);
  });
  stage.addEventListener('pointermove', (e) => {
    const [x, y] = [e.clientX, e.clientY];
    if (!fingers.has(e.pointerId)) { stage.classList.toggle('is-strings', onStrings(x, y)); return; }
    fingers.set(e.pointerId, [x, y]);
    if (fingers.size === 2 && pinch) {
      const [a, b] = [...fingers.values()];
      zoomTo(Math.hypot(a[0] - b[0], a[1] - b[1]) / pinch);
      zoom.at = zoom.to;
      return;
    }
    if (!hold) return;
    const dx = x - hold.x;
    const dt = Math.max(1, e.timeStamp - hold.t);
    if (hold.play) {
      const [top, foot] = [ends(strings[0], turn.at)[1][1], ends(strings[0], turn.at)[0][1]];
      const row = strings.filter((s) => { const [p, q] = [across(s, hold.y) - hold.x, across(s, y) - x]; return y > top && y < foot && p * q <= 0 && p !== q; });
      if (dx < 0) row.reverse();
      row.forEach((s, n) => pick(s, clamp(0.4 + Math.abs(dx) / dt / 3, 0.4, 0.95), (n * Math.min(dt, 60)) / 1000 / row.length));
      if (row.length) hold.hit = true;
    } else {
      const by = -dx * 0.42; // the front goes the way your finger goes
      turn.to += by;
      free = still.matches ? 0 : clamp(free * 0.6 + (by / Math.max(4, dt)) * 0.4, -1.2, 1.2);
      turn.at = turn.to;
      if (zoom.to > 1) {
        const room = (zoom.to - 1) / (2 * zoom.to) + 0.06;
        slide.at = slide.to = clamp(slide.to + (y - hold.y) / (tall * zoom.at), -room, room);
      }
      draw();
    }
    Object.assign(hold, { x, y, t: e.timeStamp });
  });
  const drop = (e) => {
    fingers.delete(e.pointerId);
    if (fingers.size < 2) pinch = 0;
    stage.classList.remove('is-held');
    if (!hold) return;
    if (hold.play) {
      free = 0;
      if (!hold.hit && e.type === 'pointerup') strum();
    } else if (e.timeStamp - hold.t > 80) free = 0;
    hold = null;
    run();
  };
  stage.addEventListener('pointerup', drop);
  stage.addEventListener('pointercancel', drop);
  box.addEventListener('wheel', (e) => { e.preventDefault(); if (!closing) zoomTo(zoom.to * Math.exp(-e.deltaY * 0.0016)); }, { passive: false });
  closer.addEventListener('click', () => { const near = zoom.to > 1.05; slide.to = near ? 0 : -0.25; zoomTo(near ? 1 : 2.3); }); // in on the body
  pieces.addEventListener('click', () => { leave(); more(); });
  shut.addEventListener('click', close);
  box.addEventListener('cancel', (e) => { e.preventDefault(); close(); });
  stage.addEventListener('keydown', (e) => {
    const does = {
      ArrowLeft: () => { free = 0; turn.to += 10; },
      ArrowRight: () => { free = 0; turn.to -= 10; },
      ArrowUp: () => { slide.to += 0.05; zoomTo(zoom.to); },
      ArrowDown: () => { slide.to -= 0.05; zoomTo(zoom.to); },
      '+': () => zoomTo(zoom.to * 1.3),
      '=': () => zoomTo(zoom.to * 1.3),
      '-': () => zoomTo(zoom.to / 1.3),
      ' ': strum,
    }[e.key];
    if (!does || closing) return;
    e.preventDefault();
    does();
    if (still.matches) turn.at = turn.to;
    run();
  });

  addEventListener('resize', resized);
  measure();
  draw(); // nothing to see yet, and that is what it shows
  open = { close, zoomTo, strum, get state() { return { up: up.at, turn: turn.at, zoom: zoom.at, loaded: shots.filter(Boolean).length, strings: strings.map((s) => ends(s, turn.at)), rung: strings.map((s) => s.t0 > 0) }; } };
}

export const held = () => open;
