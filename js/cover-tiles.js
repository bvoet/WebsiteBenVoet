// An album opens in the songbooks: its cover falls apart into hundreds of small tiles that blow
// across the window. Most of them turn over, and their backs lay the page's colour cell by cell;
// the rest put the cover together again, large. Going back they all fly home and are the small
// cover again. js/songbook.js starts it; the page underneath is already the new one.

const FLY = 660; // ms one tile is under way
const LATE = 340; // ms the furthest one leaves later
const COVER_LATE = 110; // the cover's own tiles go first
const PUFF = 13; // steps of lightness a turning tile goes through

const COVER_THERE = FLY + COVER_LATE; // ms until the large cover is whole

const smooth = (u) => u * u * (3 - 2 * u);

let end = null;
/** Finish what's under way at once. */
export const settle = () => end?.();

/**
 * img: the cover, loaded. small, large: where it is in the grid and on the album's page (DOMRects).
 * tint: the page's colour as rgb(), or a promise of it (null is black). home: fly back to small.
 * landed runs when the large cover is whole (or left, going home); done at the end, always.
 */
export function flyTiles({ img, small, large, tint, home = false, landed, done }) {
  settle();
  const W = innerWidth;
  const H = innerHeight;
  const canvas = document.createElement('canvas');
  canvas.className = `tiles${home ? ' tiles--home' : ''}`;
  canvas.setAttribute('aria-hidden', 'true');
  const dpr = Math.min(1.5, devicePixelRatio || 1);
  canvas.width = Math.round(W * dpr);
  canvas.height = Math.round(H * dpr);
  document.body.append(canvas);
  const g = canvas.getContext('2d');

  // The backs, from the page's colour to a shade lighter while they're in the air.
  let shades = [];
  const paint = (rgb) => {
    const base = /\d+[ ,]+\d+[ ,]+\d+/.exec(rgb || '')?.[0].split(/[ ,]+/).map(Number) || [0, 0, 0];
    shades = Array.from({ length: PUFF }, (_, i) => `rgb(${base.map((v) => Math.round(v + (255 - v) * 0.24 * (i / (PUFF - 1)))).join(' ')})`);
  };
  paint(null);
  Promise.resolve(tint).then(paint, () => {});

  const pic = Math.min(img.naturalWidth, img.naturalHeight); // covers are square, or cropped so
  const [px, py] = [(img.naturalWidth - pic) / 2, (img.naturalHeight - pic) / 2];
  const gust = 90 + W * 0.09; // how far the wind takes them
  const reach = Math.hypot(W, H);
  const tiles = [];
  // One grid of tiles: cell (i, j) of the cover becomes cell (i, j) of a larger rectangle.
  const cut = (rect, cell, late, turns) => {
    const cols = Math.max(1, Math.round(rect.width / cell));
    const rows = Math.max(1, Math.round(rect.height / cell));
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        const [u, v] = [(i + 0.5) / cols, (j + 0.5) / rows];
        const a = { x: small.left + u * small.width, y: small.top + v * small.height, w: small.width / cols, h: small.height / rows };
        const b = { x: rect.left + u * rect.width, y: rect.top + v * rect.height, w: rect.width / cols, h: rect.height / rows };
        const swirl = Math.sin(b.x * 0.006 + b.y * 0.004) * 2.2 + Math.random() * 1.1;
        const far = Math.hypot(b.x - a.x, b.y - a.y) / reach;
        tiles.push({
          a, b, turns,
          sx: px + (i / cols) * pic, sy: py + (j / rows) * pic, sw: pic / cols, sh: pic / rows,
          wait: Math.min(1, far * 0.9 + Math.random() * 0.25) * late,
          wx: (0.5 + Math.cos(swirl)) * gust * (0.4 + Math.random() * 0.7),
          wy: (Math.sin(swirl) - 0.55) * gust * (0.4 + Math.random() * 0.7),
          axis: Math.random() * Math.PI, spin: (Math.random() - 0.5) * 3, near: 0.3 + Math.random() * 0.9,
        });
      }
    }
  };
  cut({ left: 0, top: 0, width: W, height: H }, Math.max(24, Math.sqrt((W * H) / 900)), LATE, 1);
  cut(large, Math.max(18, large.width / 18), COVER_LATE, 2);

  const total = FLY + LATE;
  const ground = tiles.findIndex((t) => t.turns === 2); // up to here they're the page
  let raf = 0;
  let there = false;
  const t0 = performance.now();

  const stop = () => {
    if (end !== stop) return;
    end = null;
    cancelAnimationFrame(raf);
    for (const type of ['scroll', 'resize']) removeEventListener(type, moved);
    if (!there) landed?.();
    done?.();
    canvas.remove();
  };
  const y0 = scrollY;
  const moved = (e) => { if (e.type === 'resize' || Math.abs(scrollY - y0) > 2) stop(); }; // they aim at the window
  end = stop;
  for (const type of ['scroll', 'resize']) addEventListener(type, moved, { passive: true });

  const frame = (now) => {
    const run = Math.max(0, now - t0);
    if (!there && run >= (home ? total - COVER_THERE : COVER_THERE)) { there = true; landed?.(); }
    if (run >= total) { stop(); return; }
    raf = requestAnimationFrame(frame);
    const t = home ? total - run : run;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, W, H);
    for (let i = 0; i < tiles.length; i++) {
      if (!home && there && i >= ground) break; // the real cover is there
      const s = tiles[i];
      const u = Math.min(1, Math.max(0, (t - s.wait) / FLY));
      const { a, b } = s;
      if (u === 1 && i < ground) { // laid, without a seam
        g.setTransform(dpr, 0, 0, dpr, 0, 0);
        g.fillStyle = shades[0];
        const [x, y] = [Math.floor(b.x - b.w / 2), Math.floor(b.y - b.h / 2)];
        g.fillRect(x, y, Math.ceil(b.w) + 1, Math.ceil(b.h) + 1);
        continue;
      }
      const e = smooth(u);
      const air = Math.sin(Math.PI * u);
      const x = a.x + (b.x - a.x) * e + s.wx * air;
      const y = a.y + (b.y - a.y) * e + s.wy * air;
      const size = 1 + air * s.near;
      const w = (a.w + (b.w - a.w) * e) * size + 0.6;
      const h = (a.h + (b.h - a.h) * e) * size + 0.6;
      const face = Math.cos(Math.PI * s.turns * e);
      const thin = Math.max(0.06, Math.abs(face));
      // Turned over one of its own lines, and round by the wind.
      const r = s.spin * air;
      const ax = s.axis * (air > 0 ? 1 : 0);
      const [c1, s1, c2, s2] = [Math.cos(r + ax), Math.sin(r + ax), Math.cos(-ax), Math.sin(-ax)];
      g.setTransform(
        dpr * (c1 * c2 - s1 * thin * s2), dpr * (s1 * c2 + c1 * thin * s2),
        dpr * (-c1 * s2 - s1 * thin * c2), dpr * (-s1 * s2 + c1 * thin * c2),
        dpr * x, dpr * y,
      );
      if (s.turns === 1 && face < 0) {
        g.fillStyle = shades[Math.round(air * (PUFF - 1))];
        g.fillRect(-w / 2, -h / 2, w, h);
      } else g.drawImage(img, s.sx, s.sy, s.sw, s.sh, -w / 2, -h / 2, w, h);
    }
  };
  frame(t0);
}
