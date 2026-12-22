// Tone Match's Hear it: a guitar lick through a small amp built from the answer's knobs, so you
// hear what turning one does. A sketch, not a model of either unit: pedal and amp are soft
// clipping, the cabinet two filters, the tone stack three. The lick is our own.
import { AudioEngine } from './engine/audio-engine.js';
import { createGuitar } from './guitar-pluck.js?v=20261224a';

const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
const num = (p) => parseFloat(String(p?.value).replace(',', '.'));

// ── From knobs to numbers ────────────────────────────────────────────

const find = (b, re) => b?.params.find((p) => re.test(p.name) && Number.isFinite(num(p)));
// A knob as 0-1. Without a max it's a 0-10 one, or 0-100 when it says more than 10.
function turn(b, re, def) {
  const p = find(b, re);
  if (!p) return def;
  return clamp(num(p) / (p.max > 0 ? p.max : num(p) > 10 ? 100 : 10), 0, 1);
}
const hz = (b) => clamp(num(find(b, /^rate/i)) || 1, 0.1, 10);

const HOT = /5150|ev ?51|evh|rect|mess|soldano|solo ?100|uber|diezel|dizz|engl|eagle|bogner|bog |friedman|be ?100|flagman|900|high gain/i;
const WARM = /marshall|plexi|british|\buk\b|jtm|jmp|800|orange|juice|hiwatt|dr103|ac ?30|vox|foxy|match|bad|sonic|\bod\b|tweed|'5\d|bassman|bellman|supro|silvertone|excelsior|crunch|drive/i;

/** What an answer's blocks sound like, roughly. Pure. */
export function toneOf(blocks) {
  const at = (...slots) => blocks.find((b) => slots.includes(b.slot));
  const say = (b) => `${b?.model || ''} ${b?.basedOn || ''}`;
  const amp = at('AMP');
  const gain = turn(amp, /^gain/i, 0.4);
  const hot = HOT.test(say(amp)) ? 90 : WARM.test(say(amp)) ? 26 : 7;
  const dirt = blocks.find((b) => ['STOMP', 'DST', 'PRE'].includes(b.slot) && find(b, /^(gain|fuzz|sustain|drive|dist)/i) && !/comp|sustainer/i.test(say(b)));
  const fuzz = /fuzz|muff|haze|lazaro|rat|dark ?tale|blackbox|dist|ds-1/i.test(say(dirt));
  const mod = at('MOD');
  const kind = !mod ? '' : /trem/i.test(say(mod)) ? 'trem' : /phase|vibe|vibratone/i.test(say(mod)) ? 'phase' : 'chorus';
  const dly = at('DLY');
  const rvb = at('RVB');
  const time = num(find(dly, /^time/i));
  return {
    pedal: dirt ? 1 + (fuzz ? 45 : 14) * turn(dirt, /^(gain|fuzz|sustain|drive|dist)/i, 0.5) : 0,
    amp: 1 + hot * gain ** 1.7,
    bass: turn(amp, /^bass/i, 0.5),
    mid: turn(amp, /^mid/i, 0.5),
    treble: find(amp, /cut/i) && !find(amp, /^treb/i) ? 1 - turn(amp, /cut/i, 0.5) : turn(amp, /^(treb|tone)/i, 0.5),
    presence: turn(amp, /^pres/i, 0.5),
    volume: turn(amp, /^(vol|master)/i, 0.5),
    mod: kind,
    rate: mod ? hz(mod) : 1,
    depth: mod ? turn(mod, /^(depth|intensity|level|mix)/i, 0.5) : 0,
    delay: dly ? 0.7 * turn(dly, /^(mix|level)/i, 0.25) : 0,
    time: clamp(Number.isFinite(time) ? (time > 10 ? time / 1000 : time) : 0.4, 0.03, 1.5),
    feedback: 0.75 * turn(dly, /^feed/i, 0.35),
    reverb: rvb ? 0.9 * turn(rvb, /^(mix|level)/i, 0.3) : 0,
    decay: 0.6 + 3.4 * turn(rvb, /^decay/i, 0.4),
  };
}

// ── The amp ──────────────────────────────────────────────────────────

function curve(k) {
  const c = new Float32Array(2048);
  const bias = 0.12; // a little lopsided, like a tube
  for (let i = 0; i < c.length; i++) c[i] = Math.tanh(k * ((i / 1023.5) - 1) + bias) - Math.tanh(bias);
  return c;
}
// Clipping makes quiet things loud, so each stage is turned down to about where it started.
const level = (k) => 0.16 / Math.tanh(k * 0.16);

function createAmp(ctx, out) {
  const gain = (v = 1) => { const g = ctx.createGain(); g.gain.value = v; return g; };
  const filter = (type, f, q) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; if (q != null) b.Q.value = q; return b; };
  const chain = (...n) => { n.reduce((a, b) => a.connect(b)); return n.at(-1); };

  const input = gain();
  const pedal = ctx.createWaveShaper();
  const pedalOut = gain();
  const tight = filter('highpass', 90);
  const drive = ctx.createWaveShaper();
  pedal.oversample = drive.oversample = '4x';
  const driveOut = gain();
  const bass = filter('lowshelf', 130);
  const mid = filter('peaking', 600, 0.7);
  const treble = filter('highshelf', 2200);
  const presence = filter('highshelf', 4200);
  const cab = [filter('highpass', 80), filter('peaking', 2600, 1), filter('lowpass', 5200, 0), filter('lowpass', 6200, 0)];
  cab[1].gain.value = 3;
  chain(input, pedal, pedalOut, tight, drive, driveOut, bass, mid, treble, presence, ...cab);

  // Tremolo turns the volume, chorus adds a wobbling copy, phaser a swept one.
  const lfo = ctx.createOscillator();
  lfo.start();
  const trem = gain();
  const tremDepth = gain(0);
  lfo.connect(tremDepth).connect(trem.gain);
  cab.at(-1).connect(trem);
  const line = ctx.createDelay(0.05);
  line.delayTime.value = 0.012;
  const lineDepth = gain(0);
  lfo.connect(lineDepth).connect(line.delayTime);
  const chorus = gain(0);
  chain(cab.at(-1), line, chorus, trem);
  const pass = [400, 700, 1200, 2000].map((f) => filter('allpass', f, 0.6));
  const passDepth = gain(0);
  lfo.connect(passDepth);
  for (const p of pass) passDepth.connect(p.detune);
  const phase = gain(0);
  chain(cab.at(-1), ...pass, phase, trem);

  const master = gain();
  trem.connect(master);
  const echo = ctx.createDelay(1.6);
  const echoTone = filter('lowpass', 3200);
  const echoFb = gain(0);
  const echoOut = gain(0);
  trem.connect(echo);
  chain(echo, echoTone, echoFb, echo);
  chain(echoTone, echoOut, master);
  const room = ctx.createConvolver();
  const roomOut = gain(0);
  chain(trem, room, roomOut, master);
  echoOut.connect(room);
  master.connect(out);

  let decay = 0;
  let timer = 0;
  const build = (s) => {
    decay = s;
    const n = Math.round(ctx.sampleRate * s);
    const b = ctx.createBuffer(2, n, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = b.getChannelData(c);
      for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 3;
    }
    room.buffer = b;
  };

  const was = {};
  return {
    input,
    mute() { master.gain.setTargetAtTime(0, ctx.currentTime, 0.01); }, // until the next set()
    set(s) {
      const t = ctx.currentTime;
      const to = (p, v) => p.setTargetAtTime(v, t, 0.02);
      if (was.pedal !== s.pedal) { pedal.curve = s.pedal ? curve(s.pedal) : null; to(pedalOut.gain, s.pedal ? 1.5 * level(s.pedal) : 1); }
      if (was.amp !== s.amp) { drive.curve = curve(s.amp); to(driveOut.gain, level(s.amp)); }
      to(bass.gain, 24 * (s.bass - 0.5));
      to(mid.gain, 22 * (s.mid - 0.5));
      to(treble.gain, 24 * (s.treble - 0.5));
      to(presence.gain, 14 * (s.presence - 0.5));
      to(lfo.frequency, s.rate);
      to(trem.gain, s.mod === 'trem' ? 1 - s.depth / 2 : 1);
      to(tremDepth.gain, s.mod === 'trem' ? s.depth / 2 : 0);
      to(chorus.gain, s.mod === 'chorus' ? 0.75 : 0);
      to(lineDepth.gain, s.mod === 'chorus' ? 0.004 * s.depth / Math.max(0.6, s.rate) : 0);
      to(phase.gain, s.mod === 'phase' ? 0.95 : 0);
      to(passDepth.gain, 1800 * s.depth);
      to(master.gain, 0.5 + 1.6 * s.volume);
      to(echoOut.gain, s.delay);
      echo.delayTime.setTargetAtTime(s.time, t, 0.06);
      to(echoFb.gain, s.feedback);
      to(roomOut.gain, s.reverb);
      clearTimeout(timer); // a new room is some work: not on every step of a turning knob
      if (!decay) build(s.decay);
      else if (Math.abs(decay - s.decay) > 0.05) timer = setTimeout(build, 150, s.decay);
      Object.assign(was, s);
    },
  };
}

// ── The lick ─────────────────────────────────────────────────────────

// [beat, midi or a chord, beats it rings, where a bend goes]: two bars in A minor.
const BEAT = 60 / 92;
const LICK = [
  [0, [45, 52, 57], 1.4], [1.5, [45, 52, 57], 0.4], [2, [48, 55, 60], 0.9], [3, [50, 57, 62], 0.95],
  [4, 69, 0.5], [4.5, 74, 1.2, 76], [5.75, 72, 0.25], [6, 69, 0.5], [6.5, 67, 0.45], [7, 64, 0.45], [7.5, 67, 0.4],
];
const LENGTH = 8;

const engine = new AudioEngine(); // no AudioContext until the first press
let amp = null;
let guitar = null;
let timer = 0;

export const playing = () => !!timer;
export function setTone(blocks) { if (timer) amp.set(toneOf(blocks)); }

/** Call in a gesture. Loops until stop(). */
export function play(blocks) {
  engine.start().catch(() => {});
  if (!amp) {
    amp = createAmp(engine.ctx, engine.bus);
    guitar = createGuitar({ ctx: engine.ctx, bus: amp.input });
  }
  amp.set(toneOf(blocks));
  if (timer) return;
  const t0 = engine.ctx.currentTime + 0.1;
  let n = 0;
  const schedule = () => {
    for (;;) {
      const [beat, note, len, bend] = LICK[n % LICK.length];
      const t = t0 + (beat + LENGTH * Math.floor(n / LICK.length)) * BEAT;
      if (t > engine.ctx.currentTime + 0.2) return;
      [note].flat().forEach((m, k) => {
        const v = guitar.noteOn(m, 0.8, t + k * 0.008);
        if (bend) guitar.bend(v, bend - m, t + 0.12);
        guitar.noteOff(m, t + len * BEAT);
      });
      n++;
    }
  };
  schedule();
  timer = setInterval(schedule, 40);
}

/** The delay and reverb ring out, unless it has to be silent now. */
export function stop(silence = false) {
  clearInterval(timer);
  timer = 0;
  guitar?.allNotesOff();
  if (silence) amp?.mute();
}

export { engine };
