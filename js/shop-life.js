// Inside the shops, on every tool page (loaded by js/site.js). The room behind the tool is alive:
// a car's lights sweep over Tuner's clocks, the bulb in Songbook swings, sheets stir in Kana
// (images/street/room-<tool>.mp4, tools/street/rooms.py). And the shop next door is next door:
// go there from the bar and you step out of one door and in at the other (door-<from>-<to>.mp4).

import { comingIn } from './through.js?v=20261228i';

const base = new URL('..', import.meta.url);
const STREET = ['tuner', 'lab', 'songbook', 'collection', 'concerts', 'kana', 'tone', 'fretboard']; // as the shops stand
const V = '?v=20261226w';
const toolOf = (url) => { try { return new URL(url, base).pathname.match(/([^/]+)\/(?:index\.html)?$/)?.[1]; } catch { return null; } };
const here = toolOf(location.href);
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const thrifty = !!navigator.connection?.saveData;
const small = matchMedia('(min-width: 1100px)').matches ? '' : '-s';
const video = (src) => Object.assign(document.createElement('video'), { muted: true, playsInline: true, preload: 'auto', src });

// ── The room ──
// The film holds only what changes in the light: grey where nothing does, so laid over the room's
// own picture as hard light it's the same room. Where somebody walks about it's a picture itself.
// A car or a passer-by comes once in a while, the rest goes round.
const PASS = ['tuner', 'lab', 'fretboard', 'collection', 'tone'];
function room() {
  const own = document.querySelector('.roomfx.is-shaded'); // the Tuner's clocks (js/room.js): the light falls on them too
  const box = own || Object.assign(document.createElement('div'), { className: 'roomfx is-shaded' });
  box.classList.add('is-live');
  box.setAttribute('aria-hidden', 'true');
  const film = video(new URL(`images/street/room-${here}.mp4${V}`, base).href);
  film.loop = !PASS.includes(here);
  if (['kana', 'fretboard', 'collection', 'tone'].includes(here)) film.className = 'is-picture';
  let near = true;
  const go = () => { if (near && !document.hidden) film.play().catch(() => {}); };
  film.addEventListener('canplay', () => {
    box.append(film);
    if (!own) document.body.append(box);
    if (film.loop) go();
    else {
      const again = () => setTimeout(() => { if (!near || document.hidden) again(); else { film.currentTime = 0; go(); } }, 9000 + Math.random() * 12000);
      film.addEventListener('ended', again);
      setTimeout(go, 1200);
    }
    new IntersectionObserver(([e]) => { near = e.isIntersecting; if (!near) film.pause(); else if (film.loop || (film.currentTime > 0 && !film.ended)) go(); }).observe(box);
    document.addEventListener('visibilitychange', () => { if (document.hidden) film.pause(); else if (film.loop || (film.currentTime > 0 && !film.ended)) go(); });
  }, { once: true });
  film.load();
}

// ── Next door ──
const films = new Map(); // tool: its film, once somebody looks at the link
const byDay = () => { const h = new Date().getHours() + new Date().getMinutes() / 60; return h >= 6.6 && h < 10.4; }; // the walk was filmed at dusk
const nextDoor = (to) => !reduce && !byDay() && STREET.includes(here) && Math.abs(STREET.indexOf(to) - STREET.indexOf(here)) === 1;
const linkOf = (e) => { const a = e.target.closest?.('.site-bar a[href]'); const to = a && toolOf(a.href); return to && nextDoor(to) ? [a, to] : null; };
const ahead = (e) => {
  const link = linkOf(e);
  if (!link || films.has(link[1]) || thrifty) return;
  const film = video(new URL(`images/street/door-${here}-${link[1]}${small}.mp4${V}`, base).href);
  films.set(link[1], film);
  film.load();
};
for (const a of document.querySelectorAll('.site-bar a[href]')) if (nextDoor(toolOf(a.href))) a.dataset.door = '';
let leaving = false;
const skin = (id) => `t-${id === 'fretboard' ? 'fret' : id}`;
async function through(to, href) {
  leaving = true;
  const film = films.get(to);
  const box = Object.assign(document.createElement('div'), { className: `walk ${skin(here)}` });
  const reel = Object.assign(document.createElement('div'), { className: 'walk__reel' });
  Object.assign(film, { width: 1600, height: 900 });
  reel.append(film);
  box.append(reel);
  const k = Math.max(innerWidth * 0.4375, 420) / 700; // --shop-h in site.css
  const big = Math.max(k, innerHeight / 900);
  const mid = document.documentElement.clientWidth / 2;
  const at = (u) => {
    const out = Math.sin(Math.PI * u) ** 2; // 0 in either room, 1 outside
    const z = k + (big - k) * Math.min(1, out * 1.6);
    reel.style.transform = `translate(${mid - 800 * z}px, 0) scale(${z})`;
    box.style.setProperty('--floor', Math.max(0, 1 - Math.min(u, 1 - u) / 0.3));
    box.style.setProperty('--foot', innerHeight > 900 * z + 1 ? 1 : 0);
    if (u > 0.5) box.className = `walk ${skin(to)}`;
  };
  at(0);
  let gone = false;
  const go = () => {
    if (gone) return;
    gone = true;
    comingIn(to);
    try { sessionStorage.setItem('benvoet.door', to); } catch { /* then it slides */ }
    location.href = href;
  };
  document.body.append(box);
  // It begins on the very room you're in; where the camera had turned to a stage it's back by now (js/turn.js).
  if (!(await film.play().then(() => true, () => false))) { go(); return; }
  const step = () => {
    if (!box.isConnected) return;
    at(Math.min(1, film.currentTime / (film.duration - 1 / 30)));
    if (!film.ended) requestAnimationFrame(step);
  };
  step();
  film.addEventListener('ended', go, { once: true });
  setTimeout(go, 2600);
  addEventListener('pageshow', (e) => { if (e.persisted) { box.remove(); films.delete(to); leaving = false; } }, { once: true });
}
for (const type of ['pointerover', 'touchstart', 'focusin']) addEventListener(type, ahead, { passive: true });
addEventListener('click', (e) => {
  const link = linkOf(e);
  if (!link || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  if (leaving) { e.preventDefault(); return; }
  if (!(films.get(link[1])?.readyState > 2)) return; // not here yet: the pages slide, as they do further along the street
  e.preventDefault();
  document.getElementById('site-menu')?.hidePopover?.();
  through(link[1], link[0].href);
});

if (STREET.includes(here) && !reduce && !thrifty) setTimeout(() => { if (!document.body.matches('.is-at-stage')) room(); }, 1800); // unless the camera has turned to the tool
