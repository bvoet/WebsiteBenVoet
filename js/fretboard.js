// FB-8: scales and chords on a guitar neck, in any tuning.
// The neck is that of Ben's own Thinline, on the bench in the guitar shop (js/turn.js, tools/street/
// stage_fretboard.py): its real frets, string spacing and gauges in millimetres. The page draws the
// strings over it, so they can bend. Notes play as a plucked string (guitar-pluck.js) through AudioEngine.

import { TUNINGS, STANDARD, ROOTS, parseTuning, tuningLabel, pitchClass, spell, intervalSemis, bestRoot, octaveOf } from './music.js';
import { libraryFingering, diagramSVG, parseFret } from '../songx/js/chords.js';
import { AudioEngine } from './engine/audio-engine.js';
import { createGuitar } from './guitar-pluck.js?v=20261224a';
import { createSlide } from './neck-slide.js?v=20261228b';
import { clamp, createStage, mix } from './turn.js?v=20261229g';

const $ = (id) => document.getElementById(id);
const els = {
  root: $('root'), type: $('type'), typeLabel: $('type-label'), tuning: $('tuning'),
  name: $('name'), rowNotes: $('row-notes'), rowIvs: $('row-ivs'),
  neck: $('neck'), play: $('play'), playText: $('play-text'), playIcon: document.querySelector('.fb__play-icon path'),
  diatonic: $('diatonic'), diatonicChips: $('diatonic-chips'),
  shape: $('shape'), shapeNote: $('shape-note'), sheet: $('sheet'),
};

const FRETS = 15;
const INLAYS = new Set([3, 5, 7, 9, 12, 15]);
const straight = location.hash.length > 1; // a link to a scale or chord: straight to the neck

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

// The guitar in millimetres, as tools/street/axe.py builds it: along the neck from the nut, across it
// from the middle (the thin strings are the positive side). A narrow window looks at it from the
// side, nut on top; the same guitar, the same camera, a quarter turn further.
const upright = matchMedia('(max-width: 1099px)');
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
const SCALE = 648; // nut to bridge
const HEAD = 30; // of the headstock, for the open strings
const LAST = 500; // from here on the picture has the strings itself
const HALF = 34; // the neck's own box, either side of the middle
const GAUGE = [1.16, 0.92, 0.68, 0.43, 0.33, 0.26];
const fretAt = (n) => SCALE * (1 - 2 ** (-n / 12));
const midOf = (f) => (f < 0.5 ? mix(-13, fretAt(1) / 2, clamp(f, -0.5, 1)) : (fretAt(f - 1) + fretAt(f)) / 2); // in between and past the ends as well
const across = (s, a) => mix(-17.4 + 6.96 * s, (s - 2.5) * 10.8, clamp(a / SCALE, 0, 1));
const mm = (v) => `calc(${v.toFixed(2)}px * var(--s))`;
const flat = () => !upright.matches;
// A place on the neck, in the box's own millimetres from its top left.
const spotAt = (a, c) => (flat() ? [a + HEAD, HALF - c] : [HALF + c, a + HEAD]);

let wires = []; // a string each: draw(d) pulls it aside by d(a) millimetres

function buildNeck() {
  const t = state.tuning;
  const v = !flat();
  els.neck.classList.toggle('is-vertical', v);
  const [w, h] = v ? [2 * HALF, HEAD + LAST] : [HEAD + LAST, 2 * HALF];
  let html = `<svg class="neck__strings" viewBox="0 0 ${w} ${h}" aria-hidden="true">${GAUGE.map((g, s) => `<g class="neck__string${s < 3 ? ' is-wound' : ''}" style="--gauge:${g}"><path class="wire__shade"/><path class="wire__body"/><path class="wire__light"/>${s < 3 ? '<path class="wire__wound"/>' : ''}</g>`).join('')}</svg>`;
  for (let f = 1; f <= FRETS; f++) {
    const [x, y] = spotAt(midOf(f), -31);
    html += `<div class="neck__num${INLAYS.has(f) ? ' is-marked' : ''}" style="left:${mm(x)};top:${mm(y)}" aria-hidden="true">${f}</div>`;
  }
  for (let s = 0; s < 6; s++) {
    for (let f = 0; f <= FRETS; f++) {
      const midi = t.midi[s] + f;
      const [a, b] = f ? [fretAt(f - 1), fretAt(f)] : [-23, -3];
      const m = midOf(f);
      const gap = across(1, m) - across(0, m);
      const [x, y] = spotAt(a, across(s, m) + (v ? -gap / 2 : gap / 2));
      const size = v ? [gap, b - a] : [b - a, gap];
      html += `<button type="button" class="spot${f === 0 ? ' spot--open' : ''}" style="left:${mm(x)};top:${mm(y)};width:${mm(size[0])};height:${mm(size[1])}" data-s="${s}" data-f="${f}" data-midi="${midi}"><span class="spot__dot"></span></button>`;
    }
  }
  els.neck.innerHTML = html;
  wires = [...els.neck.querySelectorAll('.neck__string')].map((g, s) => {
    const paths = [...g.children];
    const thick = GAUGE[s];
    return {
      draw(d = null) {
        const n = d ? 60 : 1;
        let line = '';
        for (let i = 0; i <= n; i++) {
          const a = -0.5 + ((LAST + 0.5) * i) / n;
          const [x, y] = spotAt(a, across(s, a));
          const o = d ? d(a) : 0;
          line += `${i ? 'L' : 'M'}${(v ? x + o : x).toFixed(3)} ${(v ? y : y + o).toFixed(3)}`;
        }
        for (const p of paths) p.setAttribute('d', line);
        paths[0].setAttribute('transform', v ? 'translate(1.5 0.7)' : 'translate(0.7 1.5)');
        paths[2].setAttribute('transform', v ? `translate(${-thick * 0.2} 0)` : `translate(0 ${-thick * 0.2})`);
      },
    };
  });
  for (const w_ of wires) w_.draw();
}

const stringEl = (s) => els.neck.querySelectorAll('.neck__string')[s];

upright.addEventListener('change', () => location.reload()); // the other side of the bench is another picture

// Only another root: the same pattern further up or down the neck (js/neck-slide.js).
const slide = createSlide(els.neck, {
  frets: FRETS,
  scale: () => stage.s,
  place: (s, f) => { const a = midOf(f); return { a, at: spotAt(a, across(s, a)) }; },
  draw: (s, d) => wires[s].draw(d),
  end: LAST,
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
    b.querySelector('.spot__dot').textContent = label || (f === 0 ? spellAny(midi) : ''); // the headstock keeps the names of its strings
    const pitch = n ? n.name : spellAny(midi);
    b.setAttribute('aria-label', `String ${6 - s}, ${f === 0 ? 'open' : `fret ${f}`}: ${pitch}${octaveOf(midi)}${n ? ` (${ivLabel(n.iv)})` : ''}`);
  }
  if (by) slide.go(by);

  // Diatonic chords.
  const dia = diatonicChords();
  els.diatonic.hidden = !dia.length;
  els.diatonicChips.innerHTML = dia.map((c) =>
    `<button type="button" class="dia" data-pc="${c.pc}" data-name="${c.name}" data-chord="${c.chord}"><span class="dia__roman">${c.roman}</span>${c.name}${CHORDS[c.chord][0]}</button>`).join('');

  // The common shape, drawn on the paper.
  els.shape.hidden = !shape;
  els.shape.innerHTML = shape ? diagramSVG(shape.str) : '';
  els.shapeNote.hidden = state.mode !== 'chord' || !!shape;
  els.shapeNote.textContent = state.tuningId !== 'EADGBE' ? 'Shapes are for standard tuning' : 'No common shape for this one';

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

function flash(midi) {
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
// Play scale takes the camera down until the strings run away from you into the shop (js/turn.js,
// look()), and every note comes over its own string and lands on its fret as it sounds. The notes
// are placed on the neck itself, so the camera does the perspective. Any press, Escape, or a change
// to the scale takes you back above the neck.

const PLAY_ICON = els.playIcon.getAttribute('d');
const STEP = 0.3; // s from note to note
const LEAD = 1.9; // s before the first one: the camera goes down while it's on its way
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

function startRide(midis) {
  endRide();
  slide.end();
  letWireGo();
  const spots = handPath(midis);
  const base = playNotes(midis.map((midi, i) => ({ midi, at: LEAD + i * STEP, dur: 0.55 })), false);
  const v = !flat();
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
  stage.go('look');
  document.body.classList.add('is-riding');
  els.playText.textContent = 'Stop';
  els.playIcon.setAttribute('d', 'M1 2h10v10H1z');

  // The audio clock decides where the notes are; between its steps the frames fill in.
  const upturn = v ? '' : 'rotate(90deg)'; // its name readable on the turned neck
  const speed = 150 * stage.s; // px/s along the neck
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
  light([g.spot]);
  const at = `translate3d(${g.x}px, ${g.y}px, 0) ${flat() ? 'rotate(90deg)' : ''}`;
  g.el.classList.add('is-down');
  g.el.animate([{ transform: `${at} scale(1)`, opacity: 1 }, { transform: `${at} scale(2.1)`, opacity: 0 }], { duration: 420, easing: 'cubic-bezier(0.23, 1, 0.32, 1)', fill: 'forwards' });
  stringEl(Number(g.spot.dataset.s)).children[1].animate([{ stroke: '#ffd9a0' }, {}], { duration: 700, easing: 'ease-out' });
}

function endRide(hush = true) {
  if (!ride) return;
  cancelAnimationFrame(ride.id);
  for (const g of ride.gems) g.el.remove();
  ride = null;
  if (hush) guitar?.allNotesOff();
  stage.go('neck');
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
  const v = !flat();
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
  drawWire(grip.pull / stage.s);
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
  if (!open && pull) ringWire(pull / stage.s);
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
  dot.style.translate = flat() ? `0 ${pull}px` : `${pull}px 0`;
}

function grabWire() {
  if (wire && wire.s === grip.s) return;
  letWireGo();
  wire = { s: grip.s, at: midOf(Number(grip.spot.dataset.f)) };
}

// Two straight pieces, nut to finger to bridge.
function drawWire(d) {
  const { s, at } = wire;
  wires[s].draw((a) => d * (a < at ? Math.max(0, a) / at : (LAST - a) / (LAST - at)));
}

function ringWire(from) {
  if (!wire) return;
  if (reduceMotion.matches) { letWireGo(); return; }
  const t0 = performance.now();
  const frame = (now) => {
    const t = Math.max(0, now - t0) / 1000;
    const amp = Math.abs(from) * Math.exp(-t * 6);
    if (amp < 0.1) { letWireGo(); return; }
    drawWire(from * Math.exp(-t * 6) * Math.cos(2 * Math.PI * 11 * t));
    wireId = requestAnimationFrame(frame);
  };
  wireId = requestAnimationFrame(frame);
}

function letWireGo() {
  cancelAnimationFrame(wireId);
  if (!wire) return;
  wires[wire.s]?.draw();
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

const v = !flat();
document.body.classList.toggle('is-upright', v);
if (v) $('bench').append(els.sheet, els.diatonic); // on a phone the paper lies under the guitar
const over = { x: 7.46, h: 1.92, pitch: -90, f: 2250, shift: 0 }; // straight above it
const stage = createStage($('stage'), {
  shop: v ? 'fretboard-v' : 'fretboard',
  v: 2,
  from: { x: 7, z: 9.35, h: 1.6, yaw: -90, f: 900, shift: -98 / 1600 },
  places: {
    neck: {
      cam: v ? { ...over, z: 9.213, yaw: 0 } : { ...over, z: 9.1, yaw: -90 }, d: 0.9,
      geo: v ? { w: 640, y0: -340, y1: 140, cy: 0, mid: 0 } : { w: 640, y0: -150, y1: 110, cy: 0, mid: 0 }, under: v ? 18 : 8,
      fit: (w) => (v ? clamp(w / 105, 3, 4.6) : w / 455),
    },
    look: { cam: v ? { x: 7.46, z: 8.848, h: 1.36, yaw: 0, pitch: -45, f: 1300 } : { x: 7.46, z: 9.408, h: 1.16, yaw: -180, pitch: -32, f: 950 } },
  },
  straight: () => straight,
  landed: () => setTimeout(() => stage.prepare('look'), 3000),
  leaving: async () => { endRide(); },
});

loadPrefs();
applyHash();
window.fretLab = { stage, state };
// Links and back/forward change the hash without a reload.
window.addEventListener('hashchange', applyHash);

window.fretboardLab = { state, engine, get grip() { return grip; }, get ride() { return ride; }, slide, get guitar() { return guitar; }, playCurrent };
