// VC-6: a channel vocoder. The keys play the carrier; a modulator (a voice through the mic,
// a guitar through an interface, or the built-in talker) shapes it through a filter bank.
//
// Per voice:   saw ×2 (detuned) ┐
//              sub square       ┼→ VCA (amp env) → carrierBus
//              noise / sibilance┘
//
// Shared:      modulator → gain → compressor ┬→ band i: BP → BP → |x| → LP (follower) → × weight ┐
//                                            └→ …                                                │
//              carrierBus → band i: BP → BP (shifted by Formant) → VCA ◄─────────────────────────┘ → out
//
// The followers are native nodes (WaveShaper |x| + one lowpass), so attach() stays synchronous.
// With no input connected, the talker (a buzz through two swept formant filters) is the modulator.
// main.js owns the input (getUserMedia) and hands its node to setInput(); presets never touch it.

import { Envelope } from '../engine/envelope.js';
import { fmt } from '../ui/format.js';
import { FX_PARAMS, VOICE_PARAMS } from './params.js';
import { VoiceSynth, BaseVoice } from './voice-synth.js';

const LO = 100; // Hz, lowest band centre
const HI = 8000; // highest: 's' and 't' live up here
const MAKEUP = 30; // follower → VCA scaling: a talker note lands near an SL-1 note (measured RMS)
const db = (v) => `${v >= 1 ? '+' : ''}${Math.round(20 * Math.log10(v))} dB`;

export const PARAMS = {
  // Carrier
  saw: { label: 'Saw', min: 0, max: 1, def: 0.8, format: fmt.pct },
  detune: { label: 'Detune', min: 0, max: 40, def: 8, format: fmt.cents },
  sub: { label: 'Sub', min: 0, max: 1, def: 0.3, format: fmt.pct },
  noise: { label: 'Noise', min: 0, max: 1, def: 0.05, format: fmt.pct },
  sibilance: { label: 'Sibilance', min: 0, max: 1, def: 0.35, format: fmt.pct },

  // Filter bank
  bands: { label: 'Bands', type: 'select', options: ['8', '16', '32'], def: '16' },
  formant: { label: 'Formant', min: -12, max: 12, step: 1, def: 0, bipolar: true, format: fmt.semis, size: 'lg' },
  width: { label: 'Width', min: 0.5, max: 2, curve: 'log', def: 1, format: (v) => `×${v.toFixed(2)}` },
  response: { label: 'Response', min: 0.003, max: 0.25, curve: 'log', def: 0.02, format: fmt.time },
  presence: { label: 'Presence', min: 0, max: 1, def: 0.4, format: fmt.pct },

  // Modulator
  inputGain: { label: 'Gain', min: 0.25, max: 8, curve: 'log', def: 1, format: db },
  talkRate: { label: 'Talk Rate', min: 0.1, max: 6, curve: 'log', def: 0.7, format: fmt.hz },

  // Amp envelope
  aAttack: { label: 'A', min: 0.001, max: 8, curve: 'log', def: 0.01, format: fmt.time, kind: 'fader' },
  aDecay: { label: 'D', min: 0.005, max: 8, curve: 'log', def: 0.3, format: fmt.time, kind: 'fader' },
  aSustain: { label: 'S', min: 0, max: 1, def: 1, format: fmt.pct, kind: 'fader' },
  aRelease: { label: 'R', min: 0.005, max: 10, curve: 'log', def: 0.3, format: fmt.time, kind: 'fader' },

  ...VOICE_PARAMS,
  ...FX_PARAMS,
};

export const LAYOUT = [
  // `source: true`: main.js puts the modulator input picker in this module (UI state, not patch).
  { title: 'Modulator', keys: ['inputGain', 'talkRate'], source: true },
  { title: 'Carrier', keys: ['saw', 'detune', 'sub', 'noise', 'sibilance'] },
  { title: 'Filter Bank', keys: ['bands', 'formant', 'width', 'response', 'presence'], wide: true },
  { title: 'Amp Env', keys: ['aAttack', 'aDecay', 'aSustain', 'aRelease'] },
  { title: 'Voice', keys: ['voiceMode', 'glide', 'velocity'] },
];

const ABS = (() => {
  const c = new Float32Array(1025);
  for (let i = 0; i < c.length; i++) c[i] = Math.abs((i / 512) - 1);
  return c;
})();

// ─── Voice: the carrier ───────────────────────────────────────────────────

class Voice extends BaseVoice {
  constructor(synth, note, velocity, t) {
    super(synth, note, velocity, t);
    const ctx = this.ctx;
    this.s1 = this.source(ctx.createOscillator());
    this.s2 = this.source(ctx.createOscillator());
    this.sb = this.source(ctx.createOscillator());
    this.s1.type = this.s2.type = 'sawtooth';
    this.sb.type = 'square';
    this.noise = ctx.createBufferSource();
    this.noise.buffer = synth.engine.noiseBuffer;
    this.noise.loop = true;
    this.noiseOffset = Math.random() * 1.5;

    this.gSaw = this.node(ctx.createGain());
    this.gSub = this.node(ctx.createGain());
    this.gNoise = this.node(ctx.createGain());
    this.gSib = this.node(ctx.createGain());
    this.hp = this.node(ctx.createBiquadFilter());
    this.hp.type = 'highpass';
    this.hp.frequency.value = 4500;
    this.vca = this.node(ctx.createGain());
    this.vca.gain.value = 0;

    this.s1.connect(this.gSaw);
    this.s2.connect(this.gSaw);
    this.sb.connect(this.gSub);
    this.noise.connect(this.gNoise);
    this.noise.connect(this.hp).connect(this.gSib);
    for (const g of [this.gSaw, this.gSub, this.gNoise, this.gSib]) g.connect(this.vca);
    this.vca.connect(synth.carrierBus);

    for (const o of [this.s1, this.s2, this.sb]) this.link(synth.pitchMod, o.detune);
    this.ampEnv = new Envelope(this.vca.gain, 0);
    this.applyPitch(t, 0, true);
    this.applyMix(t, true);
  }

  startSources(t) {
    super.startSources(t);
    this.noise.start(t, this.noiseOffset);
  }

  dispose() {
    try { this.noise.stop(); } catch { /* not started */ }
    this.noise.disconnect();
    super.dispose();
  }

  trigger(t) {
    const p = this.synth.params;
    const vel = 1 - p.velocity + p.velocity * this.velocity;
    this.ampEnv.trigger(t, { a: p.aAttack, d: p.aDecay, s: p.aSustain, r: p.aRelease }, 0.32 * vel);
  }

  releaseEnvelopes(t) {
    return this.ampEnv.release(t);
  }

  killEnvelopes(t) {
    return this.ampEnv.kill(t);
  }

  applyPitch(t, glide = 0, immediate = false) {
    const d = this.synth.params.detune;
    for (const [o, f] of [[this.s1, this.freq], [this.s2, this.freq], [this.sb, this.freq / 2]]) {
      if (immediate) o.frequency.setValueAtTime(f, t);
      else o.frequency.setTargetAtTime(f, t, glide > 0 ? glide / 3 : 0.003);
    }
    this.s1.detune.setTargetAtTime(-d, t, immediate ? 0.001 : 0.01);
    this.s2.detune.setTargetAtTime(d, t, immediate ? 0.001 : 0.01);
  }

  applyMix(t, immediate = false) {
    const p = this.synth.params;
    const set = (param, v) => (immediate ? param.setValueAtTime(v, t) : param.setTargetAtTime(v, t, 0.01));
    set(this.gSaw.gain, p.saw * 0.5);
    set(this.gSub.gain, p.sub * 0.6);
    set(this.gNoise.gain, p.noise * 0.7);
    set(this.gSib.gain, p.sibilance * 1.4);
  }
}

// ─── Synth ────────────────────────────────────────────────────────────────

export class VocoderSynth extends VoiceSynth {
  constructor() {
    super(PARAMS);
    this.input = null; // the external modulator node, if any
    this.bank = null;
  }

  build() {
    const ctx = this.ctx;
    this.carrierBus = ctx.createGain();

    // Modulator: input gain, then a compressor so a quiet mic and a hot line both drive the bank.
    this.modIn = ctx.createGain();
    this.comp = ctx.createDynamicsCompressor();
    this.comp.threshold.value = -36;
    this.comp.knee.value = 12;
    this.comp.ratio.value = 6;
    this.comp.attack.value = 0.003;
    this.comp.release.value = 0.12;
    this.modIn.connect(this.comp);

    // The talker: a 110 Hz buzz through two formant filters swept by slow LFOs at unrelated
    // rates, so it wanders through vowels, with a syllable pulse on top.
    this.talkOsc = ctx.createOscillator();
    this.talkOsc.type = 'sawtooth';
    this.talkOsc.frequency.value = 110;
    this.f1 = ctx.createBiquadFilter();
    this.f2 = ctx.createBiquadFilter();
    this.f3 = ctx.createBiquadFilter();
    for (const [f, hz, q] of [[this.f1, 550, 6], [this.f2, 1500, 8], [this.f3, 2600, 10]]) {
      f.type = 'bandpass';
      f.frequency.value = hz;
      f.Q.value = q;
      this.talkOsc.connect(f);
    }
    this.f3Gain = ctx.createGain();
    this.f3Gain.gain.value = 0.4;
    this.f3.connect(this.f3Gain);
    this.talkOut = ctx.createGain();
    this.syllable = ctx.createGain();
    this.syllable.gain.value = 0.6;
    for (const n of [this.f1, this.f2, this.f3Gain]) n.connect(this.syllable);
    this.syllable.connect(this.talkOut).connect(this.modIn);
    this.lfo1 = ctx.createOscillator();
    this.lfo2 = ctx.createOscillator();
    this.lfo3 = ctx.createOscillator();
    const depth = (lfo, param, amount) => {
      const g = ctx.createGain();
      g.gain.value = amount;
      lfo.connect(g).connect(param);
    };
    depth(this.lfo1, this.f1.frequency, 260);
    depth(this.lfo2, this.f2.frequency, 650);
    depth(this.lfo3, this.syllable.gain, 0.4);
    for (const o of [this.talkOsc, this.lfo1, this.lfo2, this.lfo3]) o.start();

    // Mod wheel: vibrato.
    this.vib = ctx.createOscillator();
    this.vib.frequency.value = 5.5;
    this.vibDepth = ctx.createGain();
    this.vibDepth.gain.value = 0;
    this.vib.connect(this.vibDepth).connect(this.pitchMod);
    this.vib.start();

    this.buildBank();
  }

  /** (Re)build the band-pass bank for the current band count. Voices only see carrierBus. */
  buildBank() {
    const ctx = this.ctx;
    const n = Number(this.params.bands);
    if (this.bank?.n === n) return;
    if (this.bank) {
      this.comp.disconnect();
      this.carrierBus.disconnect();
      for (const b of this.bank.list) for (const node of b.nodes) node.disconnect();
    }
    const ratio = Math.pow(HI / LO, 1 / (n - 1));
    const list = [];
    for (let i = 0; i < n; i++) {
      const f = LO * Math.pow(ratio, i);
      const bp = () => {
        const x = ctx.createBiquadFilter();
        x.type = 'bandpass';
        return x;
      };
      const a1 = bp();
      const a2 = bp();
      const rect = ctx.createWaveShaper();
      rect.curve = ABS;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.Q.value = -3; // dB: no bump on the follower
      const scale = ctx.createGain();
      const c1 = bp();
      const c2 = bp();
      const vca = ctx.createGain();
      vca.gain.value = 0; // only the follower opens it
      this.comp.connect(a1).connect(a2).connect(rect).connect(lp).connect(scale).connect(vca.gain);
      this.carrierBus.connect(c1).connect(c2).connect(vca).connect(this.out);
      list.push({ f, i, a: [a1, a2], c: [c1, c2], lp, scale, nodes: [a1, a2, rect, lp, scale, c1, c2, vca] });
    }
    this.bank = { n, ratio, list };
    this.applyBank(true);
  }

  applyBank(immediate = false) {
    const p = this.params;
    const t = this.ctx.currentTime;
    const set = (param, v) => (immediate ? param.setValueAtTime(v, t) : param.setTargetAtTime(v, t, 0.02));
    const { n, ratio, list } = this.bank;
    // Two cascaded band-passes narrow the band, so start from a slightly wider Q (linear for BP).
    const q = (0.75 * Math.sqrt(ratio)) / (ratio - 1) / p.width;
    const shift = Math.pow(2, p.formant / 12);
    const nyq = this.ctx.sampleRate / 2;
    const follow = Math.min(200, 0.35 / p.response); // rise time → cutoff
    for (const b of list) {
      for (const x of b.a) {
        set(x.frequency, b.f);
        set(x.Q, q);
      }
      for (const x of b.c) {
        set(x.frequency, Math.min(nyq * 0.9, b.f * shift));
        set(x.Q, q);
      }
      set(b.lp.frequency, follow);
      // Narrow bands pass less: more bands, more makeup. Presence tilts up to +12 dB at the top.
      const tilt = Math.pow(4, p.presence * (b.i / (n - 1)));
      set(b.scale.gain, MAKEUP * Math.sqrt(n / 16) * tilt);
    }
  }

  /** Connect an external modulator (mic / line input node), or null for the talker. */
  setInput(node) {
    if (this.input) {
      try { this.input.disconnect(this.modIn); } catch { /* already gone */ }
    }
    this.input = node;
    if (!this.ctx) return;
    if (node) node.connect(this.modIn);
    this.talkOut.gain.setTargetAtTime(node ? 0 : 1, this.ctx.currentTime, 0.02);
  }

  attach(engine) {
    super.attach(engine);
    if (this.input) this.setInput(this.input);
  }

  createVoice(note, velocity, t) {
    return new Voice(this, note, velocity, t);
  }

  applyParam(name, immediate) {
    const p = this.params;
    const t = this.ctx.currentTime;
    const tc = immediate ? 0.001 : 0.02;
    switch (name) {
      case 'saw':
      case 'sub':
      case 'noise':
      case 'sibilance':
        this.forEachVoice((v) => v.applyMix(t));
        break;
      case 'detune':
        this.forEachVoice((v) => v.applyPitch(t));
        break;
      case 'bands':
        // Loading a patch sets every key; rebuild once, after the rest has landed.
        queueMicrotask(() => this.buildBank());
        break;
      case 'formant':
      case 'width':
      case 'response':
      case 'presence':
        this.applyBank(immediate);
        break;
      case 'inputGain':
        this.modIn.gain.setTargetAtTime(p.inputGain, t, tc);
        break;
      case 'talkRate':
        this.lfo1.frequency.setTargetAtTime(p.talkRate, t, tc);
        this.lfo2.frequency.setTargetAtTime(p.talkRate * 1.618, t, tc);
        this.lfo3.frequency.setTargetAtTime(p.talkRate * 2.5, t, tc);
        break;
      // The envelope, glide and velocity apply from the next note.
    }
  }

  applyModWheel() {
    this.vibDepth.gain.setTargetAtTime(this.modWheel * 40, this.ctx.currentTime, 0.02);
  }
}

// ─── Factory presets ──────────────────────────────────────────────────────

export const PRESETS = [
  { name: 'Init', patch: {} },
  {
    name: 'Robot Voice',
    patch: { saw: 0.9, detune: 0, sub: 0.2, sibilance: 0.4, bands: '16', response: 0.012, presence: 0.5, voiceMode: 'mono', glide: 0.03, reverbMix: 0.1 },
  },
  {
    name: 'Vocoder Choir',
    patch: {
      saw: 0.8, detune: 18, sub: 0, noise: 0.08, sibilance: 0.3, bands: '32', width: 1.3, response: 0.04, presence: 0.35,
      aAttack: 0.25, aRelease: 1.4, reverbMix: 0.45, reverbSize: 4.5, delayMix: 0.12, delayTime: 0.45,
    },
  },
  {
    name: 'String Vox',
    patch: {
      saw: 1, detune: 26, sub: 0.15, noise: 0, sibilance: 0.2, bands: '16', width: 1.5, response: 0.06, presence: 0.2,
      aAttack: 0.5, aDecay: 1, aSustain: 0.9, aRelease: 2, reverbMix: 0.5, reverbSize: 5,
    },
  },
  {
    name: 'Chipmunk',
    patch: { formant: 9, saw: 0.8, detune: 6, sub: 0, bands: '16', response: 0.01, presence: 0.6, reverbMix: 0.12 },
  },
  {
    name: 'Giant',
    patch: { formant: -8, saw: 0.7, detune: 10, sub: 0.6, bands: '16', response: 0.03, presence: 0.1, voiceMode: 'mono', glide: 0.08, drive: 0.2 },
  },
  {
    name: 'Whisper Pad',
    patch: {
      saw: 0.2, detune: 12, sub: 0, noise: 0.8, sibilance: 0.6, bands: '32', width: 1.6, response: 0.05, presence: 0.7,
      aAttack: 0.6, aRelease: 2.5, reverbMix: 0.55, reverbSize: 6,
    },
  },
  {
    name: 'Talk Box Lead',
    patch: {
      saw: 1, detune: 4, sub: 0.35, sibilance: 0.25, bands: '8', width: 0.7, response: 0.015, presence: 0.3,
      voiceMode: 'mono', glide: 0.05, drive: 0.35, delayMix: 0.2, delayTime: 0.33, reverbMix: 0.15,
    },
  },
];

export default {
  id: 'vc6',
  model: 'VC-6',
  name: 'Vocoder',
  subtitle: 'Channel Vocoder',
  PARAMS,
  LAYOUT,
  PRESETS,
  create: () => new VocoderSynth(),
};
