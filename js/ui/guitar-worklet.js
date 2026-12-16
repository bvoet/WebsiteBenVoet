// AudioWorklet for Synth Lab's guitar input: YIN pitch tracking on the audio thread.
// The input is averaged down to half rate (a guitar's fundamental stays under 1.4 kHz) and checked
// every 256 samples (~5 ms). The window reads back from the newest sample, so a high note needs
// ~16 ms of signal and a low E ~28 ms. It posts { note, vel } only when the sounding note changes:
// a MIDI note, or null for silence. Runs in AudioWorkletGlobalScope: no imports, no DOM.

const FLOOR = 70; // Hz: drop D's low D is 73
const CEIL = 1400;
const W = 384; // YIN window in half-rate samples
const THRESHOLD = 0.15; // YIN aperiodicity: lower is stricter
const GATE = 0.003; // RMS below this is silence
const EVERY = 256; // input samples between checks
const STABLE = 2; // checks a new note must hold (~10 ms) unless it's a fresh pick
const QUIET = 3; // checks without a pitch before the note ends
const LOCK = 6; // checks (~30 ms) after a note-on before a level jump counts as a new pick

class GuitarTracker extends AudioWorkletProcessor {
  constructor() {
    super();
    this.rate = sampleRate / 2;
    this.maxLag = Math.floor(this.rate / FLOOR);
    this.minLag = Math.max(2, Math.floor(this.rate / CEIL));
    this.mask = 2047;
    this.ring = new Float32Array(this.mask + 1);
    this.pos = 0;
    this.x = new Float32Array(W + this.maxLag + 1);
    this.d = new Float32Array(this.maxLag + 2);
    this.since = 0;
    this.note = null;
    this.cand = null;
    this.held = 0;
    this.quiet = 0;
    this.peak = 0.05; // loudest recent level, so velocity follows any input gain
    this.lock = 0;
    this.past = new Float32Array(3); // RMS of the last checks, oldest first
  }

  process(inputs) {
    const ch = inputs[0];
    if (ch && ch.length) {
      const a = ch[0];
      const b = ch[1];
      for (let i = 0; i + 1 < a.length; i += 2) {
        // Mix the channels (an interface may put the guitar on one side) and halve the rate.
        const s = b ? (a[i] + a[i + 1] + b[i] + b[i + 1]) / 2 : (a[i] + a[i + 1]) / 2;
        this.ring[this.pos] = s;
        this.pos = (this.pos + 1) & this.mask;
      }
      this.since += a.length;
      if (this.since >= EVERY) {
        this.since = 0;
        this.track();
      }
    }
    return true;
  }

  // Pitch of the newest W + maxLag samples in Hz, or 0.
  pitch() {
    const { x, d, maxLag } = this;
    for (let k = 0; k < x.length; k++) x[k] = this.ring[(this.pos - 1 - k) & this.mask];
    // Difference function and its cumulative-mean normalisation (YIN steps 2 and 3).
    let sum = 0;
    d[0] = 1;
    for (let tau = 1; tau <= maxLag; tau++) {
      let acc = 0;
      for (let j = 0; j < W; j++) {
        const diff = x[j] - x[j + tau];
        acc += diff * diff;
      }
      sum += acc;
      d[tau] = sum > 0 ? (acc * tau) / sum : 1;
    }
    // First dip under the threshold, followed down to its bottom.
    let tau = this.minLag;
    while (tau < maxLag && d[tau] >= THRESHOLD) tau++;
    if (tau >= maxLag) return 0;
    while (tau + 1 < maxLag && d[tau + 1] < d[tau]) tau++;
    const a = d[tau - 1];
    const b = d[tau];
    const c = d[tau + 1];
    const den = a - 2 * b + c;
    return this.rate / (tau + (den ? (a - c) / (2 * den) : 0));
  }

  track() {
    let e = 0;
    for (let k = 0; k < W; k++) {
      const s = this.ring[(this.pos - 1 - k) & this.mask];
      e += s * s;
    }
    const rms = Math.sqrt(e / W);
    // A fresh pick, also of the same note; not the rest of the swell that started this note.
    const before = this.past[0]; // ~15 ms ago
    this.past.copyWithin(0, 1);
    this.past[2] = rms;
    const attack = this.lock === 0 && rms > 0.01 && rms > before * 1.6;
    if (this.lock > 0) this.lock--;
    this.peak = Math.max(rms, this.peak * 0.9995, 0.02); // halves in ~7 s
    const f = rms < GATE ? 0 : this.pitch();
    if (!f) {
      this.cand = null;
      if (++this.quiet >= QUIET && this.note !== null) this.send(null, 0);
      return;
    }
    this.quiet = 0;
    const m = 69 + 12 * Math.log2(f / 440);
    const r = Math.round(m);
    if (Math.abs(m - r) > 0.4) return; // between notes: a bend or a slide
    if (r === this.note && !attack) return;
    this.held = r === this.cand ? this.held + 1 : 1;
    this.cand = r;
    if (this.held < STABLE && !attack) return;
    this.cand = null;
    this.send(r, 0.3 + 0.7 * Math.min(1, rms / this.peak));
  }

  send(note, vel) {
    this.note = note;
    if (note !== null) this.lock = LOCK;
    this.port.postMessage({ note, vel });
  }
}

registerProcessor('guitar-tracker', GuitarTracker);
