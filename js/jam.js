// Jam: bass and drums under a chord sheet, shared by SongX and Dylanchords.
// The chords are the sheet's own .chord spans in reading order, so a transposed sheet jams in
// the new key and the chord that's playing lights up. Every note-off is scheduled together with
// its note-on (like the fretboard), so nothing can stick; stop() only drops what's queued.

import { AudioEngine } from './engine/audio-engine.js';
import subtractive from './synths/subtractive.js';
import drums from './synths/drums.js';

const SEMI = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const KICK = 36;
const SNARE = 38;
const RIM = 37;
const HAT = 42;
const LOOKAHEAD = 0.12; // s
const TICK = 25; // ms

// Pitch class of a note name like "F#" or "bb" (walking-bass tokens are lower case).
function pc(name) {
  const m = /^([A-Ga-g])([#b]?)/.exec(name || '');
  if (!m) return null;
  return (SEMI[m[1].toUpperCase()] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + 12) % 12;
}

// The bass note for a sheet token: the slash bass if there is one ("D/f#", "/b"), else the root.
export function bassOf(chord) {
  const slash = chord.lastIndexOf('/');
  const bass = slash >= 0 ? pc(chord.slice(slash + 1)) : null;
  return bass ?? pc(chord);
}

export class Jam {
  constructor(sheet, { onChange = () => {} } = {}) {
    this.sheet = sheet;
    this.onChange = onChange;
    this.bpm = 100;
    this.beats = 4; // per chord
    this.playing = false;
    this.engine = null;
    this.timer = 0;
    this.lit = null;
    this.uiTimers = [];
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.stop(); // a throttled timer would drift; nothing can hang anyway
    });
    window.jamLab = this; // for checks from playwright-cli
  }

  chords() {
    return [...this.sheet.querySelectorAll('.chord')].filter((el) => bassOf(el.dataset.chord) != null);
  }

  /** Synchronous from the click, so the first gesture unlocks audio. False when there's nothing to play. */
  start() {
    if (this.playing) return true;
    if (!this.chords().length) return false;
    if (!this.engine) {
      this.engine = new AudioEngine();
      this.engine.start().catch(() => {});
      this.bass = subtractive.create();
      this.bass.load({ ...subtractive.PRESETS.find((p) => p.name === 'Fat Bass').patch, glide: 0, volume: 0.8 });
      this.bass.attach(this.engine);
      this.kit = drums.create();
      this.kit.load({ ...drums.PRESETS.find((p) => p.name === 'Boom Bap').patch, volume: 0.7 });
      this.kit.attach(this.engine);
    } else this.engine.start().catch(() => {});
    this.step = 0; // eighth notes since the start, the first bar is a count-in
    this.next = this.engine.ctx.currentTime + 0.1;
    this.playing = true;
    this.timer = setInterval(() => this.schedule(), TICK);
    this.schedule();
    this.onChange(true);
    return true;
  }

  stop() {
    if (!this.playing) return;
    clearInterval(this.timer);
    this.playing = false;
    const now = this.engine.ctx.currentTime;
    this.bass.allNotesOff();
    this.kit.cancelScheduled(now);
    this.uiTimers.forEach(clearTimeout);
    this.uiTimers = [];
    this.light(null);
    this.onChange(false);
  }

  schedule() {
    const ctx = this.engine.ctx;
    const eighth = 30 / this.bpm;
    // A throttled tab skips ahead instead of firing a burst.
    if (this.next < ctx.currentTime - 0.2) this.next = ctx.currentTime + 0.05;
    while (this.next < ctx.currentTime + LOOKAHEAD) {
      this.play(this.step, this.next, eighth);
      this.next += eighth;
      this.step++;
    }
  }

  play(step, t, eighth) {
    const beat = step >> 1;
    const onBeat = step % 2 === 0;
    if (beat < 4) {
      if (onBeat) this.kit.noteOn(RIM, beat === 0 ? 0.9 : 0.6, t);
      return;
    }
    const b = beat - 4;
    this.kit.noteOn(HAT, onBeat ? 0.55 : 0.35, t);
    if (!onBeat) return;
    if (b % 2 === 0) this.kit.noteOn(KICK, 0.9, t);
    else this.kit.noteOn(SNARE, 0.75, t);

    const list = this.chords(); // read live: a transpose re-renders the sheet
    if (!list.length) return;
    const i = Math.floor(b / this.beats) % list.length;
    const note = 48 + bassOf(list[i].dataset.chord); // Fat Bass sounds an octave lower: C2-B2
    this.bass.noteOn(note, b % this.beats === 0 ? 0.95 : 0.7, t);
    this.bass.noteOff(note, t + eighth * 1.8);
    if (b % this.beats === 0) {
      const wait = Math.max(0, (t - this.engine.ctx.currentTime) * 1000);
      this.uiTimers.push(setTimeout(() => this.playing && this.light(this.chords()[i]), wait));
      if (this.uiTimers.length > 16) this.uiTimers.shift();
    }
  }

  light(el) {
    this.lit?.classList.remove('is-jam');
    this.lit = el;
    if (!el) return;
    el.classList.add('is-jam');
    const r = el.getBoundingClientRect();
    if (r.top < 160 || r.bottom > innerHeight - 80) {
      const smooth = !matchMedia('(prefers-reduced-motion: reduce)').matches;
      window.scrollBy({ top: r.top - innerHeight / 2, behavior: smooth ? 'smooth' : 'auto' });
    }
  }
}
