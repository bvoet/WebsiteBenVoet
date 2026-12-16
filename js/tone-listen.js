// Listen: record a short clip from the mic and hand it over as 16 kHz mono WAV in base64, the
// smallest form Gemini takes everywhere (Chrome records WebM, Safari MP4; both decode here).
// The mic is never played back, and it's released as soon as the clip ends.

const RATE = 16000;

/**
 * Starts recording at once. `done` resolves with the clip's base64 WAV after `seconds`, or
 * earlier on stop(); it rejects when the mic is refused or the clip is shorter than a second.
 */
export async function record(seconds, onTick = () => {}) {
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
  });
  let rec;
  try {
    rec = new MediaRecorder(stream);
  } catch (err) {
    for (const t of stream.getTracks()) t.stop();
    throw err;
  }
  const chunks = [];
  rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  const stopped = new Promise((resolve) => (rec.onstop = resolve));
  let left = seconds;
  const tick = setInterval(() => {
    onTick(--left);
    if (left <= 0) stop();
  }, 1000);
  function stop() {
    clearInterval(tick);
    if (rec.state !== 'inactive') rec.stop();
    for (const t of stream.getTracks()) t.stop();
  }
  rec.start();
  onTick(left);
  const done = stopped.then(() => toWav(new Blob(chunks, { type: rec.mimeType })));
  return { stop, done };
}

async function toWav(blob) {
  const Ctx = window.AudioContext || window.webkitAudioContext;
  const ctx = new Ctx();
  let buf;
  try {
    buf = await ctx.decodeAudioData(await blob.arrayBuffer());
  } finally {
    ctx.close();
  }
  if (buf.duration < 1) throw new Error('short');
  const off = new OfflineAudioContext(1, Math.ceil(buf.duration * RATE), RATE);
  const src = off.createBufferSource();
  src.buffer = buf;
  src.connect(off.destination);
  src.start();
  const pcm = (await off.startRendering()).getChannelData(0);
  // Both clips peak at the same level, so loudness doesn't count as tone.
  let peak = 0;
  for (const x of pcm) peak = Math.max(peak, Math.abs(x));
  const gain = peak > 0.001 ? 0.9 / peak : 1;
  const out = new DataView(new ArrayBuffer(44 + pcm.length * 2));
  const text = (at, s) => [...s].forEach((c, i) => out.setUint8(at + i, c.charCodeAt(0)));
  text(0, 'RIFF');
  out.setUint32(4, 36 + pcm.length * 2, true);
  text(8, 'WAVEfmt ');
  out.setUint32(16, 16, true);
  out.setUint16(20, 1, true); // PCM
  out.setUint16(22, 1, true); // mono
  out.setUint32(24, RATE, true);
  out.setUint32(28, RATE * 2, true);
  out.setUint16(32, 2, true);
  out.setUint16(34, 16, true);
  text(36, 'data');
  out.setUint32(40, pcm.length * 2, true);
  for (let i = 0; i < pcm.length; i++) out.setInt16(44 + i * 2, Math.max(-1, Math.min(1, pcm[i] * gain)) * 0x7fff, true);
  const bytes = new Uint8Array(out.buffer);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}
