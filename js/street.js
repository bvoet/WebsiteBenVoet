// Landing page: a side street in Tokyo at blue hour, after rain, around 1984 (index.html,
// css/home.css). tools/street/ built it in 3D and traced its light; js/street-gl.js adds that
// light up again here, with a dial for every shop. Each shop is a tool: point at one and its
// lights come up on its walls and on the wet road, and something of it moves; go in and you
// walk through its door. This module also hangs the six wires across the street (they're
// strings) with the record Ben is listening to on them (#np-img, js/now-playing.js), walks
// people by and runs the train, a taxi and a bicycle, brings a shower over, keeps crows on the
// wires and moves the camera with your pointer. With reduced motion only the lights change.

import { AudioEngine } from './engine/audio-engine.js';
import { createGuitar } from './guitar-pluck.js?v=20261224a';
import { createStreetGL, STILL } from './street-gl.js?v=20261226q';

const $ = (s, el = document) => el.querySelector(s);
const street = $('#street');
const W = 1600;
const H = 900;

const yearEl = $('#year');
if (yearEl) yearEl.textContent = String(new Date().getFullYear());

if (street) start();

async function start() {
  const data = await fetch('images/street/street.json?v=20261226q').then((r) => r.json());
  const pan = $('.street__pan', street);
  const world = $('.street__world', street);
  const card = $('#card');
  const inside = $('.street__in', street);
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const pic = (name) => `images/street/${name}?v=20261226q`;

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
  street.addEventListener('pointerleave', () => { drift = 0; aim[0] = aim[1] = 0; });
  // The camera: it leans the way you point, and sways a little by itself. In metres.
  const aim = [0, 0];
  const eye = [0, 0];
  street.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    const r = street.getBoundingClientRect();
    aim[0] = ((e.clientX - r.left) / r.width - 0.5) * 0.4;
    aim[1] = (0.5 - (e.clientY - r.top) / r.height) * 0.16;
  });
  const shift = (z) => { const k = data.foc * (1 / z - 1 / STILL); return [-eye[0] * k, eye[1] * k]; }; // how far that moves something at z, in picture pixels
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
    const o = { duration: 860, easing: 'linear', fill: 'forwards' };
    // Walking at an even pace makes things grow by the same factor every moment; you only start
    // gently. You don't slow down: the room takes over while you're still moving.
    const frames = Array.from({ length: 37 }, (_, n) => {
      const u = n / 36;
      const z = k ** (u < 0.4 ? u * u / 0.64 : (u - 0.2) / 0.8);
      const f = (1 - 1 / z) / (1 - 1 / k);
      return { transform: `translate(${dx * f}px, ${dy * f}px) scale(${z})` };
    });
    world.animate(frames, o);
    inside.src = sh.inside.src;
    inside.animate([{ opacity: 0, transform: 'scale(1)' }, { opacity: 0, transform: 'scale(1)', offset: 0.5 }, { opacity: 1, transform: 'scale(1.07)', offset: 0.86 }, { opacity: 1, transform: 'scale(1.1)' }], o);
    wake();
    const go = () => { location.href = sh.el.href; };
    setTimeout(go, 830);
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
  let gust = reduce ? 0 : 0.6;
  // From insulator to insulator, on the two lower arms of each pole.
  const wires = [[338, 1256, 133, 62, 1.3], [357, 1238, 135, 72, 1.5], [381, 1219, 133, 84, 1.6], [338, 1256, 185, 66, 1.7], [354, 1242, 187, 76, 1.9], [372, 1228, 185, 90, 2.1]]
    .map(([x0, x1, y, sag, w], i) => ({ i, x0, x1, y, sag, w, amp: 0, t0: 0, dent: 0, dentX: 0 }));
  const wireY = (wr, x, now) => {
    const t = clamp((x - wr.x0) / (wr.x1 - wr.x0));
    let y = wr.y + wr.sag * 4 * t * (1 - t);
    if (!reduce) y += Math.sin(Math.PI * t) * gust * (3.2 * Math.sin(now * 0.00115 + wr.i * 0.6) + 1.3 * Math.sin(now * 0.0027 + wr.i));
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
  const ripple = (x, z, amp) => {
    drops.set([x, z, clock(performance.now()), amp], nextDrop * 4);
    nextDrop = (nextDrop + 1) % 8;
  };
  const splash = (p, amp) => {
    const now = performance.now();
    if (reduce || p.y < 806 || now - lastSplash < 90) return;
    lastSplash = now;
    const z = (data.eye * data.foc) / (p.y - data.hor);
    ripple(((p.x - W / 2) / data.foc) * z, z, amp);
    wake();
  };

  // ── Physics ──
  const ROOFS = [[352, 532, 376], [536, 731, 254], [869, 1066, 234], [1064, 1246, 383]];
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
  const px = (x, y, z) => { const [dx, dy] = shift(z); return [(W / 2 + (x / z) * data.foc + dx) / W, (data.hor - ((y - data.eye) / z) * data.foc + dy) / H]; };
  let who = 0;
  const spawn = () => {
    const free = (shower > 0.2 ? [1, 3, 5] : [0, 1, 2, 3, 4, 5]).filter((k) => k !== who && !people.some((p) => p.who === k)); // rain: the three with an umbrella; nobody is in the street twice
    if (!free.length) return;
    who = free[Math.floor(Math.random() * free.length)];
    const dir = Math.random() < 0.5 ? 1 : -1;
    const z = 11.3 + Math.random() * 0.9;
    const end = 5.6;
    people.push({ who, dir, z, x: -dir * end, end, v: (1.05 + Math.random() * 0.5) * (1 + shower * 0.35), ph: Math.random() });
  };
  const walkers = (dt) => {
    const out = [];
    const { cols, rows } = data.people;
    for (const p of people) {
      const w = data.people.who[p.who];
      p.x += p.dir * p.v * dt;
      p.ph += (p.v * dt) / w.stride; // so the foot on the ground stays where it is
      const f = p.who * 24 + (Math.floor(p.ph * 24) % 24);
      const [col, row] = [f % cols, Math.floor(f / cols)];
      const a = clamp((p.end - Math.abs(p.x)) / 0.7);
      const c = p.x + p.dir * w.dx;
      const [x0, y0] = px(c - w.w / 2, w.y1, p.z);
      const [x1, y1] = px(c + w.w / 2, w.y0, p.z);
      const ground = px(p.x, 0, p.z)[1];
      const src = [(col + 0.01) / cols, (row + 0.01) / rows, (col + 0.99) / cols, (row + 0.99) / rows];
      if (p.dir < 0) [src[0], src[2]] = [src[2], src[0]];
      const [sx0, sy0] = px(p.x - 0.5, 0, p.z + 0.2);
      const [sx1, sy1] = px(p.x + 0.5, 0, p.z - 0.24);
      const base = { im: sheet, z: p.z, lit: 1 };
      out.push({ ...base, kind: 2, box: [sx0, sy0, sx1, sy1], src: [0, 0, 1, 1], a: a * 0.62 });
      out.push({ ...base, kind: 1, box: [x0, ground + (ground - y0), x1, ground - (y1 - ground)], src, a });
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
      return { im: carriage, z, box: [...px(c - 9.6, y + data.train.y1, z), ...px(c + 9.6, y + data.train.y0, z)], src: [0, 0, 1, 1], a: 1, lit: 1 };
    });
  };

  // ── The cross street in front of you: a taxi, and somebody cycling home with the leeks ──
  let cab = null;
  let bikes = null;
  let taxi = null;
  let rider = null;
  let nextTaxi = 7000;
  let nextRider = 14000;
  const beams = new Float32Array(12); // x, z, which way, how bright: headlights, tail lights, the bicycle's lamp
  const glows = new Float32Array([1, 0.82, 0.52, 1, 0.06, 0.05, 1, 0.86, 0.6].map((v) => v * 0.05));
  // Twenty true views of it, taken along its way past, each fading into the next (tools/street/cast.py).
  const NEAR = 6.35;
  const taxiSprites = () => {
    const c = data.taxi;
    const k = clamp((c.x0 - taxi.x) / c.step, 0, c.n - 1);
    const i = Math.min(Math.floor(k), c.n - 2);
    const at = (f) => [(f % 4 + 0.002) / 4, (Math.floor(f / 4) + 0.004) / 5, (f % 4 + 0.998) / 4, (Math.floor(f / 4) + 0.996) / 5];
    const m = taxi.x * c.k;
    const box = [...px(m - c.w / 2, c.y1, c.z), ...px(m + c.w / 2, c.y0, c.z)];
    const ground = px(0, 0, c.z)[1];
    const base = { im: cab, z: c.z, lit: 1, hot: 1.6 };
    const out = [{ ...base, kind: 2, box: [...px(taxi.x - 2.9, 0, c.z + 2), ...px(taxi.x + 2.9, 0, c.z - 0.3)], src: [0, 0, 1, 1], a: 0.9 }];
    for (const [f, a] of [[i, 1], [i + 1, k - i]]) if (a > 0.01) out.push({ ...base, kind: 1, box: [box[0], ground * 2 - box[1], box[2], ground * 2 - box[3]], src: at(f), a });
    for (const [f, a] of [[i, 1], [i + 1, k - i]]) if (a > 0.01) out.push({ ...base, box, src: at(f), a });
    return out;
  };
  const traffic = (dt, ms) => {
    beams[3] = beams[7] = beams[11] = 0;
    if (cab && !taxi && ms > nextTaxi && !rider) taxi = { x: 11.5, wet: 0 };
    if (taxi) {
      taxi.x -= 6.4 * dt;
      beams.set([taxi.x - 2.2, NEAR + 0.9, -1, 5, taxi.x + 2.2, NEAR + 0.9, 1, 3.4]);
      taxi.wet -= dt;
      if (taxi.wet < 0) { taxi.wet = 0.16; ripple(taxi.x + 1.5, 8.1 + Math.random() * 0.5, 1.1); }
      if (taxi.x < -12.5) { taxi = null; nextTaxi = ms + 13000 + Math.random() * 12000; }
    }
    if (bikes && !rider && ms > nextRider && !taxi) { const dir = Math.random() < 0.5 ? 1 : -1; rider = { dir, x: -8 * dir, ph: 0 }; }
    if (!rider) return [];
    rider.x += rider.dir * 2.7 * dt;
    rider.ph += dt * 0.95;
    if (rider.x * rider.dir > 8) { rider = null; nextRider = ms + 12000 + Math.random() * 14000; return []; }
    const f = Math.floor(rider.ph * 12) % 12;
    const z = 7.95;
    beams.set([rider.x + rider.dir * 0.6, z + 0.35, rider.dir, 1.7], 8);
    const src = [(f % 6) / 6 + 0.001, Math.floor(f / 6) / 2 + 0.002, ((f % 6) + 1) / 6 - 0.001, (Math.floor(f / 6) + 1) / 2 - 0.002];
    if (rider.dir < 0) [src[0], src[2]] = [src[2], src[0]];
    const b = data.bike;
    const box = [...px(rider.x - b.w / 2, b.y1, z), ...px(rider.x + b.w / 2, b.y0, z)];
    const ground = px(0, 0, z)[1];
    return [
      { im: bikes, z, kind: 2, box: [...px(rider.x - 0.95, 0, z + 0.22), ...px(rider.x + 0.95, 0, z - 0.26)], src: [0, 0, 1, 1], a: 0.6 },
      { im: bikes, z, kind: 1, box: [box[0], ground * 2 - box[1], box[2], ground * 2 - box[3]], src, a: 1, lit: 1 },
      { im: bikes, z, box, src, a: 1, lit: 1 },
    ];
  };

  // ── Weather: a shower comes over now and then, and the wind with it ──
  let shower = 0;
  let wet = false;
  let nextWeather = 10000;
  const weather = (t, dt, ms) => {
    if (ms > nextWeather) { wet = !wet; nextWeather = ms + (wet ? 22000 : 26000) + Math.random() * 12000; }
    shower += clamp((wet ? 1 : 0) - shower, -dt / 4, dt / 4);
    gust = 0.62 + 0.3 * Math.sin(t * 0.41) * Math.sin(t * 0.17 + 1) + shower * 0.6;
  };

  // ── Crows: they sit on the wires until you pluck one, throw something, or they've had enough ──
  const crows = [0, 1, 2, 3].map((i) => ({ i, on: null, x: 0, y: 0, to: null, wait: 1500 + i * 700, look: 1 }));
  const fly = (c, now, off) => {
    const from = c.on ? [c.x, c.y] : [Math.random() < 0.5 ? 560 : 1040, -30];
    const wr = off ? null : wires[Math.floor(Math.random() * 3)];
    const free = () => { const x = 470 + Math.random() * 660; return crows.some((k) => k !== c && (k.on || k.to)?.x && Math.abs((k.on || k.to).x - x) < 34) || Math.abs(x - home.x) < 70 ? free() : x; };
    c.to = off ? { from, x: 0, end: [clamp(c.x + (c.x < W / 2 ? 1 : -1) * (80 + Math.random() * 260), 540, 1060), -40], t: now, dur: 1500 + Math.random() * 500 } : { from, wr, x: free(), t: now, dur: 2300 };
    c.on = null;
  };
  const crow = (c, now) => {
    if (c.on) {
      c.y = wireY(c.on.wr, c.on.x, now);
      const scared = (c.on.wr.amp > 4.5 && now - c.on.wr.t0 < 400) || (!ball.home && Math.hypot(ball.x - c.x, ball.y - c.y) < 90);
      if (scared && !c.scare) c.scare = now + Math.random() * 160;
      if (now > c.wait || (c.scare && now > c.scare)) { fly(c, now, true); c.scare = 0; } else if (Math.random() < 0.006) c.look *= -1;
    } else if (!c.to) { if (now > c.wait) fly(c, now, false); return; }
    let flap = null;
    if (c.to) {
      const u = clamp((now - c.to.t) / c.to.dur);
      const e = c.to.wr ? 1 - (1 - u) ** 2 : u ** 1.5;
      const [ex, ey] = c.to.end || [c.to.x, wireY(c.to.wr, c.to.x, now)];
      const nx = c.to.from[0] + (ex - c.to.from[0]) * e;
      if (Math.abs(ex - c.to.from[0]) > 4) c.look = ex > c.to.from[0] ? 1 : -1;
      c.x = nx;
      c.y = c.to.from[1] + (ey - c.to.from[1]) * e + (c.to.wr ? 26 : -10) * Math.sin(Math.PI * u);
      flap = Math.sin(now * 0.024 + c.i * 2) * (c.to.wr && u > 0.86 ? 1.3 : 1);
      if (u >= 1) {
        if (c.to.wr) { c.on = { wr: c.to.wr, x: c.to.x }; c.on.wr.amp = Math.max(c.on.wr.amp, 2.4); c.on.wr.t0 = now; c.wait = now + 12000 + Math.random() * 20000; } else c.wait = now + 5000 + Math.random() * 9000;
        c.to = null;
      }
    }
    if (birds) bird(flap === null ? (c.turned = Math.random() < 0.004 ? !c.turned : c.turned) ? 1 : 0 : 2 + (Math.floor((now * 0.0065 + c.i * 0.3) * 8) % 8), c.x, c.y + (flap === null ? -10.6 : 0), 110, c.look, 1);
  };
  let birds = null; // birds.webp: two ways to sit, eight beats of the wing
  const bird = (f, x, y, size, look, a) => {
    const n = birds.naturalHeight;
    g.save();
    g.globalAlpha = a;
    g.translate(x, y);
    g.scale(look, 1);
    g.drawImage(birds, f * n, 0, n, n, -size / 2, -size / 2, size, size);
    g.restore();
  };
  // Going home to roost: a loose string of them, high up, passing in front of the mountain.
  const flock = (t) => {
    const u = ((t + 38) % 58) / 26;
    if (!birds || u > 1) return;
    for (let i = 0; i < 9; i++) {
      const k = ((i * 37) % 11) / 11;
      const x = 470 + (u * 1.35 - 0.05 - i * 0.033 - k * 0.03) * 640;
      if (x < 480 || x > 1100) continue;
      const beat = t * (3.1 + k * 0.5) + i * 0.37;
      const glide = Math.sin(t * 0.8 + i * 2) > 0.72;
      bird(2 + (glide ? 3 : Math.floor(beat * 8) % 8), x, 196 - u * 92 + Math.abs(i - 3) * 6 + k * 20 + 3 * Math.sin(t * 0.9 + i), 22 + k * 8, 1, 0.82);
    }
  };

  // ── What's drawn over the picture: the dial's needle, a plane, birds, the crows, the wires, the record ──
  const plane = (t) => { // on its way to Haneda
    const u = (t % 47) / 30;
    if (u > 1) return;
    const x = 1088 - u * 545;
    const y = 58 + u * 34;
    const a = clamp(Math.min(u, 1 - u) * 14);
    const dot = (dx, c, r) => { g.fillStyle = c; g.beginPath(); g.arc(x + dx, y, r, 0, 7); g.fill(); };
    g.globalAlpha = a;
    dot(0, '#f4efe2', 1.1);
    if ((t * 0.9) % 1 < 0.12) dot(3, '#fff', 2.3);
    if ((t * 0.9 + 0.5) % 1 < 0.16) dot(-3, '#ff4a3c', 2);
    g.globalAlpha = 1;
  };
  let needle = 0;
  const over2d = (now, dt) => {
    const k = live.width / W;
    g.setTransform(k, 0, 0, k, 0, 0);
    g.clearRect(0, 0, W, H);
    const t = now / 1000;
    const r = data.dial[2];
    const [sx, sy] = shift(8.55);
    const cx = data.dial[0] + sx;
    const cy = data.dial[1] + sy;
    if (!reduce && lamps && gl) { plane(t - t00 / 1000); flock(t - t00 / 1000); }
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

    if (!reduce && lamps) for (const c of crows) crow(c, now);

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
  // Drawn fine for a wide screen, smaller for the rest (index.html preloads the first by the same rule).
  const size = matchMedia('(min-width: 1100px)').matches ? '' : '-s';
  if (!size) canvas.width = Math.min(1920, Math.max(W, Math.round((Math.max(pan.clientWidth / W, pan.clientHeight / H) * W * devicePixelRatio) / 16) * 16)); // as sharp as the window shows it
  canvas.height = (canvas.width * H) / W;
  try { gl = createStreetGL(canvas, data); } catch (err) { console.warn(err); }
  const plain = () => { gl = null; const im = $('.street__plain', street); im.src = pic('street.webp'); im.hidden = false; canvas.hidden = true; for (const sh of shops) sh.on = 1; };
  const bitmap = async (name) => createImageBitmap(await fetch(pic(name)).then((r) => { if (!r.ok) throw new Error(name); return r.blob(); }), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
  // What hangs in the wind and who stands about, as a small picture for the shader: how far each
  // bit of it gives (red, for people blue) and, in green, which one it is so they don't move as one.
  const swaying = () => {
    const c = Object.assign(document.createElement('canvas'), { width: W / 4, height: H / 4 });
    const m = c.getContext('2d');
    m.fillStyle = '#000';
    m.fillRect(0, 0, c.width, c.height);
    m.scale(0.25, 0.25);
    const put = (x0, y0, x1, y1, most, who, stands) => {
      if (stands === true) { // soft at the sides too, or their outline tears off
        for (let x = x0 - 12; x < x1 + 12; x += 4) put(x, y0, x + 4, y1, most * clamp(Math.min(x - x0 + 14, x1 + 10 - x) / 12), who, 1);
        return;
      }
      const f = m.createLinearGradient(0, y0, 0, y1);
      const at = (k) => `rgb(${stands ? 0 : most * k} ${who} ${stands ? most * k : 0})`;
      f.addColorStop(0, at(0));
      if (stands) f.addColorStop(0.2, at(1));
      if (!stands) f.addColorStop(0.82, at(0.9));
      f.addColorStop(1, at(0));
      m.fillStyle = f;
      const [l, u, r, b] = [x0, y0, x1, y1].map((v) => Math.round(v / 4) * 4); // whole pixels: a blended number is somebody else's
      m.fillRect(l, u, r - l, b - u);
    };
    [[742, 612, 778, 654, 230], [820, 612, 856, 654, 230], [1100, 612, 1244, 672, 130], [1074, 632, 1106, 676, 250], [524, 602, 730, 622, 110], [486, 556, 524, 642, 60]].forEach((q, i) => put(...q, 20 + i * 33));
    data.stand.forEach((q, i) => put(...q, 255, 14 + i * 15, true));
    return c;
  };
  const w = new Float32Array(10);
  const t00 = performance.now();
  const clock = (now) => (now - t00) / 1000;
  let sky = 0;
  let lamps = 0;
  canvas.addEventListener('webglcontextlost', plain);

  // The lights go on as they arrive: the sky, the street, then shop by shop.
  const load = async () => {
    const [a, d] = await Promise.all([bitmap(`light-0${size}.avif`), bitmap('depth.png')]);
    gl.setDepth(d);
    gl.setLight(0, a);
    if (!reduce) gl.setSway(swaying());
    sky = 1;
    wake();
    const light = async (i) => { const im = await bitmap(`light-${i}${size}.avif`); gl?.setLight(i, im); };
    await light(9);
    lamps = 1;
    const order = reduce ? shops : [3, 4, 2, 1, 6, 5, 7, 0].map((k) => shops[k]);
    const t0 = performance.now();
    await Promise.all(order.map(async (sh, k) => { await light(sh.i); sh.at = Math.max(performance.now(), t0 + k * 130); wake(); }));
    if (reduce) return;
    // What passes by; one that doesn't come only stays away itself.
    const extra = (file, use) => bitmap(file).then((im) => { if (gl) use(im); }, (err) => console.warn(err));
    const im = new Image();
    im.src = pic('birds.webp');
    im.decode().then(() => { birds = im; }, () => {});
    await extra('windows.webp', (b) => gl.setWindows(b));
    await extra('people.webp', (b) => { sheet = gl.image(b); });
    await extra('train.webp', (b) => { carriage = gl.image(b); });
    await extra('taxi.webp', (b) => { cab = gl.image(b); });
    await extra('bike.webp', (b) => { bikes = gl.image(b); });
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
  let late = 0;
  let before = 0;
  let slow = false;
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
    if (!reduce) {
      const narrow = street.classList.contains('is-narrow');
      const to = [(narrow ? ((view.x0 + view.x1) / W - 1) * 0.3 : aim[0]) + 0.05 * Math.sin(t * 0.3), aim[1] + 0.025 * Math.sin(t * 0.23 + 1)];
      for (const k of [0, 1]) eye[k] += ((entering ? 0 : to[k]) - eye[k]) * (1 - Math.exp(-dt * 3.2));
      weather(t, dt, now - t00);
    }
    step(dt, now);
    if (!reduce && hole.classList.contains('is-playing') && !ball.held) ball.spin += dt * 3.49; // 33⅓ rpm
    over2d(now, dt || 1);

    // The big picture at some thirty frames a second is plenty, until something passes close by or
    // you move the camera; a machine that can't keep up stays at thirty.
    const quick = !slow && (taxi || rider || Math.abs(aim[0] - eye[0]) > 0.06);
    if (quick && now - before > 24) late += 1; else if (late) late -= 0.25;
    before = now;
    if (late > 40) slow = true;
    if (gl && (now - drawn > (quick ? 12 : 30) || reduce)) {
      const gdt = Math.min(0.08, (now - (glPrev || now)) / 1000);
      drawn = glPrev = now;
      w[0] += (sky - w[0]) * (reduce ? 1 : 1 - Math.exp(-gdt * 3));
      w[9] += (lamps - w[9]) * (reduce ? 1 : 1 - Math.exp(-gdt * 4));
      for (const sh of shops) w[sh.i] = Math.max(0, level(sh, t));
      const m = active || entering;
      if (m && m.mode) { move.rect = m.rect; move.mode = m.mode; }
      move.amp = reduce ? 0 : move.amp + ((m?.mode ? 1 : 0) - move.amp) * 0.16;
      if (sheet && now - t00 > nextPerson && people.length < 7) { spawn(); nextPerson = now - t00 + 1300 + Math.random() * 2600; }
      if (carriage && !train && now - t00 > nextTrain) { const dir = Math.random() < 0.5 ? 1 : -1; train = { dir, x: -64 * dir }; nextTrain = now - t00 + 22000 + Math.random() * 14000; }
      const near = reduce ? [] : traffic(gdt, now - t00);
      gl.render({
        t, w, drops, rain: reduce ? 0 : 1 + shower, shower, smoke: reduce ? 0 : lamps * w[9], gust, cam: [eye[0] * data.foc, eye[1] * data.foc], beams, glows, move,
        sprites: [...trainSprites(gdt), ...walkers(gdt), ...near, ...(taxi ? taxiSprites() : [])],
      });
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

  window.streetLab = { ball, home, wires, people, shops, enter, crows, eye, train: () => { nextTrain = 0; }, taxi: () => { nextTaxi = 0; }, rider: () => { nextRider = 0; }, rain: () => { nextWeather = 0; }, get slow() { return slow; }, get shower() { return shower; }, get gl() { return !!gl; }, get active() { return active?.id || null; } }; // for checks

  // #<tool> on the landing URL starts at that shop.
  const first = shops.find((sh) => `#${sh.id}` === location.hash);
  if (first) { pan.scrollLeft = ((first.x0 + first.x1) / 2) * s - pan.clientWidth / 2; first.el.focus({ preventScroll: true }); show(first); }
}
