// The rubber under the landing page's name (js/gum.js): node tools/check_gum.mjs
import assert from 'node:assert/strict';
import { gum } from '../js/gum.js';

const at = (g, x, y) => g.warp(x, y, [0, 0]);
const near = (a, b, by = 0.6) => assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1]) < by, `${a} is not at ${b}`);

// However far it's pulled, what you hold is under your hand, the far end hardly moves and
// nothing folds over itself.
for (const [dx, dy] of [[300, 0], [-300, 0], [0, 400], [0, -250], [350, 350], [-600, 200], [20, 5]]) {
  const g = gum();
  g.size(80, 60);
  const t = g.grab(500, 150);
  for (let i = 1; i <= 30; i++) { t.hand = [500 + (dx * i) / 30, 150 + (dy * i) / 30]; g.step(1 / 60); }
  for (let i = 0; i < 20; i++) g.step(1 / 60);
  near(at(g, t.x, t.y), t.hand);
  const far = at(g, 6000, 150);
  assert.ok(Math.hypot(far[0] - 6000, far[1] - 150) < 20);
  for (let y = 0; y <= 300; y += 10) {
    for (let x = 0; x < 1200; x += 5) {
      const [a, b, c] = [at(g, x, y), at(g, x + 1, y), at(g, x, y + 1)];
      assert.ok((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) > 0, `folds at ${x},${y} for ${dx},${dy}`);
    }
  }
}

// Let go: it goes past its place, comes to rest and is done, within two seconds.
const g = gum();
const t = g.grab(500, 150);
t.hand = [800, 150];
g.step(1 / 60);
g.drop(t);
let past = 0;
let frames = 0;
while (g.busy && frames < 120) { g.step(1 / 60); past = Math.min(past, at(g, 500, 150)[0] - 500); frames++; }
assert.ok(past < -40 && past > -200, `overshoot ${past}`);
assert.ok(!g.busy, 'it never comes to rest');
near(at(g, 500, 150), [500, 150]);

// Caught again while it's snapping back: no jump, and it's under the hand.
const c = g.grab(500, 150);
c.hand = [900, 100];
for (let i = 0; i < 10; i++) g.step(1 / 60);
g.drop(c);
g.step(1 / 60);
g.step(1 / 60);
const before = at(g, 480, 150);
const again = g.grab(...before);
near(at(g, 480, 150), before);
near([again.x, again.y], [480, 150], 3);
for (let i = 0; i < 20; i++) g.step(1 / 60);
near(at(g, again.x, again.y), before);

console.log('gum: ok, at rest after', frames, 'frames, overshoot', Math.round(past));
