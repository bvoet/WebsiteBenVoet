// The camera's turn inside a shop: from the room you came in on to the thing you came for, and
// back again when you leave (tools/street/aisle.py and stage.py film it). What the page draws
// itself, the live layer, moves along in the camera's own perspective, so it never has to fade.

export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const mix = (a, b, t) => a + (b - a) * t;
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
const pace = (u) => u * u * u * (u * (6 * u - 15) + 10);
const REDUCE = matchMedia('(prefers-reduced-motion: reduce)').matches;
const W = 1600; // the film's columns and rows
const H = 700;

const axes = (k) => {
  const y = (k.yaw * Math.PI) / 180;
  const p = ((k.pitch || 0) * Math.PI) / 180;
  const [cy, sy, cp, sp] = [Math.cos(y), Math.sin(y), Math.cos(p), Math.sin(p)];
  return { r: [cy, sy, 0], f: [-sy * cp, cy * cp, sp], u: [sy * sp, -cy * sp, cp] }; // x, z, height
};
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/**
 * root: the top of the page; layer: what lies on the stage, in millimetres times scale().
 * cam: { from, to, d }: the two ends (metres, degrees, f in the film's pixels) and how far off the stage's plane is.
 * geo: { w, y0, y1, cy }: the stage in millimetres, cy the height on it the camera looks from.
 */
export function createTurn(root, { cam, geo, layer, film, scale, bar, rise, straight, still, move = () => {}, landed = () => {}, leaving = () => {} }) {
  const small = () => (root.clientWidth * devicePixelRatio < 1300 ? '-s' : '');
  const clip = (name) => {
    const v = Object.assign(document.createElement('video'), { className: 'turn__film', muted: true, playsInline: true, preload: 'auto', src: film(name + small()) });
    v.ready = new Promise((ok) => { v.addEventListener('canplaythrough', () => ok(true), { once: true }); v.addEventListener('error', () => ok(false), { once: true }); });
    v.load();
    return v;
  };
  let state = 'room'; // room, turning, there, back, gone
  let back = null;
  const tall = () => (geo.y1 - geo.y0) * scale();
  const roomTall = () => Math.max(innerWidth * 0.4375, 420); // --shop-h in site.css

  /** Everything as the camera sees it at t: 0 the room, 1 the stage. */
  function pose(t, from, reel) {
    const s = scale();
    const width = root.clientWidth;
    const k = mix(from / H, (geo.w * s) / W, t);
    const x0 = width / 2 - (W / 2) * k;
    const y0 = -(((H / W) * geo.w - (geo.y1 - geo.y0)) / 2) * s * t;
    reel.style.transform = `translate(${x0}px, ${y0}px) scale(${k})`;
    root.style.height = `${mix(from, tall(), t)}px`;
    root.style.setProperty('--seen', 1 - t);
    root.style.setProperty('--up', `${mix(bar(), rise(), t)}px`);
    const q = {};
    for (const n of ['x', 'z', 'h', 'yaw', 'pitch', 'f', 'shift']) q[n] = mix(cam.from[n] || 0, cam.to[n] || 0, t);
    const a = axes(q);
    const b = axes(cam.to);
    const mm = 0.001;
    const o = ['x', 'z', 'h'].map((n, i) => cam.to[n] - q[n] + b.f[i] * cam.d - b.r[i] * (geo.w / 2) * mm + b.u[i] * (geo.y1 - geo.cy) * mm);
    const du = b.r.map((v) => (v * mm) / s);
    const dv = b.u.map((v) => (-v * mm) / s);
    const col = (v) => { const [x, y, z] = [dot(a.r, v), dot(a.u, v), dot(a.f, v)]; return [(W / 2) * z + q.f * x, (H / 2 + q.shift * W) * z - q.f * y, z]; };
    const place = ([x, y, z]) => [x * k + x0 * z - layer.offsetLeft * z, y * k + y0 * z - layer.offsetTop * z, z];
    const [c, r, l] = [du, dv, o].map((v) => place(col(v)));
    const w = geo.w * s;
    const near = Math.max(l[2], l[2] + c[2] * w, l[2] + r[2] * tall(), l[2] + c[2] * w + r[2] * tall());
    layer.style.visibility = near > 0.1 ? 'visible' : 'hidden';
    const g = l[2] || 1e-6;
    const m = [c[0], c[1], 0, c[2], r[0], r[1], 0, r[2], 0, 0, g, 0, l[0], l[1], 0, l[2]].map((v) => v / Math.abs(g));
    layer.style.transform = `matrix3d(${m.map((v) => v.toFixed(9)).join()})`;
    move(t);
  }
  const free = () => { layer.style.transform = layer.style.visibility = root.style.height = ''; };

  /** Plays one and moves everything with it. Any press, key or scroll goes straight to its end. */
  function play(reel, there, from) {
    return new Promise((ok) => {
      let done = false;
      let last = 0;
      const how = ['pointerdown', 'keydown', 'wheel', 'touchmove'];
      const end = () => { if (done) return; done = true; for (const t of how) removeEventListener(t, end); pose(there ? 1 : 0, from, reel); ok(); };
      const step = () => {
        if (done) return;
        const u = clamp(last / (reel.duration - 1 / 30), 0, 1);
        pose(pace(there ? u : 1 - u), from, reel);
        if (reel.ended) end();
      };
      const film_ = reel.requestVideoFrameCallback ? () => reel.requestVideoFrameCallback((_, m) => { last = m.mediaTime; step(); if (!done) film_(); }) : null;
      const tick = () => { if (done) return; if (!film_) last = reel.currentTime; if (!film_ || reel.ended) step(); requestAnimationFrame(tick); };
      pose(there ? 0 : 1, from, reel);
      root.prepend(reel);
      film_?.();
      tick();
      setTimeout(() => { if (!done) for (const t of how) addEventListener(t, end, { passive: true }); }, 120);
      reel.play().catch(end);
      setTimeout(end, 4000);
    });
  }

  function there(turned) {
    if (state === 'there') return;
    state = 'there';
    free();
    root.classList.add('is-landed');
    root.classList.remove('is-turning', 'is-room');
    document.body.classList.add('is-at-stage');
    landed(turned);
    const old = [...root.querySelectorAll('.turn__film')];
    // The still has to be there before the film goes.
    Promise.race([still().catch(() => {}), sleep(3000)]).then(() => requestAnimationFrame(() => { root.classList.add('is-still'); for (const v of old) v.remove(); }));
    if (!REDUCE && !navigator.connection?.saveData) setTimeout(() => { back ||= clip('back'); }, 1500);
  }

  async function arrive() {
    if (document.prerendering) await new Promise((ok) => document.addEventListener('prerenderingchange', ok, { once: true }));
    if (REDUCE || navigator.connection?.saveData || straight() || scrollY > 40) { there(false); return; }
    const reel = clip('turn');
    await sleep(700); // you've just come in
    if (!(await Promise.race([reel.ready, sleep(2500)])) || state !== 'room' || scrollY > 40) { there(false); return; }
    state = 'turning';
    dispatchEvent(new Event('resize')); // built ahead, the page didn't know its window yet
    const from = root.clientHeight;
    root.classList.add('is-turning');
    document.body.classList.add('is-at-stage');
    await play(reel, true, from);
    there(true);
  }

  const top = () => new Promise((ok) => {
    const y = scrollY;
    if (y < 2) { ok(); return; }
    const t0 = performance.now();
    const f = (now) => { const u = clamp((now - t0) / 380, 0, 1); scrollTo({ top: y * (1 - pace(u)), behavior: 'instant' }); if (u < 1) requestAnimationFrame(f); else ok(); };
    requestAnimationFrame(f);
  });
  /** Turns back to the room, with what's under the stage sliding off. */
  async function leave() {
    if (state !== 'there') return;
    state = 'back';
    back ||= clip('back');
    await Promise.all([top(), leaving(), Promise.race([back.ready, sleep(900)])]);
    const under = [...document.querySelectorAll('main > *, .tnotes')].filter((n) => !n.contains(root));
    for (const n of under) n.animate([{ transform: 'none' }, { transform: 'translateY(100vh)' }], { duration: 420, easing: 'cubic-bezier(0.55, 0, 0.8, 0.4)', fill: 'forwards' });
    if (back.readyState < 3) { state = 'there'; return; } // the page slides off as it is
    back.currentTime = 0;
    back.playbackRate = 1.5;
    root.classList.add('is-turning');
    root.classList.remove('is-landed', 'is-still');
    await play(back, false, roomTall());
    state = 'gone';
    root.classList.add('is-room');
    document.body.classList.add('is-in-room');
  }

  // Out to the street or to the shop next door: first back to where you came in.
  addEventListener('click', async (e) => {
    const a = e.target.closest?.('.site-bar a[href]');
    if (!a || state === 'gone' || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    if (state === 'back') { e.preventDefault(); e.stopImmediatePropagation(); return; }
    if (state !== 'there' || REDUCE || !(a.matches('.site-bar__home') || 'door' in a.dataset)) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    document.getElementById('site-menu')?.hidePopover?.();
    await leave();
    a.click();
  }, true);
  addEventListener('pageshow', (e) => {
    if (!e.persisted || (state !== 'gone' && state !== 'back')) return;
    state = 'room';
    back = null;
    document.body.classList.remove('is-in-room');
    for (const n of document.querySelectorAll('main > *, .tnotes')) for (const an of n.getAnimations()) an.cancel();
    there(false);
  });

  return { arrive, land: () => there(false), leave, get there() { return state === 'there'; }, get state() { return state; } };
}
