// Reading guitar tabs typed as text: six lines of dashes with fret numbers on them. Pure, so
// tools/check_tabs.mjs can run it over every song. Used by js/tab.js and js/songbook.js.
import { parseTuning } from './music.js';

const LABEL = /^\s*([A-Ga-g][#b]?(?=[\s|:\-]))?[ \t]*/;
const INK = /^[-0-9|hpbrstxX/\\~().:*^=<> ]*/;

// Where a line's tab starts and ends, or null if it isn't one.
function readLine(line) {
  const m = LABEL.exec(line);
  const from = m[0].length;
  const ink = INK.exec(line.slice(from))[0].split(/ {2,}/)[0]; // whatever follows is a remark
  const dashes = ink.split('-').length - 1;
  if (dashes < 4 || dashes < ink.length * 0.3) return null;
  return { label: m[1] || '', from, to: from + ink.length, text: line };
}

/**
 * Every six-line tab in a song. lines: the song's text; tuning: from parseTuning().
 * Returns [{ line, width, midi, notes, time }]: the first line's number, its width in columns,
 * the open strings (low first), the notes [{ col, len, s, fret, soft, to }] in playing order,
 * and time[col], when each column sounds, in columns. The spacing is the rhythm.
 */
export function findTabs(lines, tuning) {
  const tabs = [];
  let run = [];
  lines.concat('').forEach((text, i) => {
    const r = readLine(text);
    if (r) { run.push(r); return; }
    if (run.length && run.length % 6 === 0) {
      for (let k = 0; k < run.length; k += 6) {
        const t = readTab(run.slice(k, k + 6), i - run.length + k, tuning);
        if (t) tabs.push(t);
      }
    }
    run = [];
  });
  return tabs;
}

function readTab(rows, line, tuning) {
  // The high string is always on top. (One song labels its tabs upside down; its chords don't lie.)
  const names = rows.map((r) => r.label && r.label[0].toUpperCase() + r.label.slice(1)).reverse();
  const strings = [...rows].reverse();
  // Labels that spell another tuning win; plain EADGBE is often typed whatever the tuning, and
  // an F for the song's F# is only shorthand.
  const own = names.join('') === 'EBGDAE' ? null : parseTuning(names.join(''));
  const letters = (n) => n.map((x) => x[0]).join('');
  const t = own && own.id !== 'EADGBE' && !(tuning && letters(own.names) === letters(tuning.names)) ? own : tuning;
  if (!t) return null;

  const width = Math.max(...rows.map((r) => r.to));
  const notes = [];
  strings.forEach((r, s) => {
    const body = r.text.slice(0, r.to);
    let bent = -1; // the target of a bend isn't picked again
    for (const m of body.slice(r.from).matchAll(/\d+/g)) {
      const at = r.from + m.index;
      // 12 is a fret, 353 and 97 are quick notes one after the other.
      const pairs = m[0].length % 2 === 0 ? m[0].match(/../g) : [];
      const frets = pairs.length && pairs.every((p) => p >= 10 && p <= 24) ? pairs : [...m[0]];
      frets.forEach((f, k) => {
        const col = at + k * f.length;
        if (col === bent) return;
        const before = body[col - 1];
        const n = { col, len: f.length, s, fret: Number(f), soft: 'hp/\\'.includes(before || '.'), to: null };
        const b = k === frets.length - 1 && /^b(\d{1,2})/.exec(body.slice(col + f.length));
        if (b && b[1] > n.fret && b[1] - n.fret <= 4) {
          n.to = Number(b[1]);
          bent = col + f.length + 1;
        }
        notes.push(n);
      });
    }
  });
  if (!notes.length) return null;
  notes.sort((a, b) => a.col - b.col || a.s - b.s);

  // Bar lines take no time, nor does the dash some tabs put after one before the first beat.
  const bars = [];
  for (let c = 0; c < width; c++) {
    bars.push(strings.filter((r) => c < r.from || r.text[c] === '|').length >= 4);
  }
  const played = new Set(notes.map((n) => n.col));
  const time = [];
  let at = 0;
  for (let c = 0; c < width; c++) {
    time.push(at);
    if (bars[c]) continue;
    if (c && bars[c - 1] && !played.has(c)) {
      let end = c;
      while (end < width && !bars[end]) end++;
      if ((end - c) % 4 === 1) continue;
    }
    at++;
  }
  time.push(at);
  return { line, width, midi: t.midi, notes, time };
}
