// The camera's turn inside a shop: from the room you came in on to the thing you came for, and
// back again when you leave (tools/street/aisle.py and stage.py film it). What the page draws
// itself, the live layer, moves along in the camera's own perspective, so it never has to fade.

import { cameIn, frame, glide, meet, OUT, pace, say, speed, take, takesOver, TB, uncover } from './through.js?v=20261229p';

export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const mix = (a, b, t) => a + (b - a) * t;
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
const REDUCE = matchMedia('(prefers-reduced-motion: reduce)').matches;
const W = 1600; // the film's columns and rows
const H = 700;
const MORE = 1.4; // a window taller than the film: under it lies its mirror image, darker and darker

const axes = (k) => {
  const y = (k.yaw * Math.PI) / 180;
  const p = ((k.pitch || 0) * Math.PI) / 180;
  const [cy, sy, cp, sp] = [Math.cos(y), Math.sin(y), Math.cos(p), Math.sin(p)];
  return { r: [cy, sy, 0], f: [-sy * cp, cy * cp, sp], u: [sy * sp, -cy * sp, cp] }; // x, z, height
};
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/**
 * root: the top of the page. from: the camera you come in with (metres, degrees, f in the film's pixels).
 * places: where the camera can go, the first one first. Each has cam, and mostly a layer: what the page draws there
 * itself, in millimetres times scale(), on a plane d off, geo { w, y0, y1, cy } of it (cy the height the camera looks
 * from, mid where the film's middle is when that isn't the stage's), tall() when it is longer than that. A place
 * without a layer fills the window and looks at the others' (the Fretboard's ride).
 * shop: whose door you came through; from there on it goes at the speed the walk had (js/through.js).
 * settled: a promise, once what it shows has been fetched.
 * Films: turn and back for the first place, turn-<b>, back-<b> for another, <b> and <b>-back between the two.
 */
export function createTurn(root, { shop, from, places, film, bar, start = () => Object.keys(places)[0], straight, still, move = () => {}, landed = () => {}, leaving = () => {}, settled }) {
  const names = Object.keys(places);
  const main = names[0];
  const layered = names.filter((n) => places[n].layer);
  const nameOf = (a, b) => (a === 'room' ? (b === main ? 'turn' : `turn-${b}`) : b === 'room' ? (a === main ? 'back' : `back-${a}`) : b === main ? `${a}-back` : b);
  const small = () => (root.clientWidth * devicePixelRatio < 1300 ? '-s' : '');
  const still_ = () => REDUCE || navigator.connection?.saveData;
  const clips = {};
  // Built ahead, the page can't load a film yet, but it can fetch it.
  const ahead = {};
  const clip = (name) => {
    const url = film(name + small());
    const src = ahead[url] || url;
    if (clips[src]) return clips[src];
    const v = Object.assign(document.createElement('video'), { muted: true, playsInline: true, preload: 'auto', src });
    v.ready = new Promise((ok) => { v.addEventListener('canplaythrough', () => ok(true), { once: true }); v.addEventListener('error', () => ok(false), { once: true }); });
    v.load();
    // What you see is a canvas: the frame and what the page draws over it change in one go.
    v.sheet = Object.assign(document.createElement('canvas'), { className: 'turn__film', width: small() ? 1120 : W, height: small() ? 686 : H * MORE });
    v.ink = v.sheet.getContext('2d', { alpha: false });
    return (clips[src] = v);
  };
  let state = 'room'; // room, moving, there, back, gone
  let here = null; // which place, once there
  const tall = (p) => p.tall?.() ?? (p.geo.y1 - p.geo.y0) * p.scale();

  // An end of a film: its camera, how big it lies in the window, how high, how tall the page's top is there.
  const room = () => ({ q: from, k: meet() / H, y: 0, tall: meet(), up: bar() });
  const end_ = (n) => {
    const p = places[n];
    if (!p.layer) { const h = innerHeight; const k = Math.max(root.clientWidth / W, h / H); return { q: p.cam, k, y: (h - H * k) / 2, tall: h, up: bar() }; }
    const { geo } = p;
    return { q: p.cam, k: (geo.w * p.scale()) / W, y: (geo.y1 - (geo.mid ?? (geo.y0 + geo.y1) / 2) - ((H / W) * geo.w) / 2) * p.scale(), tall: tall(p), up: p.rise() };
  };

  const V = speed(shop);
  /** Everything as the camera sees it at t, on its way from A to B; g: how far the speed through the door still carries it. */
  function pose(t, A, B, reel, g = 0) {
    const width = root.clientWidth;
    const k = mix(A.k, B.k, t);
    const x0 = width / 2 - (W / 2) * k;
    const y0 = mix(A.y, B.y, t);
    reel.sheet.style.transform = `translate(${x0}px, ${y0}px) scale(${k})`;
    root.style.height = `${mix(A.tall, B.tall, t)}px`;
    root.style.setProperty('--up', `${mix(A.up, B.up, t)}px`);
    const q = {};
    for (const n of ['x', 'z', 'h', 'yaw', 'pitch', 'f', 'shift']) q[n] = mix(A.q[n] || 0, B.q[n] || 0, t);
    if (g) ['x', 'z', 'h', 'yaw'].forEach((n, i) => { q[n] += V[i] * g; });
    const a = axes(q);
    for (const n of layered) {
      const { cam, d, geo, layer, scale } = places[n];
      const s = scale();
      const b = axes(cam);
      const mm = 0.001;
      const o = ['x', 'z', 'h'].map((c, i) => cam[c] - q[c] + b.f[i] * d - b.r[i] * (geo.w / 2) * mm + b.u[i] * (geo.y1 - geo.cy) * mm);
      const du = b.r.map((v) => (v * mm) / s);
      const dv = b.u.map((v) => (-v * mm) / s);
      const col = (v) => { const [x, y, z] = [dot(a.r, v), dot(a.u, v), dot(a.f, v)]; return [(W / 2) * z + q.f * x, (H / 2 + q.shift * W) * z - q.f * y, z]; };
      const place = ([x, y, z]) => [x * k + x0 * z - layer.offsetLeft * z, y * k + y0 * z - layer.offsetTop * z, z];
      const [c, r, l] = [du, dv, o].map((v) => place(col(v)));
      const w = geo.w * s;
      const h = (geo.y1 - geo.y0) * s;
      const corners = [l[2], l[2] + c[2] * w, l[2] + r[2] * h, l[2] + c[2] * w + r[2] * h];
      layer.style.visibility = Math.max(...corners) > 0.1 ? 'visible' : 'hidden';
      const g = Math.abs(l[2]) > 1e-3 ? l[2] : 1e-3;
      layer.style.transform = `matrix3d(${[c[0], c[1], 0, c[2], r[0], r[1], 0, r[2], 0, 0, g, 0, l[0], l[1], 0, l[2]].map((v) => (v / Math.abs(g)).toFixed(9)).join()})`;
      const { ground } = places[n];
      if (!ground) continue;
      Object.assign(ground.firstChild.style, { transform: layer.style.transform, visibility: layer.style.visibility });
      ground.style.clipPath = `inset(${Math.max(0, y0 + H * k - 1)}px 0 0)`;
    }
  }
  const free = () => { for (const n of layered) { const { style } = places[n].layer; style.transform = style.visibility = ''; } root.style.height = ''; };

  function paint(reel) {
    const { ink, sheet: { width: w, height } } = reel;
    const h = height / MORE;
    ink.setTransform(1, 0, 0, 1, 0, 0);
    ink.drawImage(reel, 0, 0, w, h);
    ink.setTransform(1, 0, 0, -1, 0, 2 * h);
    ink.drawImage(reel, 0, 0, w, h);
    ink.setTransform(1, 0, 0, 1, 0, 0);
    if (!reel.dusk) { reel.dusk = ink.createLinearGradient(0, h, 0, height); reel.dusk.addColorStop(0, 'rgb(0 0 0 / 0)'); reel.dusk.addColorStop(1, 'rgb(0 0 0 / 0.75)'); }
    ink.fillStyle = reel.dusk;
    ink.fillRect(0, h, w, height - h);
  }

  /** Plays one and moves everything with it. Any press, key or scroll goes straight to its end. */
  function play(reel, A, B, { rate = 1, began = () => {}, moved = () => {} } = {}) {
    if (reel.currentTime) reel.currentTime = 0;
    reel.playbackRate = rate;
    return new Promise((ok) => {
      let done = false;
      let shown = false;
      let last = 0;
      const how = ['pointerdown', 'keydown', 'wheel', 'touchmove'];
      const show = () => { const old = [...root.querySelectorAll('.turn__film')].filter((c) => c !== reel.sheet); root.prepend(reel.sheet); began(); for (const c of old) c.remove(); };
      const end = () => { if (done) return; done = true; for (const t of how) removeEventListener(t, end); if (!shown) show(); at(1); ok(); };
      const at = (u) => { const t = pace(u); pose(t, A, B, reel, TB * (A.q === from ? glide(u) : B.q === from ? glide(1 - u) : 0)); moved(t); };
      const step = () => {
        if (done) return;
        paint(reel);
        if (!shown) { shown = true; show(); }
        const u = clamp(last / (reel.duration - 1 / 30), 0, 1);
        at(u);
        if (reel.ended) end();
      };
      const film_ = reel.requestVideoFrameCallback ? () => reel.requestVideoFrameCallback((_, m) => { last = m.mediaTime; step(); if (!done) film_(); }) : null;
      const tick = () => { if (done) return; if (!film_) last = reel.currentTime; if ((!film_ && reel.readyState > 1) || reel.ended) step(); requestAnimationFrame(tick); };
      if (!root.classList.contains('is-landed')) at(0); // a phone's own scrolling still counts until the film is there
      film_?.();
      tick();
      setTimeout(() => { if (!done) for (const t of how) addEventListener(t, end, { passive: true }); }, 120);
      reel.play().catch(end);
      setTimeout(end, 4000);
    });
  }
  const set = (landed_) => {
    const p = places[here];
    root.classList.toggle('is-landed', landed_ && !!p?.layer);
    root.classList.toggle('is-looking', landed_ && !p?.layer);
  };

  function there(name, turned) {
    if (state === 'there' && here === name) return;
    state = 'there';
    here = name;
    root.dataset.place = name;
    const p = places[name];
    if (p.layer) { free(); for (const n of layered) places[n].layer.classList.toggle('is-off', n !== name); }
    set(true);
    root.classList.remove('is-filming', 'is-room', 'is-still');
    document.body.classList.add('is-at-stage');
    landed(turned, name);
    if (!p.layer) return;
    root.style.setProperty('--up', `${p.rise()}px`);
    const old = [...root.querySelectorAll('.turn__film')];
    // The still has to be there before the film goes.
    Promise.race([still(name).catch(() => {}), sleep(3000)]).then(() => requestAnimationFrame(() => { if (here !== name || state !== 'there') return; root.classList.add('is-still'); for (const v of old) v.remove(); }));
    if (!still_()) setTimeout(() => { if (here === name) { clip(nameOf(name, 'room')); getOut(); } }, 1500);
  }

  /** No film in time: the place slides in over what was there. */
  const slide = (layer) => { if (!REDUCE) layer?.animate([{ transform: 'translateX(100vw)' }, { transform: 'none' }], { duration: 480, easing: 'cubic-bezier(0.32, 0.72, 0, 1)' }); };

  async function arrive() {
    if (document.prerendering && !still_() && !straight()) {
      const url = film(nameOf('room', start()) + small());
      fetch(url).then((r) => (r.ok ? r.blob() : null)).then((b) => { if (b) ahead[url] = URL.createObjectURL(b); }).catch(() => {});
    }
    if (document.prerendering) await new Promise((ok) => document.addEventListener('prerenderingchange', ok, { once: true }));
    const to = start();
    if (frame) { await within(to); return; }
    if (takesOver(shop.split('-')[0]) && settled) await Promise.race([settled, sleep(1900)]);
    if (!cameIn(shop.split('-')[0]) || still_() || straight() || scrollY > 40) { there(to, false); await Promise.race([still(to).catch(() => {}), sleep(1500)]); uncover(); return; } // you didn't walk in, or in the frame: there it is
    const reel = clip(nameOf('room', to));
    if (!(await Promise.race([reel.ready, sleep(1300)])) || state !== 'room' || scrollY > 40) { if (state === 'room') { there(to, false); uncover(); if (scrollY <= 40) slide(places[to].layer); } return; }
    state = 'moving';
    dispatchEvent(new Event('resize')); // built ahead, the page didn't know its window yet
    await play(reel, room(), end_(to), { began: () => { root.classList.add('is-filming'); document.body.classList.add('is-at-stage'); uncover(); }, moved: (t) => move(t, to) });
    there(to, true);
  }

  /** In the street's page: stands at its first frame until the walk is through the door. */
  async function within(to) {
    const reel = clip(nameOf('room', to));
    if (!(await reel.ready)) return; // then the street goes to the page itself
    state = 'moving';
    root.classList.add('is-filming');
    document.body.classList.add('is-at-stage');
    paint(reel);
    root.prepend(reel.sheet);
    await Promise.race([still(to).catch(() => {}), sleep(2000)]);
    pose(1, room(), end_(to), reel); // drawn once where it ends, or its first sight halfway costs a frame or ten
    move(1, to);
    for (let i = 0; i < 3; i++) await new Promise((ok) => requestAnimationFrame(ok));
    pose(0, room(), end_(to), reel, TB * glide(0));
    move(0, to);
    const go_ = new Promise((ok) => frame.addEventListener('go', (e) => ok(e.detail), { once: true }));
    say('ready');
    const rate = (await go_) || 1;
    await play(reel, room(), end_(to), { rate, moved: (t) => move(t, to) });
    there(to, true);
    say('there');
  }

  const top = () => new Promise((ok) => {
    const y = scrollY;
    if (y < 2) { ok(); return; }
    const t0 = performance.now();
    const f = (now) => { const u = clamp((now - t0) / 380, 0, 1); scrollTo({ top: y * (1 - pace(u)), behavior: 'instant' }); if (u < 1) requestAnimationFrame(f); else ok(); };
    requestAnimationFrame(f);
  });
  const under = () => [...document.querySelectorAll('main > *, main ~ :not(script, .inside)')].filter((n) => !n.contains(root) && !root.contains(n));

  /** Turns back to the room, with what's under the stage sliding off; out: the way on from there (js/way.js). */
  async function leave(out) {
    if (state !== 'there') return;
    state = 'back';
    const back = clip(nameOf(here, 'room'));
    await Promise.all([top(), leaving(), Promise.race([back.ready, sleep(900)])]);
    for (const n of under()) n.animate([{ transform: 'none' }, { transform: 'translateY(100vh)' }], { duration: 420, easing: 'cubic-bezier(0.55, 0, 0.8, 0.4)', fill: 'forwards' });
    if (back.readyState < 3) { state = 'there'; return; } // the page slides off as it is
    const was = here;
    out?.lay();
    await play(back, end_(was), room(), {
      rate: OUT,
      began: () => { set(false); root.classList.add('is-filming'); root.classList.remove('is-still'); },
      moved: (t) => { move(1 - t, was); if (back.duration - back.currentTime < 0.09) out?.cue(); },
    });
    state = 'gone';
    root.classList.add('is-room');
    document.body.classList.add('is-in-room');
  }

  /** Has the film to another place ready. */
  const prepare = (n) => { if (n === 'room') { if (!still_() && here) clip(nameOf(here, n)); return; } if (!still_() && here && n !== here) { clip(nameOf(here, n)); if (!places[n].layer) clip(nameOf(n, here)); } };
  /** To another place. Resolves true once it's there; false when it stays (a place without a layer needs its film). */
  let line = Promise.resolve();
  const go = (n) => (line = line.then(() => walk(n))); // never two at once
  async function walk(n) {
    if (state === 'room' && places[n].layer) return true; // start() says where it goes
    if (state === 'moving') { await new Promise((ok) => { const w = () => (state === 'moving' ? setTimeout(w, 50) : ok()); w(); }); }
    if (state !== 'there' || here === n) return here === n;
    const { layer } = places[n];
    const was = here;
    let reel = null;
    if (!still_()) { reel = clip(nameOf(was, n)); if (!(await Promise.race([reel.ready, sleep(1200)]))) reel = null; }
    if (state !== 'there') return false;
    if (!reel) {
      if (!layer) return false;
      if (scrollY > 2) scrollTo({ top: 0, behavior: 'instant' });
      there(n, false);
      slide(layer);
      return true;
    }
    state = 'moving';
    await top();
    await play(reel, end_(was), end_(n), { rate: layer ? 1.15 : 1, began: () => { set(false); root.classList.add('is-filming'); root.classList.remove('is-still'); } });
    there(n, true);
    return true;
  }
  addEventListener('resize', () => { if (state === 'there' && !places[here].layer) { const reel = clip(nameOf(main, here)); pose(1, end_(main), end_(here), reel); } });

  // The street you came from, if that's the page before this one, and the way out to it.
  const before = () => { const nav = window.navigation; return nav?.entries?.()[nav.currentEntry.index - 1]?.url?.split('#')[0]; };
  let outside = null;
  const getOut = () => { if (!outside && !frame && !still_()) import('./way.js?v=20261229p').then((m) => { outside ??= m.createOut(shop.split('-')[0]); }).catch(() => {}); };
  addEventListener('pointerover', (e) => { if (e.target.closest?.('.site-bar__home')) getOut(); }, { passive: true });
  // Out to the street or to the shop next door: first back to where you came in.
  addEventListener('click', async (e) => {
    const a = e.target.closest?.('.site-bar a[href]');
    if (!a || state === 'gone' || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    if (state === 'back') { e.preventDefault(); e.stopImmediatePropagation(); return; }
    if (state !== 'there' || REDUCE || !(a.matches('.site-bar__home') || 'door' in a.dataset)) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    document.getElementById('site-menu')?.hidePopover?.();
    if (!places[here].layer) await go(main);
    const home = a.matches('.site-bar__home') && before() === a.href;
    const out = home ? (outside?.ready() ? outside : null) : a.wayOn?.(); // next door: js/shop-life.js
    await leave(out);
    if (out && state === 'gone') await out.play();
    // The street you came from is still there: back to it, or it would have to be built again.
    if (state !== 'gone' && !home) location.href = a.href; // no film back: the page slides, and this never hears itself click
    else if (home) history.back(); else if (!out) a.click();
  }, true);
  addEventListener('pageshow', (e) => {
    if (!e.persisted || (state !== 'gone' && state !== 'back')) return;
    const was = here;
    state = 'room';
    here = null;
    document.body.classList.remove('is-in-room');
    outside?.undo();
    outside = null;
    for (const n of under()) for (const an of n.getAnimations()) an.cancel();
    there(was, false);
  });

  return { arrive, go, prepare, land: () => there(start(), false), leave, get here() { return here; }, get there() { return state === 'there'; }, get state() { return state; } };
}

/** Where it is on screen: its middle, how wide. */
export const spot = (el) => { const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width }; };

/** Something that comes along: off its place, past you, and down on the other. Resolves to what takes it away again. */
export function carry(node, from, to, { tilt = -4, turn = 0, lift = 1.22 } = {}) {
  if (REDUCE) return Promise.resolve(() => {});
  Object.assign(node.style, { position: 'fixed', zIndex: 40, margin: 0, width: `${to.w}px`, left: `${to.x - to.w / 2}px`, top: 0, pointerEvents: 'none', willChange: 'transform' });
  node.setAttribute('aria-hidden', 'true');
  document.body.append(node);
  node.style.top = `${to.y - node.offsetHeight / 2}px`;
  const at = (p, k, a) => `translate(${p.x - to.x}px, ${p.y - to.y}px) scale(${(p.w / to.w) * k}) rotate(${a}deg)`;
  const mid = { x: innerWidth / 2, y: innerHeight * 0.52, w: (from.w + to.w) / 2 };
  return node.animate([
    { transform: at(from, 1, 0), easing: 'cubic-bezier(0.4, 0, 0.6, 1)' },
    { transform: at(mid, lift, tilt), offset: 0.5, easing: 'cubic-bezier(0.3, 0, 0.3, 1)' },
    { transform: at(to, 1, turn) },
  ], { duration: 1500, fill: 'both' }).finished.then(() => () => node.remove());
}

/**
 * A shop's stage, made by tools/street/stage.py: its size, its picture and its camera.
 * root: <main class="stage"> with a .stage__layer in it for each place that has one, in the same order.
 * shop: its folder in images/stage, or what gives it when that changes on the way (Synth Lab has six; then dress()).
 * places: { name: { cam, d, geo, fit, under, plate, tall } }. fit(width, height under the bar): how many pixels a millimetre
 * gets; under: how many of them may go under the bar; plate: its picture's name; tall(s): when the page makes it longer.
 */
export function createStage(root, { shop, v = 1, from, places, straight = () => false, ...on }) {
  const base = () => new URL(`../images/stage/${typeof shop === 'function' ? shop() : shop}/`, import.meta.url);
  const layers = [...root.querySelectorAll(':scope > .stage__layer')];
  const all = Object.values(places);
  const main = all[0];
  let turn = null;
  let width = 0;
  const bar = () => document.querySelector('.site-bar')?.offsetHeight || 0;
  const now = () => places[turn?.here]?.layer ? places[turn.here] : main;
  const picture = (p) => new URL(`${p.plate || 'plate'}.webp?v=${v}`, base()).href;
  for (const [name, p] of Object.entries(places)) {
    if (!p.fit) continue;
    p.layer = layers.shift();
    p.scale = () => p.s;
    p.rise = () => Math.min(bar(), (p.under || 0) * p.s);
    // A window taller than the film sees the same wall go on under it, as its still has it.
    p.ground = Object.assign(document.createElement('div'), { className: 'stage__ground' });
    p.ground.append(document.createElement('div'));
    p.ground.firstChild.dataset.place = name;
    p.layer.before(p.ground);
    if (p.tall) { const t = p.tall; p.tall = () => Math.min(t(p.s), (p.geo.y1 - p.geo.y0) * p.s); }
  }
  const dress = () => { for (const p of all) for (const n of p.layer ? [p.layer, p.ground] : []) n.style.setProperty('--plate', `url("${picture(p)}")`); };
  dress();
  function size(e) {
    if (e && width === root.clientWidth && matchMedia('(pointer: coarse)').matches) return; // a phone's address bar coming and going
    width = root.clientWidth;
    for (const p of all) {
      if (!p.layer) continue;
      p.s = Math.max(width / p.geo.w, p.fit(width, innerHeight - bar()));
      for (const [k, x] of [['s', p.s], ['w', p.geo.w], ['h', p.geo.y1 - p.geo.y0]]) for (const n of [p.layer, p.ground]) n.style.setProperty(`--${k}`, x);
    }
    lay();
    on.resized?.(now().s);
  }
  /** Again how tall it is: what's on it has changed. */
  function lay() {
    const p = now();
    root.style.setProperty('--s', p.s);
    root.style.setProperty('--hgt', `${Math.ceil(p.tall?.() ?? (p.geo.y1 - p.geo.y0) * p.s)}px`);
    root.style.setProperty('--up', `${turn?.there ? p.rise() : bar()}px`);
  }
  turn = createTurn(root, {
    ...on, shop: typeof shop === 'function' ? shop() : shop, from, places, bar, straight,
    film: (name) => new URL(`${name}.mp4?v=${/^(turn|back)/.test(name) ? take(typeof shop === 'function' ? shop() : shop, v) : v}`, base()).href,
    landed: (turned, name) => { size(); lay(); on.landed?.(turned, name); },
    still: (name) => Object.assign(new Image(), { src: picture(places[name]) }).decode(),
  });
  addEventListener('resize', size);
  size();
  turn.arrive();
  return Object.defineProperties(turn, {
    s: { get: () => now().s }, lay: { value: lay }, dress: { value: dress }, resize: { value: () => size() },
    // Where something in a place will be once you're there, at the top of the page (see spot()).
    at: { value: (n, el) => { const p = { x: el.offsetWidth / 2, y: el.offsetHeight / 2 + bar() - places[n].rise(), w: el.offsetWidth }; for (let e = el; e && e !== root; e = e.offsetParent) { p.x += e.offsetLeft; p.y += e.offsetTop; } return p; } },
  });
}
