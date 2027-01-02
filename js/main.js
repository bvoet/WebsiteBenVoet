import { AudioEngine } from './engine/audio-engine.js';
import { INSTRUMENTS, byId } from './synths/index.js?v=20261220a';
import { FX_LAYOUT, defaultParams, sanitizePatch, diffPatch } from './synths/params.js';
import { SHAPES } from './synths/wavetable.js';
import { Control } from './ui/control.js?v=20270102a';
import { Selector } from './ui/selector.js';
import { WaveEditor } from './ui/wave-editor.js';
import { PianoKeyboard, ComputerKeys } from './ui/keyboard.js';
import { Scope } from './ui/scope.js?v=20261226a';
import { stretchable } from './ui/stretch.js?v=20261224a';
import { along } from './ui/along.js?v=20261228a';
import { createStage } from './turn.js?v=20261230k';
import { midiSupported, connectMidi } from './ui/midi.js';
import { connectGuitar, listInputs, openInput } from './ui/guitar.js?v=20261220a';
import { SequencerPanel } from './ui/sequencer.js?v=20270102a';
import { Transport, sanitizePattern, emptyDrums, emptyMelodic, patternIsEmpty } from './seq/transport.js';
import {
  loadUserPresets, saveUserPresets, encodeShare, decodeShare,
  loadPattern, savePattern, loadLastInstrument, saveLastInstrument,
} from './ui/presets.js';
import { noteName } from './ui/format.js';

const $ = (sel) => document.querySelector(sel);
const MATCH_URL = 'https://benvoet-tone.voetben.workers.dev/synth';

const engine = new AudioEngine();

// ─── Per-instrument state ─────────────────────────────────────────────────

/** id → { def, synth, presetName, modified, userPresets, track } */
const instruments = new Map();

function defaultPattern(def) {
  if (!def.drums) return emptyMelodic();
  // A simple groove so DR-5 does something the first time you press Play.
  const p = emptyDrums();
  for (const i of [0, 8, 10]) p.rows[0][i] = 1; // kick
  for (const i of [4, 12]) p.rows[2][i] = 2; // snare (accented)
  for (let i = 0; i < 16; i += 2) p.rows[6][i] = i % 4 ? 1 : 2; // closed hat
  p.rows[10][14] = 1; // open hat
  return p;
}

for (const def of INSTRUMENTS) {
  const stored = loadPattern(def.id);
  const pattern = stored ? sanitizePattern(stored, !!def.drums) : defaultPattern(def);
  instruments.set(def.id, {
    def,
    synth: def.create(),
    presetName: def.PRESETS[0].name,
    modified: false,
    userPresets: loadUserPresets(def.id),
    track: { id: def.id, drums: !!def.drums, pattern },
  });
}

let cur = null; // current instrument state
let stage = null; // the camera (js/turn.js)

/** The instrument's engine object, attached to the audio graph if possible. */
function getSynth(id, attach = true) {
  const s = instruments.get(id);
  if (!s) return null;
  if (!s.synth.ctx && attach && engine.ctx) {
    s.synth.attach(engine);
    s.synth.onVoiceCount = (n) => {
      if (s === cur) {
        uiState.voices = n;
        renderStatus();
      }
    };
  }
  return s.synth.ctx ? s.synth : null;
}

// ─── Panel ────────────────────────────────────────────────────────────────

let controls = new Map();
const paramSection = new Map();

function buildPanel() {
  const panel = $('#panel');
  panel.innerHTML = '';
  controls = new Map();
  paramSection.clear();
  const { def, synth } = cur;

  for (const sec of [...def.LAYOUT, ...FX_LAYOUT]) {
    const el = document.createElement('section');
    el.className = `module${sec.wide ? ' module--wide' : ''}`;
    el.setAttribute('aria-label', sec.title);
    const h = document.createElement('h2');
    h.className = 'module__title';
    h.textContent = sec.title;
    const selects = document.createElement('div');
    selects.className = 'module__selects';
    const body = document.createElement('div');
    body.className = 'module__body';

    for (const key of sec.keys) {
      const pd = def.PARAMS[key];
      const ctlDef = { ...pd, ariaLabel: pd.ariaLabel || `${sec.title} ${pd.label}` };
      paramSection.set(key, sec.title);
      const onChange = (v) => {
        synth.set(key, v);
        markModified();
      };
      const Cls = pd.type === 'select' ? Selector : pd.type === 'wave' ? WaveEditor : Control;
      const ctl = new Cls(ctlDef, synth.params[key], onChange, onTouch);
      ctl.key = key;
      controls.set(key, ctl);
      (pd.type === 'select' ? selects : body).append(ctl.el);
    }
    if (sec.source) selects.prepend(vocoderPicker());
    el.append(h);
    if (selects.children.length) el.append(selects);
    el.append(body);
    panel.append(el);
  }
}

// ─── Instrument tabs & switching ──────────────────────────────────────────

const tabs = $('#rack-tabs');
for (const def of INSTRUMENTS) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'rack-tab';
  b.dataset.id = def.id;
  b.innerHTML = `<b>${def.model}</b> ${def.name}`;
  b.addEventListener('click', () => switchInstrument(def.id));
  tabs.append(b);
}

function switchInstrument(id, { keepHash = false } = {}) {
  const next = instruments.get(id);
  if (!next || next === cur) return;
  if (cur) {
    releaseHeld();
    cur.synth.setSustain(false); // a pedal-up would otherwise go to the new instrument
    cur.synth.allNotesOff();
  }
  const order = [...instruments.keys()];
  const dir = order.indexOf(id) < order.indexOf(cur?.def.id) ? -1 : 1;
  const walk = cur && stage?.there ? along($('#rig'), dir) : null;
  cur = next;
  $('#rig').dataset.synth = id;
  stage?.dress();
  saveLastInstrument(id);

  for (const b of tabs.children) {
    const on = b.dataset.id === id;
    b.classList.toggle('is-active', on);
    if (on) b.setAttribute('aria-current', 'page');
    else b.removeAttribute('aria-current');
  }
  $('#brand-model').textContent = cur.def.model;
  $('#brand-sub').textContent = cur.def.subtitle;
  $('.synth').setAttribute('aria-label', `${cur.def.model} ${cur.def.subtitle}`);
  document.title = `${cur.def.model} ${cur.def.name} — Synth Lab — Ben Voet`;

  getSynth(id); // attach now if audio is already running
  uiState.voices = cur.synth.activeVoices;
  renderPresetList();
  renderPresetName();
  renderMatchLock();
  piano.setLabels(cur.def.drums ? (n) => cur.def.KIT[n % 12].short : null);
  buildPanel();
  seq.setInstrument(cur.def);
  if (stage) stage.lay();
  walk?.();
  setTimeout(() => stage?.prepare('room'), 1500);
  renderStatus();
  if (!keepHash && location.hash) history.replaceState(null, '', location.pathname + location.search);
  flash(`${cur.def.model} ${cur.def.name}`.toUpperCase());
}

// ─── LCD ──────────────────────────────────────────────────────────────────

const lcd = { preset: $('#lcd-preset'), param: $('#lcd-param'), status: $('#lcd-status') };
const uiState = { midiNames: null, voices: 0 };

function onTouch(ctl) {
  const label = ctl.def.label.replace('→ ', '>');
  showParam(`${shortSection(paramSection.get(ctl.key) || '')} ${label}`, ctl.text);
}

function shortSection(s) {
  return s
    .toUpperCase()
    .replace('OSCILLATOR ', 'OSC')
    .replace('MODULATOR ', 'MOD')
    .replace(/(\w)\w* ENV$/, '$1.ENV')
    .replace('HATS & CYMBAL', 'HATS')
    .replace('PITCH & FILTER', 'P/F');
}

function showParam(name, value) {
  lcd.param.title = '';
  lcd.param.innerHTML = '';
  const a = document.createElement('span');
  a.textContent = name.toUpperCase();
  const b = document.createElement('span');
  b.className = 'lcd__val';
  b.textContent = value;
  lcd.param.append(a, b);
}

function flash(msg) {
  showParam(msg, '');
  lcd.param.title = msg;
}

function renderPresetName() {
  lcd.preset.textContent = `${cur.presetName}${cur.modified ? ' *' : ''}`;
}

function renderStatus() {
  if (!cur) return;
  const midi = uiState.midiNames == null ? '' : uiState.midiNames.length ? ' MIDI●' : ' MIDI○';
  const [lo] = keys.range;
  const play = transport.playing ? `  ▶${Math.round(transport.bpm)}` : '';
  const arp = transport.arp.enabled ? '  ARP' : '';
  lcd.status.textContent = `OCT ${noteName(lo)}  VEL ${Math.round(keys.velocity * 100)}  VOX ${uiState.voices}${midi}${cur.synth.sustain ? '  SUS' : ''}${arp}${play}`;
}

function markModified() {
  if (!cur.modified) {
    cur.modified = true;
    renderPresetName();
  }
}

// ─── Audio start / power ──────────────────────────────────────────────────

const powerBtn = $('#power');
let poweredAt = -1;

const REDUCE = matchMedia('(prefers-reduced-motion: reduce)').matches;

function setPowered(on) {
  // Powering up, the display flickers on like an old screen warming up.
  if (on && !document.body.classList.contains('is-powered') && !REDUCE) {
    $('.lcd').animate([
      { opacity: 0.15 }, { opacity: 0.9, offset: 0.12 }, { opacity: 0.3, offset: 0.2 },
      { opacity: 1, offset: 0.34 }, { opacity: 0.55, offset: 0.42 }, { opacity: 1 },
    ], { duration: 620, easing: 'linear' });
  }
  document.body.classList.toggle('is-powered', on);
  powerBtn.setAttribute('aria-pressed', String(on));
}

/** Synchronous so a note played as the very first gesture is never lost or stuck. */
function ensureAudio() {
  if (engine.running) return true;
  try {
    const first = !engine.ctx;
    engine
      .start()
      .then(() => setPowered(true))
      .catch((err) => {
        console.error(err);
        flash('AUDIO BLOCKED');
      });
    if (first) scope.setAnalyser(engine.analyser);
    getSynth(cur.def.id);
    poweredAt = performance.now();
    return true;
  } catch (err) {
    console.error(err);
    flash('AUDIO UNAVAILABLE');
    return false;
  }
}

// Unlock audio on the first gesture anywhere. Some browsers (iOS Safari) only
// accept touchend/click as an unlocking gesture, so keep listening on all of
// them until the context is actually running.
const UNLOCK_EVENTS = ['pointerdown', 'keydown', 'touchend', 'click'];
const unlock = () => {
  ensureAudio();
  engine.ctx?.resume().then(() => {
    if (engine.running) UNLOCK_EVENTS.forEach((t) => window.removeEventListener(t, unlock, true));
  });
};
UNLOCK_EVENTS.forEach((t) => window.addEventListener(t, unlock, true));

powerBtn.addEventListener('click', async () => {
  // If this very click just switched audio on, don't immediately switch it off.
  if (performance.now() - poweredAt < 600) return;
  if (engine.running) {
    allOff();
    if (transport.playing) seq.togglePlay();
    await engine.stop();
    setPowered(false);
    flash('POWER OFF');
  } else {
    ensureAudio();
  }
});

// ─── Notes ────────────────────────────────────────────────────────────────
// Every note source (mouse, computer keys, MIDI) goes through these two.

let lastNote = 48;

function noteOn(note, vel) {
  piano.light(note, true);
  if (!ensureAudio()) return;
  const synth = getSynth(cur.def.id);
  if (!cur.def.drums) lastNote = note;
  if (seq.rec) seq.record(note, vel);
  if (transport.arp.enabled && !cur.def.drums) {
    transport.arp.press(note, vel);
    transport.wakeArp();
  } else {
    synth.noteOn(note, vel);
  }
  const label = cur.def.drums ? cur.def.KIT[note % 12].name.toUpperCase() : `NOTE ${noteName(note)}`;
  showParam(label, `VEL ${Math.round(vel * 127)}`);
}

function noteOff(note) {
  piano.light(note, false);
  if (transport.arp.enabled && !cur.def.drums) {
    transport.arp.release(note);
    return;
  }
  cur.synth.noteOff(note);
}

/** Let go of everything the player is holding (not the sequencer). */
function releaseHeld() {
  stretch.drop();
  piano.releaseAll();
  keys.releaseAll();
  const arp = transport.arp;
  arp.down.clear();
  if (!arp.latch) arp.notes = [];
}

function allOff() {
  releaseHeld();
  cur.synth.allNotesOff();
}

const piano = new PianoKeyboard($('#piano'), { lo: 36, hi: 84, onNoteOn: noteOn, onNoteOff: noteOff });
// On load a glissando runs up the keys, so the keyboard reads as playable. Seen, not heard.
if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
  $('#piano').querySelectorAll('.key').forEach((k) => k.animate(
    [{ transform: 'none' }, { transform: 'translateY(4px)', filter: 'brightness(0.8)' }, { transform: 'none' }],
    { duration: 240, delay: 500 + (Number(k.dataset.note) - 36) * 16, easing: 'ease-in-out' },
  ));
}

const keys = new ComputerKeys({
  onNoteOn: noteOn,
  onNoteOff: noteOff,
  onOctave: () => {
    piano.markRange(...keys.range);
    revealRange('smooth');
    renderStatus();
  },
  onSustain: (on) => {
    cur.synth.setSustain(on);
    renderStatus();
  },
});
piano.markRange(...keys.range);

// On narrow screens, keep the computer-keyboard range in view.
function revealRange(behavior = 'auto') {
  const scroller = $('.kbd-scroll');
  const first = $('#piano .key.in-range');
  if (!scroller || !first || scroller.scrollWidth <= scroller.clientWidth) return;
  scroller.scrollTo({ left: first.offsetLeft - 24, behavior });
}
requestAnimationFrame(() => revealRange());
let resizeTimer = 0;
window.addEventListener('resize', () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => revealRange(), 150);
});

// Never leave notes hanging when the page loses focus.
window.addEventListener('blur', () => {
  allOff();
  for (const s of instruments.values()) s.synth.setSustain(false);
  renderStatus();
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden) allOff();
});

$('#oct-down').addEventListener('click', () => keys.shiftOctave(-1));
$('#oct-up').addEventListener('click', () => keys.shiftOctave(1));
$('#panic').addEventListener('click', () => {
  if (!REDUCE) {
    $('#panic').animate([{ translate: '0' }, { translate: '-5px' }, { translate: '5px' }, { translate: '-3px' }, { translate: '2px' }, { translate: '0' }], { duration: 360, easing: 'ease-out' });
  }
  releaseHeld();
  transport.arp.clear();
  if (transport.playing) seq.togglePlay();
  for (const s of instruments.values()) s.synth.panic();
  renderStatus();
  flash('ALL NOTES OFF');
});

// Performance wheels
const bend = new Control(
  { label: 'Bend', min: -1, max: 1, def: 0, kind: 'wheel', bipolar: true, spring: true, format: (v) => `${v > 0 ? '+' : ''}${(v * 2).toFixed(2)} st` },
  0,
  (v) => cur.synth.setPitchBend(v),
);
const mod = new Control({ label: 'Mod', min: 0, max: 1, def: 0, kind: 'wheel', format: (v) => `${Math.round(v * 100)}%` }, 0, (v) => cur.synth.setModWheel(v));
$('#wheels').append(bend.el, mod.el);

// ─── Sequencer ────────────────────────────────────────────────────────────

const transport = new Transport({
  // Use the context as soon as it exists: events scheduled while it is still
  // resuming simply play once it runs (so the very first Play click works).
  getCtx: () => engine.ctx,
  getTracks: () => [...instruments.values()].map((s) => s.track),
  resolve: (id, attach) => getSynth(id, attach),
  getCurrent: () => getSynth(cur.def.id),
  onStep: (s, t) => {
    seq.onStep(s, t, engine.ctx ? engine.ctx.currentTime : 0);
    if (s < 0) renderStatus();
  },
});

let saveTimer = 0;
const seq = new SequencerPanel($('#seq'), {
  transport,
  instruments: INSTRUMENTS,
  getTrack: (id) => instruments.get(id).track,
  onPatternChange: () => {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      for (const [id, s] of instruments) savePattern(id, s.track.pattern);
    }, 300);
  },
  preview: (note, vel) => {
    const s = getSynth(cur.def.id);
    if (!s) return;
    s.noteOn(note, vel);
    s.noteOff(note, s.ctx.currentTime + 0.25);
  },
  ensureAudio,
  flash: (m) => {
    flash(m);
    renderStatus();
  },
  onArpChange: () => {
    allOff();
    renderStatus();
    flash(transport.arp.enabled ? 'ARP ON' : 'ARP OFF');
  },
});

// ─── Scope ────────────────────────────────────────────────────────────────

const scope = new Scope($('#scope'));

// Grab the wave on the display and stretch it: wider is lower. It bends what's sounding, or
// plays the last note again while you hold it.
let stretchNote = null;
const stretch = stretchable(scope, {
  grab() {
    if (cur.def.drums) return false;
    if (cur.synth.voices.some((v) => !v.released)) return true; // one fading out doesn't count
    stretchNote = lastNote;
    noteOn(stretchNote, 0.8);
    return true;
  },
  bend(semis) {
    cur.synth.setPitchBend(semis / 2); // the wheel's 1 is two semitones
    if (scope.grip != null) showParam('Stretch', `${semis > 0 ? '+' : ''}${semis.toFixed(1)} st`);
  },
  release() {
    if (stretchNote == null) return;
    const note = stretchNote;
    stretchNote = null;
    noteOff(note);
  },
});
$('#scope-mode').addEventListener('click', (e) => {
  const m = scope.toggleMode();
  e.currentTarget.textContent = m === 'scope' ? 'Scope' : 'Spectrum';
  e.currentTarget.setAttribute('aria-label', `Display mode: ${m}`);
});

// ─── MIDI ─────────────────────────────────────────────────────────────────

const midiBtn = $('#midi');
if (!midiSupported) {
  midiBtn.disabled = true;
  midiBtn.title = 'Web MIDI is not supported in this browser (try Chrome, Edge or Firefox)';
} else {
  midiBtn.addEventListener('click', async () => {
    try {
      await connectMidi({
        noteOn,
        noteOff,
        pitchBend: (v) => {
          cur.synth.setPitchBend(v);
          bend.set(v, false);
        },
        modWheel: (v) => {
          cur.synth.setModWheel(v);
          mod.set(v, false);
        },
        sustain: (on) => {
          cur.synth.setSustain(on);
          renderStatus();
        },
        allOff,
        onDevices: (names) => {
          uiState.midiNames = names;
          midiBtn.classList.toggle('is-on', names.length > 0);
          flash(names.length ? `MIDI: ${names[0]}` : 'NO MIDI DEVICES');
          renderStatus();
        },
      });
    } catch {
      flash('MIDI ACCESS DENIED');
    }
  });
}

// ─── Guitar in ────────────────────────────────────────────────────────────
// An audio input (best a cable into an interface), one note at a time, through the same
// noteOn / noteOff. The chosen input is remembered.

const guitarBtn = $('#guitar');
const guitarIn = $('#guitar-input');
const INPUT_KEY = 'synthlab.guitarInput';
let guitar = null;
let guitarRun = 0; // a newer start or a stop wins over a start still waiting for its input

function savedInput() {
  try {
    return localStorage.getItem(INPUT_KEY) || '';
  } catch {
    return '';
  }
}

// "Default - Line (Valeton GP-200)" → "GP-200 · Line · default": the device first, to fit the narrow picker.
function inputName(label) {
  const role = /^(Default|Communications) - /.exec(label)?.[1].toLowerCase();
  const rest = label.replace(/^(Default|Communications) - /, '');
  const m = /^(.*?)\s*\(([^)]+)\)$/.exec(rest);
  return [(m ? m[2] : rest).replace(/^Valeton /, ''), m?.[1], role].filter(Boolean).join(' · ');
}

function stopGuitar() {
  guitarRun++;
  guitar?.stop();
  guitar = null;
  guitarBtn.classList.remove('is-on');
  guitarBtn.setAttribute('aria-pressed', 'false');
  guitarIn.hidden = true;
}

async function startGuitar(source = null, deviceId = savedInput()) {
  if (!ensureAudio()) return;
  stopGuitar();
  const run = guitarRun;
  let g;
  try {
    g = await connectGuitar(engine.ctx, { noteOn, noteOff }, { source, deviceId });
  } catch (err) {
    if (run === guitarRun) flash(!navigator.mediaDevices ? 'NO INPUT (USE HTTPS)' : err?.name === 'NotAllowedError' ? 'INPUT ACCESS BLOCKED' : 'NO GUITAR INPUT');
    return;
  }
  if (run !== guitarRun) return g.stop();
  guitar = g;
  guitarBtn.classList.add('is-on');
  guitarBtn.setAttribute('aria-pressed', 'true');
  if (source) return;
  const inputs = await listInputs().catch(() => []);
  if (run !== guitarRun) return;
  // The first time, take a GP-200 or Micro Plus over the default input if one is plugged in.
  const unit = !deviceId && inputs.find((d) => /gp-?200|valeton|mustang/i.test(d.label));
  if (unit && unit.deviceId !== g.deviceId) return startGuitar(null, unit.deviceId);
  guitarIn.replaceChildren(...inputs.map((d, i) => {
    const o = new Option(inputName(d.label) || `Input ${i + 1}`, d.deviceId);
    o.title = d.label;
    return o;
  }));
  guitarIn.title = g.label;
  guitarIn.value = g.deviceId;
  guitarIn.hidden = inputs.length < 2;
  flash(`IN ${(g.label || 'default input').toUpperCase().slice(0, 22)}`);
}

guitarBtn.addEventListener('click', () => (guitar ? stopGuitar() : startGuitar()));
guitarIn.addEventListener('change', () => {
  try {
    localStorage.setItem(INPUT_KEY, guitarIn.value);
  } catch {
    /* private mode: just not remembered */
  }
  guitarIn.blur(); // hand the keyboard back to playing
  startGuitar(null, guitarIn.value);
});
// Let go of the mic when the tab is hidden, like the tuner.
document.addEventListener('visibilitychange', () => {
  if (document.hidden) stopGuitar();
});

// ─── Vocoder modulator ────────────────────────────────────────────────────
// VC-6's modulator: the built-in talker, or an audio input (a mic for your voice, or the guitar
// through its interface). The input only reaches the filter bank's analysis side, never the
// speakers. It's page state, not patch state, so a preset or share link never asks for the mic.

const VOC = 'vc6';
const VOC_KEY = 'synthlab.vocoderInput';
let vocIn = null; // { source, stream, deviceId, label, test }
let vocRun = 0;
let vocInputs = [];
let vocSel = null; // the picker in the current panel

function vocoderPicker() {
  const wrap = document.createElement('div');
  wrap.className = 'ctl ctl--select';
  const label = document.createElement('div');
  label.className = 'ctl__label';
  label.textContent = 'Source';
  vocSel = document.createElement('select');
  vocSel.className = 'hw-select hw-select--mod';
  vocSel.setAttribute('aria-label', 'Modulator source');
  vocSel.title = 'Talker is built in. Pick an input for your voice or guitar; wear headphones so the speakers don\'t feed the mic';
  vocSel.addEventListener('change', () => {
    const v = vocSel.value;
    vocSel.blur(); // hand the keyboard back to playing
    if (v === 'test') return;
    if (!v) return stopVocoderInput(true);
    try {
      localStorage.setItem(VOC_KEY, v);
    } catch {
      /* private mode: just not remembered */
    }
    startVocoderInput(v === 'default' ? '' : v);
  });
  wrap.append(label, vocSel);
  renderVocoderPicker();
  return wrap;
}

function renderVocoderPicker() {
  if (!vocSel) return;
  const opts = [new Option('Talker (built in)', '')];
  if (vocIn?.test) opts.push(new Option('Test tone', 'test'));
  if (vocInputs.length) {
    vocInputs.forEach((d, i) => {
      const o = new Option(inputName(d.label) || `Input ${i + 1}`, d.deviceId);
      o.title = d.label;
      opts.push(o);
    });
  } else {
    opts.push(new Option('Microphone', 'default'));
  }
  const want = vocIn ? (vocIn.test ? 'test' : vocIn.deviceId) : '';
  if (vocIn && !opts.some((o) => o.value === want)) opts.push(new Option(inputName(vocIn.label) || 'Input', want));
  vocSel.replaceChildren(...opts);
  vocSel.value = want;
}

function stopVocoderInput(announce = false) {
  vocRun++;
  if (vocIn) {
    instruments.get(VOC).synth.setInput(null);
    if (vocIn.stream) for (const t of vocIn.stream.getTracks()) t.stop();
    else vocIn.source.stop?.(); // the test tone
    vocIn = null;
    if (announce) flash('MOD TALKER');
  }
  renderVocoderPicker();
}

async function startVocoderInput(deviceId = '', source = null) {
  if (!ensureAudio()) return;
  stopVocoderInput();
  const run = vocRun;
  let stream = null;
  try {
    if (!source) {
      stream = await openInput(deviceId);
      source = engine.ctx.createMediaStreamSource(stream);
    }
  } catch (err) {
    if (run === vocRun) {
      flash(!navigator.mediaDevices ? 'NO INPUT (USE HTTPS)' : err?.name === 'NotAllowedError' ? 'INPUT ACCESS BLOCKED' : 'NO INPUT FOUND');
      renderVocoderPicker();
    }
    return;
  }
  if (run !== vocRun) {
    if (stream) for (const t of stream.getTracks()) t.stop();
    return;
  }
  const track = stream?.getAudioTracks()[0];
  vocIn = { source, stream, deviceId: track?.getSettings().deviceId || 'default', label: track?.label || '', test: !stream };
  getSynth(VOC).setInput(source);
  if (stream) {
    vocInputs = await listInputs().catch(() => []);
    if (run !== vocRun) return;
    flash(`MOD ${(vocIn.label || 'default input').toUpperCase().slice(0, 21)}`);
  }
  renderVocoderPicker();
}

// Let go of the mic when the tab is hidden; the talker takes over again.
document.addEventListener('visibilitychange', () => {
  if (document.hidden && vocIn && !vocIn.test) stopVocoderInput();
});

// ─── Presets ──────────────────────────────────────────────────────────────

const presetSel = $('#preset');

function renderPresetList(selectValue = 'f:0') {
  presetSel.innerHTML = '';
  const fac = document.createElement('optgroup');
  fac.label = 'Factory';
  cur.def.PRESETS.forEach((p, i) => fac.append(new Option(p.name, `f:${i}`)));
  presetSel.append(fac);
  if (cur.userPresets.length) {
    const usr = document.createElement('optgroup');
    usr.label = 'User';
    cur.userPresets.forEach((p, i) => usr.append(new Option(p.name, `u:${i}`)));
    presetSel.append(usr);
  }
  const want = cur.selected ?? selectValue;
  presetSel.value = [...presetSel.options].some((o) => o.value === want) ? want : 'f:0';
  $('#preset-del').hidden = !presetSel.value.startsWith('u:');
}

function applyPatch(patch, name, { flashText = null, stagger = false, baseDelay = 0 } = {}) {
  const raw = patch && typeof patch === 'object' ? { ...patch } : {};
  for (const [k, d] of Object.entries(cur.def.PARAMS)) {
    if (d.type === 'wave' && typeof raw[k] === 'string' && SHAPES[raw[k]]) raw[k] = SHAPES[raw[k]];
  }
  const p = sanitizePatch(cur.def.PARAMS, raw);
  cur.synth.load(p);
  let moved = 0;
  for (const [k, ctl] of controls) {
    // The sound changes at once; the knobs and faders sweep to their new places so you see what moved.
    const oldNorm = ctl.norm;
    const fromRot = ctl.rotor?.style.transform;
    ctl._stopAnim?.();
    ctl.set(p[k], false);
    if (!REDUCE) {
      const delay = baseDelay + (stagger ? Math.min(moved * 12, 220) : 0);
      const ease = { duration: 520, delay, easing: 'cubic-bezier(0.23, 1, 0.32, 1)', fill: 'backwards' };
      const toRot = ctl.rotor?.style.transform;
      if (ctl.rotor && fromRot && toRot !== fromRot) {
        ctl.rotor.animate([{ transform: fromRot }, { transform: toRot }], ease);
        moved++;
      } else if (ctl.thumb && oldNorm != null && Math.abs(ctl.norm - oldNorm) > 0.002) {
        const thumbH = parseFloat(getComputedStyle(ctl.handle).getPropertyValue('--thumb-h')) || 32;
        const track = Math.max(0, ctl.handle.clientHeight - thumbH);
        const dy = (ctl.norm - oldNorm) * track;
        if (Math.abs(dy) > 0.5) {
          ctl.thumb.animate([{ transform: `translateY(${dy.toFixed(1)}px)` }, { transform: 'translateY(0)' }], ease);
          moved++;
        }
      }
    }
  }
  cur.presetName = name;
  cur.modified = false;
  renderPresetName();
  flash(flashText || `LOAD ${name}`);
}

function selectPreset(value) {
  const [kind, idx] = value.split(':');
  const list = kind === 'u' ? cur.userPresets : cur.def.PRESETS;
  const entry = list[Number(idx)];
  if (!entry) return;
  lastMatch = null;
  matchAdjusting = false;
  cur.selected = value;
  applyPatch(entry.patch, entry.name);
  $('#preset-del').hidden = kind !== 'u';
  history.replaceState(null, '', location.pathname + location.search);
}

presetSel.addEventListener('change', () => {
  selectPreset(presetSel.value);
  presetSel.blur(); // hand the keyboard back to playing
});

function stepPreset(d) {
  const opts = [...presetSel.options];
  const i = opts.findIndex((o) => o.value === presetSel.value);
  const next = opts[(i + d + opts.length) % opts.length];
  presetSel.value = next.value;
  selectPreset(next.value);
}
$('#preset-prev').addEventListener('click', () => stepPreset(-1));
$('#preset-next').addEventListener('click', () => stepPreset(1));

// Save (inline name field, no modal dialogs)
const saveForm = $('#save-form');
const saveName = $('#save-name');
// Match (inline song search, powered by workers/tone/ /synth)
const matchOpen = $('#match-open');
const matchForm = $('#match-form');
const matchInput = $('#match-q');
const matchGo = $('#match-go');
const matchCancel = $('#match-cancel');
const matchLockBtn = $('#match-lock');
const matchAdjustBtn = $('#match-adjust');
const matchHint = $('#match-hint');
let matchLocked = false;
let matchAdjusting = false;
let lastMatch = null; // { q, synth, name }
let matchCtrl = null;

function renderMatchLock() {
  if (!matchLockBtn || !cur) return;
  matchLockBtn.textContent = matchLocked ? `${cur.def.model} only` : 'Any synth';
  matchLockBtn.classList.toggle('is-on', matchLocked);
  matchLockBtn.setAttribute('aria-pressed', String(matchLocked));
  renderMatchMode();
}

function renderMatchMode() {
  if (!matchAdjustBtn || !cur) return;
  const canAdjust = Boolean(lastMatch && lastMatch.synth === cur.def.id);
  if (!canAdjust) matchAdjusting = false;
  matchAdjustBtn.hidden = !canAdjust;
  matchAdjustBtn.classList.toggle('is-on', matchAdjusting);
  matchAdjustBtn.setAttribute('aria-pressed', String(matchAdjusting));
  matchLockBtn.hidden = matchAdjusting;
  matchInput.placeholder = matchAdjusting ? 'Adjust sound… (e.g. brighter, less reverb)' : 'Song or synth tone…';
  if (!matchGo.disabled) matchGo.textContent = matchAdjusting ? 'Tune' : 'Go';
}

function currentPatchForAdjust() {
  const out = {};
  for (const [k, d] of Object.entries(cur.def.PARAMS)) {
    const v = cur.synth.params[k];
    if (d.type === 'wave') {
      if (Array.isArray(v)) {
        const hit = Object.entries(SHAPES).find(([, arr]) => arr.length === v.length && arr[0] === v[0] && arr[16] === v[16] && arr[32] === v[32]);
        if (hit) out[k] = hit[0];
      }
    } else if (v !== undefined) {
      out[k] = v;
    }
  }
  return out;
}

function setMatchHint(msg, isError = false) {
  matchHint.textContent = msg;
  matchHint.classList.toggle('is-error', isError);
}

function openMatch() {
  saveForm.hidden = true;
  releaseHeld();
  matchAdjusting = false;
  matchForm.hidden = false;
  matchOpen.setAttribute('aria-expanded', 'true');
  setMatchHint('');
  renderMatchLock();
  if (lastMatch && lastMatch.synth === cur.def.id) matchInput.value = lastMatch.q;
  matchInput.focus();
  matchInput.select();
}

function closeMatch(abort = true) {
  if (abort && matchCtrl) {
    matchCtrl.abort();
    matchCtrl = null;
  }
  $('#rig').classList.remove('is-matching');
  matchGo.disabled = false;
  matchForm.hidden = true;
  matchOpen.setAttribute('aria-expanded', 'false');
  renderMatchMode();
  matchInput.blur();
}

function applyMatchResult(data, queryText = null) {
  if (!data || typeof data !== 'object' || !byId(data.synth)) return;
  const target = matchLocked && !matchAdjusting ? cur.def.id : data.synth;
  const switched = target !== cur.def.id;
  if (switched) switchInstrument(target);
  cur.selected = null;
  $('#preset-del').hidden = true;
  history.replaceState(null, '', location.pathname + location.search);
  const name = (typeof data.name === 'string' && data.name.trim().slice(0, 32)) || 'Matched patch';
  const note = typeof data.note === 'string' ? data.note.trim().slice(0, 120) : '';
  lastMatch = { q: queryText || lastMatch?.q || name, synth: target, name };
  applyPatch(data.patch, name, {
    flashText: note || `MATCH ${name}`,
    stagger: true,
    baseDelay: switched ? 480 : 0,
  });
  renderMatchMode();
}

matchOpen.addEventListener('click', () => (matchForm.hidden ? openMatch() : closeMatch(true)));
matchCancel.addEventListener('click', () => closeMatch(true));
matchLockBtn.addEventListener('click', () => {
  matchLocked = !matchLocked;
  renderMatchLock();
  matchInput.focus();
});
matchAdjustBtn.addEventListener('click', () => {
  matchAdjusting = !matchAdjusting;
  matchInput.value = matchAdjusting ? '' : (lastMatch?.q || '');
  renderMatchMode();
  setMatchHint(matchAdjusting ? `Adjusting ${cur.presetName}` : '');
  matchInput.focus();
});
matchForm.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    e.preventDefault();
    closeMatch(true);
  }
});
matchForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const text = matchInput.value.trim().replace(/\s+/g, ' ');
  const adjusting = Boolean(matchAdjusting && lastMatch && lastMatch.synth === cur.def.id);
  if (text.length < 2) {
    setMatchHint(adjusting ? 'Describe what to change' : 'Enter a song or tone', true);
    matchInput.focus();
    return;
  }
  matchCtrl?.abort();
  const ctrl = new AbortController();
  matchCtrl = ctrl;
  matchGo.disabled = true;
  matchGo.textContent = '…';
  $('#rig').classList.add('is-matching');
  setMatchHint(adjusting ? 'Adjusting patch…' : 'Listening & matching…');
  flash(adjusting ? 'ADJUSTING…' : 'MATCHING…');
  const payload = adjusting
    ? {
      q: lastMatch.q,
      synth: cur.def.id,
      feedback: text,
      prev: { synth: cur.def.id, name: cur.presetName, patch: currentPatchForAdjust() },
    }
    : { q: text, synth: matchLocked ? cur.def.id : '' };
  try {
    const res = await fetch(MATCH_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: ctrl.signal,
    });
    const data = await res.json().catch(() => null);
    if (ctrl.signal.aborted) return;
    if (!res.ok) {
      setMatchHint(res.status === 429 ? 'Daily AI limit reached — try again later.' : 'Could not match tone — try again.', true);
      flash('MATCH FAILED');
      return;
    }
    matchCtrl = null;
    const savedQ = adjusting ? lastMatch.q : text;
    closeMatch(false);
    applyMatchResult(data, savedQ);
  } catch (err) {
    if (err?.name === 'AbortError' || ctrl.signal.aborted) return;
    setMatchHint('Could not match tone — try again.', true);
    flash('MATCH FAILED');
  } finally {
    if (matchCtrl === ctrl) {
      matchCtrl = null;
      $('#rig').classList.remove('is-matching');
      matchGo.disabled = false;
      renderMatchMode();
    }
  }
});

$('#preset-save').addEventListener('click', () => {
  if (!matchForm.hidden) closeMatch(true);
  saveForm.hidden = false;
  saveName.value = cur.presetName;
  saveName.focus();
  saveName.select();
});
saveForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const name = saveName.value.trim().slice(0, 32) || 'Untitled';
  const patch = diffPatch(cur.synth.params, defaultParams(cur.def.PARAMS));
  const list = cur.userPresets;
  const existing = list.findIndex((p) => p.name === name);
  if (existing >= 0) list[existing] = { name, patch };
  else list.push({ name, patch });
  const ok = saveUserPresets(cur.def.id, list);
  cur.selected = `u:${existing >= 0 ? existing : list.length - 1}`;
  renderPresetList();
  cur.presetName = name;
  cur.modified = false;
  renderPresetName();
  saveForm.hidden = true;
  flash(ok ? `SAVED ${name}` : 'SAVED (THIS SESSION ONLY)');
});
saveForm.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') saveForm.hidden = true;
});
$('#save-cancel').addEventListener('click', () => (saveForm.hidden = true));

// Delete user preset: two-step confirm on the button itself.
const delBtn = $('#preset-del');
let delTimer = 0;
delBtn.addEventListener('click', () => {
  if (!delBtn.classList.contains('is-confirm')) {
    delBtn.classList.add('is-confirm');
    delBtn.textContent = 'Sure?';
    delTimer = setTimeout(() => {
      delBtn.classList.remove('is-confirm');
      delBtn.textContent = 'Del';
    }, 2500);
    return;
  }
  clearTimeout(delTimer);
  delBtn.classList.remove('is-confirm');
  delBtn.textContent = 'Del';
  const [, idx] = presetSel.value.split(':');
  const [removed] = cur.userPresets.splice(Number(idx), 1);
  saveUserPresets(cur.def.id, cur.userPresets);
  cur.selected = 'f:0';
  renderPresetList();
  selectPreset('f:0');
  flash(`DELETED ${removed?.name || ''}`);
});

// Share link: patch + (if any) this instrument's sequencer pattern
$('#share').addEventListener('click', async () => {
  const patch = diffPatch(cur.synth.params, defaultParams(cur.def.PARAMS));
  const { pattern, drums } = cur.track;
  const hash = encodeShare(cur.def.id, cur.presetName, patch, patternIsEmpty(pattern, drums) ? null : pattern);
  history.replaceState(null, '', hash);
  try {
    await navigator.clipboard.writeText(location.href);
    flash('LINK COPIED');
  } catch {
    flash('LINK IN ADDRESS BAR');
  }
});

// ─── Boot ─────────────────────────────────────────────────────────────────

const ids = INSTRUMENTS.map((d) => d.id);
const shared = decodeShare(location.hash, ids);
const last = loadLastInstrument();
switchInstrument(shared?.id || (byId(last) ? last : INSTRUMENTS[0].id), { keepHash: true });

if (shared) {
  applyPatch(shared.patch, shared.name);
  if (shared.pattern) {
    Object.assign(cur.track.pattern, sanitizePattern(shared.pattern, cur.track.drums));
    seq.refresh();
  }
  flash('SHARED PATCH LOADED');
} else {
  flash('CLICK OR PLAY TO START');
}
renderStatus();

// Expose for debugging in the console.
window.synthLab = {
  engine,
  transport,
  get synth() {
    return cur.synth;
  },
  get current() {
    return cur.def.id;
  },
  switchTo: switchInstrument,
  applyMatch: applyMatchResult,
  instruments,
  // A test tone through the guitar input's detector; null stops it.
  testGuitar(freq) {
    if (freq == null) return stopGuitar();
    ensureAudio();
    const osc = engine.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.value = freq;
    osc.start();
    return startGuitar(osc);
  },
  // A test modulator for VC-6 through the same path as the mic (a saw at freq); null goes back
  // to the talker.
  testVocoder(freq = 220) {
    if (freq == null) return stopVocoderInput();
    ensureAudio();
    const osc = engine.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.value = freq;
    osc.start();
    return startVocoderInput('', osc);
  },
  get vocoderInput() {
    return vocIn ? (vocIn.test ? 'test' : vocIn.label || vocIn.deviceId) : 'talker';
  },
};

// ─── The room ─────────────────────────────────────────────────────────────
// The camera looks down from where you came in at the synth in front of you, .7 mm to a pixel of it.

stage = createStage($('#stage'), {
  shop: () => `lab-${cur.def.id}`,
  from: { x: -8.25, z: 14.4, h: 1.6, yaw: 0, f: 900, shift: (700 * 0.47 - 448) / 1600 },
  places: {
    synth: {
      cam: { x: -9.345, z: 14.95, h: 0.84 + 1.2, yaw: 0, pitch: -90, f: (1600 * 1.2) / 1.092, shift: 0.061125 / 1.092 }, d: 1.2,
      geo: { w: 1092, y0: 300 - 40000, y1: 300, cy: 0, mid: 61.125 },
      fit: (w) => (w < 1240 ? 1 / 0.7 : 0),
      tall: () => Math.max($('#rig').getBoundingClientRect().height, innerHeight - 52),
    },
  },
  straight: () => location.hash.length > 1, // a shared patch: straight to it
  landed: () => { scope.resize?.(); revealRange(); },
});
new ResizeObserver(() => { if (stage.there) stage.lay(); }).observe($('#seq'));
