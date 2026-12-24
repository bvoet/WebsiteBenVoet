// The rubber the landing page's name is made of (js/strings.js): pull it at a point and what's
// near comes along, less the further away it is, and later too, because a pull travels through
// it. Let go and it snaps back past its place a few times. Pure numbers, no page: everything is
// drawn where warp() puts it. Checked by node tools/check_gum.mjs.

const SPEED = 14000; // px/s a pull travels
const STIFF = 1050; // how hard it snaps back, and how soon it's still again
const DAMP = 15;
const MEMORY = 0.2; // s of a pull that's still under way

export function gum() {
  const tugs = [];
  let rx = 80; // how far a small pull reaches, sideways and up
  let ry = 60;
  let clock = 0;

  // Where the hand had tug t, `ago` seconds back.
  const then = (t, ago) => {
    const { trail } = t;
    if (ago <= 0 || trail.length < 2) return [t.px, t.py];
    const at = clock - ago;
    let k = trail.length - 1;
    while (k > 0 && trail[k][0] > at) k--;
    const a = trail[k];
    const b = trail[k + 1];
    if (!b || at <= a[0]) return [a[1], a[2]];
    const u = (at - a[0]) / (b[0] - a[0]);
    return [a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u];
  };

  // The point of the rubber at (x, y) goes to out. The further it's pulled the more of it comes
  // along, which is also what keeps it from folding over itself: the shift never changes faster
  // than the place does.
  const warp = (x, y, out) => {
    let X = x;
    let Y = y;
    for (const t of tugs) {
      const dx = x - t.x;
      const dy = y - t.y;
      const [px, py] = then(t, Math.hypot(dx, dy) / SPEED);
      const both = 0.4 * Math.min(px * px, py * py);
      const wide = rx * rx + 0.55 * px * px + 0.05 * py * py + both;
      const high = ry * ry + 0.55 * py * py + 0.05 * px * px + both;
      const w = 1 / (1 + (dx * dx) / wide + (dy * dy) / high);
      X += px * w;
      Y += py * w;
    }
    out[0] = X;
    out[1] = Y;
    return out;
  };

  // Which point of the rubber is at (X, Y) now.
  const under = (X, Y) => {
    const p = [0, 0];
    let x = X;
    let y = Y;
    for (let i = 0; i < 24; i++) {
      warp(x, y, p);
      x += (X - p[0]) * 0.7;
      y += (Y - p[1]) * 0.7;
    }
    return [x, y];
  };

  return {
    warp,
    under,
    get busy() { return tugs.length > 0; },
    size(x, y) { rx = x; ry = y; },
    clear() { tugs.length = 0; },

    // Take hold at (X, Y). The rubber may still be moving: it's caught as it is.
    grab(X, Y) {
      const [x, y] = under(X, Y);
      const t = { x, y, px: 0, py: 0, vx: 0, vy: 0, hand: [X, Y], trail: [] };
      tugs.push(t);
      return t;
    },

    // Let go at a speed in px/s.
    drop(t, vx = 0, vy = 0) {
      t.hand = null;
      t.vx = vx;
      t.vy = vy;
    },

    step(dt) {
      clock += dt;
      for (const t of tugs) {
        if (t.hand) { // exactly under the hand, whatever older pulls are still doing there
          const p = warp(t.x, t.y, [0, 0]);
          t.px += t.hand[0] - p[0];
          t.py += t.hand[1] - p[1];
        } else {
          const n = Math.ceil(dt / 0.004);
          const h = dt / n;
          for (let i = 0; i < n; i++) {
            t.vx += (-STIFF * t.px - DAMP * t.vx) * h;
            t.vy += (-STIFF * t.py - DAMP * t.vy) * h;
            t.px += t.vx * h;
            t.py += t.vy * h;
          }
        }
        t.trail.push([clock, t.px, t.py]);
        while (t.trail.length > 2 && t.trail[1][0] < clock - MEMORY) t.trail.shift();
      }
      for (let k = tugs.length - 1; k >= 0; k--) {
        const t = tugs[k];
        if (!t.hand && Math.hypot(t.vx, t.vy) < 12 && t.trail.every(([, x, y]) => Math.hypot(x, y) < 0.5)) tugs.splice(k, 1);
      }
    },
  };
}
