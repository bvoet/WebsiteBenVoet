// Guitar input: an audio input (best a cable into an interface, such as the GP-200's USB audio)
// through a YIN pitch tracker on the audio thread (guitar-worklet.js), as notes. One note at a
// time. The input goes to the tracker only, never to the speakers. Like midi.js it only reports
// notes; main.js routes them through its noteOn / noteOff.

const WORKLET = new URL('./guitar-worklet.js?v=20261216d', import.meta.url).href;
const loaded = new WeakSet();

/** Audio inputs; their labels are empty until the page has had mic access once. */
export async function listInputs() {
  return (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'audioinput');
}

/**
 * An audio input stream, raw: voice processing would eat sustained notes and add delay.
 * Falls back to the default input when the saved one is gone.
 */
export async function openInput(deviceId = '') {
  const audio = { echoCancellation: false, noiseSuppression: false, autoGainControl: false, latency: 0 };
  try {
    return await navigator.mediaDevices.getUserMedia({ audio: deviceId ? { ...audio, deviceId: { exact: deviceId } } : audio });
  } catch (err) {
    if (!deviceId || !['OverconstrainedError', 'NotFoundError'].includes(err.name)) throw err;
    return navigator.mediaDevices.getUserMedia({ audio });
  }
}

/**
 * @param {AudioContext} ctx
 * @param {{noteOn(note, vel), noteOff(note)}} h
 * @param {{source?: AudioNode, deviceId?: string}} [opts] a test source instead of an input
 * @returns {Promise<{deviceId: string, label: string, stop()}>}
 */
export async function connectGuitar(ctx, h, { source = null, deviceId = '' } = {}) {
  if (!loaded.has(ctx)) {
    await ctx.audioWorklet.addModule(WORKLET);
    loaded.add(ctx);
  }
  let stream = null;
  if (!source) {
    stream = await openInput(deviceId);
    source = ctx.createMediaStreamSource(stream);
  }
  const node = new AudioWorkletNode(ctx, 'guitar-tracker', { numberOfOutputs: 0 });
  let note = null;
  node.port.onmessage = ({ data }) => {
    if (note != null) h.noteOff(note);
    note = data.note;
    if (note != null) h.noteOn(note, data.vel);
  };
  source.connect(node); // the tracker only: never to the speakers
  const track = stream?.getAudioTracks()[0];
  return {
    deviceId: track?.getSettings().deviceId || '',
    label: track?.label || '',
    stop() {
      node.port.onmessage = null;
      source.disconnect(node);
      if (note != null) h.noteOff(note);
      note = null;
      if (stream) for (const t of stream.getTracks()) t.stop();
    },
  };
}
