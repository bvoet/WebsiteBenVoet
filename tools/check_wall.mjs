// The colour order of the shelf (js/cover-colour.js): node tools/check_wall.mjs
import assert from 'node:assert/strict';
import { coverColour, wallOrder } from '../js/cover-colour.js';

const cover = (...parts) => coverColour(parts.flatMap(([n, ...rgb]) => Array(n).fill([...rgb, 255]).flat()));
const red = cover([100, 220, 30, 40]);
const names = {
  red, wine: cover([100, 90, 10, 25]), green: cover([100, 40, 140, 60]), blue: cover([100, 30, 80, 200]),
  white: cover([100, 250, 250, 250]), black: cover([100, 8, 8, 8]),
  dot: cover([97, 10, 10, 10], [3, 255, 0, 0]), // a small red mark on black is a black cover
  sky: cover([60, 90, 160, 230], [40, 200, 60, 50]), // the larger colour wins
};
assert.ok(names.dot.h === null && names.white.h === null && names.black.h === null);
assert.ok(Math.abs(names.sky.h - names.blue.h) < 25);
const by = (lengths, list) => wallOrder(list, (n) => names[n], lengths);
assert.deepEqual(by([1, 1, 1, 1, 1], ['black', 'blue', 'white', 'green', 'red']), ['red', 'green', 'blue', 'white', 'black']);
assert.deepEqual(by([2, 1, 1], ['blue', 'wine', 'green', 'red']), ['red', 'wine', 'green', 'blue']); // light to dark in a line
assert.deepEqual(by([], []), []);

console.log('ok');
