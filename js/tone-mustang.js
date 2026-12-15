// Sends a Tone Match answer to a Fender Mustang Micro Plus over Bluetooth LE (Web Bluetooth).
// The protocol (service, startup sequence, keep-alive, protobuf commands, LZ4-compressed JSON
// presets) was worked out by Maneline (github.com/tim-littlefair/maneline) and the Micro Plus
// editor (github.com/jonasjancarik/micro-plus-editor), tested there on firmware 1.1.11.
// The page saves the sound as a NEW preset in the first empty slot and reads it back; it never
// writes over an existing preset.

import { MUSTANG } from './tone-devices.js?v=20261215a';

const SERVICE = '90559580-b707-11ee-acb1-7b7e30f1af54';
const REQUEST = '820a7e34-4e0a-4f90-8520-04ebce35a3a1';
const RESPONSE = '1017adcc-dcbc-4387-a59f-2546b2ea5bb0';
const HANDSHAKE = ['3500021a00', '3500040a023a00', '3500040a027200', '3500060a0422020801',
  '3500050a03b20100', '3500050a03ca0100', '3500041a020801'];
const KEEPALIVE = '3500050a03c20100'; // every 250 ms, or the amp stops answering
const PACKET_GAP_MS = 30; // packets sent back to back get lost
const CHUNK = 117;
const [START, MIDDLE, LAST] = [0x33, 0x34, 0x35];
// Commands the page sends, and the replies it waits for.
const CMD = { current: 4, readPreset: 12, replace: 17, saveAs: 18 };
const ERRORS = ['unsupported command', 'operation failed', 'invalid parameter', 'invalid module',
  'parameter value out of range', 'factory restore in progress'];

export const NODES = { STOMP: 'stomp', MOD: 'mod', AMP: 'amp', DLY: 'delay', RVB: 'reverb' };

// ── Bytes ────────────────────────────────────────────────────────────

const hex = (s) => Uint8Array.from(s.match(/../g), (h) => parseInt(h, 16));
const cat = (...parts) => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
};

function varint(n) {
  const out = [];
  for (; n > 127; n = Math.floor(n / 128)) out.push((n % 128) | 128);
  out.push(n);
  return Uint8Array.from(out);
}

function readVarint(b, at) {
  let n = 0;
  for (let scale = 1; at < b.length; scale *= 128) {
    const byte = b[at++];
    n += (byte & 127) * scale;
    if (byte < 128) return [n, at];
  }
  throw new Error('truncated varint');
}

// Protobuf fields: a number (wire type 0) or bytes (wire type 2).
const num = (field, n) => cat(varint(field * 8), varint(n));
const bytes = (field, b) => cat(varint(field * 8 + 2), varint(b.length), b);
const str = (field, s) => bytes(field, new TextEncoder().encode(s));

// [[field, number | Uint8Array]…]; fixed 32/64-bit fields are kept as bytes.
export function fields(b) {
  const out = [];
  for (let at = 0; at < b.length;) {
    let tag;
    [tag, at] = readVarint(b, at);
    const wire = tag & 7;
    let v;
    if (wire === 0) [v, at] = readVarint(b, at);
    else {
      let len = wire === 1 ? 8 : 4;
      if (wire === 2) [len, at] = readVarint(b, at);
      else if (wire !== 1 && wire !== 5) throw new Error(`wire type ${wire}`);
      v = b.slice(at, at + len);
      at += len;
    }
    out.push([Math.floor(tag / 8), v]);
  }
  return out;
}

// A command, split into Bluetooth packets of [marker, 0, length, …bytes].
export function packets(kind, payload) {
  const msg = bytes(1, bytes(kind, payload));
  const out = [];
  for (let at = 0; at < msg.length; at += CHUNK) {
    const part = msg.slice(at, at + CHUNK);
    const marker = at + CHUNK >= msg.length ? LAST : at === 0 ? START : MIDDLE;
    out.push(cat(Uint8Array.of(marker, 0, part.length), part));
  }
  return out;
}

// LZ4 block format, as the amp stores presets. Decoding is the standard algorithm; encoding writes
// one run of literals, which every LZ4 decoder accepts (bigger, but a preset is only a few KB).
export function lz4Decode(b) {
  const out = [];
  const length = (start, at) => {
    let n = start;
    if (start === 15) for (let x = 255; x === 255; n += x) x = b[at++];
    return [n, at];
  };
  for (let at = 0; at < b.length;) {
    const token = b[at++];
    let n;
    [n, at] = length(token >> 4, at);
    for (let i = 0; i < n; i++) out.push(b[at++]);
    if (at >= b.length) break;
    const offset = b[at] | (b[at + 1] << 8);
    at += 2;
    if (!offset || offset > out.length) throw new Error('bad LZ4 offset');
    [n, at] = length(token & 15, at);
    for (let i = 0, from = out.length - offset; i < n + 4; i++) out.push(out[from + i]);
  }
  return Uint8Array.from(out);
}

export function lz4Encode(b) {
  const head = [Math.min(b.length, 15) << 4];
  if (b.length >= 15) {
    let n = b.length - 15;
    for (; n >= 255; n -= 255) head.push(255);
    head.push(n);
  }
  return cat(Uint8Array.from(head), b);
}

// ── From Gemini's answer to the preset ───────────────────────────────

const norm = (s) => String(s).toLowerCase().replace(/[^a-z0-9]/g, '');

export function planBlock(b) {
  const node = NODES[b.slot];
  if (!node) return null;
  const model = MUSTANG.find((m) => m[1] === b.slot && m[0] === b.id)
    || MUSTANG.find((m) => m[1] === b.slot && norm(m[2]) === norm(b.model));
  if (!model) return null;
  const knobs = new Map(model[3].map(([label, key]) => [norm(label), key]));
  const values = b.params.map((p) => [knobs.get(norm(p.name)), p]).filter(([key]) => key);
  return { slot: b.slot, node, id: model[0], name: model[2], values };
}

export function plan(blocks) {
  const nodes = {};
  const skipped = [];
  for (const b of blocks) {
    const p = planBlock(b);
    if (p && !nodes[p.node]) nodes[p.node] = p;
    else skipped.push(b.slot);
  }
  return { nodes, skipped, ok: Boolean(nodes.amp) };
}

const HZ = new Set(['ratehz', 'modratehz', 'panratehz']);
const SECONDS = new Set(['dlytime', 'delaytime', 'time']);
const EQ_BANDS = new Set(['low', 'lowmid', 'mid', 'highmid', 'high', 'gain']);
const WET_IN_DB = new Set(['ACD_BoilerPlateTapeLite', 'ACD_FenderLargeModulatedHall']);
const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));

// The value the amp stores for an answer's knob, judged by the key and by what the amp holds now
// (0–1 for a knob, dB, Hz or seconds otherwise). Null leaves the amp's own default.
export function convert(key, current, p, model) {
  if (typeof current === 'boolean') return /^(on|true|yes|aan)$/i.test(p.value);
  if (typeof current !== 'number') return null;
  const n = parseFloat(String(p.value).replace(',', '.'));
  if (!Number.isFinite(n)) return null;
  const turn = clamp(p.max > 0 ? n / p.max : n / 10, 0, 1); // a 0-10 knob as 0–1
  if (model === 'ACD_MustangFiveBandEq1' && EQ_BANDS.has(key)) return clamp(n, -12, 12);
  if (HZ.has(key)) return clamp(n, 0.1, 10);
  if (SECONDS.has(key)) return clamp(n > 10 ? n / 1000 : n, 0.03, 1.5);
  // shortcut: amp volume maps 0-10 onto -40…-10 dB (5 = -25 dB, the factory presets' level) to avoid a loud jump.
  if (key === 'volume') return -40 + turn * 30;
  if (key === 'outputlevel') return -24 + turn * 24;
  if (key === 'wetlvl' && (WET_IN_DB.has(model) || current < 0 || current > 1)) return -30 + turn * 30;
  if (current >= 0 && current <= 1) return turn;
  return null;
}

// The current preset with the answer's models and knobs, renamed and given a new identity.
export function build(doc, p, name) {
  const preset = structuredClone(doc);
  for (const n of preset.audioGraph.nodes) {
    const b = p.nodes[n.nodeId];
    const params = n.dspUnitParameters;
    // A position the answer doesn't use keeps its model but is switched off.
    if ('bypass' in params) params.bypass = !b;
    if (!b) continue;
    for (const [key, given] of b.values) {
      if (!(key in params)) continue;
      const v = convert(key, params[key], given, b.id);
      if (v !== null) params[key] = typeof v === 'number' ? Math.round(v * 1000) / 1000 : v;
    }
  }
  // The usual order: stomp, mod, amp, delay, reverb. Each link carries both stereo channels.
  const route = ['preset', ...Object.values(NODES), 'preset'];
  const ids = preset.audioGraph.nodes.map((n) => n.nodeId).sort().join();
  if (ids === Object.values(NODES).sort().join()) {
    preset.audioGraph.connections = route.slice(0, -1).flatMap((from, i) => [0, 1].map((index) => ({
      input: { nodeId: from, index }, output: { nodeId: route[i + 1], index },
    })));
  }
  preset.info.displayName = name;
  preset.info.preset_id = crypto.randomUUID().toUpperCase();
  preset.info.is_factory_default = false;
  return preset;
}

// A preset name the amp's 16-character display can show.
export const presetName = (title) => (String(title).normalize('NFKD').replace(/[^\x20-\x7e]/g, '').trim().slice(0, 16).trim() || 'Tone Match');

// ── Talking to the amp ───────────────────────────────────────────────

export class SendError extends Error {}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

class Link {
  constructor(device) {
    this.device = device;
    this.buffer = new Uint8Array();
    this.replies = []; // [kind, content bytes] as they arrive
    this.waiters = new Set();
    this.queue = Promise.resolve();
  }

  async open() {
    const server = await this.device.gatt.connect();
    const service = await server.getPrimaryService(SERVICE);
    this.tx = await service.getCharacteristic(REQUEST);
    this.rx = await service.getCharacteristic(RESPONSE);
    this.rx.addEventListener('characteristicvaluechanged', (e) => {
      const v = e.target.value;
      this.receive(new Uint8Array(v.buffer.slice(v.byteOffset, v.byteOffset + v.byteLength)));
    });
    await this.rx.startNotifications();
    this.device.addEventListener('gattserverdisconnected', () => this.wake());
  }

  // Packets of one message come in order; the amp sometimes marks a middle packet as the last one,
  // so a message ends when its own length says so.
  receive(packet) {
    const marker = packet[0];
    if (marker === START) this.buffer = new Uint8Array();
    else if (marker !== MIDDLE && marker !== LAST) return;
    else if (marker === MIDDLE && !this.buffer.length) return; // the tail of something sent before we listened
    this.buffer = cat(this.buffer, packet.subarray(3));
    if (marker !== LAST) return;
    const m = this.buffer;
    if (m[0] === 0x12) {
      try {
        const [len, at] = readVarint(m, 1);
        if (m.length < at + len) return;
      } catch {
        return;
      }
    }
    this.buffer = new Uint8Array();
    try {
      for (const [field, body] of fields(m)) {
        if (field !== 2 || !(body instanceof Uint8Array)) continue;
        for (const [kind, content] of fields(body)) if (content instanceof Uint8Array) this.replies.push([kind, content]);
      }
    } catch {
      // not a message we can read; ignore it
    }
    this.wake();
  }

  wake() {
    this.waiters.forEach((w) => w());
  }

  // One write at a time, so a keep-alive never lands between the packets of a command.
  write(list) {
    this.queue = this.queue.catch(() => {}).then(async () => {
      for (const [i, p] of list.entries()) {
        if (i) await sleep(PACKET_GAP_MS);
        if (this.tx.properties.writeWithoutResponse) await this.tx.writeValueWithoutResponse(p);
        else await this.tx.writeValueWithResponse(p);
      }
    });
    return this.queue;
  }

  // Waits for a reply of `kind` (arrived after index `from`) that `test` accepts; resolves with its fields.
  wait(kind, test = () => true, from = 0, ms = 8000) {
    return new Promise((resolve, reject) => {
      const check = () => {
        const hit = this.replies.slice(from).find(([k, c]) => (k === kind || k === 17) && (k === 17 || test(fields(c))));
        if (hit) {
          finish();
          if (hit[0] === 17) {
            const code = fields(hit[1]).find(([f]) => f === 1)?.[1] ?? 0;
            reject(new SendError(`The Micro Plus refused the change: ${ERRORS[code] ?? code}.`));
          } else resolve(fields(hit[1]));
        } else if (!this.device.gatt.connected) {
          finish();
          reject(new SendError('The Micro Plus disconnected.'));
        }
      };
      const finish = () => {
        clearTimeout(timer);
        this.waiters.delete(check);
      };
      const timer = setTimeout(() => {
        finish();
        reject(new SendError('The Micro Plus stopped answering. Switch it off and on, and try again.'));
      }, ms);
      this.waiters.add(check);
      check();
    });
  }

  async command(kind, payload, reply, test) {
    const from = this.replies.length;
    await this.write(packets(kind, payload));
    return this.wait(reply, test, from);
  }
}

const text = (v) => (v instanceof Uint8Array ? new TextDecoder().decode(v) : '');
const get = (f, n) => f.find(([k]) => k === n)?.[1];
const presetOf = (compressed) => JSON.parse(new TextDecoder().decode(lz4Decode(compressed)));

function sameSound(want, got) {
  const close = (a, b) => (typeof a === 'number' && typeof b === 'number' ? Math.abs(a - b) <= 1e-3 * Math.max(1, Math.abs(a)) : a === b);
  return want.info.displayName.trim() === got.info.displayName.trim() && want.audioGraph.nodes.every((n) => {
    const g = got.audioGraph.nodes.find((x) => x.nodeId === n.nodeId);
    return g && g.FenderId === n.FenderId && Object.entries(n.dspUnitParameters).every(([k, v]) => close(v, g.dspUnitParameters[k]));
  });
}

// Must be called straight from a click, before anything else is awaited: the browser only opens
// its device list from a user gesture.
export async function send(blocks, title, onProgress = () => {}) {
  const p = plan(blocks);
  if (!p.ok) throw new SendError('This answer has no Micro Plus amp the page can load. Ask again.');
  let device;
  try {
    // By service, and by name for systems that don't see the service while scanning (upstream did this on Linux).
    device = await navigator.bluetooth.requestDevice({
      filters: [{ services: [SERVICE] }, { namePrefix: 'Mustang' }],
      optionalServices: [SERVICE],
    });
  } catch (err) {
    console.warn('Tone Match → Micro Plus:', err.name, err.message);
    throw new SendError(err.name === 'NotFoundError'
      ? 'No Micro Plus picked. If it wasn’t in the list: switch it off and on, quit Fender Tone on your phone (or turn the phone’s Bluetooth off), and try again.'
      : `Bluetooth isn’t available here (${err.message}).`);
  }
  const link = new Link(device);
  let keepAlive = 0;
  const steps = 9;
  try {
    onProgress(1, steps);
    await link.open();
    for (const h of HANDSHAKE) {
      await link.write([hex(h)]);
      await sleep(150);
    }
    const names = await link.wait(12);
    keepAlive = setInterval(() => link.write([hex(KEEPALIVE)]).catch(() => {}), 250);
    const slots = names.filter(([k, v]) => k === 1 && v instanceof Uint8Array).map(([, v]) => text(v).trim());
    const empty = slots.findIndex((n) => /^empty$/i.test(n));
    if (empty < 0) throw new SendError('The Micro Plus has no empty preset slot. Delete one in Fender Tone first.');
    onProgress(2, steps);

    // A position whose model changes gets the new one; the amp fills in that model's settings.
    const readCurrent = async () => presetOf(get(await link.command(CMD.current, num(1, 1), 4), 1));
    let doc = await readCurrent();
    const swaps = doc.audioGraph.nodes.filter((n) => p.nodes[n.nodeId] && p.nodes[n.nodeId].id !== n.FenderId);
    for (const [i, n] of swaps.entries()) {
      const model = p.nodes[n.nodeId].id;
      await link.command(CMD.replace, cat(str(1, n.nodeId), str(2, model)), 15, (f) => text(get(f, 1)) === n.nodeId && text(get(f, 2)) === model);
      onProgress(3 + i, steps);
    }
    if (swaps.length) doc = await readCurrent();
    const name = presetName(title);
    const preset = build(doc, p, name);

    const payload = cat(num(1, empty), bytes(2, lz4Encode(new TextEncoder().encode(JSON.stringify(preset)))), num(3, 1), str(4, name));
    await link.command(CMD.saveAs, payload, 13, (f) => (get(f, 1) ?? 0) === empty);
    onProgress(8, steps);
    const stored = await link.command(CMD.readPreset, cat(num(1, empty), num(2, 1)), 10, (f) => (get(f, 1) ?? 0) === empty);
    if (!sameSound(preset, presetOf(get(stored, 2)))) throw new SendError('The Micro Plus stored something different. Check the preset in Fender Tone.');
    onProgress(9, steps);
    return { slot: empty + 1, name, skipped: p.skipped };
  } catch (err) {
    if (err instanceof SendError) throw err;
    console.warn('Tone Match → Micro Plus:', err);
    throw new SendError('Lost the Bluetooth connection to the Micro Plus. Try again.');
  } finally {
    clearInterval(keepAlive);
    device.gatt.disconnect();
  }
}
