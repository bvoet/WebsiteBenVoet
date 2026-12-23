// Checks the stroke data against the Kana page's tables, how strokes pair up when a kana bends
// into its katakana, and the judge on simple strokes.
// Run from the repo root: node tools/check_kana_strokes.mjs
import assert from 'node:assert/strict';
import { KANA, toKatakana } from '../js/kana-data.js';
import { judge, pairs } from '../js/kana-order.js';
import { depthOf, turned } from '../js/kana-turn.js';
import { STROKES } from '../js/kana-strokes.js';

for (const { hira } of KANA) {
  for (const c of hira + toKatakana(hira)) assert.ok(STROKES[c]?.length, `no strokes for ${c}`);
}
const counts = 'あ3 き4 か3 さ3 そ1 ふ4 ほ4 ん1 ゃ3 ば5 ぱ4 ア2 ネ4 ヲ3 シ3 ロ3 ポ5';
for (const [, c, n] of counts.matchAll(/(.)(\d)/gu)) assert.equal(STROKES[c].length, Number(n), c);

// Every stroke of both kana takes part.
for (let n = 1; n <= 9; n++) {
  for (let m = 1; m <= 9; m++) {
    const p = pairs(n, m);
    assert.equal(p.length, Math.max(n, m));
    assert.deepEqual([...new Set(p.map(([a]) => a))], Array.from({ length: n }, (_, i) => i), `${n}→${m}`);
    assert.deepEqual([...new Set(p.map(([, b]) => b))], Array.from({ length: m }, (_, i) => i), `${n}→${m}`);
  }
}

// Two bars and a line down, like き without its last stroke.
const line = (x0, y0, x1, y1) => Array.from({ length: 20 }, (_, i) => ({ x: x0 + ((x1 - x0) * i) / 19, y: y0 + ((y1 - y0) * i) / 19 }));
const models = [line(0.3, 0.35, 0.7, 0.3), line(0.28, 0.5, 0.72, 0.45), line(0.45, 0.15, 0.6, 0.7)];
assert.equal(judge(models[0], models, 0), 'ok');
assert.equal(judge(line(0.35, 0.38, 0.7, 0.36), models, 0), 'ok', 'a bit off is fine');
assert.equal(judge([...models[0]].reverse(), models, 0), 'reversed');
assert.equal(judge(models[1], models, 0), 1, 'the second bar first');
assert.equal(judge(models[2], models, 0), 2);
assert.equal(judge(line(0.3, 0.35, 0.36, 0.35), models, 0), 'no', 'too short');
// The kana that turns: from the front no stroke's depth shows, and from anywhere else it does.
for (let m = 1; m <= 6; m++) {
  for (let k = 0; k < m; k++) {
    for (const i of [0, 7, 21]) {
      const z = depthOf(k, m, i, 22);
      const p = turned(0.3, -0.4, z, 0, 0);
      assert.ok(Math.hypot(p.x - 0.3, p.y + 0.4) < 1e-9, 'the front is the flat kana');
      assert.ok(Math.abs(z) < 0.7, 'never near the eye');
    }
  }
}

console.log('ok');
