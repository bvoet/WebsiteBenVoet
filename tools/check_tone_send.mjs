// Dry checks for Tone Match's device code (js/tone-gp200.js, js/tone-mustang.js) against the
// documented GP-200 SysEx and Micro Plus commands captured from a real amp. No device needed.
// Run: node tools/check_tone_send.mjs
import assert from 'node:assert';
const gp = await import('../js/tone-gp200.js');
const mu = await import('../js/tone-mustang.js');
const fixtures = {
  commands: { current: ['3500060a0422020801'], readPreset: ['3500080a06620408631001'] },
  order: { standard: ['stomp', 'mod', 'amp', 'delay', 'reverb'] },
};
const H = (a) => a.map((b) => b.toString(16).padStart(2, '0')).join(' ');
const hexs = (u) => Buffer.from(u).toString('hex');

// GP-200: the fixed messages exactly as documented.
assert.equal(H(gp.msg.identity()), 'f0 21 25 7e 47 50 2d 32 11 04 00 00 00 00 01 02 00 00 00 00 00 f7');
assert.equal(H(gp.msg.editorMode()), 'f0 21 25 7e 47 50 2d 32 11 12 00 00 00 f7');
assert.equal(H(gp.msg.version()), 'f0 21 25 7e 47 50 2d 32 11 0a 00 00 00 00 00 01 00 00 06 00 00 0d 04 0f 07 08 0b 00 00 0c 0b 04 05 f7');
const tog = gp.msg.toggle(8, true);
assert.equal(tog.length, 46); assert.equal(tog[38], 8); assert.equal(tog[40], 1); assert.deepEqual(tog.slice(41, 46), [9, 12, 0, 2, 0xf7]);
const eff = gp.msg.effect(3, 0x07000055); // AMP Mess4 LD
assert.equal(eff.length, 54); assert.equal(eff[38], 3); assert.deepEqual([eff[45], eff[46], eff[52]], [5, 5, 7]); assert.deepEqual(eff.slice(41, 45), [7, 6, 0, 2]);
const par = gp.msg.param(8, 1, 0x0b000004, 500);
assert.equal(par.length, 62); assert(par.slice(10, 61).every((b) => b < 16), 'nibble bytes only');
const dec = Uint8Array.from({ length: 24 }, (_, i) => (par[13 + 2 * i] << 4) | par[14 + 2 * i]);
const dv = new DataView(dec.buffer);
assert.deepEqual([dec[2], dec[8], dec[10], dec[12], dec[13]], [4, 5, 0x0c, 8, 1]);
assert.equal(dv.getUint32(16, true), 0x0b000004); assert.equal(dv.getFloat32(20, true), 500);
assert.equal(dv.getUint16(14, true), Math.round(16367 + 16 * Math.log2(500)));
// Every message is valid SysEx: F0 … F7 with 7-bit data between.
const all = gp.messages(gp.plan([
  { slot: 'DST', id: '03000000', model: 'Green OD', params: [{ name: 'Gain', value: '4', max: 10 }, { name: 'Tone', value: '60', max: 100 }] },
  { slot: 'AMP', id: '07000035', model: 'UK 800', params: [{ name: 'gain', value: '70', max: 100 }, { name: 'Middle', value: '150', max: 100 }] },
  { slot: 'CAB', id: 'nonsense', model: 'UK GRN 2', params: [] },
  { slot: 'DLY', id: '0b000002', model: 'Tape', params: [{ name: 'Time', value: '420' }, { name: 'Sync', value: 'On' }] },
  { slot: 'VOL', id: '06000003', model: 'Volume', params: [] },
]));
for (const [m] of all) assert(m[0] === 0xf0 && m.at(-1) === 0xf7 && m.slice(1, -1).every((b) => b < 128), H(m));
const p = gp.plan([
  { slot: 'DST', id: '03000000', model: 'x', params: [{ name: 'Gain', value: '4', max: 10 }] },
  { slot: 'AMP', id: '07000035', model: 'UK 800', params: [{ name: 'Middle', value: '150', max: 100 }] },
  { slot: 'CAB', id: 'nonsense', model: 'UK GRN 2', params: [] },
  { slot: 'DLY', id: '0b000002', model: 'Tape', params: [{ name: 'Time', value: '420' }, { name: 'Sync', value: 'On' }] },
  { slot: 'MOD', id: '07000035', model: 'nope', params: [] },
]);
assert(p.ok); assert.deepEqual(p.skipped, ['MOD']);
assert.deepEqual(p.blocks.find((b) => b.slot === 'DST').values[0], [0, 40]); // 4 of 10 → 40 of 100
assert.deepEqual(p.blocks.find((b) => b.slot === 'AMP').values.find(([i]) => i === 4), [4, 100]); // clamped
assert.equal(p.blocks.find((b) => b.slot === 'CAB').name, 'UK GRN 2'); // found by name
const tape = p.blocks.find((b) => b.slot === 'DLY').values;
assert.deepEqual(tape.find(([i]) => i === 1), [1, 420]); assert.deepEqual(tape.find(([i]) => i === 3), [3, 1]);
assert(!gp.plan([{ slot: 'DST', id: '03000000', model: '', params: [] }]).ok, 'no amp, no send');
console.log('GP-200: ok,', all.length, 'messages for a 4-block chain');

// Micro Plus: commands match the bytes the earlier Python version sent to a real amp.
assert.deepEqual(mu.packets(4, Uint8Array.of(8, 1)).map(hexs), fixtures.commands.current);
assert.deepEqual(mu.packets(12, Uint8Array.of(8, 99, 16, 1)).map(hexs), fixtures.commands.readPreset);
const raw = new TextEncoder().encode(JSON.stringify({ nodeType: 'preset', info: { displayName: 'Ünïcode ok' } }));
assert.deepEqual(mu.lz4Decode(mu.lz4Encode(raw)), raw);
assert.deepEqual(mu.lz4Decode(mu.lz4Encode(new Uint8Array(300).fill(7))), new Uint8Array(300).fill(7));
// A block with a back-reference, as a real compressor writes it: 'a', then 19 more copied from 1 back, then 'bbbbb'.
assert.equal(new TextDecoder().decode(mu.lz4Decode(Uint8Array.of(0x1f, 0x61, 1, 0, 0, 0x50, 98, 98, 98, 98, 98))), 'a'.repeat(20) + 'bbbbb');
const save = mu.fields(Uint8Array.of(0x08, 0x63, 0x12, 0x02, 0xaa, 0xbb, 0x18, 0x01, 0x22, 0x01, 0x41));
assert.deepEqual(save.map(([f]) => f), [1, 2, 3, 4]); assert.equal(save[0][1], 99);
// Long commands split into packets of at most 117 bytes, START … LAST.
const big = mu.packets(18, new Uint8Array(400));
assert.deepEqual(big.map((b) => b[0]), [0x33, 0x34, 0x34, 0x35]); assert(big.every((b) => b[2] === b.length - 3 && b.length <= 120));

// Building a preset from an answer.
const answer = [
  { slot: 'AMP', id: 'ACD_Jcm800GT', model: 'British 800', params: [{ name: 'Gain', value: '7', max: 10 }, { name: 'Volume', value: '5', max: 10 }, { name: 'Treble', value: '6' }] },
  { slot: 'DLY', id: 'ACD_BoilerPlateTapeLite', model: 'Tape delay', params: [{ name: 'Time', value: '420' }, { name: 'Level', value: '4', max: 10 }] },
  { slot: 'RVB', id: 'nope', model: 'Spring reverb', params: [{ name: 'Level', value: '3', max: 10 }] },
  { slot: 'FX1', id: 'x', model: 'y', params: [] },
];
const mp = mu.plan(answer);
assert(mp.ok); assert.deepEqual(mp.skipped, ['FX1']); assert.equal(mp.nodes.reverb.id, 'ACD_Spring65');
const current = { nodeType: 'preset', info: { displayName: 'Old', preset_id: 'A', is_factory_default: true }, audioGraph: { nodes: [
  { nodeId: 'amp', FenderId: 'ACD_Jcm800GT', dspUnitParameters: { volume: -25, gain: 0.4, treb: 0.5, gatePreset: 'low', brightsw: false } },
  { nodeId: 'delay', FenderId: 'ACD_BoilerPlateTapeLite', dspUnitParameters: { bypass: true, dlytime: 0.3, wetlvl: -12 } },
  { nodeId: 'reverb', FenderId: 'ACD_Spring65', dspUnitParameters: { bypass: false, wetlvl: 0.5 } },
  { nodeId: 'stomp', FenderId: 'DUBS_Unknown', dspUnitParameters: {} },
  { nodeId: 'mod', FenderId: 'ACD_ChorusSine', dspUnitParameters: { bypass: false, ratehz: 1 } },
], connections: [] } };
const built = mu.build(current, mp, mu.presetName('Like a Hurricane — Neil Young'));
const node = (id) => built.audioGraph.nodes.find((n) => n.nodeId === id).dspUnitParameters;
assert.deepEqual(node('amp'), { volume: -25, gain: 0.7, treb: 0.6, gatePreset: 'low', brightsw: false });
assert.deepEqual(node('delay'), { bypass: false, dlytime: 0.42, wetlvl: -18 });
assert.deepEqual(node('reverb'), { bypass: false, wetlvl: 0.3 });
assert.deepEqual(node('mod'), { bypass: true, ratehz: 1 }); // unused position: switched off, model kept
assert.equal(built.info.displayName, 'Like a Hurricane'); assert.equal(built.info.is_factory_default, false); assert.notEqual(built.info.preset_id, 'A');
assert.equal(built.audioGraph.connections.length, 12); assert.equal(current.info.displayName, 'Old', 'input untouched');
assert.deepEqual(fixtures.order.standard, ['stomp', 'mod', 'amp', 'delay', 'reverb']);
assert.equal(mu.presetName('Ça plane pour moi!!!!!!'), 'Ca plane pour mo'); assert.equal(mu.presetName('日本'), 'Tone Match');
console.log('Micro Plus: ok');
