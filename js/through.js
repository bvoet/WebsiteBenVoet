// One movement from the street to the tool: how fast the camera goes where the walk (js/street.js) hands
// over to the turn on the tool's own page (js/turn.js), just inside the door. Metres and degrees a second
// for x, z, height and yaw to the left; tools/street/through.py filmed it with the same.
export const TA = 1.5; // the walk, in seconds
export const TB = 1.2; // the turn
export const OUT = 1.3; // the way out plays that much faster
const DONE = []; // filmed in one movement; the others still stop inside the door (js/site.js has both lists too)
const DAWN = []; // and their walks in the morning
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
