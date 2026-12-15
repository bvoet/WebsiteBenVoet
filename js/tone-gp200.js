// Sends a Tone Match answer to a Valeton GP-200 over USB with Web MIDI (SysEx).
// The SysEx layout was reverse-engineered by Preset Forge (github.com/phash/gp200editor,
// docs/sysex-protocol.md) and tested there on firmware 1.8.0. This writes the unit's
// edit buffer only: nothing is saved to a preset until Save is pressed on the unit.

import { GP200 } from './tone-devices.js?v=20261215a';

const HEAD = [0xf0, 0x21, 0x25, 0x7e, 0x47, 0x50, 0x2d, 0x32]; // Valeton, "GP-2"
export const BLOCKS = { PRE: 0, WAH: 1, DST: 2, AMP: 3, NR: 4, CAB: 5, EQ: 6, MOD: 7, DLY: 8, RVB: 9, VOL: 10 };
// Blocks the answer leaves out are switched off, so the current preset's effects don't keep sounding.
// AMP, CAB and VOL stay as they are: switching those off leaves no usable sound.
const OFF_WHEN_UNUSED = ['PRE', 'WAH', 'DST', 'NR', 'EQ', 'MOD', 'DLY', 'RVB'];

const SETTLE_MS = 400; // the unit drops parameter writes that arrive while it still loads the effect
const PARAM_GAP_MS = 40;

// ── Messages ─────────────────────────────────────────────────────────

// A message of `length` bytes: header, command, sub-command, then the bytes in `at` (offset → value).
function frame(length, cmd, sub, at) {
  const m = new Array(length).fill(0);
  m.splice(0, 10, ...HEAD, cmd, sub);
  for (const [i, v] of Object.entries(at)) m[i] = v;
  m[length - 1] = 0xf7;
  return m;
}

const nibbles = (bytes) => [...bytes].flatMap((b) => [b >> 4, b & 15]);

export const msg = {
  identity: () => frame(22, 0x11, 0x04, { 14: 1, 15: 2 }),
  editorMode: () => frame(14, 0x11, 0x12, {}),
  version: () => frame(34, 0x11, 0x0a, { 15: 1, 18: 6, 21: 0x0d, 22: 4, 23: 0x0f, 24: 7, 25: 8, 26: 0x0b, 29: 0x0c, 30: 0x0b, 31: 4, 32: 5 }),
  // Puts effect `id` into `block`. Only ids without a sub-category byte can be sent this way.
  effect: (block, id) => frame(54, 0x12, 0x14, {
    18: 4, 29: 1, 30: 6, 34: 8, 38: block, 41: 7, 42: 6, 44: 2, 45: (id >> 4) & 15, 46: id & 15, 52: id >>> 24,
  }),
  toggle: (block, on) => frame(46, 0x12, 0x10, { 18: 4, 29: 1, 30: 5, 34: 4, 38: block, 40: on ? 1 : 0, 41: 9, 42: 12, 44: 2 }),
  param(block, index, id, value) {
    const d = new DataView(new ArrayBuffer(24));
    d.setUint8(2, 4);
    d.setUint8(8, 5);
    d.setUint8(10, 0x0c);
    d.setUint8(12, block);
    d.setUint8(13, index);
    // The unit reads the first parameter of a block from this log-scaled copy, not from the float.
    d.setUint16(14, value > 0 ? Math.min(0xffff, Math.round(16367 + 16 * Math.log2(value))) : 0, true);
    d.setUint32(16, id, true);
    d.setFloat32(20, value, true);
    const m = frame(62, 0x12, 0x18, {});
    m.splice(13, 48, ...nibbles(new Uint8Array(d.buffer)));
    return m;
  },
};

// ── From Gemini's answer to what gets sent ───────────────────────────

const norm = (s) => String(s).toLowerCase().replace(/[^a-z0-9+]/g, '');

// One block of the answer as [block number, effect id, [[param index, value]…]], or null when the model
// isn't one the page knows for that module. Parameters the answer leaves out get the model's default.
export function planBlock(b) {
  const slot = b.slot;
  if (!(slot in BLOCKS)) return null;
  const model = GP200.find((m) => m[1] === slot && m[0] === String(b.id).toLowerCase())
    || GP200.find((m) => m[1] === slot && norm(m[2]) === norm(b.model));
  if (!model) return null;
  const given = new Map(b.params.map((p) => [norm(p.name), p]));
  const values = model[4].map(([name, index, def, min, max]) => {
    const p = given.get(norm(name));
    if (!p) return [index, def];
    if (Array.isArray(min)) {
      const i = min.findIndex((o) => norm(o) === norm(p.value));
      return [index, i < 0 ? def : i];
    }
    let n = parseFloat(String(p.value).replace(',', '.'));
    if (!Number.isFinite(n)) return [index, def];
    if (p.max > 0 && min === 0 && max === 100 && p.max !== 100) n = (n / p.max) * 100;
    n = Math.min(max, Math.max(min, n));
    return [index, max - min >= 20 ? Math.round(n) : Math.round(n * 10) / 10];
  });
  return { slot, block: BLOCKS[slot], id: parseInt(model[0], 16), name: model[2], values };
}

export function plan(chain) {
  const blocks = [];
  const skipped = [];
  for (const b of chain) {
    const p = planBlock(b);
    if (p && !blocks.some((x) => x.block === p.block)) blocks.push(p);
    else skipped.push(b.slot);
  }
  return { blocks, skipped, ok: blocks.some((b) => b.slot === 'AMP') };
}

// Every message of a push, in order, with the pause to take after it. Two passes: the unit can miss a
// parameter that lands while another block's effect is still loading, so all values go out once more.
export function messages(p) {
  const out = [];
  const params = (b) => {
    for (const [index, v] of b.values) out.push([msg.param(b.block, index, b.id, v), PARAM_GAP_MS]);
    // The first write to a block opens it and can be swallowed; repeat parameter 0 at the end.
    if (b.values.length) out.push([msg.param(b.block, b.values[0][0], b.id, b.values[0][1]), PARAM_GAP_MS]);
  };
  for (const b of p.blocks) {
    out.push([msg.effect(b.block, b.id), SETTLE_MS]);
    params(b);
    out.push([msg.toggle(b.block, true), 10]);
  }
  for (const slot of OFF_WHEN_UNUSED) {
    if (!p.blocks.some((b) => b.slot === slot)) out.push([msg.toggle(BLOCKS[slot], false), 10]);
  }
  p.blocks.forEach(params);
  return out;
}

// ── Talking to the unit ──────────────────────────────────────────────

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const isReply = (d, sub) => d.length > 10 && HEAD.every((b, i) => d[i] === b) && d[8] === 0x12 && d[9] === sub;

// Waits for a reply with sub-command `sub` on any of `inputs`; resolves with that input, or null on timeout.
function waitReply(inputs, sub, ms) {
  return new Promise((resolve) => {
    const done = (port) => {
      clearTimeout(timer);
      inputs.forEach((i) => i.removeEventListener('midimessage', on));
      resolve(port);
    };
    const on = (e) => isReply(e.data, sub) && done(e.target);
    inputs.forEach((i) => i.addEventListener('midimessage', on));
    const timer = setTimeout(() => done(null), ms);
  });
}

export class SendError extends Error {}

// Must be called from a click: the browser asks for MIDI permission there.
export async function send(chain, onProgress = () => {}) {
  const p = plan(chain);
  if (!p.ok) throw new SendError('This answer has no GP-200 amp the page can load. Ask again.');
  let access;
  try {
    access = await navigator.requestMIDIAccess({ sysex: true });
  } catch {
    throw new SendError('The browser didn’t allow MIDI. Allow it for this site and try again.');
  }
  const outputs = [...access.outputs.values()];
  const inputs = [...access.inputs.values()];
  // Ports are named differently per system, so ask every output and use the one the GP-200 answers on.
  const named = outputs.filter((o) => /gp.?200|valeton/i.test(o.name || ''));
  let out = null;
  for (const o of named.length ? named : outputs) {
    const reply = waitReply(inputs, 0x08, 1500);
    o.send(msg.identity());
    if (await reply) {
      out = o;
      break;
    }
  }
  try {
    if (!out) throw new SendError('No GP-200 answered. Connect it by USB, close the Valeton editor, and try again.');
    out.send(msg.editorMode());
    await sleep(100);
    const version = waitReply(inputs, 0x0a, 1500);
    out.send(msg.version());
    await version;

    const list = messages(p);
    for (const [i, [m, wait]] of list.entries()) {
      out.send(m);
      await sleep(wait);
      onProgress(i + 1, list.length);
    }
    return p;
  } finally {
    // Let go of the ports, or the Valeton editor can't open them while this tab is open.
    [...outputs, ...inputs].forEach((port) => port.close().catch(() => {}));
  }
}
