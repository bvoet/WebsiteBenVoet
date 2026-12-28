// Inside the shops, on every tool page (loaded by js/site.js). The room behind the tool is alive:
// a car's lights sweep over Tuner's clocks, the bulb in Songbook swings, sheets stir in Kana
// (images/street/room-<tool>.mp4, tools/street/rooms.py). And the shop next door is next door:
// go there from the bar and you step out of one door and in at the other (door-<from>-<to>.mp4).

import { behind, comingIn, landed, meet, OUT } from './through.js?v=20261229p';

const base = new URL('..', import.meta.url);
const STREET = ['tuner', 'lab', 'songbook', 'collection', 'concerts', 'kana', 'tone', 'fretboard']; // as the shops stand
const V = '?v=t1';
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
let page = null; // the page next door, waiting behind this one (js/through.js)
let soon = 0;
const filmTo = (to) => {
  if (!films.has(to)) {
    const film = video(new URL(`images/street/door-${here}-${to}${small}.mp4${V}`, base).href);
    films.set(to, film);
    film.load();
  }
  return films.get(to);
};
// A tap comes without a warning, so both ways are fetched as the menu opens.
document.getElementById('site-menu')?.addEventListener('toggle', (e) => { if (e.newState === 'open' && !thrifty) STREET.filter(nextDoor).forEach(filmTo); });
const ahead = (e) => {
  const link = linkOf(e);
  if (!link || thrifty || leaving) return;
  const [a, to] = link;
  filmTo(to);
  clearTimeout(soon);
  if (page?.to !== to) soon = setTimeout(() => { page?.el.remove(); page = Object.assign(behind(a.href, 'is-next'), { to }); }, e.type === 'touchstart' ? 0 : 140);
};
let leaving = false;
const skin = (id) => `t-${id === 'fretboard' ? 'fret' : id}`;
/** Out through this door and in at the next: goes on from the camera's turn back (js/turn.js), and the page behind goes on from it. */
function wayOn(to, href) {
  if (thrifty) return null;
  const film = filmTo(to);
  leaving = true;
  const box = Object.assign(document.createElement('div'), { className: `walk ${skin(here)}` });
  const reel = Object.assign(document.createElement('div'), { className: 'walk__reel' });
  Object.assign(film, { width: 1600, height: 900 });
  reel.append(film);
  box.append(reel);
  let cued = null;
  let gone = false;
  const leave = () => { try { sessionStorage.setItem('benvoet.door', to); } catch { /* then it slides */ } location.href = href; };
  const go = () => { if (!gone) { gone = true; comingIn(to); leave(); } }; // its page turns the camera itself
  addEventListener('pageshow', (e) => { if (e.persisted) { box.remove(); page?.el.remove(); page = null; films.delete(to); leaving = false; } }, { once: true });
  return {
    lay() {
      const z = meet() / 700; // as both rooms have it (js/turn.js)
      reel.style.transform = `translate(${document.documentElement.clientWidth / 2 - 800 * z}px, 0) scale(${z})`;
      box.style.opacity = 0.001; // drawn before it's wanted
      document.body.append(box);
      // an iPhone loads nothing of a film until it's told to play
      if (film.readyState < 3) film.play().then(() => { if (!cued) { film.pause(); film.currentTime = 0; } }, () => {});
    },
    cue() { film.playbackRate = OUT; cued ??= film.play().then(() => true, () => false); },
    async play() {
      this.cue();
      if (!(await Promise.race([cued, new Promise((ok) => setTimeout(ok, 1500, false))]))) { go(); return; } // a slow line: straight in
      box.style.opacity = '';
      const step = () => {
        if (!box.isConnected) return;
        const u = Math.min(1, film.currentTime / (film.duration - 1 / 30));
        if (u > 0.5) box.className = `walk ${skin(to)}`;
        if (u > 0.1) page?.el.classList.add('is-on'); // under the film, so it's drawn by the time that goes
        if (!gone && film.currentTime > film.duration - 0.09 && page?.to === to && page.ready) { gone = true; page.go(() => { landed(to); leave(); }, OUT); }
        if (u === 1 && gone) { box.remove(); return; }
        requestAnimationFrame(step);
      };
      step();
      const late = () => (page?.to === to ? setTimeout(go, 2000) : go());
      film.addEventListener('ended', late, { once: true });
      setTimeout(late, 2600);
    },
  };
}
for (const a of document.querySelectorAll('.site-bar a[href]')) if (nextDoor(toolOf(a.href))) { a.dataset.door = ''; a.wayOn = () => wayOn(toolOf(a.href), a.href); }
for (const type of ['pointerover', 'touchstart', 'focusin']) addEventListener(type, ahead, { passive: true });
addEventListener('click', (e) => {
  const link = linkOf(e);
  if (!link || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  if (leaving) { e.preventDefault(); return; }
  const way = wayOn(link[1], link[0].href);
  if (!way) return;
  e.preventDefault();
  document.getElementById('site-menu')?.hidePopover?.();
  way.lay();
  way.play();
});

if (STREET.includes(here) && !reduce && !thrifty) setTimeout(() => { if (!document.body.matches('.is-at-stage')) room(); }, 1800); // unless the camera has turned to the tool
