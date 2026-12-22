// A plucked steel string (Karplus-Strong) on AudioEngine's bus, with the same
// noteOn(midi, vel, t) / noteOff(midi, t) shape as the synths. noteOn returns the voice, so
// bend(voice, semitones, t) can pull it sharp while it rings. Each note is
// rendered once into a buffer and cached; a fractional delay keeps it in tune.

export function createGuitar(engine) {
  const ctx = engine.ctx;
  const bufs = new Map();
  const ringing = new Map(); // midi -> [{ src, g }]

  // Body: a little low-mid warmth, the top of the pick rolled off.
  const body = ctx.createBiquadFilter();
  body.type = 'peaking';
  body.frequency.value = 180;
  body.Q.value = 0.9;
  body.gain.value = 4;
  const top = ctx.createBiquadFilter();
  top.type = 'lowpass';
  top.frequency.value = 5200;
  const out = ctx.createGain();
  out.gain.value = 0.55;
  body.connect(top).connect(out).connect(engine.bus);

  function render(midi) {
    const sr = ctx.sampleRate;
    const f = 440 * 2 ** ((midi - 69) / 12);
    const t60 = Math.min(5, Math.max(1.4, 5 - (midi - 40) / 9));
    const n = Math.ceil(sr * Math.min(t60, 4));
    const buf = ctx.createBuffer(1, n, sr);
    const y = buf.getChannelData(0);
    const D = sr / f - 0.5; // the two-point average adds half a sample
    const N = Math.round(D);

    // The pick: a short soft noise burst, notched where the string is plucked.
    const exc = new Float32Array(N + 2);
    let prev = 0;
    for (let k = 0; k < exc.length; k++) {
      const r = Math.random() * 2 - 1;
      exc[k] = (r + prev) * 0.5;
      prev = r;
    }
    const pos = Math.max(1, Math.round(N * 0.14));
    for (let k = exc.length - 1; k >= pos; k--) exc[k] -= exc[k - pos];
    let peak = 0;
    for (const v of exc) peak = Math.max(peak, Math.abs(v));
    for (let k = 0; k < exc.length && k < n; k++) y[k] = exc[k] / (peak || 1);

    const rho = 0.001 ** (1 / (f * t60));
    const fl = Math.floor(D);
    const fr = D - fl;
    const at = (k) => (k < 0 ? 0 : y[k]);
    for (let k = exc.length; k < n; k++) {
      const a = at(k - fl) * (1 - fr) + at(k - fl - 1) * fr;
      const b = at(k - fl - 1) * (1 - fr) + at(k - fl - 2) * fr;
      y[k] = rho * 0.5 * (a + b);
    }
    // Fade the tail so a long note never clicks off.
    const fade = Math.min(n, Math.round(sr * 0.05));
    for (let k = 0; k < fade; k++) y[n - 1 - k] *= k / fade;
    return buf;
  }

  return {
    noteOn(midi, vel = 0.8, t = ctx.currentTime) {
      if (!bufs.has(midi)) bufs.set(midi, render(midi));
      const src = ctx.createBufferSource();
      src.buffer = bufs.get(midi);
      const g = ctx.createGain();
      g.gain.value = 0.25 + 0.75 * vel;
      src.connect(g).connect(body);
      src.start(t);
      const voice = { src, g };
      const list = ringing.get(midi) || [];
      list.push(voice);
      ringing.set(midi, list);
      src.onended = () => {
        g.disconnect();
        const l = ringing.get(midi);
        if (l) l.splice(l.indexOf(voice), 1);
      };
      return voice;
    },

    bend(voice, semitones, t = ctx.currentTime) {
      voice.src.playbackRate.setTargetAtTime(2 ** (semitones / 12), t, 0.012);
    },

    // Damp the string: a quick fade, like a palm on it.
    noteOff(midi, t = ctx.currentTime) {
      const v = ringing.get(midi)?.find((x) => !x.off);
      if (!v) return;
      v.off = true;
      v.g.gain.setTargetAtTime(0, Math.max(t, ctx.currentTime), 0.08);
      v.src.stop(Math.max(t, ctx.currentTime) + 0.6);
    },

    allNotesOff() {
      for (const l of ringing.values()) for (const v of l) {
        v.g.gain.setTargetAtTime(0, ctx.currentTime, 0.02);
        try { v.src.stop(ctx.currentTime + 0.1); } catch { /* already stopped */ }
      }
    },
  };
}
