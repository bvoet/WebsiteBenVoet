// Reads every tab in both songbooks with js/tab-parse.js: node tools/check_tabs.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { findTabs } from '../js/tab-parse.js';
import { STANDARD, parseTuning } from '../js/music.js';

const tab = (s, tuning = STANDARD) => findTabs(s.trim().split('\n'), tuning)[0];
const played = (t) => t.notes.map((n) => t.midi[n.s] + n.fret).join(' ');

// Written high string first; bar lines and the dash after them take no time.
const a = tab(`
e|-0---------------|-3---------------|
B|-----1-----------|-----------------|
G|---------0-------|-----------------|
D|-----------------|-----------------|
A|-3---------------|-----------------|
E|-----------------|-----------------|`);
assert.equal(played(a), '48 64 60 55 67');
assert.deepEqual(a.notes.map((n) => a.time[n.col] - a.time[a.notes[0].col]), [0, 0, 4, 8, 16]);

// Two digits are one fret from 10 to 24; other runs are quick notes. A bend isn't picked twice.
const b = tab(`
------12--353--
---------------
--2b4-4--------
---------------
---------------
------010------`);
assert.deepEqual(b.notes.map((n) => [n.s, n.fret, n.to]), [[3, 2, 4], [0, 0, null], [3, 4, null], [5, 12, null], [0, 1, null], [0, 0, null], [5, 3, null], [5, 5, null], [5, 3, null]]);

// Standard labels on a retuned song keep the song's tuning; other labels win.
const six = (l) => [...l].map((c) => `${c}|--0-----|`).join('\n');
assert.equal(tab(six('eBGDAE'), parseTuning('DGCFAD')).midi[0], 38);
assert.equal(tab(six('DBGDAD')).midi[0], 38);
assert.equal(tab(six('EADGBE')).midi[0], 40);
assert.equal(tab(six('EADGBE')).notes[0].s, 0); // labelled upside down: still the high string on top
assert.equal(tab(six('eBGDAE'), null), undefined);

for (const book of ['songx', 'dylanchords']) {
  const songs = JSON.parse(readFileSync(new URL(`../${book}/data/songs.json`, import.meta.url)));
  let tabs = 0;
  let notes = 0;
  let last = 0;
  for (const s of songs.songs || songs) {
    const lines = (s.body || '').split('\n');
    for (const t of findTabs(lines, parseTuning(s.tuning) || STANDARD)) {
      tabs++;
      notes += t.notes.length;
      assert.equal(t.time.length, t.width + 1);
      for (const n of t.notes) {
        assert.ok(n.fret >= 0 && n.fret <= 24, `${s.title}: fret ${n.fret}`);
        assert.ok(n.col < t.width);
      }
      last = Math.max(last, t.width);
    }
  }
  assert.ok(tabs > 100);
  console.log(`${book}: ${tabs} tabs, ${notes} notes, widest ${last} columns`);
}
console.log('ok');
