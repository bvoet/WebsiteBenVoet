// The walk between the street and a shop's door, on whichever page plays it: js/street.js on your way
// in, the tool's own page (js/turn.js) on your way out. That one goes on from the camera's turn without
// a stop, and the street only takes over once the camera stands still.
import { meet, OUT } from './through.js?v=20261229p';
import { createWalkers } from './street-walkers.js?v=20261229p';

const W = 1600; // the film's columns
const KEY = 'benvoet.street'; // the street as you left it
const OVER = 'benvoet.outside'; // where its people are by the time you're back

/** Where the film lies over the window: from the street as it was (u = 0) to the room the tool's page takes over (u = 1). */
export function wayOf({ aim, left, top, width, night }, box, reel) {
  const k = meet() / 700; // how big it is when the page takes over
  const probe = Object.assign(document.createElement('div'), { style: 'position:absolute;overflow:scroll;width:50px;visibility:hidden' });
  document.body.append(probe);
  const mid = (innerWidth - (probe.offsetWidth - probe.clientWidth)) / 2; // the page's own middle: it has a scrollbar, the street hasn't
  probe.remove();
  const z0 = width / W;
  return (u) => {
    const v = Math.max(0, u - 0.25) / 0.75; // full size for the first steps
    const e = v * v * (3 - 2 * v);
    const z = z0 + (k - z0) * e;
    let x = left + (mid - (W * k) / 2 - left) * e;
    if (innerWidth < width * 0.8) { // a narrow window looks where the door is
      const i = Math.min(aim.length - 2, Math.floor(u * (aim.length - 1)));
      const door = Math.min(0, Math.max(innerWidth - W * z, mid - (aim[i] + (aim[i + 1] - aim[i]) * (u * (aim.length - 1) - i)) * z));
      const b = Math.min(1, u * 3);
      x = left + (door - left) * b * b * (3 - 2 * b);
    }
    reel.style.transform = `translate(${x}px, ${top * (1 - e)}px) scale(${z})`;
    box.style.setProperty('--night', night * (1 - Math.min(1, u * 1.8))); // it was filmed at blue hour
  };
}

export const outFilm = (src) => Object.assign(document.createElement('video'), { muted: true, playsInline: true, preload: 'auto', width: W, height: 900, src });

/** The street, as you leave it: its size, its light, its people's film. */
export const keepStreet = (as) => { try { sessionStorage.setItem(KEY, JSON.stringify({ ...as, vw: innerWidth, vh: innerHeight })); } catch { /* then the street plays the way out itself */ } };

/** Where the people were as the camera came to a stop out there, if it did on the page you came from. */
export const cameOut = () => { try { const t = sessionStorage.getItem(OVER); return t === null ? null : +t; } catch { return null; } };

/** On the tool's page: the way out, ready to play; null if the street has to do it. */
export function createOut(id) {
  let as = null;
  try { as = JSON.parse(sessionStorage.getItem(KEY)); } catch { /* none */ }
  if (as?.id !== id || !window.filmOf) return null;
  const film = outFilm(window.filmOf(id));
  const cast = as.cast ? Object.assign(document.createElement('video'), { muted: true, loop: true, playsInline: true, preload: 'auto', src: as.cast }) : null;
  if (cast) cast.addEventListener('loadedmetadata', () => { cast.currentTime = as.time % cast.duration; }, { once: true });
  let people = null;
  let cued = false;
  const box = Object.assign(document.createElement('div'), { className: 'walk is-home' });
  const reel = Object.assign(document.createElement('div'), { className: 'walk__reel' });
  reel.append(film);
  box.append(reel);
  return {
    ready: () => innerWidth === as.vw && innerHeight === as.vh && film.readyState > 2 && (!cast || cast.readyState > 2),
    /** Lies there unseen, so its first frame is drawn by the time it's wanted. */
    lay() {
      box.style.opacity = 0.001;
      document.body.append(box);
      wayOf(as, box, reel)(1);
      try { people = cast && createWalkers(id, cast, as.film, as.dawn); } catch (err) { console.warn(err); }
      if (people) { reel.append(people.canvas); people.draw(1); }
    },
    /** Its film takes a moment to get going: a little before the turn ends. */
    cue() { if (cued) return; cued = true; film.playbackRate = OUT; film.play().catch(() => {}); cast?.play().catch(() => {}); },
    play() {
      this.cue();
      box.style.opacity = '';
      const at = wayOf(as, box, reel);
      const t0 = performance.now();
      return new Promise((ok) => {
        const step = () => {
          const u = 1 - Math.min(1, film.currentTime / (film.duration - 1 / 30));
          at(u);
          people?.draw(u);
          if (u > 0.001 && performance.now() - t0 < 4000) { requestAnimationFrame(step); return; }
          cast?.pause();
          try { sessionStorage.setItem(OVER, cast ? cast.currentTime : -1); } catch { /* the street plays it again */ }
          ok();
        };
        step();
      });
    },
    undo() { people?.end(); box.remove(); },
  };
}
