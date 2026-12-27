// FB-8: scales and chords on a guitar neck, in any tuning.
// Notes play as a plucked guitar string (guitar-pluck.js) through AudioEngine.

import { TUNINGS, STANDARD, ROOTS, parseTuning, tuningLabel, pitchClass, spell, intervalSemis, bestRoot, octaveOf } from './music.js';
import { libraryFingering, diagramSVG, parseFret } from '../songx/js/chords.js';
import { AudioEngine } from './engine/audio-engine.js';
import { createGuitar } from './guitar-pluck.js?v=20261224a';
import { createSlide } from './neck-slide.js?v=20261228a';
import { guitarRoom } from './room.js?v=20261226u';

const $ = (id) => document.getElementById(id);
const els = {
  root: $('root'), type: $('type'), typeLabel: $('type-label'), tuning: $('tuning'),
  name: $('name'), rowNotes: $('row-notes'), rowIvs: $('row-ivs'),
  neck: $('neck'), play: $('play'), playText: $('play-text'), playIcon: document.querySelector('.fb__play-icon path'),
  diatonic: $('diatonic'), diatonicChips: $('diatonic-chips'),
  shape: $('shape'), shapeSvg: $('shape-svg'), shapeNote: $('shape-note'),
};

const FRETS = 15;
const INLAYS = { 3: 1, 5: 1, 7: 1, 9: 1, 12: 2, 15: 1, 17: 1, 19: 1, 21: 1 };

// id → [name, intervals]
const SCALES = {
  'major': ['major', ['1', '2', '3', '4', '5', '6', '7']],
  'minor': ['natural minor', ['1', '2', 'b3', '4', '5', 'b6', 'b7']],
  'major-pentatonic': ['major pentatonic', ['1', '2', '3', '5', '6']],
  'minor-pentatonic': ['minor pentatonic', ['1', 'b3', '4', '5', 'b7']],
  'blues': ['blues', ['1', 'b3', '4', 'b5', '5', 'b7']],
  'dorian': ['dorian', ['1', '2', 'b3', '4', '5', '6', 'b7']],
  'mixolydian': ['mixolydian', ['1', '2', '3', '4', '5', '6', 'b7']],
  'lydian': ['lydian', ['1', '2', '3', '#4', '5', '6', '7']],
  'phrygian': ['phrygian', ['1', 'b2', 'b3', '4', '5', 'b6', 'b7']],
  'locrian': ['locrian', ['1', 'b2', 'b3', '4', 'b5', 'b6', 'b7']],
  'harmonic-minor': ['harmonic minor', ['1', '2', 'b3', '4', '5', 'b6', '7']],
  'melodic-minor': ['melodic minor', ['1', '2', 'b3', '4', '5', '6', '7']],
};

// id → [symbol, name, intervals]
const CHORDS = {
  'maj': ['', 'major', ['1', '3', '5']],
  'm': ['m', 'minor', ['1', 'b3', '5']],
  '7': ['7', 'dominant 7', ['1', '3', '5', 'b7']],
  'maj7': ['maj7', 'major 7', ['1', '3', '5', '7']],
  'm7': ['m7', 'minor 7', ['1', 'b3', '5', 'b7']],
  'sus2': ['sus2', 'sus2', ['1', '2', '5']],
  'sus4': ['sus4', 'sus4', ['1', '4', '5']],
  '7sus4': ['7sus4', '7sus4', ['1', '4', '5', 'b7']],
  '6': ['6', 'major 6', ['1', '3', '5', '6']],
  'm6': ['m6', 'minor 6', ['1', 'b3', '5', '6']],
  'add9': ['add9', 'add9', ['1', '3', '5', '9']],
  '9': ['9', 'dominant 9', ['1', '3', '5', 'b7', '9']],
  '5': ['5', 'power chord', ['1', '5']],
  'dim': ['dim', 'diminished', ['1', 'b3', 'b5']],
  'dim7': ['dim7', 'diminished 7', ['1', 'b3', 'b5', 'bb7']],
  'm7b5': ['m7b5', 'half-diminished', ['1', 'b3', 'b5', 'b7']],
  'aug': ['aug', 'augmented', ['1', '3', '#5']],
};

// ─── State ───────────────────────────────────────────────────────────────

const state = {
  mode: 'scale',
  pc: 9, // A
  spelling: null, // preferred root spelling (e.g. from a diatonic chip)
  scale: 'minor-pentatonic',
  chord: 'm',
  tuningId: 'EADGBE',
  tuning: STANDARD,
  labels: 'notes',
};

const STORE_KEY = 'benvoet.fretboard';
let prefTuning = 'EADGBE'; // saved tuning, used when a link has none

function readHash() {
  const p = new URLSearchParams(location.hash.slice(1));
  const root = p.get('root');
  const pc = pitchClass(root);
  if (pc != null && ROOTS[pc].includes(root)) {
    state.pc = pc;
    state.spelling = root;
  }
  if (p.get('scale') in SCALES) {
    state.mode = 'scale';
    state.scale = p.get('scale');
  } else if (p.get('chord') in CHORDS) {
    state.mode = 'chord';
    state.chord = p.get('chord');
  }
  // In a link, a missing tuning means standard (writeHash leaves it out), so links
  // are reproducible. The saved tuning only applies when there is no hash at all.
  const fallback = location.hash.length > 1 ? 'EADGBE' : prefTuning;
  state.tuningId = parseTuning(p.get('tuning')) ? p.get('tuning') : fallback;
  state.labels = p.get('labels') === 'intervals' ? 'intervals' : 'notes';
}

function writeHash() {
  const p = new URLSearchParams();
  p.set('root', rootName());
  if (state.mode === 'scale') p.set('scale', state.scale);
  else p.set('chord', state.chord);
  if (state.tuningId !== 'EADGBE') p.set('tuning', state.tuningId);
  if (state.labels === 'intervals') p.set('labels', 'intervals');
  history.replaceState(null, '', '#' + p.toString());
}

function loadPrefs() {
  try {
    const s = JSON.parse(localStorage.getItem(STORE_KEY) || '{}');
    if (parseTuning(s.tuning)) prefTuning = s.tuning;
  } catch { /* storage blocked or corrupt */ }
}

function savePrefs() {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify({ tuning: state.tuningId }));
  } catch { /* storage blocked */ }
}

// ─── Theory ──────────────────────────────────────────────────────────────

const intervals = () => (state.mode === 'scale' ? SCALES[state.scale][1] : CHORDS[state.chord][2]);

function rootName() {
  if (state.spelling && ROOTS[state.pc].includes(state.spelling)) return state.spelling;
  return bestRoot(state.pc, intervals());
}

/** pc → { name, iv } for every note in the current scale or chord. */
function currentNotes() {
  const root = rootName();
  const map = new Map();
  for (const iv of intervals()) {
    map.set((state.pc + intervalSemis(iv)) % 12, { name: spell(root, iv), iv });
  }
  return map;
}

const ivLabel = (iv) => (iv === '1' ? 'R' : iv);

function chordSymbol(root = rootName(), id = state.chord) {
  return root + CHORDS[id][0];
}

/** Standard-tuning shape from the SongX library, only if every note fits the chord. */
function chordShape() {
  if (state.mode !== 'chord' || state.tuningId !== 'EADGBE') return null;
  const f = libraryFingering(chordSymbol());
  if (!f) return null;
  const pcs = new Set(intervals().map((iv) => (state.pc + intervalSemis(iv)) % 12));
  const frets = [...f.frets].map(parseFret);
  const fits = frets.every((fr, s) => fr == null || pcs.has((STANDARD.midi[s] + fr) % 12));
  return fits && frets.some((fr) => fr != null) ? { str: f.frets, frets } : null;
}

/** Triads built on each degree of a seven-note scale. */
function diatonicChords() {
  const ivs = SCALES[state.scale][1];
  if (state.mode !== 'scale' || ivs.length !== 7) return [];
  const root = rootName();
  const semis = ivs.map(intervalSemis);
  const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];
  return semis.map((s, i) => {
    const third = (semis[(i + 2) % 7] - s + 12) % 12;
    const fifth = (semis[(i + 4) % 7] - s + 12) % 12;
    const q = third === 4 && fifth === 7 ? 'maj' : third === 3 && fifth === 7 ? 'm' : third === 3 && fifth === 6 ? 'dim' : third === 4 && fifth === 8 ? 'aug' : null;
    if (!q) return null;
    const name = spell(root, ivs[i]);
    const upper = q === 'maj' || q === 'aug';
    const roman = (upper ? ROMAN[i] : ROMAN[i].toLowerCase()) + (q === 'dim' ? '°' : q === 'aug' ? '+' : '');
    return { roman, name, pc: (state.pc + s) % 12, chord: q };
  }).filter(Boolean);
}

// ─── Rendering ───────────────────────────────────────────────────────────

function buildSelects() {
  els.root.innerHTML = ROOTS.map((names, pc) => `<option value="${pc}">${names.join(' / ')}</option>`).join('');

  const tun = TUNINGS.map((t) => `<option value="${t.id}">${t.songx ? '★ ' : ''}${tuningLabel(t)}</option>`);
  if (!TUNINGS.some((t) => t.id === state.tuningId)) tun.push(`<option value="${state.tuningId}">${state.tuning.names.join(' ')}</option>`);
  els.tuning.innerHTML = tun.join('');

}

function buildTypeSelect() {
  if (state.mode === 'scale') {
    els.typeLabel.textContent = 'Scale';
    els.type.innerHTML = Object.entries(SCALES).map(([id, [name]]) => `<option value="${id}">${name}</option>`).join('');
    els.type.value = state.scale;
  } else {
    els.typeLabel.textContent = 'Chord';
    els.type.innerHTML = Object.entries(CHORDS).map(([id, [sym, name]]) => `<option value="${id}">${name}${sym ? ` (${sym})` : ''}</option>`).join('');
    els.type.value = state.chord;
  }
}

// Phones get a standing neck (nut on top, low E on the left) so it fits.
const upright = matchMedia('(max-width: 700px)');
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');

function buildNeck() {
  const t = state.tuning;
  const v = upright.matches;
  els.neck.classList.toggle('is-vertical', v);
  // A string's line and a fret's line, as grid row/column for either way up.
  const at = (line, fret) => (v
    ? `grid-column:${line + 2};grid-row:${fret + 2}`
    : `grid-row:${line + 1};grid-column:${fret + 2}`);
  const fretAt = (f) => (v ? `grid-row:${f + 2}` : `grid-column:${f + 2}`);
  const numAt = (f) => (v ? `grid-column:1;grid-row:${f + 2}` : `grid-row:7;grid-column:${f + 2}`);
  const openAt = (line) => (v ? `grid-row:1;grid-column:${line + 2}` : `grid-row:${line + 1};grid-column:1`);
  const stringAt = (line) => (v ? `grid-column:${line + 2}` : `grid-row:${line + 1}`);

  // Frets get shorter up the neck, like the real thing.
  const frets = [];
  for (let f = 1; f <= FRETS; f++) {
    const k = Math.pow(2, -f / 12);
    frets.push(v ? `${Math.max(36, Math.round(k * 66))}px` : `${(k * 10).toFixed(3)}fr`);
  }
  els.neck.style.gridTemplateColumns = v ? '30px repeat(6, 1fr)' : ['30px', '46px', ...frets, '14px'].join(' ');
  els.neck.style.gridTemplateRows = v ? ['24px', '44px', ...frets].join(' ') : '';

  let html = '<div class="neck__board" aria-hidden="true"></div><div class="neck__nut" aria-hidden="true"></div>';
  for (let f = 1; f <= FRETS; f++) {
    html += `<div class="neck__fret" style="${fretAt(f)}" aria-hidden="true">${'<i></i>'.repeat(INLAYS[f] || 0)}</div>`;
    html += `<div class="neck__num${INLAYS[f] ? ' is-marked' : ''}" style="${numAt(f)}" aria-hidden="true">${f}</div>`;
  }
  for (let s = 0; s < 6; s++) {
    const line = v ? s : 5 - s; // flat: high e on top, like tab; upright: low E left, like a chord box
    html += `<div class="neck__open" style="${openAt(line)}">${t.names[s]}</div>`;
    html += `<div class="neck__string${s < 3 ? ' is-wound' : ''}" style="${stringAt(line)};--gauge:${(3.6 - s * 0.46).toFixed(2)}px" aria-hidden="true"></div>`;
    for (let f = 0; f <= FRETS; f++) {
      const midi = t.midi[s] + f;
      html += `<button type="button" class="spot${f === 0 ? ' spot--open' : ''}" style="${at(line, f)}" data-s="${s}" data-f="${f}" data-midi="${midi}"><span class="spot__dot"></span></button>`;
    }
  }
  els.neck.innerHTML = html;
}

const stringEl = (s) => els.neck.querySelectorAll('.neck__string')[s];

upright.addEventListener('change', () => {
  buildNeck();
  render();
});

// Only another root: the same pattern further up or down the neck (js/neck-slide.js).
const slide = createSlide(els.neck, {
  frets: FRETS,
  noteAt: (s, f) => {
    const n = currentNotes().get((state.tuning.midi[s] + f + 12) % 12);
    return n && { label: state.labels === 'notes' ? n.name : ivLabel(n.iv), root: n.iv === '1' };
  },
});

function render(by = 0) {
  endRide(); // a new root, scale or tuning: the neck lies flat again
  if (!by) slide.end();
  const notes = currentNotes();
  const root = rootName();
  const shape = chordShape();

  // Name and note table.
  els.name.textContent = state.mode === 'scale'
    ? `${root} ${SCALES[state.scale][0]}`
    : `${chordSymbol()} · ${root} ${CHORDS[state.chord][1]}`;
  const list = [...notes.values()];
  els.rowNotes.innerHTML = list.map((n) => `<td${n.iv === '1' ? ' class="is-root"' : ''}>${n.name}</td>`).join('');
  els.rowIvs.innerHTML = list.map((n) => `<td>${ivLabel(n.iv)}</td>`).join('');

  // Neck.
  for (const b of els.neck.querySelectorAll('.spot')) {
    const s = Number(b.dataset.s);
    const f = Number(b.dataset.f);
    const midi = Number(b.dataset.midi);
    const n = notes.get(midi % 12);
    const label = n ? (state.labels === 'notes' ? n.name : ivLabel(n.iv)) : '';
    // A note that joins the scale pops in, in a wave from the nut along the neck.
    if (n && !by && !b.classList.contains('is-in') && !reduceMotion.matches) {
      b.querySelector('.spot__dot').animate([{ opacity: 0, scale: 0.2 }, { opacity: 1, scale: 1 }], {
        duration: 460, delay: f * 32 + s * 10, easing: 'cubic-bezier(0.34, 1.56, 0.64, 1)', fill: 'backwards',
      });
    }
    // A note that leaves (scale to chord, a new root) shrinks away instead of vanishing.
    if (!n && !by && b.classList.contains('is-in') && !reduceMotion.matches) {
      const dot = b.querySelector('.spot__dot');
      const cs = getComputedStyle(dot);
      const ghost = dot.cloneNode(true);
      ghost.classList.add('spot__ghost');
      Object.assign(ghost.style, { background: cs.backgroundColor, color: cs.color, boxShadow: cs.boxShadow, opacity: '1' });
      b.append(ghost);
      ghost.animate([{ opacity: 1, scale: 1 }, { opacity: 0, scale: 0.2 }], { duration: 320, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' }).onfinish = () => ghost.remove();
    }
    b.classList.toggle('is-in', !!n);
    b.classList.toggle('is-root', !!n && n.iv === '1');
    b.classList.toggle('is-shape', !!shape && shape.frets[s] === f);
    b.querySelector('.spot__dot').textContent = label;
    const pitch = n ? n.name : spellAny(midi);
    b.setAttribute('aria-label', `String ${6 - s}, ${f === 0 ? 'open' : `fret ${f}`}: ${pitch}${octaveOf(midi)}${n ? ` (${ivLabel(n.iv)})` : ''}`);
  }
  if (by) slide.go(by);

  // Diatonic chords.
  const dia = diatonicChords();
  els.diatonic.hidden = !dia.length;
  els.diatonicChips.innerHTML = dia.map((c) =>
    `<button type="button" class="chip dia" data-pc="${c.pc}" data-name="${c.name}" data-chord="${c.chord}"><span class="dia__roman">${c.roman}</span>${c.name}${CHORDS[c.chord][0]}</button>`).join('');

  // Chord shape diagram.
  els.shape.hidden = state.mode !== 'chord';
  if (state.mode === 'chord') {
    els.shapeSvg.innerHTML = shape ? diagramSVG(shape.str) : '';
    els.shapeNote.textContent = shape
      ? `${chordSymbol()}: ${shape.str.replace(/x/g, '×').split('').join(' ')}`
      : state.tuningId !== 'EADGBE'
        ? 'Shapes are for standard tuning. The neck shows every chord tone in this tuning.'
        : 'No common shape for this one. The neck shows every chord tone.';
  }

  // Controls.
  els.root.value = String(state.pc);
  els.tuning.value = state.tuningId;
  for (const b of document.querySelectorAll('[data-mode]')) b.setAttribute('aria-pressed', String(b.dataset.mode === state.mode));
  for (const b of document.querySelectorAll('[data-labels]')) b.setAttribute('aria-pressed', String(b.dataset.labels === state.labels));
  els.playText.textContent = state.mode === 'scale' ? 'Play scale' : 'Strum';
  writeHash();
}

const SHARP_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const spellAny = (midi) => SHARP_NAMES[midi % 12];

// ─── Sound ───────────────────────────────────────────────────────────────

const engine = new AudioEngine();
let guitar = null;

function currentSynth() {
  guitar ||= createGuitar(engine);
  return guitar;
}

/** Synchronous, so a note on the very first click is never lost. */
function ensureAudio() {
  try {
    engine.start().catch(() => {});
    return currentSynth();
  } catch {
    return null;
  }
}

/** Schedule note-on and note-off together, so nothing can stick. */
function playNotes(list, light = true) {
  const synth = ensureAudio();
  if (!synth) return null;
  const now = engine.ctx.currentTime + 0.03;
  for (const { midi, at, dur, vel = 0.8 } of list) {
    synth.noteOn(midi, vel, now + at);
    synth.noteOff(midi, now + at + dur);
    if (light) setTimeout(() => flash(midi), at * 1000 + 30);
  }
  return now;
}

const onWall = guitarRoom(); // the guitars behind it (js/room.js)

function flash(midi) {
  onWall(midi);
  light(els.neck.querySelectorAll(`.spot[data-midi="${midi}"]`));
}

function light(spots) {
  for (const b of spots) {
    b.classList.remove('is-playing');
    void b.offsetWidth; // restart the animation
    b.classList.add('is-playing');
  }
}

// ─── The ride ────────────────────────────────────────────────────────────
// Play scale tilts the neck back until its strings run into the depth (css/fretboard.css), and
// every note comes over its own string and lands on its fret as it sounds. The notes are placed
// in the neck's own flat coordinates, so the tilt does the perspective. Any press, Escape, or a
// change to the scale lays the neck flat again.

const PLAY_ICON = els.playIcon.getAttribute('d');
const STEP = 0.3; // s from note to note
const LEAD = 1.3; // s before the first one: the neck tilts while it's on its way
const SIGHT = 1.7; // s a note is in view before it lands
let ride = null;

// The scale in one hand position: each note takes the spot nearest the last one.
function handPath(midis) {
  let last = null;
  return midis.map((m) => {
    const spots = [...els.neck.querySelectorAll(`.spot[data-midi="${m}"]`)];
    const far = (b) => (last ? Math.hypot(b.offsetLeft - last.offsetLeft, b.offsetTop - last.offsetTop) : Number(b.dataset.s));
    last = spots.sort((a, b) => far(a) - far(b))[0] || last;
    return last;
  });
}

// How to tilt it so it fills the window under the bar: turned a quarter with the nut towards
// you on a wide screen; on a phone it already stands, nut at the far end.
function tilt(spots) {
  const v = upright.matches;
  const box = els.neck.getBoundingClientRect();
  const bar = document.querySelector('.site-bar').getBoundingClientRect();
  const from = Math.max(0, bar.bottom);
  if (v) {
    const mid = spots.reduce((y, b) => y + b.offsetTop + b.offsetHeight / 2, 0) / spots.length;
    els.neck.style.transformOrigin = `50% ${mid}px`;
    const y = innerHeight * 0.6 - (box.top + mid);
    return `translate3d(0, ${y.toFixed(1)}px, 0) perspective(700px) rotateX(52deg) rotateZ(0deg) scale(1)`;
  }
  els.neck.style.transformOrigin = '50% 50%';
  const P = 1500;
  const a = (52 * Math.PI) / 180;
  const room = innerHeight - from - 24;
  let k = 1.25;
  let up;
  let down;
  do {
    k -= 0.02;
    const half = (box.width / 2) * k;
    up = (half * Math.cos(a)) / (1 + (half * Math.sin(a)) / P);
    down = (half * Math.cos(a)) / (1 - (half * Math.sin(a)) / P);
  } while (up + down > room && k > 0.4);
  const y = from + 12 + up - (box.top + box.height / 2);
  return `translate3d(0, ${y.toFixed(1)}px, 0) perspective(${P}px) rotateX(52deg) rotateZ(-90deg) scale(${k.toFixed(2)})`;
}

function startRide(midis) {
  endRide();
  slide.end();
  letWireGo();
  const spots = handPath(midis);
  const base = playNotes(midis.map((midi, i) => ({ midi, at: LEAD + i * STEP, dur: 0.55 })), false);
  const v = upright.matches;
  const gems = spots.map((spot, i) => {
    const el = document.createElement('span');
    el.className = `gem${spot.classList.contains('is-root') ? ' is-root' : ''}`;
    el.textContent = spot.textContent;
    el.setAttribute('aria-hidden', 'true');
    els.neck.append(el);
    return { el, spot, at: LEAD + i * STEP, x: spot.offsetLeft + spot.offsetWidth / 2, y: spot.offsetTop + spot.offsetHeight / 2 };
  });
  ride = { id: 0, gems };
  const me = ride;
  els.neck.style.transform = tilt(spots);
  document.body.classList.add('is-riding');
  els.playText.textContent = 'Stop';
  els.playIcon.setAttribute('d', 'M1 2h10v10H1z');

  // The audio clock decides where the notes are; between its steps the frames fill in.
  const upturn = v ? '' : 'rotate(90deg)'; // its name readable on the turned neck
  const speed = v ? 330 : 520; // px/s along the neck
  let t = 0;
  let before = performance.now();
  let stuck = 0;
  const frame = (now) => {
    if (ride !== me) return;
    const dt = Math.max(0, now - before) / 1000;
    before = now;
    if (base === null) t += dt;
    else {
      const real = engine.ctx.currentTime - base;
      stuck = engine.ctx.state === 'running' ? 0 : stuck + dt;
      if (stuck > 3) { endRide(); return; } // no sound to follow
      if (!stuck) t += dt;
      t += (real - t) * (Math.abs(real - t) > 0.1 ? 1 : 0.1);
    }
    for (const g of gems) {
      if (g.done) continue;
      const wait = g.at - t;
      if (wait <= 0) { land(g); continue; }
      if (wait > SIGHT) continue;
      const d = wait * speed;
      g.el.style.transform = `translate3d(${(v ? g.x : g.x + d).toFixed(1)}px, ${(v ? g.y - d : g.y).toFixed(1)}px, 0) ${upturn}`;
      g.el.style.opacity = Math.min(1, (SIGHT - wait) / 0.4).toFixed(2);
    }
    if (t > gems.at(-1).at + 0.7) { endRide(false); return; }
    me.id = requestAnimationFrame(frame);
  };
  me.id = requestAnimationFrame(frame);
}

function land(g) {
  g.done = true;
  onWall(Number(g.spot.dataset.midi));
  light([g.spot]);
  const at = `translate3d(${g.x}px, ${g.y}px, 0) ${upright.matches ? '' : 'rotate(90deg)'}`;
  g.el.classList.add('is-down');
  g.el.animate([{ transform: `${at} scale(1)`, opacity: 1 }, { transform: `${at} scale(2.1)`, opacity: 0 }], { duration: 420, easing: 'cubic-bezier(0.23, 1, 0.32, 1)', fill: 'forwards' });
  stringEl(Number(g.spot.dataset.s)).animate([{ background: 'var(--accent)' }, {}], { duration: 700, easing: 'ease-out' });
}

function endRide(hush = true) {
  if (!ride) return;
  cancelAnimationFrame(ride.id);
  for (const g of ride.gems) g.el.remove();
  ride = null;
  if (hush) guitar?.allNotesOff();
  els.neck.style.transform = '';
  document.body.classList.remove('is-riding');
  els.playText.textContent = state.mode === 'scale' ? 'Play scale' : 'Strum';
  els.playIcon.setAttribute('d', PLAY_ICON);
}

function playCurrent() {
  if (state.mode === 'scale') {
    // One octave up from the lowest root on the neck, and back down.
    const low = state.tuning.midi[0];
    const root = low + ((state.pc - (low % 12) + 12) % 12);
    const semis = [...SCALES[state.scale][1].map(intervalSemis), 12];
    const up = semis.map((s) => root + s);
    const run = [...up, ...up.slice(0, -1).reverse()];
    if (reduceMotion.matches) playNotes(run.map((midi, i) => ({ midi, at: i * STEP, dur: 0.55 })));
    else startRide(run);
    return;
  }
  const shape = chordShape();
  let notes;
  if (shape) {
    notes = shape.frets.map((f, s) => (f == null ? null : STANDARD.midi[s] + f)).filter((m) => m != null);
  } else {
    const root = 48 + state.pc; // around C3
    notes = intervals().map((iv) => root + intervalSemis(iv));
  }
  playNotes(notes.map((midi, i) => ({ midi, at: i * 0.03, dur: 3, vel: 0.7 })));
}

// ─── Events ──────────────────────────────────────────────────────────────

document.querySelectorAll('[data-mode]').forEach((b) => b.addEventListener('click', () => {
  if (state.mode === b.dataset.mode) return;
  state.mode = b.dataset.mode;
  buildTypeSelect();
  render();
}));

document.querySelectorAll('[data-labels]').forEach((b) => b.addEventListener('click', () => {
  state.labels = b.dataset.labels;
  render();
}));

els.root.addEventListener('change', () => {
  const by = ((Number(els.root.value) - state.pc + 17) % 12) - 5; // the short way round
  state.pc = Number(els.root.value);
  state.spelling = null;
  letWireGo();
  render(reduceMotion.matches || grip ? 0 : by);
});

els.type.addEventListener('change', () => {
  if (state.mode === 'scale') state.scale = els.type.value;
  else state.chord = els.type.value;
  state.spelling = null;
  render();
});

els.tuning.addEventListener('change', () => {
  const t = parseTuning(els.tuning.value);
  if (!t) return;
  state.tuningId = t.id;
  state.tuning = t;
  prefTuning = t.id;
  savePrefs();
  buildNeck();
  render();
});

els.play.addEventListener('click', () => (ride ? endRide() : playCurrent()));
addEventListener('keydown', (e) => { if (e.key === 'Escape') endRide(); });

// Keys play a note on click; a pointer plays it on the way down (below), so it can bend it.
els.neck.addEventListener('click', (e) => {
  const b = e.target.closest('.spot');
  if (b && e.detail === 0) playNotes([{ midi: Number(b.dataset.midi), at: 0, dur: 2 }]);
});

// ─── Bending ─────────────────────────────────────────────────────────────
// Press a note and pull the string sideways: it bends on the neck and in pitch, a whole tone for
// each string's width up to a tone and a half, and the dot names the note you've reached. Let go
// and it springs back and rings. Open strings have no finger on them, so they only ring.

const MAX_BEND = 3; // semitones
const HOLD = 3.8; // s: as long as a note rings, so there's time to bend it
let grip = null; // { id, spot, s, midi, started, voice, x, y, semis }
let wire = null; // the drawn string standing in for the straight one
let wireId = 0;

els.neck.addEventListener('pointerdown', (e) => {
  const b = e.target.closest('.spot');
  if (ride) { endRide(); return; }
  slide.end();
  if (!b || e.button || grip) return;
  letWireGo();
  const midi = Number(b.dataset.midi);
  grip = { id: e.pointerId, spot: b, s: Number(b.dataset.s), open: b.dataset.f === '0', midi, started: false, wait: 0, voice: null, x: e.clientX, y: e.clientY, semis: 0, pull: 0, label: b.querySelector('.spot__dot').textContent };
  els.neck.setPointerCapture(e.pointerId);
  // A finger may only be scrolling the page: its note waits for a tap, a hold or a bend.
  if (e.pointerType === 'mouse') pluck();
  else grip.wait = setTimeout(pluck, 110);
});

function pluck() {
  if (!grip || grip.started) return;
  clearTimeout(grip.wait);
  grip.started = true;
  const synth = ensureAudio();
  if (synth) {
    const t = engine.ctx.currentTime + 0.005;
    grip.voice = synth.noteOn(grip.midi, 0.8, t);
    synth.noteOff(grip.midi, t + HOLD); // scheduled with the note, so nothing can stick
  }
  flash(grip.midi);
}

els.neck.addEventListener('pointermove', (e) => {
  if (!grip || e.pointerId !== grip.id || grip.open) return;
  const v = upright.matches;
  const width = v ? grip.spot.offsetWidth : grip.spot.offsetHeight; // one string to the next
  const raw = v ? e.clientX - grip.x : e.clientY - grip.y;
  const d = Math.sign(raw) * Math.max(0, Math.abs(raw) - 4); // a still finger doesn't bend
  grip.pull = Math.sign(d) * Math.min(Math.abs(d), (width * MAX_BEND) / 2);
  grip.semis = (Math.abs(grip.pull) / width) * 2;
  if (grip.pull) pluck();
  if (!grip.started) return;
  if (grip.voice) guitar.bend(grip.voice, grip.semis);
  if (!grip.pull && !wire) return;
  grabWire();
  drawWire(grip.pull);
  nameBend();
});

function release(e) {
  if (!grip || e.pointerId !== grip.id) return;
  clearTimeout(grip.wait);
  if (e.type === 'pointerup') {
    pluck();
    ensureAudio(); // a phone only unlocks sound when the finger lifts
  }
  const { spot, voice, label, pull, open } = grip;
  const dot = spot.querySelector('.spot__dot');
  if (voice) guitar.bend(voice, 0);
  if (!open && spot.classList.contains('is-bent')) {
    spot.classList.remove('is-bent', 'is-there');
    dot.style.translate = '';
    dot.textContent = label;
  }
  if (!open && pull) ringWire(pull);
  grip = null;
}
els.neck.addEventListener('pointerup', release);
els.neck.addEventListener('pointercancel', release);

// The dot under the finger names the nearest note, and lights when you're on it and it's in the
// scale or chord on the neck.
function nameBend() {
  const { spot, midi, semis, pull } = grip;
  const near = Math.round(midi + semis);
  const n = currentNotes().get(near % 12);
  const dot = spot.querySelector('.spot__dot');
  spot.classList.add('is-bent');
  spot.classList.toggle('is-there', !!n && Math.abs(midi + semis - near) < 0.18);
  dot.textContent = n ? (state.labels === 'notes' ? n.name : ivLabel(n.iv)) : spellAny(near);
  dot.style.translate = upright.matches ? `${pull}px 0` : `0 ${pull}px`;
}

function grabWire() {
  if (wire && wire.s === grip.s) return;
  letWireGo();
  const el = stringEl(grip.s);
  const box = els.neck.getBoundingClientRect();
  const r = el.getBoundingClientRect();
  const b = grip.spot.getBoundingClientRect();
  const v = upright.matches;
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('class', 'neck__bend');
  svg.innerHTML = `<path stroke-width="${el.style.getPropertyValue('--gauge')}" />`;
  els.neck.append(svg);
  el.style.visibility = 'hidden';
  wire = {
    s: grip.s, el, svg, v, path: svg.firstChild,
    at: v ? r.left + r.width / 2 - box.left : r.top + r.height / 2 - box.top, // across the neck
    a: (v ? r.top - box.top : r.left - box.left), // nut end, bridge end and the finger, along it
    z: (v ? r.bottom - box.top : r.right - box.left),
    f: (v ? b.top + b.height / 2 - box.top : b.left + b.width / 2 - box.left),
  };
}

// Two straight pieces, nut to finger to bridge, rounded where the finger is.
function drawWire(d) {
  const { at, a, z, f, v, path } = wire;
  const p = (along, across) => (v ? `${across.toFixed(1)} ${along.toFixed(1)}` : `${along.toFixed(1)} ${across.toFixed(1)}`);
  const r = Math.min(14, (f - a) / 2, (z - f) / 2);
  const on = (x) => at + d * (x < f ? (x - a) / (f - a) : (z - x) / (z - f));
  path.setAttribute('d', `M${p(a, at)}L${p(f - r, on(f - r))}Q${p(f, at + d)} ${p(f + r, on(f + r))}L${p(z, at)}`);
}

function ringWire(from) {
  if (!wire) return;
  if (reduceMotion.matches) { letWireGo(); return; }
  const t0 = performance.now();
  const frame = (now) => {
    const t = Math.max(0, now - t0) / 1000;
    const amp = Math.abs(from) * Math.exp(-t * 6);
    if (amp < 0.4) { letWireGo(); return; }
    drawWire(from * Math.exp(-t * 6) * Math.cos(2 * Math.PI * 11 * t));
    wireId = requestAnimationFrame(frame);
  };
  wireId = requestAnimationFrame(frame);
}

function letWireGo() {
  cancelAnimationFrame(wireId);
  if (!wire) return;
  wire.el.style.visibility = '';
  wire.svg.remove();
  wire = null;
}

els.diatonicChips.addEventListener('click', (e) => {
  const b = e.target.closest('.dia');
  if (!b) return;
  state.mode = 'chord';
  state.pc = Number(b.dataset.pc);
  state.spelling = b.dataset.name;
  state.chord = b.dataset.chord;
  buildTypeSelect();
  render();
  playCurrent();
});

// Stop anything still ringing when the page is hidden.
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) return;
  endRide();
  guitar?.allNotesOff();
});

// ─── Start ───────────────────────────────────────────────────────────────

function applyHash() {
  readHash();
  state.tuning = parseTuning(state.tuningId) || STANDARD;
  buildSelects();
  buildTypeSelect();
  buildNeck();
  render();
}

loadPrefs();
applyHash();
// Links and back/forward change the hash without a reload.
window.addEventListener('hashchange', applyHash);

window.fretboardLab = { state, engine, get grip() { return grip; }, get ride() { return ride; }, slide, get guitar() { return guitar; }, playCurrent };
