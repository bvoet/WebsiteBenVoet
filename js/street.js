// Landing page: a side street in Tokyo at blue hour, after rain, around 1984 (index.html,
// css/home.css). tools/street/ built it in 3D and traced its light; js/street-gl.js adds that
// light up again here, with a dial for every shop. Each shop is a tool: point at one and its
// lights come up on its walls and on the wet road, and something of it moves; go in and you
// walk through its door. This module also hangs the six wires across the street (they're
// strings) with the record Ben is listening to on them (#np-img, js/now-playing.js), plays
// the film of everybody in it (images/street/cast.mp4), runs the train, brings a shower over, keeps crows on the
// wires and moves the camera with your pointer. With reduced motion only the lights change.

import { AudioEngine } from './engine/audio-engine.js';
import { createGuitar } from './guitar-pluck.js?v=20261224a';
import { comingIn, landed, OUT, take, uncover } from './through.js?v=20261229l';
import { cameOut, keepStreet, outFilm, wayOf } from './way.js?v=20261229l';
import { createStreetGL, STILL } from './street-gl.js?v=20261228i';
import { createCat, LEDGE } from './street-cat.js?v=20261227a';
import { createWalkers, walkCamera } from './street-walkers.js?v=20261229l';

const $ = (s, el = document) => el.querySelector(s);
const street = $('#street');
const W = 1600;
const H = 900;

const yearEl = $('#year');
if (yearEl) yearEl.textContent = String(new Date().getFullYear());

if (street) start();

async function start() {
  const data = await fetch('images/street/street.json?v=20261229j').then((r) => r.json());
  const pan = $('.street__pan', street);
  const world = $('.street__world', street);
  const card = $('#card');
  const walk = document.createElement('div');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  // Drawn fine for a wide screen, smaller for the rest (index.html preloads the first by the same rule).
  const size = matchMedia('(min-width: 1100px)').matches ? '' : '-s';
  const pic = (name) => `images/street/${name}${name.includes('?') ? '' : '?v=20261226r'}`; // one with a version of its own keeps it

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
    return { id, i: i + 1, el, x0, x1, y0, y1, rect, mode: MODE[id] || 0, up: 0, on: reduce ? 1 : 0, at: Infinity, roll: 0, late: 0 };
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
  // The tool's own page waits under the walk (js/through.js, frame): one at a time, once you point at a shop a moment.
  let room = null;
  let soon = 0;
  const inside = (sh, wait) => {
    clearTimeout(soon);
    if (room?.sh === sh || sh === fuji || reduce || navigator.connection?.saveData) return;
    soon = setTimeout(() => {
      room?.el.remove();
      const el = Object.assign(document.createElement('iframe'), { className: 'inside', src: sh.el.href, tabIndex: -1 });
      el.setAttribute('aria-hidden', 'true');
      const mine = room = { sh, el, ready: false };
      el.addEventListener('ready', () => { mine.ready = true; }, { once: true });
      document.body.append(el);
      void el.offsetWidth; // has its size before its page asks for it
    }, wait);
  };
  // The shops' pages, styles and modules (300 KB in all) are in the browser's cache before you point at one: a
  // first visit would otherwise wait for each module to name the next.
  const warm = async () => {
    const had = new Set();
    const get = async (url) => {
      if (had.has(url) || new URL(url).origin !== location.origin) return;
      had.add(url);
      const text = await fetch(url, { priority: 'low' }).then((r) => (r.ok ? r.text() : '')).catch(() => '');
      const page = !/\.(js|css)\b/.test(url);
      if (/\.css\b/.test(url)) return;
      const found = text.matchAll(page ? /(?:href|src)="([^"]+\.(?:css|js)\b[^"]*)"/g : /^\s*(?:import|export)?[^'"\n]*?(?:from |import )'(\.[^']+\.js\b[^']*)'/gm);
      await Promise.all([...found].map((m) => get(new URL(m[1], url).href)));
    };
    for (const sh of shops) if (sh !== fuji) await get(sh.el.href);
  };
  if (!reduce && !navigator.connection?.saveData) setTimeout(() => (window.requestIdleCallback || setTimeout)(warm), 1200);
  const ahead = (sh) => {
    inside(sh, sh === entering ? 0 : 140);
    if (sh.walk) return;
    sh.walk = Object.assign(document.createElement('video'), { muted: true, playsInline: true, preload: 'auto', width: W, height: H, src: pic(`walk-${morn > 0.5 ? 'dawn-' : ''}${sh.id}${size}.mp4?v=${sh === fuji ? '20261228r' : take(sh.id, '20261226r', morn > 0.5)}`) });
    sh.walk.load();
    if (sh === fuji) return;
    new Image().src = `images/street/in-${sh.id}.webp?v=20261226s`; // as site.css asks for it, so the page has it already
  };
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
  // Up to the roofs: point at the mountain and it says so, click and the camera climbs past the
  // signs to where somebody is playing (walk-roof.mp4, then roof.mp4 round and round).
  const fuji = { id: 'roof', i: -1, el: $('#roof'), x0: 690, x1: 990, y0: 330, y1: 400, mode: 0, up: 0, on: 1, at: Infinity, roll: 0, late: 0 };
  if (reduce) fuji.el.hidden = true;
  fuji.el.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') show(fuji); });
  fuji.el.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') leave = setTimeout(show, 90, null); });
  let back0 = false; // back from up there: no card about going
  fuji.el.addEventListener('focus', () => { if (!back0 && fuji.el.matches(':focus-visible')) show(fuji); });
  fuji.el.addEventListener('blur', () => { leave = setTimeout(show, 90, null); });
  fuji.el.addEventListener('pointerdown', (e) => { touchPick = e.pointerType !== 'mouse'; });
  fuji.el.addEventListener('click', () => { if (touchPick && active !== fuji) { touchPick = false; show(fuji); } else climb(); });
  document.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'mouse' && active && !e.target.closest('.shop, .fuji')) show(null);
  });

  // ── Going in: you walk to the door, and its room opens up around you ──
  let entering = null;
  // Going in is one shot by the street's own camera (images/street/walk-<shop>.mp4): it leaves
  // from the picture as it stands here, the door slides open, and it stops on the very view the
  // tool's page has at its top. That page then only has to come up over it (css/site.css, walk-in).
  const skin = (id) => `t-${id === 'fretboard' ? 'fret' : id}`;
  // Where the film lies over the window (js/way.js), from the street as you see it.
  const seenAt = (id) => { const r = world.getBoundingClientRect(); return { id, aim: data.aim[id], left: r.left, top: r.top, width: r.width, night: nightAt() }; };
  const way = (id, box, reel) => wayOf(seenAt(id), box, reel);
  const leftAt = (id) => {
    const cast = Object.keys(reels).find((n) => reels[n] === reel);
    keepStreet({ ...seenAt(id), cast: cast && new URL(pic(`${FILMS[cast]}${size}.mp4`), location.href).href, time: reel.currentTime, film: data.film, dawn: morn > 0.5 });
  };
  // Whoever is out in the street goes on walking meanwhile (js/street-walkers.js).
  const company = (id) => {
    if (!gl || !reel.src || reel.paused) return null;
    try { return createWalkers(id, reel, data.film, morn > 0.5); } catch (err) { console.warn(err); return null; }
  };
  const enter = async (sh) => {
    if (entering) return;
    out?.();
    power(true);
    entering = sh;
    ahead(sh);
    street.classList.add('is-entering');
    card.classList.remove('is-on');
    wake();
    const film = sh.walk;
    const people = company(sh.id);
    let gone = false;
    let turning = false; // the page in the frame goes on from here
    const go = () => { if (entering === sh && !gone) { gone = true; comingIn(sh.id); location.href = sh.el.href; } };
    // Through the door: the page waiting there turns on at once, and becomes the real one when it stands still.
    const on_ = () => {
      if (entering !== sh || gone) return;
      gone = turning = true;
      const { el } = room;
      const there = () => {
        if (entering !== sh) return;
        leftAt(sh.id);
        landed(sh.id);
        location.href = sh.el.href;
      };
      el.addEventListener('there', there, { once: true });
      setTimeout(there, 5000);
      el.dispatchEvent(new Event('go'));
    };
    walk.className = `walk ${skin(sh.id)}`;
    const reel = Object.assign(document.createElement('div'), { className: 'walk__reel' });
    reel.append(film, ...(people ? [people.canvas] : []));
    walk.replaceChildren(reel);
    document.body.append(walk);
    walk.style.opacity = 0.001; // at 0 the browser doesn't draw the film
    film.currentTime = 0;
    // play first, wait after: an iPhone loads nothing of a film until it's told to play
    const on = await Promise.race([film.play().then(() => true, () => false), new Promise((ok) => setTimeout(ok, 1200, false))]);
    if (sh.roll > 0) { // its shutter has to be up first
      film.pause();
      while (entering === sh && sh.roll > 0 && !document.hidden) await new Promise((ok) => setTimeout(ok, 30));
      film.currentTime = 0;
      if (on) film.play().catch(() => go());
    }
    if (entering !== sh) return;
    if (!on) { go(); return; } // a slow line: straight in
    await shown(film);
    if (entering !== sh) return;
    walk.style.opacity = ''; // it begins on the street as you see it
    const at = way(sh.id, walk, reel);
    const place = () => { // on the film's own clock, so a stutter never pulls the two apart
      if (entering !== sh) { people?.end(); return; }
      const u = Math.min(1, film.currentTime / (film.duration - 1 / 30));
      at(u);
      people?.draw(u);
      if (film.currentTime > film.duration - 0.07 && room?.sh === sh && room.ready) on_(); // its film needs a moment to start
      if (u === 1 && turning) { room.el.classList.add('is-on'); walk.remove(); up = true; return; }
      requestAnimationFrame(place);
    };
    place();
    // Not ready at the door: it still gets there sooner than a page that starts from nothing.
    const late = () => { if (room?.sh !== sh) go(); else setTimeout(go, 2500); };
    film.addEventListener('ended', late, { once: true });
    setTimeout(late, 2300); // whatever the player does
  };
  // Coming out again: the same shot turned round (out-<shop>.mp4). js/site.js has put the room over
  // the street before its first frame, as the page you leave had it. A click or a key skips it.
  const shown = (film) => new Promise((ok) => { if (film.requestVideoFrameCallback) film.requestVideoFrameCallback(() => ok()); setTimeout(ok, 120); }); // it shows something by now
  let out = null;
  const leaveShop = async (box) => {
    const sh = shops.find((q) => q.id === box.dataset.tool);
    if (!sh || reduce) { box.remove(); return; }
    out?.();
    if (street.classList.contains('is-narrow')) { panned = true; pan.scrollLeft = ((sh.x0 + sh.x1) / 2) * s - pan.clientWidth / 2; see(); }
    let done = false;
    const film = outFilm(box.dataset.film);
    const reel = Object.assign(document.createElement('div'), { className: 'walk__reel' });
    reel.style.opacity = 0.001;
    let people = null; // the street's film may still be on its way
    reel.append(film);
    box.append(reel);
    const finish = (slide) => {
      if (done) return;
      done = true;
      out = null;
      street.classList.remove('is-entering');
      removeEventListener('keydown', skip);
      box.style.pointerEvents = 'none';
      wake();
      if (!slide) { box.remove(); return; } // its last frame is the street
      box.animate([{ transform: 'none' }, { transform: 'translateX(-100vw)' }], { duration: 450, easing: 'cubic-bezier(0.32, 0.72, 0, 1)', fill: 'both' }).finished.then(() => box.remove(), () => box.remove());
    };
    const skip = () => finish(true);
    out = skip;
    street.classList.add('is-entering');
    box.addEventListener('pointerdown', skip);
    addEventListener('keydown', skip);
    const at = way(sh.id, box, reel);
    at(1);
    const t0 = performance.now();
    const on = await Promise.race([film.play().then(() => true, () => false), new Promise((ok) => setTimeout(ok, 2200, false))]);
    if (!on) { // it isn't here yet: the shop slides off, once there's a street behind it
      while (!done && gl && !drawn && performance.now() - t0 < 6000) await new Promise((ok) => setTimeout(ok, 50));
      finish(true);
    }
    if (done) return;
    film.playbackRate = OUT;
    reel.style.opacity = '';
    shown(film).then(uncover); // the page you leave stands still until then
    const place = () => {
      if (done) { people?.end(); return; }
      const u = 1 - Math.min(1, film.currentTime / (film.duration - 1 / 30));
      at(u);
      if (!people && (people = company(sh.id))) reel.append(people.canvas);
      people?.draw(u);
      if (u <= 0.001 && (!gl || shops.every((q) => q.on >= 1) || performance.now() - t0 > 5000)) finish();
      requestAnimationFrame(place);
    };
    place();
  };
  let up = false; // on the roof, where nobody sees the street
  let bed = 9; // how late it is behind the windows upstairs: the film has them all lit, so after it they go out one by one
  const climb = async () => {
    if (entering || out) return;
    ahead(fuji);
    power(true);
    entering = fuji;
    street.classList.add('is-entering');
    card.classList.remove('is-on');
    const tag = size;
    const film = (name, loop) => Object.assign(document.createElement('video'), { muted: true, playsInline: true, preload: 'auto', loop, width: W, height: H, src: pic(`${name}${tag}.mp4?v=20261228r`) });
    const box = Object.assign(document.createElement('div'), { className: 'walk is-roof' });
    const frame = Object.assign(document.createElement('div'), { className: 'walk__reel' });
    const rise = fuji.walk;
    const top = film('roof', true);
    const fall = film('out-roof', false);
    const back = Object.assign(document.createElement('button'), { className: 'down', type: 'button', textContent: 'Back down' });
    const people = company('roof');
    // The wires, the record, the clock and the cat aren't in the film: they go along on top of it.
    const cam = walkCamera('roof');
    const home0 = live.parentNode;
    const next0 = live.nextSibling;
    const over = (f) => { frame.append(f, ...(people ? [people.canvas] : []), live); };
    over(rise);
    box.append(frame, back);
    document.body.append(box);
    box.style.opacity = 0.001;
    box.style.setProperty('--night', nightAt());
    const w0 = world.getBoundingClientRect();
    const at = (u) => { // a narrow window looks at whoever plays
      const e = u * u * (3 - 2 * u);
      const to = innerWidth < w0.width * 0.8 ? clamp(innerWidth / 2 - 640 * s, innerWidth - W * s, 0) : w0.left;
      frame.style.transform = `translate(${w0.left + (to - w0.left) * e}px, ${w0.top}px) scale(${s})`;
      box.style.setProperty('--up', Math.max(0, Math.min(1, u * 1.7 - 0.2)));
      lens = cam(u);
      over2d(performance.now(), 1 / 60);
    };
    for (const c of crows) if (c.on) takeOff(c, performance.now()); // off they go; they come back when you do
    at(0);
    const end = () => {
      up = false;
      entering = null;
      people?.end();
      clearInterval(tune);
      lens = null;
      home0.insertBefore(live, next0);
      // As the film leaves it: no train, no snow, the shutters up, every window lit. It goes on from there.
      train = null;
      nextTrain = performance.now() - t00 + 14000;
      lie = 0;
      bed = 0;
      for (const sh of shops) { sh.roll = 0; sh.late = performance.now() + 1500; }
      for (const c of crows) c.wait = performance.now() + 1500 + c.i * 1300;
      street.classList.remove('is-entering');
      fuji.walk = null;
      fresh = true;
      wake();
      // the street has to be drawn as it is now before the film over it goes
      requestAnimationFrame(() => requestAnimationFrame(() => box.remove()));
      back0 = true;
      fuji.el.focus({ preventScroll: true });
      back0 = false;
    };
    let tune = 0;
    rise.currentTime = 0;
    const on = await Promise.race([rise.play().then(() => true, () => false), new Promise((ok) => setTimeout(ok, 1500, false))]);
    if (!on) { end(); return; } // a slow line: you stay where you are
    await shown(rise);
    box.style.opacity = '';
    let going = 'up';
    const step = () => {
      if (!box.isConnected || going === 'top') return;
      const f = going === 'up' ? rise : fall;
      const u = Math.min(1, f.currentTime / (f.duration - 1 / 30)) || 0;
      at(going === 'up' ? u : 1 - u);
      people?.draw(going === 'up' ? u : 1 - u);
      requestAnimationFrame(step);
    };
    step();
    rise.addEventListener('ended', () => {
      if (going !== 'up') return;
      going = 'top';
      up = true;
      top.play().then(() => { frame.append(top); lens = cam(1); }, () => {});
      back.classList.add('is-on');
      back.focus({ preventScroll: true });
      const line = [5, 2, 1, 0, 3, 1, 4, 2, 0, 1, 3, 2]; // what he plays, if the sound is on
      let n = 0;
      tune = setInterval(() => { if (!document.hidden) play(line[n++ % line.length], 0.3); }, 340);
    }, { once: true });
    const down = async () => {
      if (going === 'down') return;
      going = 'down';
      up = false;
      wake();
      clearInterval(tune);
      back.classList.remove('is-on');
      removeEventListener('keydown', key);
      if (!(await fall.play().then(() => true, () => false))) { end(); return; }
      over(fall);
      step();
      fall.addEventListener('ended', () => end(), { once: true });
      setTimeout(() => { if (box.isConnected && entering === fuji) end(); }, 4500);
    };
    const key = (e) => { if (e.key === 'Escape') { if (going === 'top') down(); else if (going === 'up') { going = 'down'; removeEventListener('keydown', key); end(); } } };
    addEventListener('keydown', key);
    box.addEventListener('click', () => { if (going === 'top') down(); });
  };
  document.addEventListener('walkout', (e) => leaveShop(e.detail));
  addEventListener('pageshow', (e) => { // Back brings you out on the street again
    if (!e.persisted) return;
    entering = null;
    up = false;
    room?.el.remove();
    room = null;
    street.classList.remove('is-entering');
    walk.getAnimations().forEach((a) => a.cancel());
    walk.remove();
    show(null);
    wake();
    // The way out was on the page you left: everybody goes on from where they were at its last frame.
    const at = cameOut();
    if (at === null) return;
    const go = () => { fresh = true; drawn = 0; wake(); requestAnimationFrame(() => requestAnimationFrame(uncover)); };
    if (at < 0 || !reel.src) { go(); return; }
    reel.addEventListener('seeked', go, { once: true });
    reel.currentTime = at;
    reel.play().catch(() => {});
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
    .map(([x0, x1, y, sag, w], i) => ({ i, x0, x1, y, sag, w, amp: 0, t0: 0, dent: 0, dentX: 0, sat: [] }));
  const wireY = (wr, x, now) => {
    const t = clamp((x - wr.x0) / (wr.x1 - wr.x0));
    let y = wr.y + wr.sag * 4 * t * (1 - t);
    if (!reduce) y += Math.sin(Math.PI * t) * gust * (3.2 * Math.sin(now * 0.00115 + wr.i * 0.6) + 1.3 * Math.sin(now * 0.0027 + wr.i));
    if (wr.amp) {
      const age = (now - wr.t0) / 1000;
      if (age > 3) wr.amp = 0;
      else y += wr.amp * Math.exp(-age * 1.7) * (Math.sin(Math.PI * t) * Math.cos(age * (34 + wr.i * 3)) + 0.35 * Math.sin(2 * Math.PI * t) * Math.cos(age * (68 + wr.i * 6)));
    }
    for (const b of wr.sat) { // the weight of a crow, and how the wire bounces when it comes and goes
      const a = Math.max(0, now - (b.off || b.t)) / 1000;
      const w = 5.5 * (b.off ? Math.exp(-2.6 * a) * Math.cos(11 * a) : 1 - Math.exp(-3 * a) * Math.cos(12.6 * a));
      y += w * Math.max(0, 1 - Math.abs(x - b.x) / (x < b.x ? b.x - wr.x0 : wr.x1 - b.x));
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
  const vinyl = Object.assign(new Image(), { src: pic('../things/record.webp') });
  const label = Object.assign(new Image(), { src: pic('../things/record-label.webp') });
  const live = $('.street__live', street);
  const g = live.getContext('2d');

  const toArt = (e) => {
    const r = world.getBoundingClientRect();
    return { x: (e.clientX - r.left) / s, y: (e.clientY - r.top) / s };
  };
  const over = (p) => Math.hypot(p.x - ball.x, p.y - ball.y) <= R + 12;
  let grabbed = false;
  const { cat, ...puss } = createCat();
  world.addEventListener('pointerdown', (e) => {
    if (e.button || reduce || entering) return;
    const p = toArt(e);
    if (!over(p) && puss.hit(p)) { puss.shoo(p.x, performance.now()); grabbed = true; setTimeout(() => { grabbed = false; }, 700); return; }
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
    if (e.pointerType === 'mouse' && last) { p.t = e.timeStamp; strike1(p); strum(last, p); if (Math.hypot(p.x - last.x, p.y - last.y) > 3) splash(p, 0.55); }
    last = p;
    const on = !reduce && e.pointerType === 'mouse' && puss.hit(p);
    puss.near(on);
    world.style.cursor = reduce ? '' : over(p) ? 'grab' : on ? 'pointer' : '';
  });
  world.addEventListener('pointerleave', () => { last = null; puss.near(false); });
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

  // How hard you hit a wire: how fast you came at it over the last few moments, whatever the mouse reports.
  const HARD = 4; // picture pixels a millisecond
  const swing = [];
  let blow = 0;
  const strike1 = (p) => {
    swing.push(p);
    while (swing.length > 2 && p.t - swing[0].t > 45) swing.shift();
    blow = Math.abs(p.y - swing[0].y) / Math.max(12, p.t - swing[0].t);
  };
  const strum = (a, b) => {
    const now = performance.now();
    for (const wr of wires) {
      if (Math.max(a.x, b.x) < wr.x0 || Math.min(a.x, b.x) > wr.x1) continue;
      if ((a.y - wireY(wr, a.x, now)) * (b.y - wireY(wr, b.x, now)) < 0) {
        pluck(wr, clamp(Math.abs(b.y - a.y) * 0.5, 5, 13), blow > HARD ? 1 : 0.45, now);
        if (blow > HARD) power(false, wr, b.x);
      }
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
        if (ball.vy > 1250) power(false, wr, ball.x);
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
        if (ball.vy < -1500) power(false, wr, ball.x);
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

  // ── The train behind the roofs. Everybody on foot is in the film (load) ──
  let carriage = null;
  let nextTrain = 5000;
  let train = null;
  const px = (x, y, z) => { const [dx, dy] = shift(z); return [(W / 2 + (x / z) * data.foc + dx) / W, (data.hor - ((y - data.eye) / z) * data.foc + dy) / H]; };
  // Four carriages, a cab at both ends (tools/street/train.py). On the sheet each has its outside as
  // the sky lights it, the same as its own lamps light it, who sits and stands near the window, and
  // what is behind them; those three hang at their own depths, so you look into it as it passes.
  const CARS = [[0, 0], [1, 0], [2, 0], [0, 1]]; // which one, and is it the other way round
  let pass = [0, 0, 0, 0];
  const trainSprites = (dt) => {
    pass = [0, 0, 0, 0];
    if (!train) return [];
    train.x += train.dir * 13 * dt;
    if (train.x * train.dir > 64) { train = null; return []; }
    const [y, z] = data.rail;
    const sheet = (n, back) => { const [x, r] = [(n % 2) / 2, Math.floor(n / 2) / 7]; return back ? [x + 0.5, r, x, r + 1 / 7] : [x, r, x + 0.5, r + 1 / 7]; };
    const at = (c, q) => [...px(c - 9.8, y + 5.2, q), ...px(c + 9.8, y - 0.55, q)];
    const day = 1 - 0.75 * morn;
    const sky3 = [1, 1, 1].map((v) => v * (w[0] + 2.4 * morn) + 0.03);
    const inside = [day, day, day];
    pass = [px(train.x - 38, y, z)[0] * W, px(train.x + 38, y, z)[0] * W, morn > 0.5 ? 0 : 1, 0];
    return CARS.flatMap(([k, back], i) => {
      const c = train.x + (i - 1.5) * 19.2;
      if (Math.abs(c) > 32) return [];
      const smear = 0.0069;
      const end = k === 0 && (back ? -1 : 1) === train.dir; // the last cab: red lamps
      return [
        { im: carriage, z, box: at(c, z + 2.5), src: sheet(k * 4 + 3, back), tint: inside, smear },
        { im: carriage, z, box: at(c, z + 0.7), src: sheet(k * 4 + 2, back), tint: inside, smear },
        { im: carriage, z, box: at(c, z), src: sheet(k * 4, back), tint: sky3, lamp: end ? [0, 6 / 7] : [0.5, 0], own: day, smear },
      ];
    });
  };

  // ── The hour: blue hour until the evening is over, then the sky goes and the windows upstairs,
  // one by one, until the morning. By your own clock ──
  let forced = null;
  const hour = () => { if (forced !== null) return forced; const d = new Date(); return d.getHours() + d.getMinutes() / 60 + d.getSeconds() / 3600; };
  function nightAt() { const h = hour(); return h > 12 ? clamp((h - 19.5) / 4) : 1 - clamp((h - 5) / 2); }

  // Closing time: one by one the shutters come down, and stay down till the morning. The club is
  // open all night. Point at a shop and its shutter goes up for you.
  const CLOSES = { kana: 22.25, songbook: 22.4, tuner: 22.55, tone: 22.7, lab: 22.85, collection: 23, fretboard: 23.15 };
  const closed = (sh) => { const h = hour(); const at = CLOSES[sh.id]; return !!at && (h >= at || h < 6.4 + (at - 22.25) * 0.5); };
  const roller = (sh, now, dt) => {
    const to = canShut && closed(sh) && active !== sh && entering !== sh && now > sh.late ? 1 : 0;
    if (active === sh || entering === sh) sh.late = now + 900;
    if (sh.roll === to) return false;
    sh.roll = reduce ? to : clamp(sh.roll + (to ? dt / 1.9 : -dt / 0.55));
    return true;
  };
  // Every shutter in the picture: left, right, 4 / how far off it is at both, its top and its foot at both.
  const GATES = [['tuner', [-6.63, 7.7], [-6.63, 10.2], 2.4], ['lab', [-9.8, 13.97], [-6.7, 13.97], 2.42], ['songbook', [-6.48, 13.91], [-3.87, 13.91], 2.3], ['collection', [-3.65, 13.95], [-1.1, 13.95], 2.4], ['kana', [3.87, 13.83], [6.47, 13.83], 2.3], ['tone', [6.7, 13.97], [9.8, 13.97], 2.42], ['fretboard', [6.63, 10.2], [6.63, 7.7], 2.4]];
  const gates = GATES.flatMap(([, a, b, top]) => {
    const at = ([x, z], y) => [W / 2 + (x / z) * data.foc, data.hor - ((y - data.eye) / z) * data.foc];
    return [[at(a, 0)[0], at(b, 0)[0], 4 / a[1], 4 / b[1]], [at(a, top)[1], at(b, top)[1], at(a, 0.1)[1], at(b, 0.1)[1]]];
  });
  const rolls = new Float32Array(7);
  let canShut = false; // the picture of them is here
  // Morning: from seven to ten the sun is on it, and somebody sweeps the pavement.
  const mornAt = () => { const h = hour(); return h < 8.5 ? clamp((h - 6.6) / 0.4) : 1 - clamp((h - 10) / 0.4); };
  let canDawn = false;

  // ── The mains: a wire hit too hard takes the whole street with it, and it comes back shop by shop ──
  let lampsAt = 0;
  let nextCut = 0;
  const sparks = [];
  function power(on, wr = null, x = 0) {
    const now = performance.now();
    if (on) { if (now < lampsAt + 4500) { lampsAt = 0; for (const sh of shops) if (sh.at > now - 700 && sh.at < Infinity) { sh.at = 0; sh.on = 1; } } return; }
    if (reduce || entering || out || !gl || morn > 0.5 || now < nextCut || shops.some((sh) => sh.on < 1)) return;
    nextCut = now + 30000;
    lampsAt = now + 1500;
    w[9] = 0;
    [4, 3, 5, 2, 6, 1, 7, 0].forEach((k, i) => { shops[k].on = 0; shops[k].at = lampsAt + 350 + i * 270; });
    if (wr) for (let i = 0; i < 22; i++) sparks.push({ x, y: wireY(wr, x, now), vx: (Math.random() - 0.5) * 330, vy: -Math.random() * 230, t: now, life: 350 + Math.random() * 650 });
  }

  // ── Weather: a shower comes over now and then, and the wind with it; in winter it may be snow ──
  let snow = 0;
  let cold = false;
  let coming = ''; // for checks
  const winter = [10, 11, 0, 1].includes(new Date().getMonth());
  let shower = 0;
  let wet = false;
  let nextWeather = 10000;
  // A shower comes with a film of its own (cast-rain.mp4): the same people, who put up an umbrella
  // or run for it. Both films begin and end alike, so it can only start where the round closes.
  let lie = 0; // how much snow lies
  let due = 0; // waiting for the round to close since then
  const weather = (t, dt, ms) => {
    if (morn > 0.5 && !wet) nextWeather = ms + 15000; // clear mornings
    if (ms > nextWeather && !due) {
      if (!wet) cold = coming === 'snow' || (coming !== 'rain' && winter && Math.random() < 0.6);
      coming = '';
      const film = !wet && !cold && reels.dry && reels.rain !== false && morn < 0.5;
      if (film) { due = ms; reelOf('rain'); }
      else { wet = !wet; if (wet && cold) state('lying'); }
      nextWeather = ms + (wet ? 22000 : 26000) + Math.random() * 12000;
    }
    if (due && (ms - due > 30000 || reels.rain === false)) { due = 0; wet = true; nextWeather = ms + 22000; } // the film didn't come: a shower without umbrellas
    if (reel === reels.rain) { wet = reel.currentTime > 0.4 && reel.currentTime < 19.5; if (!wet) nextWeather = ms + 26000 + Math.random() * 12000; }
    shower += clamp((wet && !cold ? 1 : 0) - shower, -dt / 4, dt / 4);
    snow += clamp((wet && cold ? 1 : 0) - snow, -dt / 7, dt / 7);
    lie = clamp(lie + (wet && cold && has.lying ? dt / 16 : shower > 0.3 ? -dt / 6 : -dt / 40));
    gust = 0.62 + 0.3 * Math.sin(t * 0.41) * Math.sin(t * 0.17 + 1) + shower * 0.6;
  };

  // ── Crows: they sit on the wires until you pluck one, throw something, or they've had enough.
  // crow.webp (tools/street/crow.py) has every moment of it: a landing whose feet touch at frame 27,
  // a take-off, a beat of the wing, and what they do sitting there. Path and picture share a clock ──
  const CROW = { land: [0, 54], off: [54, 18], fly: [72, 12], look: [84, 5], down: [89, 5], back: [94, 5], caw: [99, 12], turn: [111, 8] };
  const TOUCH = 27;
  const BIG = 119; // a picture of it is 1.4 m wide, at the depth of the wires
  const crows = [0, 1, 2, 3].map((i) => ({ i, on: null, x: 0, y: 0, to: null, wait: 1500 + i * 900, look: 1, f: 0, big: 1 }));
  let crowSheet = null;
  const takeOff = (c, now) => {
    c.to = { off: true, t: now, x: c.x };
    c.go = c.on.wr;
    c.on = null;
    c.scare = 0;
    c.act = null;
  };
  const come = (c, now) => {
    const wr = wires[Math.floor(Math.random() * 3)];
    let x = 0;
    for (let n = 0; n < 40; n++) { x = 480 + Math.random() * 640; if (Math.abs(x - home.x) > 70 && !crows.some((k) => k !== c && (k.on || k.to?.wr) && Math.abs((k.on || k.to).x - x) < 60)) break; x = 0; }
    if (!x) { c.wait = now + 4000; return; }
    c.look = x > W / 2 + 120 ? 1 : x < W / 2 - 120 ? -1 : Math.random() < 0.5 ? 1 : -1;
    c.to = { wr, x, t: now + 2500 }; // t: when it touches the wire
  };
  const crow = (c, now) => {
    const beat = (n) => CROW.fly[0] + (((Math.floor(n * 12) % 12) + 12) % 12);
    if (!c.on && !c.to) { if (now > c.wait && crowSheet) come(c, now); return; }
    if (c.to?.off) {
      const s = (now - c.to.t) / 1000;
      const u = Math.max(0, s - 0.19);
      if (u > 0 && c.go) { const b = c.go.sat.find((q) => q.c === c); if (b) b.off = now; c.go = null; }
      c.x = c.to.x + c.look * (140 * u + 150 * u * u);
      if (!u) c.y = wireY(c.to.wr0 || (c.to.wr0 = c.go), c.to.x, now);
      else c.y = (c.to.y ??= c.y) - (175 * u + 70 * u * u);
      c.big = 1 - 0.1 * clamp(u / 1.4);
      c.f = s < 0.6 ? CROW.off[0] + Math.min(17, Math.floor(s * 30)) : beat(1 / 3 + (s - 0.6) * 3.6);
      if (c.y < -80) { c.to = null; c.wait = now + 5000 + Math.random() * 9000; }
      return;
    }
    if (c.to) {
      const q = (c.to.t - now) / 1000; // seconds still to go
      if (q <= 0) {
        c.on = { wr: c.to.wr, x: c.to.x };
        c.on.wr.sat.push({ c, x: c.to.x, t: c.to.t, off: 0 });
        c.at = c.to.t;
        c.wait = now + 14000 + Math.random() * 22000;
        c.next = now + 1400 + Math.random() * 1500;
        c.to = null;
      } else {
        const far = Math.max(0, q - 0.5);
        c.x = c.to.x - c.look * (q < 0.9 ? 183 * q * q : 148 + 330 * (q - 0.9));
        c.y = wireY(c.to.wr, c.to.x, now) + 190 * q * q * Math.exp(-2.2 * q) - 64 * far * far;
        const k = clamp((q - 0.6) / 1.9);
        c.big = 1 - 0.3 * k * k * (3 - 2 * k);
        c.f = q < 0.9 ? Math.max(0, Math.floor(TOUCH - q * 30)) : beat(-0.095 - (q - 0.9) * 4);
        return;
      }
    }
    c.x = c.on.x;
    c.y = wireY(c.on.wr, c.on.x, now);
    c.big = 1;
    const wr = c.on.wr;
    const scared = (wr.amp > 4.5 && now - wr.t0 < 400) || (!ball.home && Math.hypot(ball.x - c.x, ball.y - c.y) < 90);
    if (scared && !c.scare) c.scare = now + 1 + Math.random() * 160;
    if ((now > c.wait && !c.act) || (c.scare && now > c.scare)) { takeOff(c, now); crow(c, now); return; }
    const since = ((now - c.at) / 1000) * 30;
    c.f = Math.min(53, TOUCH + Math.floor(since)); // it finds its balance, and folds its wings
    if (since < 27) return;
    // Looks round, calls, or turns about.
    if (!c.act && now > c.next) { const r = Math.random(); c.act = { k: r < 0.34 ? 'look' : r < 0.52 ? 'down' : r < 0.7 ? 'back' : r < 0.86 ? 'caw' : 'turn', t: now, hold: 500 + Math.random() * 2200 }; }
    if (!c.act) return;
    const [a, n] = CROW[c.act.k];
    const s = now - c.act.t;
    const k = Math.floor((s / 1000) * 30);
    let done = false;
    if (c.act.k === 'caw') { c.f = a + (Math.floor((s / 1000) * 24) % n); done = s > 1000; } else if (c.act.k === 'turn') { c.f = a + Math.min(n - 1, k); done = k >= n; if (done) { c.look *= -1; c.f = 53; } } else { // the head goes there, stays a while, and comes back
      const back = Math.floor(((s - c.act.hold) / 1000) * 30);
      c.f = a + (back < 0 ? Math.min(n - 1, k) : Math.max(0, n - 1 - back));
      done = back >= n;
    }
    if (done) { if (c.act.k !== 'turn') c.f = 53; c.act = null; c.next = now + 700 + Math.random() * 3400; }
  };
  const busyCrows = (now) => crows.some((c) => c.to || (c.on && now - c.at < 1600)) || wires.some((wr) => wr.sat.some((b) => b.off));
  const birdOn = (f, x, y, size, look, z) => {
    const [a, b] = [(f % 16) / 16, Math.floor(f / 16) / 8];
    return { im: crowSheet, z, box: [(x - size / 2) / W, (y - size * 0.609) / H, (x + size / 2) / W, (y + size * 0.391) / H], src: look > 0 ? [a, b, a + 1 / 16, b + 1 / 8] : [a + 1 / 16, b, a, b + 1 / 8] };
  };
  const birdSprites = (t) => {
    if (!crowSheet) return [];
    for (const wr of wires) if (wr.sat.length) wr.sat = wr.sat.filter((b) => !b.off || performance.now() - b.off < 2000);
    const v = w[0] + 1.6 * morn; // black, with the sky on its back and the signs below it
    const tint = [v * 0.9 + 0.09, v * 0.9 + 0.05, v * 0.9 + 0.045];
    const list = crows.filter((c) => c.on || c.to).map((c) => ({ ...birdOn(c.f, c.x, c.y, BIG * c.big, c.look, 11.6 / c.big), tint }));
    // Going home to roost: a loose string of them, high up, passing in front of the mountain.
    const u = ((t + 38) % 58) / 26;
    if (u <= 1) for (let i = 0; i < 9; i++) {
      const k = ((i * 37) % 11) / 11;
      const x = 470 + (u * 1.35 - 0.05 - i * 0.033 - k * 0.03) * 640;
      if (x < 440 || x > 1160) continue;
      const glide = Math.sin(t * 0.8 + i * 2) > 0.72;
      const f = glide ? 6 : CROW.fly[0] + (Math.floor((t * (3.1 + k * 0.5) + i * 0.37) * 12) % 12);
      list.push({ ...birdOn(f, x, 196 - u * 92 + Math.abs(i - 3) * 6 + k * 20 + 3 * Math.sin(t * 0.9 + i), 24 + k * 9, 1, 60), tint });
    }
    return list;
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
  let face = 0;
  const iris = () => face * face * (3 - 2 * face);
  // While the camera is on its way to the roofs or back, all this is seen from there: each thing at its own depth.
  let lens = null;
  const fromUp = (z) => {
    const { x, z: z0, y, foc, hor } = lens;
    const far = z - z0;
    const m = (foc * z) / (data.foc * far);
    return [m, W / 2 - (W / 2) * m - (foc * x) / far, hor + (foc * (y - data.eye)) / far - m * data.hor];
  };
  const over2d = (now, dt) => {
    const k = live.width / W;
    const from = (z) => { if (lens) { const [m, x, y] = fromUp(z); g.setTransform(k * m, 0, 0, k * m, k * x, k * y); } };
    g.setTransform(k, 0, 0, k, 0, 0);
    g.clearRect(0, 0, W, H);
    if (lens && lens.z > 6) return;
    from(8.55);
    const t = now / 1000;
    const r = data.dial[2];
    const [sx, sy] = shift(8.55);
    const cx = data.dial[0] + sx;
    const cy = data.dial[1] + sy;
    if (!reduce && lamps && gl && !lens) plane(t - t00 / 1000);
    // Over the Tuner hangs a clock that has the time, until you point at the shop: then it's the dial.
    const tuner = shops[0];
    const meter = active === tuner || entering === tuner || (out && !entering);
    if (gl && reduce) face = meter ? 0 : 1;
    else if (gl) face += clamp((meter ? 0 : 1) - face, -dt * 4, dt * 4);
    const aim = active === tuner || reduce ? 0 : Math.sin(t * 0.9) * 0.55 * Math.sin(t * 0.37 + 1) + 0.16;
    needle += (aim - needle) * (1 - Math.exp(-dt * 6));
    if (tuner.on > 0.5) {
      const hand = (a, len, wide, c, tail = 0) => { g.strokeStyle = c; g.lineWidth = wide; g.beginPath(); g.moveTo(cx - Math.sin(a) * tail * r, hy + Math.cos(a) * tail * r); g.lineTo(cx + Math.sin(a) * r * len, hy - Math.cos(a) * r * len); g.stroke(); };
      let hy = cy + r * 0.2;
      g.lineCap = 'round';
      const open = 0.86 * iris();
      if (lens && open > 0.01) { g.fillStyle = '#f1efe9'; g.beginPath(); g.arc(cx, cy, r * open, 0, 7); g.fill(); } // the film has the dial's print there
      if (open < 0.85) {
        g.save();
        g.beginPath(); g.rect(cx - r, cy - r, r * 2, r * 2); g.arc(cx, cy, r * open, 0, 7, true); g.clip();
        hand(needle, 0.86, 3.4, Math.abs(needle) < 0.03 ? '#0c8a44' : '#c42a24');
        g.fillStyle = '#1c181a';
        g.beginPath(); g.arc(cx, hy, 6, 0, 7); g.fill();
        g.restore();
      }
      if (open > 0.01) {
        const h = hour();
        const sec = (Date.now() / 1000) % 60;
        const tock = Math.floor(sec) + (reduce ? 0 : 1 - Math.exp(-(sec % 1) * 26) * Math.cos((sec % 1) * 55) - 1); // it jumps, and quivers
        g.save();
        g.beginPath(); g.arc(cx, cy, r * open, 0, 7); g.clip();
        hy = cy;
        g.strokeStyle = '#241f22';
        for (let k = 0; k < 60; k++) { const a = (k * Math.PI) / 30; const big = k % 5 === 0; g.lineWidth = big ? 3 : 1; g.beginPath(); g.moveTo(cx + Math.sin(a) * r * (big ? 0.68 : 0.75), cy - Math.cos(a) * r * (big ? 0.68 : 0.75)); g.lineTo(cx + Math.sin(a) * r * 0.79, cy - Math.cos(a) * r * 0.79); g.stroke(); }
        hand((h / 12) * 2 * Math.PI, 0.44, 6, '#1c181a', 0.1);
        hand((h % 1) * 2 * Math.PI, 0.68, 4, '#1c181a', 0.12);
        if (!reduce) hand((tock / 60) * 2 * Math.PI, 0.72, 1.5, '#c42a24', 0.18);
        g.fillStyle = '#1c181a';
        g.beginPath(); g.arc(cx, cy, 4.5, 0, 7); g.fill();
        g.restore();
      }
    }

    from(STILL);
    for (const wr of wires) {
      const ring = wr.amp ? clamp((wr.amp * Math.exp(-((now - wr.t0) / 1000) * 1.7)) / 9) : 0;
      const line = () => { g.beginPath(); for (let x = wr.x0; x <= wr.x1; x += 8) g.lineTo(x, wireY(wr, x, now)); g.stroke(); };
      g.lineWidth = wr.w;
      g.strokeStyle = '#08090e';
      line();
      if (ring > 0.02) { g.strokeStyle = `rgb(255 196 120 / ${ring * 0.8})`; g.lineWidth = wr.w * 0.7; line(); }
    }

    if (lens) from(LEDGE.z);
    if (!reduce && lamps && (!entering || lens)) puss.draw(g, now, shift(LEDGE.z), wet || shower > 0.2, nightAt());
    from(STILL);
    if (sparks.length) {
      g.save();
      g.globalCompositeOperation = 'lighter';
      g.lineCap = 'round';
      for (const q of sparks) {
        const a = (now - q.t) / 1000;
        const f = 1 - (now - q.t) / q.life;
        if (f <= 0) continue;
        const [x, y] = [q.x + q.vx * a, q.y + q.vy * a + 420 * a * a];
        g.strokeStyle = `rgb(255 ${Math.round(150 + 90 * f)} ${Math.round(70 + 150 * f * f)} / ${f})`;
        g.lineWidth = 1.2 + f;
        g.beginPath(); g.moveTo(x, y); g.lineTo(x - q.vx * 0.022, y - (q.vy + 840 * a) * 0.022); g.stroke();
      }
      const f = 1 - (now - sparks[0].t) / 160;
      if (f > 0) { const o = g.createRadialGradient(sparks[0].x, sparks[0].y, 0, sparks[0].x, sparks[0].y, 60); o.addColorStop(0, `rgb(210 230 255 / ${f})`); o.addColorStop(1, 'rgb(90 130 255 / 0)'); g.fillStyle = o; g.fillRect(sparks[0].x - 60, sparks[0].y - 60, 120, 120); }
      g.restore();
      if (now - sparks[0].t > 1100) sparks.length = 0;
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
    g.beginPath(); g.arc(0, 0, R - 0.5, 0, 7); g.fill();
    g.shadowColor = 'transparent';
    g.save();
    g.beginPath(); g.arc(0, 0, R - (has ? 1.2 : 0), 0, 7); g.clip();
    g.rotate(ball.spin);
    if (has) g.drawImage(cover, -R, -R, R * 2, R * 2);
    g.restore();
    // The light stays where the lamps are while the record turns: a real one (tools/street/onbench.py),
    // over the cover only what it throws back.
    if (vinyl.naturalWidth) {
      if (has) { g.globalAlpha = 0.28; g.fillStyle = '#07060a'; g.beginPath(); g.arc(0, 0, R, 0, 7); g.fill(); g.globalAlpha = 1; g.globalCompositeOperation = 'screen'; }
      g.drawImage(vinyl, -R, -R, R * 2, R * 2);
      g.globalCompositeOperation = 'source-over';
    }
    if (!has && label.naturalWidth) { g.save(); g.rotate(ball.spin); g.drawImage(label, -R * 0.34, -R * 0.34, R * 0.68, R * 0.68); g.restore(); }
    g.fillStyle = '#0d0c10';
    g.beginPath(); g.arc(0, 0, has ? 1.4 : 0.8, 0, 7); g.fill();
    g.restore();
  };

  // ── The picture ──
  let gl = null;
  const canvas = $('.street__gl', street);
  if (!size) canvas.width = Math.min(1920, Math.max(W, Math.round((Math.max(pan.clientWidth / W, pan.clientHeight / H) * W * devicePixelRatio) / 16) * 16)); // as sharp as the window shows it
  canvas.height = (canvas.width * H) / W;
  try { gl = createStreetGL(canvas, data); } catch (err) { console.warn(err); }
  const plain = () => { gl = null; const im = $('.street__plain', street); im.src = pic('street.webp'); im.hidden = false; canvas.hidden = true; for (const sh of shops) sh.on = 1; };
  const bitmap = async (name) => createImageBitmap(await fetch(pic(name)).then((r) => { if (!r.ok) throw new Error(name); return r.blob(); }), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
  // What hangs in the wind, as a small picture for the shader: how far each bit of it gives (red)
  // and, in green, which one it is so they don't move as one.
  const swaying = () => {
    const c = Object.assign(document.createElement('canvas'), { width: W / 4, height: H / 4 });
    const m = c.getContext('2d');
    m.fillStyle = '#000';
    m.fillRect(0, 0, c.width, c.height);
    m.scale(0.25, 0.25);
    const put = (x0, y0, x1, y1, most, which) => {
      const f = m.createLinearGradient(0, y0, 0, y1);
      const at = (k) => `rgb(${most * k} ${which} 0)`;
      f.addColorStop(0, at(0));
      f.addColorStop(0.82, at(0.9));
      f.addColorStop(1, at(0));
      m.fillStyle = f;
      const [l, u, r, b] = [x0, y0, x1, y1].map((v) => Math.round(v / 4) * 4); // whole pixels: a blended number is somebody else's
      m.fillRect(l, u, r - l, b - u);
    };
    [[742, 612, 778, 654, 230], [820, 612, 856, 654, 230], [1100, 612, 1244, 672, 130], [1074, 632, 1106, 676, 250], [524, 602, 730, 622, 110], [486, 556, 524, 642, 60]].forEach((q, i) => put(...q, 20 + i * 33));
    return c;
  };
  // The films of everybody on the street: dry (the usual one), rain, dawn. `reel` is the one that runs.
  const reels = {};
  const FILMS = { dry: 'cast', rain: 'cast-rain', dawn: 'cast-dawn' };
  let reel = document.createElement('video');
  const reelOf = async (name) => {
    if (reels[name] !== undefined) return;
    reels[name] = null;
    const blob = await fetch(pic(`${FILMS[name]}${size}.mp4`)).then((r) => (r.ok ? r.blob() : null), () => null);
    if (!blob) { reels[name] = false; return; }
    const v = Object.assign(document.createElement('video'), { muted: true, loop: true, playsInline: true, preload: 'auto' });
    v.src = URL.createObjectURL(blob); // whole, so the round closes without asking the server again
    const next = () => { if (v === reel) fresh = true; v.requestVideoFrameCallback?.(next); };
    next();
    reels[name] = v;
  };
  const roll = async (name) => { // that film from its first frame, once it's there
    const v = reels[name];
    if (!v || v === reel || v.starting) return !!v;
    v.starting = true;
    v.currentTime = 0;
    const ok = await v.play().then(() => true, () => false);
    v.starting = false;
    if (!ok || !gl) return false;
    const was = reel;
    reel = v;
    gl.setFilm(v, data.film);
    was.pause();
    seen = 0;
    return true;
  };
  let seen = 0; // where it was a moment ago: less than that now, and the round has closed
  const round = () => {
    const at = reel.currentTime;
    const closed_ = at < seen - 5;
    seen = at;
    if (!closed_) return;
    if (reel === reels.rain) roll('dry');
    else if (due && reels.rain && reel === reels.dry) { due = 0; wet = false; cold = false; roll('rain'); }
  };
  // What else the street can look like, fetched when it's time for it.
  const has = {};
  const state = async (name, rows) => {
    if (has[name] !== undefined || !gl) return;
    has[name] = false;
    try { gl?.setState(name, await bitmap(`${name}${size}.avif`), rows); has[name] = true; } catch (err) { console.warn(err); }
    if (name === 'shut') canShut = has.shut;
    if (name === 'dawn') canDawn = has.dawn;
    wake();
  };
  let morn = 0;
  let fresh = false; // a new frame of the film to show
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
    if (mornAt() > 0) state('dawn');
    if (shops.some(closed)) state('shut', gates);
    if (!reduce) gl.setSway(swaying());
    sky = 1;
    wake();
    if (window.fromOutside) setTimeout(uncover, 900); // the browser hadn't kept the street: once its lights are on
    const light = async (i) => { const im = await bitmap(`light-${i}${size}.avif`); gl?.setLight(i, im); };
    await light(9);
    lamps = 1;
    const order = reduce ? shops : [3, 4, 2, 1, 6, 5, 7, 0].map((k) => shops[k]);
    const t0 = performance.now();
    await Promise.all(order.map(async (sh, k) => { await light(sh.i); sh.at = out ? 0 : Math.max(performance.now(), t0 + k * 130); wake(); }));
    const still = () => bitmap('cast.webp').then((b) => gl?.setFilm(b, data.film), (err) => console.warn(err));
    if (reduce) { if (mornAt() < 0.5) await still(); wake(); return; }
    // Everybody on the street: twenty-four seconds that end where they began. A browser that won't
    // play it by itself (a phone saving power) gets one frame of it.
    const first = mornAt() > 0.5 ? 'dawn' : 'dry';
    await reelOf(first);
    if (!(await roll(first))) { if (first === 'dry') await still(); return; }
    // What passes by; one that doesn't come only stays away itself.
    const extra = (file, use) => bitmap(file).then((im) => { if (gl) use(im); }, (err) => console.warn(err));
    puss.load(pic('cat.webp?v=20261227a'));
    extra(`crow${size}.webp?v=5`, (b) => { crowSheet = gl.image(b); });
    extra('glow.webp?v=1', (b) => { gl.setGlow(b); });
    await extra(`train${size}.webp?v=20261227d`, (b) => { carriage = gl.image(b); });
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
    return v * sh.on * (1 - 0.97 * sh.roll);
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
      if (roller(sh, now, dt)) busy = true;
      if (now > sh.at) sh.on = reduce ? 1 : strike((now - sh.at) / 620);
      const aim = entering === fuji || active === fuji ? 0 : entering ? (entering === sh ? 1.5 : -0.5) : active === sh ? 1 : active ? -0.16 : 0;
      sh.up += (aim - sh.up) * (reduce ? 1 : 1 - Math.exp(-dt * 8));
      if (Math.abs(aim - sh.up) > 0.004) busy = true;
    }
    if (drift && !entering && !ball.held) pan.scrollBy(drift * 5200 * dt, 0);
    if (!reduce) {
      const narrow = street.classList.contains('is-narrow');
      const to = [(narrow ? ((view.x0 + view.x1) / W - 1) * 0.3 : aim[0]) + 0.05 * Math.sin(t * 0.3), aim[1] + 0.025 * Math.sin(t * 0.23 + 1)];
      for (const k of [0, 1]) eye[k] += ((entering || out ? 0 : to[k]) - eye[k]) * (1 - Math.exp(-dt * 3.2));
      round();
      weather(t, dt, now - t00);
    }
    step(dt, now);
    if (!reduce && hole.classList.contains('is-playing') && !ball.held) ball.spin += dt * 3.49; // 33⅓ rpm
    if (!reduce && lamps && gl) for (const c of crows) crow(c, now);
    if (!lens) over2d(now, dt || 1);

    // The big picture goes with the film, 24 frames a second, and faster while you move the camera or
    // a train goes by; a machine that can't keep up stays at the film's pace.
    const quick = !slow && (train || busyCrows(now) || Math.abs(aim[0] - eye[0]) > 0.06);
    if (quick && now - before > 24) late += 1; else if (late) late -= 0.25;
    before = now;
    if (late > 40) slow = true;
    if (gl && ((fresh && !quick) || now - drawn > (quick ? 12 : 48) || reduce)) {
      const gdt = Math.min(0.08, (now - (glPrev || now)) / 1000);
      drawn = glPrev = now;
      fresh = false;
      const night = nightAt();
      bed = Math.min(night, bed + gdt * 0.22);
      const dawn = mornAt();
      if (dawn > 0) state('dawn');
      if (canShut || shops.some(closed)) state('shut', gates);
      morn = canDawn ? dawn : 0;
      fuji.el.hidden = reduce || morn > 0.5; // it was filmed at dusk
      if (!reduce && lamps && dawn > 0.5 !== (reel === reels.dawn)) { const n = dawn > 0.5 ? 'dawn' : 'dry'; if (reels[n]) roll(n); else if (reel.src) reelOf(n); }
      GATES.forEach(([id], i) => { rolls[i] = shops[ORDER.indexOf(id)].roll; });
      w[0] += (sky * (1 - 0.86 * night) - w[0]) * (reduce ? 1 : 1 - Math.exp(-gdt * 3));
      if (now < lampsAt + 700) w[9] = now < lampsAt ? 0 : strike((now - lampsAt) / 620);
      else w[9] += (lamps - w[9]) * (reduce ? 1 : 1 - Math.exp(-gdt * 4));
      for (const sh of shops) w[sh.i] = Math.max(0, level(sh, t));
      const m = active || entering;
      if (m && m.mode) { move.rect = m.rect; move.mode = m.mode; }
      move.amp = reduce ? 0 : move.amp + ((m?.mode ? 1 : 0) - move.amp) * 0.16;
      if (carriage && !train && now - t00 > nextTrain) { const dir = Math.random() < 0.5 ? 1 : -1; train = { dir, x: -62 * dir }; nextTrain = now - t00 + 22000 + Math.random() * 14000; }
      gl.render({
        t, w, drops, rain: reduce ? 0 : 1 + shower, shower, snow: reduce ? 0 : snow, settled: lie, morn, roll: rolls, night, bed, face: [data.dial[0], data.dial[1], data.dial[2], iris()], smoke: reduce ? 0 : lamps * w[9] * (1 - morn), gust, cam: [eye[0] * data.foc, eye[1] * data.foc], move,
        sprites: reduce ? [] : [...trainSprites(gdt), ...birdSprites(t - t00 / 1000)],
        pass,
      });
    }
    raf = visible && !up && !document.hidden && (!reduce || busy) ? requestAnimationFrame(tick) : 0;
  };
  const wake = () => { if (!raf) { prev = 0; raf = requestAnimationFrame(tick); } };
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) wake(); }).observe(street);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { wake(); if (reel.src) reel.play().catch(() => {}); } else reel.pause(); });
  cover.addEventListener('load', wake);
  new MutationObserver(wake).observe(npImg, { attributes: true, attributeFilter: ['src', 'hidden'] });
  new ResizeObserver(fit).observe(pan);
  fit();
  wake();

  window.streetLab = { ball, home, wires, get reel() { return reel; }, shops, enter, climb, crows, cat, puss, eye, train: () => { nextTrain = 0; }, rain: () => { coming = 'rain'; wet = false; nextWeather = 0; }, snow: () => { coming = 'snow'; wet = false; nextWeather = 0; }, reels, lie: (v) => { state('lying'); lie = v; }, hour: (h) => { forced = h; wake(); }, cut: () => { nextCut = 0; power(false, wires[1], 800); }, get slow() { return slow; }, get shower() { return shower; }, get gl() { return !!gl; }, get active() { return active?.id || null; } }; // for checks

  const back = $('.walk.is-out');
  if (back) leaveShop(back);

  // #<tool> on the landing URL starts at that shop.
  const first = shops.find((sh) => `#${sh.id}` === location.hash);
  if (first) { pan.scrollLeft = ((first.x0 + first.x1) / 2) * s - pan.clientWidth / 2; first.el.focus({ preventScroll: true }); show(first); }
}
