// Lets piles of made-up characters fall in js/kana-heap.js and checks that they settle, stay whole,
// stay in the box and don't sink into each other. Run: node tools/check_heap.mjs
import assert from 'node:assert';
import { makePile, beadsOf } from '../js/kana-heap.js';

let seed = 7;
Math.random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

const ring = (x, y) => (Math.abs(Math.hypot(x - 50, y - 50) - 36) < 9 ? 255 : 0);
const cross = (x, y) => (Math.abs(x - 50) < 8 || Math.abs(y - 40) < 8 ? 255 : 0);
const wide = (x, y) => ring(x % 100, y);

for (const [n, scale] of [[1, 1], [20, 1], [208, 3.4]]) {
  const shapes = [[ring, 100], [cross, 100], [wide, 200]].map(([ink, w]) => beadsOf(ink, w, 100, scale, n > 60 ? 4 : 5));
  const pile = makePile(900, 600);
  const t0 = performance.now();
  let t = 0;
  for (let i = 0; i < n; i++) {
    pile.add(shapes[i % 3], 450 + (Math.random() - 0.5) * 300, -60, Math.random() * 6);
    pile.run(0.05);
    t += 0.05;
  }
  while (t < 30 && !pile.run(0.1)) t += 0.1;
  const ms = performance.now() - t0;
  assert(t < 20, `${n}: still moving after 20 s`);
  const deep = [];
  let high = 600;
  pile.bodies.forEach((b, i) => {
    high = Math.min(high, b.y);
    for (const p of b.beads) {
      assert(Number.isFinite(p.x + p.y), 'lost a bead');
      assert(p.x > -1 && p.x < 901 && p.y < 601, 'out of the box');
      for (const o of pile.bodies.slice(i + 1)) for (const q of o.beads) deep.push(Math.max(0, 1 - Math.hypot(p.x - q.x, p.y - q.y) / (b.r + o.r)));
    }
  });
  const sunk = deep.filter((d) => d > 0.5).length;
  assert(sunk <= n * 0.4, `${n}: characters sink into each other (${sunk} beads)`);
  console.log(`${n}: still after ${t.toFixed(1)} s, top at ${Math.round(600 - high)} px, ${sunk} beads deep in another, ${(ms / (t * 60)).toFixed(1)} ms a frame`);
}

// What you hold follows you, and keeps its speed when you let go.
const pile = makePile(900, 600);
const b = pile.add(beadsOf(ring, 100, 100, 1), 300, 500);
pile.grab(b, 310, 500);
for (let i = 0; i <= 20; i++) { pile.held.to = [310 + i * 10, 500 - i * 10]; pile.run(1 / 60); }
assert(Math.hypot(b.x - 500, b.y - 300) < 60, 'it follows the hand');
const y = b.y;
pile.drop();
pile.run(0.1);
assert(b.y < y - 20, 'and flies on when you let go');
console.log('grab and throw ok');
