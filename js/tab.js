// Tabs that play: tap a tab and a line runs through it, plucking the numbers it passes, on the
// same guitar as the chord diagrams (js/strum.js). Drag across it with a mouse to play it at your
// own pace. js/songbook.js wraps each tab in a .tab; the sheet's Play tab button starts the one
// in view. Tabs that follow each other closely play on as one.
import { wake } from './strum.js?v=20261224a';

const COL = 0.12; // s per column
const AHEAD = 0.15; // s: how far ahead notes are scheduled
const NEAR = 4; // lines between two tabs that are one passage

let run = null; // what's playing: { queue, marks, t0, timer, raf, ... }
let sheet = { tabs: [], semis: 0, button: null };

/** Hook up a freshly drawn sheet. tabs: from findTabs(), in the order of its .tab elements. */
export function mountTabs(pre, tabs, semis, button) {
  stopTab();
  const els = [...pre.querySelectorAll('.tab')];
  sheet = { pre, semis, button, tabs: tabs.map((t, k) => ({ ...t, el: els[k] })) };
  button.hidden = !tabs.length;
  for (const t of sheet.tabs) setUp(t);
}

function setUp(t) {
  // Each number becomes a span that can light up; the text stays the same.
  const rows = t.el.textContent.split('\n');
  t.el.textContent = '';
  const byRow = rows.map(() => []);
  for (const n of t.notes) byRow[5 - n.s].push(n);
  rows.forEach((text, r) => {
    let at = 0;
    for (const n of byRow[r].sort((a, b) => a.col - b.col)) {
      const num = document.createElement('span');
      num.className = 'tab__n';
      num.textContent = text.slice(n.col, n.col + n.len);
      n.el = num;
      t.el.append(text.slice(at, n.col), num);
      at = n.col + n.len;
    }
    t.el.append(text.slice(at) + (r < rows.length - 1 ? '\n' : ''));
  });
  t.head = document.createElement('span');
  t.head.className = 'tab__head';
  t.head.setAttribute('aria-hidden', 'true');
  t.el.append(t.head);

  const colAt = (e) => {
    const r = t.el.getBoundingClientRect();
    return Math.max(0, Math.min(t.width - 1, Math.floor(((e.clientX - r.left) / r.width) * t.cols)));
  };
  t.cols = Math.max(...rows.map((x) => x.length));
  let last = null; // the column under a pressed mouse
  let dragged = false;
  t.el.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'mouse' || e.button) return;
    last = colAt(e);
    dragged = false;
    t.el.setPointerCapture(e.pointerId);
  });
  t.el.addEventListener('pointermove', (e) => {
    const c = colAt(e);
    if (run?.t !== t) t.head.style.setProperty('--col', c);
    if (last == null || c === last) return;
    if (!dragged) stopTab();
    dragged = true;
    const [a, b] = c > last ? [last, c] : [c - 1, last - 1];
    const hit = t.notes.filter((n) => n.col > a && n.col <= b);
    if (c < last) hit.reverse();
    const { guitar, engine } = wake();
    for (const n of hit) { if (guitar) sound(guitar, t, n, engine.ctx.currentTime + 0.005, held); light(n); }
    last = c;
  });
  const up = () => {
    if (dragged) damp(held, 1.2);
    last = null;
  };
  t.el.addEventListener('pointerup', up);
  t.el.addEventListener('pointercancel', up);
  t.el.addEventListener('click', (e) => {
    if (dragged) { dragged = false; return; }
    if (run?.t === t) stopTab();
    else playFrom(sheet.tabs.indexOf(t), colAt(e));
  });
}

const held = new Map(); // string → the midi ringing on it while you drag

// One note: it stops the one before it on its string, and a bend slides up to its target.
function sound(guitar, t, n, when, strings) {
  const midi = t.midi[n.s] + n.fret + sheet.semis;
  if (strings.has(n.s)) guitar.noteOff(strings.get(n.s), when);
  const voice = guitar.noteOn(midi, n.soft ? 0.45 : 0.75, when);
  if (n.to) guitar.bend(voice, n.to - n.fret, when + 0.09);
  strings.set(n.s, midi);
}

function damp(strings, after) {
  const { guitar, engine } = wake();
  if (guitar) for (const m of strings.values()) guitar.noteOff(m, engine.ctx.currentTime + after);
  strings.clear();
}

function light(n) {
  n.el.classList.remove('is-hit');
  void n.el.offsetWidth; // start the animation over
  n.el.classList.add('is-hit');
}

/** Play tab k from a column, and on through the tabs right under it. */
export function playFrom(k, col = 0) {
  stopTab();
  const { guitar, engine } = wake();
  if (!guitar || !sheet.tabs[k]) return;
  const queue = [];
  const marks = []; // when the line reaches each column
  let at = 0;
  let from = col;
  for (let i = k; i < sheet.tabs.length; i++) {
    const t = sheet.tabs[i];
    if (i > k && t.line - (sheet.tabs[i - 1].line + 6) > NEAR) break;
    // Don't wait through the dashes before the first note.
    if (i === k) from = t.notes.find((n) => n.col >= col)?.col ?? t.notes[0].col;
    const t0 = at - t.time[from];
    for (const n of t.notes) if (n.col >= from) queue.push({ at: (t0 + t.time[n.col]) * COL, t, n });
    for (let c = from; c < t.width; c++) marks.push({ at: (t0 + t.time[c]) * COL, t, c });
    at = t0 + t.time[t.width];
    from = 0;
  }
  const me = { queue, marks, end: at * COL, t: null, strings: new Map(), n: 0, m: 0, lit: 0, t0: engine.ctx.currentTime + 0.1 };
  run = me;
  sheet.button.setAttribute('aria-pressed', 'true');
  sheet.button.textContent = 'Stop tab';

  const schedule = () => {
    const now = engine.ctx.currentTime;
    while (me.n < queue.length && me.t0 + queue[me.n].at < now + AHEAD) {
      const q = queue[me.n++];
      sound(guitar, q.t, q.n, Math.max(now, me.t0 + q.at), me.strings);
    }
  };
  schedule();
  me.timer = setInterval(schedule, 30);

  const frame = () => {
    if (run !== me) return;
    const t = engine.ctx.currentTime - me.t0;
    while (me.lit < queue.length && queue[me.lit].at <= t) light(queue[me.lit++].n);
    while (me.m < marks.length - 1 && marks[me.m + 1].at <= t) me.m++;
    const mark = marks[me.m];
    if (mark.t !== me.t) {
      me.t?.el.classList.remove('is-playing');
      me.t = mark.t;
      me.t.el.classList.add('is-playing');
      const r = me.t.el.getBoundingClientRect();
      if (r.bottom > innerHeight - 20 || r.top < 120) me.t.el.scrollIntoView({ block: 'center', behavior: calm.matches ? 'auto' : 'smooth' });
    }
    me.t.head.style.setProperty('--col', mark.c);
    follow(me.t, mark.c);
    if (t > me.end) { finish(); return; }
    me.raf = requestAnimationFrame(frame);
  };
  me.raf = requestAnimationFrame(frame);
}

const calm = matchMedia('(prefers-reduced-motion: reduce)');

// A wide tab on a phone scrolls along with the line.
function follow(t, col) {
  const { pre } = sheet;
  if (pre.scrollWidth <= pre.clientWidth) return;
  const x = t.el.offsetLeft + (t.el.offsetWidth * col) / t.cols;
  if (x > pre.scrollLeft + pre.clientWidth * 0.75 || x < pre.scrollLeft) pre.scrollLeft = x - pre.clientWidth * 0.2;
}

function clear() {
  clearInterval(run.timer);
  cancelAnimationFrame(run.raf);
  run.t?.el.classList.remove('is-playing');
  sheet.button.setAttribute('aria-pressed', 'false');
  sheet.button.textContent = 'Play tab';
}

// The end of the passage: the last notes ring out.
function finish() {
  damp(run.strings, 1.5);
  clear();
  run = null;
}

export function stopTab() {
  if (!run) return;
  wake().guitar?.allNotesOff();
  clear();
  run = null;
}

/** The button in the sheet's strip: stop, or play the first tab in view. */
export function toggleTab() {
  if (run) { stopTab(); return; }
  const k = sheet.tabs.findIndex((t) => t.el.getBoundingClientRect().bottom > 140);
  playFrom(Math.max(0, k));
}

document.addEventListener('visibilitychange', () => { if (document.hidden) stopTab(); });
addEventListener('pagehide', stopTab);
