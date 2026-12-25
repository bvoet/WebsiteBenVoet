// Landing page: a side street in Tokyo at blue hour, after rain, around 1984 (index.html,
// css/home.css). tools/street/ built it in 3D and traced its light; js/street-gl.js adds that
// light up again here, with a dial for every shop. Each shop is a tool: point at one and its
// lights come up on its walls and on the wet road, and something of it moves; go in and you
// walk through its door. This module also hangs the six wires across the street (they're
// strings) with the record Ben is listening to on them (#np-img, js/now-playing.js), walks
// people by and runs the train. With reduced motion only the lights change.

import { AudioEngine } from './engine/audio-engine.js';
import { createGuitar } from './guitar-pluck.js?v=20261224a';
import { createStreetGL } from './street-gl.js?v=20261226d';

const $ = (s, el = document) => el.querySelector(s);
const street = $('#street');
const W = 1600;
const H = 900;

const yearEl = $('#year');
if (yearEl) yearEl.textContent = String(new Date().getFullYear());

if (street) start();

async function start() {
  const data = await fetch('images/street/street.json?v=20261226d').then((r) => r.json());
  const pan = $('.street__pan', street);
  const world = $('.street__world', street);
  const card = $('#card');
  const inside = $('.street__in', street);
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const pic = (name) => `images/street/${name}?v=20261226d`;

  // ── Size: the picture covers the screen; on a narrow one you swipe along it ──
  let s = 1;
  let panned = false;
  const fit = () => {
    const vw = pan.clientWidth;
    const vh = pan.clientHeight;
    const narrow = vw / vh < 1.15;
    s = narrow ? vh / H : Math.max(vw / W, vh / H);
    street.classList.toggle('is-narrow', narrow);
    street.style.setProperty('--s', s);
    world.style.left = narrow ? '0' : `${(vw - W * s) / 2}px`;
    world.style.top = `${(vh - H * s) * 0.55}px`;
    if (narrow && !panned) pan.scrollLeft = (W * s - vw) / 2; // start in front of the alley
    const dpr = Math.min(2, devicePixelRatio || 1);
    const k = Math.min(2, s * dpr);
    if (live.width !== Math.round(W * k)) { live.width = Math.round(W * k); live.height = Math.round(H * k); }
    see();
    place();
    wake();
  };
  const view = { x0: 0, x1: W, y0: 0 };
  const see = () => {
    const w = world.getBoundingClientRect();
    const p = pan.getBoundingClientRect();
    view.x0 = Math.max(0, (p.left - w.left) / s);
    view.x1 = Math.min(W, (p.right - w.left) / s);
    view.y0 = (p.top - w.top) / s;
  };
  // With a mouse on a narrow window: near an edge, the street moves along.
  let drift = 0;
  street.addEventListener('pointermove', (e) => {
    const u = (e.clientX - pan.getBoundingClientRect().left) / pan.clientWidth;
    drift = e.pointerType !== 'mouse' || !street.classList.contains('is-narrow') || reduce ? 0 : Math.min(0, u - 0.16) + Math.max(0, u - 0.84);
  });
  street.addEventListener('pointerleave', () => { drift = 0; });
  pan.addEventListener('scroll', () => { panned = true; see(); place(); }, { passive: true });

  // ── The shops ──
  const ORDER = ['tuner', 'lab', 'songbook', 'collection', 'concerts', 'kana', 'tone', 'fretboard']; // light 1 to 8
  const MODE = { lab: 4, songbook: 3, collection: 1, concerts: 4, kana: 1, tone: 2, fretboard: 3 };
  const shops = ORDER.map((id, i) => {
    const el = document.getElementById(id);
    const q = data.shops[id].map(([x, y]) => [clamp(x, 0, W), clamp(y, 0, H)]);
    const xs = q.map((p) => p[0]);
    const ys = q.map((p) => p[1]);
    const x0 = Math.min(...xs);
    const x1 = Math.max(...xs);
    const y0 = Math.min(...ys);
    const y1 = Math.max(...ys);
    for (const [k, v] of Object.entries({ '--x': x0, '--y': y0, '--w': x1 - x0, '--h': y1 - y0 })) el.style.setProperty(k, v);
    el.style.clipPath = `polygon(${q.map(([x, y]) => `${((x - x0) / (x1 - x0)) * 100}% ${((y - y0) / (y1 - y0)) * 100}%`).join(',')})`;
    const m = data.move[id];
    const rect = m ? [Math.min(m[0], m[2]), Math.min(m[1], m[3]), Math.max(m[0], m[2]), Math.max(m[1], m[3])] : [0, 0, 1, 1];
    return { id, i: i + 1, el, x0, x1, y0, y1, rect, mode: MODE[id] || 0, up: 0, on: reduce ? 1 : 0, at: Infinity };
  });

  let active = null;
  let leave = 0;
  const place = () => {
    if (!active) return;
    const w = world.getBoundingClientRect();
    const f = street.getBoundingClientRect();
    const cw = card.offsetWidth;
    const mid = w.left - f.left + (clamp(active.x0, view.x0, view.x1) + clamp(active.x1, view.x0, view.x1)) / 2 * s;
    const x = clamp(mid - cw / 2, 12, f.width - cw - 12);
    const y = clamp(w.top - f.top + active.y0 * s - card.offsetHeight - 10, 12, f.height - card.offsetHeight - 90);
    card.style.translate = `${Math.round(x)}px ${Math.round(y)}px`;
  };
  const show = (sh) => {
    clearTimeout(leave);
    if (sh && sh !== active) {
      $('.card__name', card).textContent = $('.shop__name', sh.el).textContent;
      $('.card__line', card).textContent = $('.shop__line', sh.el).textContent;
      if (sh.id === 'fretboard') [3, 2, 1, 0].forEach((n, k) => setTimeout(() => play(n, 0.35), k * 45));
      ahead(sh);
    }
    active = sh;
    place();
    card.classList.toggle('is-on', !!sh);
    wake();
  };
  const ahead = (sh) => { if (!sh.inside) { sh.inside = new Image(); sh.inside.src = pic(`in-${sh.id}.webp`); } };
  let touchPick = false;
  for (const sh of shops) {
    const a = sh.el;
    a.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') show(sh); });
    a.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') leave = setTimeout(show, 90, null); });
    a.addEventListener('focus', () => { if (a.matches(':focus-visible')) show(sh); });
    a.addEventListener('blur', () => { leave = setTimeout(show, 90, null); });
    a.addEventListener('pointerdown', (e) => { touchPick = e.pointerType !== 'mouse'; });
    // On a phone the first tap turns the lights up and says what it is, the second goes in.
    a.addEventListener('click', (e) => {
      if (touchPick && active !== sh) { e.preventDefault(); touchPick = false; show(sh); return; }
      if (reduce || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button) return;
      e.preventDefault();
      enter(sh);
    });
  }
  document.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'mouse' && active && !e.target.closest('.shop')) show(null);
  });

  // ── Going in: you walk to the door, and its room opens up around you ──
  let entering = null;
  const enter = (sh) => {
    if (entering) return;
    ahead(sh);
    entering = sh;
    street.classList.add('is-entering');
    card.classList.remove('is-on');
    const f = pan.getBoundingClientRect();
    const w = world.getBoundingClientRect();
    const cx = (clamp(sh.x0, view.x0, view.x1) + clamp(sh.x1, view.x0, view.x1)) / 2;
    const cy = sh.y0 + (sh.y1 - sh.y0) * 0.6;
    const k = clamp(f.width / ((sh.x1 - sh.x0) * s), 3, 6);
    world.style.transformOrigin = `${cx * s}px ${cy * s}px`;
    const dx = f.left + f.width / 2 - (w.left + cx * s);
    const dy = f.top + f.height * 0.52 - (w.top + cy * s);
    const o = { duration: 900, easing: 'cubic-bezier(0.5, 0, 0.5, 1)', fill: 'forwards' };
    // You bob a little: two steps.
    world.animate([
      { transform: 'none' }, { transform: `translate(${dx * 0.2}px, ${dy * 0.2 + 5}px) scale(${1 + (k - 1) * 0.16})`, offset: 0.35 },
      { transform: `translate(${dx * 0.5}px, ${dy * 0.5 - 3}px) scale(${1 + (k - 1) * 0.44})`, offset: 0.66 },
      { transform: `translate(${dx}px, ${dy}px) scale(${k})` }], o);
    inside.src = sh.inside.src;
inside.animate([{ opacity: 0, transform: 'scale(1)' }, { opacity: 0, transform: 'scale(1)', offset: 0.56 }, { opacity: 1, transform: 'scale(1.05)', offset: 0.9 }, { opacity: 1, transform: 'scale(1.07)' }], { ...o, easing: 'linear' });
    wake();
    const go = () => { location.href = sh.el.href; };
    setTimeout(go, 860);
  };
  addEventListener('pageshow', (e) => { // Back brings you out on the street again
    if (!e.persisted) return;
    entering = null;
    street.classList.remove('is-entering');
    for (const el of [world, inside]) el.getAnimations().forEach((a) => a.cancel());
    show(null);
    wake();
  });

  // ── Sound: the six wires, off until you ask ──
  const btn = $('.sound', street);
  let engine = null;
  let guitar = null;
  const OPEN = [64, 59, 55, 50, 45, 40];
  const soundOn = () => btn.getAttribute('aria-pressed') === 'true';
  const setSound = (on) => {
    btn.setAttribute('aria-pressed', String(on));
    btn.title = on ? 'Turn off sound' : 'Turn on sound';
    $('.sr', btn).textContent = btn.title;
    if (!on) return;
    try {
      engine ||= new AudioEngine();
      engine.start().catch(() => {});
      guitar ||= createGuitar(engine);
    } catch {
      btn.setAttribute('aria-pressed', 'false');
    }
  };
  btn.addEventListener('click', () => setSound(!soundOn()));
  const play = (i, vel) => {
    if (!soundOn() || !guitar || !engine?.ctx) return;
    const t = engine.ctx.currentTime + 0.01;
    guitar.noteOn(OPEN[i], Math.min(1, vel), t);
    guitar.noteOff(OPEN[i], t + 3);
  };

  // ── The wires, from pole to pole ──
  const [PL, PR] = [344, 1256];
  const wires = [[-40, 168, 66, 2], [0, 166, 74, 2.2], [40, 168, 82, 2.4], [-32, 219, 60, 2.7], [0, 217, 68, 3], [32, 219, 76, 3.4]]
    .map(([dx, y, sag, w], i) => ({ i, x0: PL + dx, x1: PR + dx, y, sag, w, amp: 0, t0: 0, dent: 0, dentX: 0 }));
  const wireY = (wr, x, now) => {
    const t = clamp((x - wr.x0) / (wr.x1 - wr.x0));
    let y = wr.y + wr.sag * 4 * t * (1 - t);
    if (wr.amp) {
      const age = (now - wr.t0) / 1000;
      if (age > 3) wr.amp = 0;
      else y += wr.amp * Math.exp(-age * 1.7) * (Math.sin(Math.PI * t) * Math.cos(age * (34 + wr.i * 3)) + 0.35 * Math.sin(2 * Math.PI * t) * Math.cos(age * (68 + wr.i * 6)));
    }
    if (wr.dent) y += wr.dent * Math.max(0, 1 - Math.abs(x - wr.dentX) / (x < wr.dentX ? 190 : 230));
    return y;
  };
  const pluck = (wr, amp, vel, now = performance.now()) => {
    wr.amp = Math.max(wr.amp * 0.4, amp);
    wr.t0 = now;
    play(wr.i, vel);
    wake();
  };

  // ── The record: on a wire, until you throw it ──
  const R = 25;
  const home = { wr: wires[4], x: 640 };
  const ball = { x: home.x, y: 0, vx: 0, vy: 0, home: true, held: null, still: 0, hop: null, spin: 0 };
  ball.y = wireY(home.wr, home.x, 0) - R;
  const npImg = $('#np-img');
  const hole = $('#np-hole');
  const cover = new Image();
  let coverSrc = '';
  const live = $('.street__live', street);
  const g = live.getContext('2d');

  const toArt = (e) => {
    const r = world.getBoundingClientRect();
    return { x: (e.clientX - r.left) / s, y: (e.clientY - r.top) / s };
  };
  const over = (p) => Math.hypot(p.x - ball.x, p.y - ball.y) <= R + 12;
  let grabbed = false;
  world.addEventListener('pointerdown', (e) => {
    if (e.button || reduce || entering) return;
    const p = toArt(e);
    if (!over(p)) { splash(p, 1); return; }
    e.preventDefault();
    grabbed = true;
    ball.held = { id: e.pointerId, dx: ball.x - p.x, dy: ball.y - p.y, trail: [[e.timeStamp, p.x, p.y]], t: e.timeStamp, moved: 0 };
    ball.home = false;
    ball.hop = null;
    try { world.setPointerCapture(e.pointerId); } catch { /* a made-up pointer */ }
    street.classList.add('is-holding');
    wake();
  }, true);
  world.addEventListener('touchstart', (e) => { if (ball.held) e.preventDefault(); }, { passive: false });
  world.addEventListener('click', (e) => { if (grabbed) { e.preventDefault(); e.stopPropagation(); grabbed = false; } }, true);

  let last = null;
  world.addEventListener('pointermove', (e) => {
    const p = toArt(e);
    const h = ball.held;
    if (h && e.pointerId === h.id) {
      const nx = p.x + h.dx;
      const ny = p.y + h.dy;
      h.moved += Math.hypot(nx - ball.x, ny - ball.y);
      ball.x = clamp(nx, view.x0 + R, view.x1 - R);
      ball.y = clamp(ny, view.y0 + R, FLOOR - R);
      h.trail.push([e.timeStamp, p.x, p.y]);
      while (h.trail.length > 2 && e.timeStamp - h.trail[0][0] > 90) h.trail.shift();
      wake();
      return;
    }
    if (e.pointerType === 'mouse' && last) { strum(last, p); if (Math.hypot(p.x - last.x, p.y - last.y) > 3) splash(p, 0.55); }
    last = p;
    world.style.cursor = over(p) && !reduce ? 'grab' : '';
  });
  world.addEventListener('pointerleave', () => { last = null; });
  const letGo = (e) => {
    const h = ball.held;
    if (!h || e.pointerId !== h.id) return;
    ball.held = null;
    setTimeout(() => { grabbed = false; }); // after the click this release may cause
    street.classList.remove('is-holding');
    const [t0, x0, y0] = h.trail[0];
    const [t1, x1, y1] = h.trail.at(-1);
    const dt = Math.max(16, t1 - t0) / 1000;
    ball.vx = clamp((x1 - x0) / dt, -2100, 2100);
    ball.vy = clamp((y1 - y0) / dt, -2100, 2100);
    if (h.moved < 5 && e.timeStamp - h.t < 300) { // a tap: it hops, and turns the sound on as a string would
      if (!soundOn()) setSound(true);
      ball.vy = -420;
      ball.vx = (Math.random() - 0.5) * 120;
    }
    wake();
  };
  world.addEventListener('pointerup', letGo);
  world.addEventListener('pointercancel', letGo);

  const strum = (a, b) => {
    const now = performance.now();
    for (const wr of wires) {
      if (Math.max(a.x, b.x) < wr.x0 || Math.min(a.x, b.x) > wr.x1) continue;
      if ((a.y - wireY(wr, a.x, now)) * (b.y - wireY(wr, b.x, now)) < 0) pluck(wr, clamp(Math.abs(b.y - a.y) * 0.5, 5, 13), 0.45, now);
    }
  };

  // ── The wet road: your pointer, the record and the last drops ring its puddles ──
  const FLOOR = 868;
  const drops = new Float32Array(32);
  let nextDrop = 0;
  let lastSplash = 0;
  const splash = (p, amp) => {
    const now = performance.now();
    if (reduce || p.y < 806 || now - lastSplash < 90) return;
    lastSplash = now;
    const z = (data.eye * data.foc) / (p.y - data.hor);
    drops.set([((p.x - W / 2) / data.foc) * z, z, clock(now), amp], nextDrop * 4);
    nextDrop = (nextDrop + 1) % 8;
    wake();
  };

  // ── Physics ──
  const ROOFS = [[352, 532, 366], [536, 731, 246], [869, 1066, 228], [1064, 1246, 378]];
  const step = (dt, now) => {
    for (const wr of wires) wr.dent = 0;
    if (ball.held) return;
    if (ball.hop) {
      const h = ball.hop;
      const u = clamp((now - h.t) / h.dur);
      const e = u < 0.5 ? 2 * u * u : 1 - (-2 * u + 2) ** 2 / 2;
      const hy = wireY(home.wr, home.x, now) - R;
      ball.x = h.x + (home.x - h.x) * e;
      ball.y = h.y + (hy - h.y) * u - Math.sin(Math.PI * u) * h.peak;
      ball.spin += ((home.x - h.x) / h.dur) * 1000 / R * dt * 0.4;
      if (u >= 1) { ball.hop = null; ball.home = true; ball.vx = ball.vy = 0; pluck(home.wr, 8, 0.3, now); }
      return;
    }
    if (ball.home) {
      home.wr.dent = 9;
      home.wr.dentX = ball.x;
      ball.y = wireY(home.wr, ball.x, now) - R;
      return;
    }
    const px = ball.x;
    const py = ball.y;
    ball.vy += 1500 * dt;
    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;
    ball.spin += (ball.vx * dt) / R;
    if (ball.x < view.x0 + R) { ball.x = view.x0 + R; ball.vx = Math.abs(ball.vx) * 0.6; }
    if (ball.x > view.x1 - R) { ball.x = view.x1 - R; ball.vx = -Math.abs(ball.vx) * 0.6; }
    if (ball.y < view.y0 - 60) { ball.y = view.y0 - 60; ball.vy = Math.abs(ball.vy) * 0.3; }
    let landed = false;
    for (const wr of wires) {
      if (ball.x < wr.x0 || ball.x > wr.x1) continue;
      const wy = wireY(wr, ball.x, now);
      const w0 = wireY(wr, px, now);
      if (py + R <= w0 + 1.5 && ball.y + R > wy && ball.vy > 0) {
        ball.y = wy - R;
        if (ball.vy > 190) { pluck(wr, Math.min(22, ball.vy / 55), Math.min(1, ball.vy / 1100), now); ball.vy *= -0.55; } else {
          const slope = (wireY(wr, ball.x + 3, now) - wireY(wr, ball.x - 3, now)) / 6;
          ball.vy = 0;
          ball.vx = (ball.vx + 1500 * slope * dt) * (1 - 1.5 * dt);
          wr.dent = 9;
          wr.dentX = ball.x;
          landed = true;
        }
        break;
      }
      if (py - R >= w0 - 1.5 && ball.y - R < wy && ball.vy < 0) {
        pluck(wr, Math.min(20, -ball.vy / 60), Math.min(1, -ball.vy / 1200), now);
        ball.y = wy + R;
        ball.vy *= -0.35;
        break;
      }
    }
    const land = (y, bounce, drag) => {
      ball.y = y - R;
      ball.vy = ball.vy > 160 ? -ball.vy * bounce : 0;
      ball.vx *= 1 - drag * dt;
      landed = true;
    };
    for (const [x0, x1, y] of ROOFS) if (ball.x > x0 && ball.x < x1 && py + R <= y + 1.5 && ball.y + R > y && ball.vy > 0) land(y, 0.4, 2.5);
    if (ball.y + R > FLOOR) { if (ball.vy > 160) splash({ x: ball.x, y: FLOOR }, Math.min(1.6, ball.vy / 700)); land(FLOOR, 0.45, 2); }
    ball.still = landed && Math.hypot(ball.vx, ball.vy) < 20 ? ball.still + dt : 0;
    if (ball.still > 1.2) { // it finds its own way back to the wire
      const d = Math.abs(home.x - ball.x);
      ball.hop = { x: ball.x, y: ball.y, t: now, dur: 760 + Math.min(700, d), peak: 90 + d * 0.12 };
      ball.still = 0;
    }
  };

  // ── People, and the train behind the roofs ──
  const people = [];
  let sheet = null;
  let carriage = null;
  let nextPerson = 2600;
  let nextTrain = 5000;
  let train = null;
  const px = (x, y, z) => [(W / 2 + (x / z) * data.foc) / W, (data.hor - ((y - data.eye) / z) * data.foc) / H];
  const spawn = () => {
    const dir = Math.random() < 0.5 ? 1 : -1;
    const z = 11.3 + Math.random() * 0.9;
    const end = 5.6;
    people.push({ who: Math.floor(Math.random() * 4), dir, z, x: -dir * end, end, v: 1.05 + Math.random() * 0.5, ph: Math.random() });
  };
  const walkers = (t, dt) => {
    const out = [];
    for (const p of people) {
      p.x += p.dir * p.v * dt;
      p.ph += (p.v * dt) / 1.42; // a stride
      const f = Math.floor(p.ph * 8) % 8;
      const a = clamp((p.end - Math.abs(p.x)) / 0.7);
      const hw = (144 / 1400) * 6;
      const [x0, y0] = px(p.x - hw, 0.02 + 2.24, p.z);
      const [x1, y1] = px(p.x + hw, 0.02 - 0.02, p.z);
      const src = [f / 8 + 0.001, p.who / 4 + 0.001, (f + 1) / 8 - 0.001, (p.who + 1) / 4 - 0.001];
      if (p.dir < 0) [src[0], src[2]] = [src[2], src[0]];
      const base = { im: sheet, z: p.z, lit: 1.25 };
      out.push({ ...base, z: 1, box: [x0, y1 + (y1 - y0) * 0.9, x1, y1 - 0.004], src, a: a * 0.26, wob: 0.0022 }); // on the wet road
      out.push({ ...base, box: [x0, y0, x1, y1], src, a });
    }
    for (let k = people.length - 1; k >= 0; k--) if (people[k].x * people[k].dir > people[k].end) people.splice(k, 1);
    return out;
  };
  const trainSprites = (dt) => {
    if (!train) return [];
    train.x += train.dir * 13 * dt;
    if (train.x * train.dir > 64) { train = null; return []; }
    const [y, z] = data.rail;
    return [-1, 0, 1].map((k) => {
      const c = train.x + k * 19.2;
      return { im: carriage, z, box: [...px(c - 9.6, y + 3.68, z), ...px(c + 9.6, y - 0.07, z)], src: [0, 0, 1, 1], a: 1, lit: 1.1 };
    });
  };

  // ── What's drawn over the picture: the dial's needle, the wires, the record ──
  let needle = 0;
  const over2d = (now, dt) => {
    const k = live.width / W;
    g.setTransform(k, 0, 0, k, 0, 0);
    g.clearRect(0, 0, W, H);
    const t = now / 1000;
    const [cx, cy, r] = data.dial;
    const tuner = shops[0];
    const aim = active === tuner || reduce ? 0 : Math.sin(t * 0.9) * 0.55 * Math.sin(t * 0.37 + 1) + 0.16;
    needle += (aim - needle) * (1 - Math.exp(-dt * 6));
    if (tuner.on > 0.5) {
      g.strokeStyle = Math.abs(needle) < 0.03 ? '#0c8a44' : '#c42a24';
      g.lineWidth = 3.4;
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(cx, cy + r * 0.2);
      g.lineTo(cx + Math.sin(needle) * r * 0.86, cy + r * 0.2 - Math.cos(needle) * r * 0.86);
      g.stroke();
      g.fillStyle = '#1c181a';
      g.beginPath(); g.arc(cx, cy + r * 0.2, 6, 0, 7); g.fill();
    }

    for (const wr of wires) {
      const ring = wr.amp ? clamp((wr.amp * Math.exp(-((now - wr.t0) / 1000) * 1.7)) / 9) : 0;
      const line = () => { g.beginPath(); for (let x = wr.x0; x <= wr.x1; x += 8) g.lineTo(x, wireY(wr, x, now)); g.stroke(); };
      g.lineWidth = wr.w;
      g.strokeStyle = '#08090e';
      line();
      if (ring > 0.02) { g.strokeStyle = `rgb(255 196 120 / ${ring * 0.8})`; g.lineWidth = wr.w * 0.7; line(); }
    }

    const src = !npImg.hidden && npImg.getAttribute('src');
    if (src && src !== coverSrc) { coverSrc = src; cover.src = src; }
    const has = src && cover.complete && cover.naturalWidth;
    g.save();
    g.translate(ball.x, ball.y);
    g.shadowColor = 'rgb(0 0 0 / 0.55)';
    g.shadowBlur = 14 * k;
    g.shadowOffsetY = 5 * k;
    g.fillStyle = '#0d0c10';
    g.beginPath(); g.arc(0, 0, R, 0, 7); g.fill();
    g.shadowColor = 'transparent';
    g.save();
    g.beginPath(); g.arc(0, 0, R - (has ? 1.2 : 0), 0, 7); g.clip();
    g.rotate(ball.spin);
    if (has) g.drawImage(cover, -R, -R, R * 2, R * 2);
    else {
      g.fillStyle = '#e23a30';
      g.beginPath(); g.arc(0, 0, R * 0.38, 0, 7); g.fill();
      g.fillStyle = '#f4ead8'; g.fillRect(-R * 0.2, -R * 0.24, R * 0.4, 2);
    }
    g.restore();
    for (let q = 0.5; q < 0.98; q += 0.12) { g.strokeStyle = has ? 'rgb(0 0 0 / 0.16)' : 'rgb(255 255 255 / 0.09)'; g.lineWidth = 0.8; g.beginPath(); g.arc(0, 0, R * q, 0, 7); g.stroke(); }
    const shine = g.createConicGradient(0.6, 0, 0);
    for (const [at, a] of [[0, 0], [0.08, 0.26], [0.16, 0], [0.5, 0], [0.58, 0.2], [0.66, 0], [1, 0]]) shine.addColorStop(at, `rgb(255 255 255 / ${a})`);
    g.fillStyle = shine;
    g.beginPath(); g.arc(0, 0, R, 0, 7); g.fill();
    g.fillStyle = '#0d0c10';
    g.beginPath(); g.arc(0, 0, 2.6, 0, 7); g.fill();
    g.restore();
  };

  // ── The picture ──
  let gl = null;
  const canvas = $('.street__gl', street);
  try { gl = createStreetGL(canvas, data); } catch (err) { console.warn(err); }
  const plain = () => { gl = null; const im = $('.street__plain', street); im.src = pic('street.webp'); im.hidden = false; canvas.hidden = true; for (const sh of shops) sh.on = 1; };
  const bitmap = async (name) => createImageBitmap(await fetch(pic(name)).then((r) => { if (!r.ok) throw new Error(name); return r.blob(); }));
  const w = new Float32Array(10);
  const t00 = performance.now();
  const clock = (now) => (now - t00) / 1000;
  let sky = 0;
  let lamps = 0;
  canvas.addEventListener('webglcontextlost', plain);

  // The lights go on as they arrive: the sky, the street, then shop by shop.
  const load = async () => {
    const [a, d] = await Promise.all([bitmap('light-0.avif'), bitmap('depth.png')]);
    gl.setDepth(d);
    gl.setLight(0, a);
    sky = 1;
    wake();
    const light = async (i) => { const im = await bitmap(`light-${i}.avif`); gl?.setLight(i, im); };
    await light(9);
    lamps = 1;
    const order = reduce ? shops : [3, 4, 2, 1, 6, 5, 7, 0].map((k) => shops[k]);
    const t0 = performance.now();
    await Promise.all(order.map(async (sh, k) => { await light(sh.i); sh.at = Math.max(performance.now(), t0 + k * 130); wake(); }));
    if (reduce) return;
    sheet = gl?.image(await bitmap('people.webp'));
    carriage = gl?.image(await bitmap('train.webp'));
  };
  if (gl) load().catch((err) => { console.warn(err); plain(); });
  else plain();

  // How a lamp comes on, and what each shop's light does while you point at it.
  const strike = (u) => (u >= 1 ? 1 : u < 0 ? 0 : u < 0.12 ? 0.7 : u < 0.3 ? 0.08 : u < 0.38 ? 0.9 : u < 0.5 ? 0.2 : 0.6 + 0.4 * u);
  let blink = 6;
  const level = (sh, t) => {
    let v = 1 + sh.up * 1.15;
    if (reduce) return v * sh.on;
    if (sh.id === 'concerts') { // the neon that never quite works, and a kick drum downstairs
      if (t > blink) { v *= Math.sin(t * 90) > 0 ? 0.35 : 1; if (t > blink + 0.22) blink = t + 3 + Math.random() * 7; }
      v *= 1 + sh.up * 0.55 * Math.abs(Math.sin(t * 6.3)) ** 6;
    }
    if (sh.id === 'tone') v *= 1 + sh.up * 0.4 * Math.abs(Math.sin(t * 6.6)) ** 9;
    if (sh.id === 'lab') v *= 1 + sh.up * 0.18 * Math.sin(t * 9);
    return v * sh.on;
  };

  let raf = 0;
  let prev = 0;
  let drawn = 0;
  let glPrev = 0;
  let visible = true;
  const move = { rect: [0, 0, 1, 1], mode: 0, amp: 0 };
  const tick = (now) => { // raf stays set until the end: a pluck in here mustn't start a second loop
    const dt = Math.min(0.033, (now - (prev || now)) / 1000);
    prev = now;
    const t = clock(now);
    let busy = false;
    for (const sh of shops) {
      if (now > sh.at) sh.on = reduce ? 1 : strike((now - sh.at) / 620);
      const aim = entering ? (entering === sh ? 1.5 : -0.5) : active === sh ? 1 : active ? -0.16 : 0;
      sh.up += (aim - sh.up) * (reduce ? 1 : 1 - Math.exp(-dt * 8));
      if (Math.abs(aim - sh.up) > 0.004) busy = true;
    }
    if (drift && !entering && !ball.held) pan.scrollBy(drift * 5200 * dt, 0);
    step(dt, now);
    if (!reduce && hole.classList.contains('is-playing') && !ball.held) ball.spin += dt * 3.49; // 33⅓ rpm
    over2d(now, dt || 1);

    // The big picture at some thirty frames a second is plenty; the wires get them all.
    if (gl && (now - drawn > 30 || reduce)) {
      const gdt = Math.min(0.08, (now - (glPrev || now)) / 1000);
      drawn = glPrev = now;
      w[0] += (sky - w[0]) * (reduce ? 1 : 0.09);
      w[9] += (lamps - w[9]) * (reduce ? 1 : 0.12);
      for (const sh of shops) w[sh.i] = Math.max(0, level(sh, t));
      const m = active || entering;
      if (m && m.mode) { move.rect = m.rect; move.mode = m.mode; }
      move.amp = reduce ? 0 : move.amp + ((m?.mode ? 1 : 0) - move.amp) * 0.16;
      if (sheet && now - t00 > nextPerson && people.length < 4) { spawn(); nextPerson = now - t00 + 2600 + Math.random() * 4200; }
      if (carriage && !train && now - t00 > nextTrain) { const dir = Math.random() < 0.5 ? 1 : -1; train = { dir, x: -64 * dir }; nextTrain = now - t00 + 22000 + Math.random() * 14000; }
      gl.render({ t, w, drops, rain: reduce ? 0 : 1, move, sprites: sheet ? [...trainSprites(gdt), ...walkers(t, gdt)] : [] });
    }
    raf = visible && !document.hidden && (!reduce || busy) ? requestAnimationFrame(tick) : 0;
  };
  const wake = () => { if (!raf) { prev = 0; raf = requestAnimationFrame(tick); } };
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) wake(); }).observe(street);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) wake(); });
  cover.addEventListener('load', wake);
  new MutationObserver(wake).observe(npImg, { attributes: true, attributeFilter: ['src', 'hidden'] });
  new ResizeObserver(fit).observe(pan);
  fit();
  wake();

  window.streetLab = { ball, home, wires, people, shops, enter, train: () => { nextTrain = 0; }, get gl() { return !!gl; }, get active() { return active?.id || null; } }; // for checks

  // #<tool> on the landing URL starts at that shop.
  const first = shops.find((sh) => `#${sh.id}` === location.hash);
  if (first) { pan.scrollLeft = ((first.x0 + first.x1) / 2) * s - pan.clientWidth / 2; first.el.focus({ preventScroll: true }); show(first); }
}
