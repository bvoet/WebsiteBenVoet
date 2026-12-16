// Pitch detection by normalised autocorrelation, shared by the tuner and Synth Lab's guitar input.
// Returns the frequency of a time-domain buffer in Hz, or null for silence or no clear pitch.

export function detectPitch(data, sr) {
  const N = data.length;
  let rms = 0;
  for (let i = 0; i < N; i++) rms += data[i] * data[i];
  rms = Math.sqrt(rms / N);
  if (rms < 0.005) return null;

  const minLag = Math.floor(sr / 1400);
  const maxLag = Math.min(Math.floor(sr / 50), (N >> 1) - 1); // down to ~50 Hz (Bb1 is 58 Hz)
  const W = N - maxLag;
  const r = new Float32Array(maxLag + 2);
  for (let lag = minLag; lag <= maxLag + 1; lag++) {
    let ac = 0;
    let m = 0;
    for (let i = 0; i < W; i++) {
      const a = data[i];
      const b = data[i + lag];
      ac += a * b;
      m += a * a + b * b;
    }
    r[lag] = m > 0 ? (2 * ac) / m : 0;
  }
  // Highest peak, then the first peak that comes close to it (avoids octave errors).
  let best = 0;
  for (let lag = minLag + 1; lag <= maxLag; lag++) if (r[lag] > best) best = r[lag];
  if (best < 0.6) return null;
  for (let lag = minLag + 1; lag <= maxLag; lag++) {
    if (r[lag] >= 0.9 * best && r[lag] >= r[lag - 1] && r[lag] >= r[lag + 1]) {
      const a = r[lag - 1];
      const b = r[lag];
      const c = r[lag + 1];
      const den = a - 2 * b + c;
      const shift = den ? (a - c) / (2 * den) : 0;
      return sr / (lag + shift);
    }
  }
  return null;
}
