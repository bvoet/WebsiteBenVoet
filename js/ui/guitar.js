// Guitar input: the mic (or an audio interface) through the tuner's pitch detector, as notes.
// One note at a time. The input goes to an analyser only, never to the speakers. Like midi.js it
// only reports notes; main.js routes them through its noteOn / noteOff.

import { detectPitch } from '../pitch.js?v=20261216a';

const FRAME = 12; // ms between reads
const STABLE = 2; // frames a new pitch must hold before it sounds
const QUIET = 3; // frames without a pitch before the note ends

/**
 * @param {AudioContext} ctx
 * @param {{noteOn(note, vel), noteOff(note)}} h
 * @param {AudioNode} [source] a test source instead of the mic
 * @returns {Promise<{stop()}>}
 */
export async function connectGuitar(ctx, h, source = null) {
  let stream = null;
  if (!source) {
    // Voice processing would eat sustained notes, so switch it all off.
    stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
    });
    source = ctx.createMediaStreamSource(stream);
  }
  const analyser = ctx.createAnalyser();
  analyser.fftSize = 2048;
  analyser.smoothingTimeConstant = 0;
  source.connect(analyser); // analyser only: never to the speakers
  const buf = new Float32Array(analyser.fftSize);

  let note = null;
  let cand = null;
  let held = 0;
  let quiet = 0;
  let level = 0;

  const off = () => {
    if (note != null) h.noteOff(note);
    note = null;
  };

  const read = () => {
    analyser.getFloatTimeDomainData(buf);
    let sum = 0;
    for (let i = 0; i < buf.length; i++) sum += buf[i] * buf[i];
    const rms = Math.sqrt(sum / buf.length);
    const f = detectPitch(buf, ctx.sampleRate);
    const attack = rms > 0.02 && rms > level * 2; // a fresh pick, also of the same note
    level = rms;
    if (!f) {
      cand = null;
      if (++quiet >= QUIET) off();
      return;
    }
    quiet = 0;
    const m = 69 + 12 * Math.log2(f / 440);
    const r = Math.round(m);
    if (Math.abs(m - r) > 0.35) return; // between notes: a bend or a slide
    if (r === note && !attack) return;
    held = r === cand ? held + 1 : 1;
    cand = r;
    if (held < STABLE && !(attack && r === note)) return;
    off();
    note = r;
    cand = null;
    h.noteOn(r, Math.max(0.3, Math.min(1, rms * 8)));
  };
  const timer = setInterval(read, FRAME);

  return {
    stop() {
      clearInterval(timer);
      off();
      source.disconnect(analyser);
      if (stream) for (const t of stream.getTracks()) t.stop();
    },
  };
}
