// One movement from the street to the tool: how fast the camera goes where the walk (js/street.js) hands
// over to the turn on the tool's own page (js/turn.js), just inside the door. Metres and degrees a second
// for x, z, height and yaw to the left; tools/street/through.py filmed it with the same.
export const TA = 1.5; // the walk, in seconds
export const TB = 1.2; // the turn
export const OUT = 1.3; // the way out plays that much faster
const DONE = ['tuner', 'fretboard', 'lab', 'tone', 'concerts', 'kana', 'songbook', 'collection']; // filmed in one movement; the others still stop inside the door (js/site.js has both lists too)
const DAWN = DONE; // and their walks in the morning
const V = {
  tuner: [-2.6, 0.24, -0.3, 98], lab: [-1.6, 1.6, 0.45, -9], songbook: [-0.4, 2, 0.14, -50], collection: [1, 1.7, -0.2, 90],
  concerts: [0.1, 3.2, 0, 87], kana: [0.1, 2.25, 0, 47], tone: [0.9, 0.8, -1.4, 9], fretboard: [2.35, 0.1, 0.24, 27],
};
const base = (shop) => shop.split('-')[0];
const filmed = (shop, dawn) => (dawn ? DAWN : DONE).includes(base(shop));
export const speed = (shop, dawn) => (filmed(shop, dawn) ? V[base(shop)] : [0, 0, 0, 0]);
/** Which take of its films, for their addresses. */
export const take = (shop, old, dawn) => (filmed(shop, dawn) ? 't1' : old);
export const pace = (u) => u * u * u * (u * (6 * u - 15) + 10);
export const glide = (u) => u - 6 * u ** 3 + 8 * u ** 4 - 3 * u ** 5; // what is left of the speed it came in with

/** How tall the film's room is where the walk and the turn meet: over the whole window. */
export const meet = () => Math.max(innerWidth * 0.4375, 420, innerHeight);

/**
 * On your way in the tool's page is already in the street's, in a frame under the film (js/street.js),
 * so the camera never waits for a page. It says 'ready' and 'there', and turns on 'go'; then the real page
 * takes over from it, with nothing moving.
 */
export const frame = (() => { try { return window.frameElement?.matches('.inside') ? window.frameElement : null; } catch { return null; } })();
export const say = (what) => frame.dispatchEvent(new Event(what));
/** Puts a tool's page behind this one, ready to go on where the walk ends. */
export function behind(href, how = '') {
  const el = Object.assign(document.createElement('iframe'), { className: `inside ${how}`, src: href, tabIndex: -1 });
  el.setAttribute('aria-hidden', 'true');
  const page = {
    el,
    ready: false,
    /** Its camera turns on, that many times as fast; there: when it stands still. */
    go(there, rate) {
      let done = false;
      const end = () => { if (!done) { done = true; there(); } };
      el.addEventListener('there', end, { once: true });
      setTimeout(end, 5000);
      el.dispatchEvent(new CustomEvent('go', { detail: rate }));
    },
  };
  el.addEventListener('ready', () => { page.ready = true; }, { once: true });
  document.body.append(el);
  void el.offsetWidth; // has its size before its page asks for it
  return page;
}
const LANDED = 'benvoet.landed';
/** The street hands over to the real page. */
export const landed = (id) => { try { sessionStorage.setItem(LANDED, id); } catch { /* then it opens as any page */ } };
/** Is this the real page taking over from the one in the frame? It has to look the same. */
let took = null;
export const takesOver = (id) => {
  if (took === null && !document.prerendering) try { took = sessionStorage.getItem(LANDED) || ''; sessionStorage.removeItem(LANDED); } catch { took = ''; }
  return took === id;
};
const KEY = 'benvoet.walk';
/** You're on your way in: the page that opens takes over from the film. */
export const comingIn = (id) => { try { sessionStorage.setItem(KEY, `${id} ${Date.now()}`); } catch { /* then it starts at the tool */ } };
/** Did you just walk in here? */
export const cameIn = (id) => {
  try {
    const [who, when] = (sessionStorage.getItem(KEY) || '').split(' ');
    sessionStorage.removeItem(KEY);
    return who === id && Date.now() - when < 8000;
  } catch { return false; }
};
/** The page you came from stays in sight until this one has its first frame (site.css, walk-in and walk-out). */
export const uncover = () => { for (const a of document.getAnimations()) if (a.effect?.pseudoElement === '::view-transition-old(root)') a.finish(); };
