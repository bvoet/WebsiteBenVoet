import assert from 'node:assert';
import { readFileSync } from 'node:fs';
// Run: node workers/tone/check.mjs  (mocks Gemini and Cloudflare's cache)
const mod = await import('./worker.js');

// The Worker's model lists must match the page's (js/tone-devices.js), or the page refuses to send.
const lists = (file, re) => readFileSync(new URL(file, import.meta.url), 'utf8').replace(/\r/g, '').match(re)[1].replace(/export const /g, 'const ').trim();
assert.equal(lists('./worker.js', /\/\/ CATALOG START\n([\s\S]*)\/\/ CATALOG END/), lists('../../js/tone-devices.js', /(export const GP200[\s\S]*)/), 'worker catalog differs from js/tone-devices.js');
const w = mod.default;
const store = new Map();
globalThis.caches = { default: { match: async (r) => store.get(r.url)?.clone(), put: async (r, res) => store.set(r.url, res) } };
let sent;
globalThis.fetch = async (url, init) => {
  sent = JSON.parse(init.body);
  assert.equal(init.headers['x-goog-api-key'], 'K');
  return new Response(JSON.stringify({ status: 'completed', steps: [{ type: 'thought' }, { type: 'model_output', content: [{ type: 'text', text: '```json\n{"title":"T","mustang":{"blocks":[]},"gp200":{"chain":[]},"tips":[]}\n```' }] }] }));
};
const env = { GEMINI_API_KEY: 'K' };
const ctx = { waitUntil: (p) => p };
const req = (body, origin = 'https://benvoet.be', method = 'POST') => new Request('https://w.dev/', { method, headers: { Origin: origin, 'Content-Type': 'application/json' }, body: method === 'POST' ? JSON.stringify(body) : undefined });

let r = await w.fetch(req(null, 'https://benvoet.be', 'OPTIONS'), env, ctx);
assert.equal(r.status, 204); assert.match(r.headers.get('Access-Control-Allow-Methods'), /POST/); assert.equal(r.headers.get('Access-Control-Allow-Headers'), 'Content-Type');
r = await w.fetch(req({ q: 'Like a Hurricane', guitar: 'lp' }, 'https://evil.example'), env, ctx); assert.equal(r.status, 403);
r = await w.fetch(req({ q: 'x', guitar: 'lp' }), env, ctx); assert.equal(r.status, 400);
r = await w.fetch(req({ q: 'Like a Hurricane', guitar: 'strat' }), env, ctx); assert.equal(r.status, 400);
r = await w.fetch(req({ q: 'a'.repeat(201), guitar: '' }), env, ctx); assert.equal(r.status, 400);
r = await w.fetch(req({ q: 'Like a  Hurricane', guitar: 'lp' }), env, ctx);
assert.equal(r.status, 200); assert.equal((await r.json()).title, 'T');
assert.equal(sent.model, 'gemini-3.5-flash-lite'); assert.equal(sent.generation_config.thinking_level, 'low'); assert.equal(sent.response_format.mime_type, 'application/json'); assert.match(sent.input, /Les Paul/); assert.match(sent.input, /"Like a Hurricane"/); assert.match(sent.input, /ACD_Jcm800GT \| British 800/); assert.match(sent.input, /07000035 \| UK 800 \(Marshall JCM800\)/); assert.doesNotMatch(sent.input, /Sync|Trail|no knobs/);
assert.doesNotMatch(sent.input, /already got these settings/);
// Feedback on an earlier answer: needs the answer, is capped, and both go into the prompt.
const prev = { title: 'T', mustang: { blocks: [{ slot: 'AMP', id: 'ACD_Deluxe57GT', model: "'57 Deluxe", params: [{ name: 'Gain', value: '8', max: 10, junk: 'x'.repeat(5000) }] }] }, gp200: { chain: 'nope' } };
r = await w.fetch(req({ q: 'Like a Hurricane', guitar: 'lp', feedback: 'less gain' }), env, ctx); assert.equal(r.status, 400);
r = await w.fetch(req({ q: 'Like a Hurricane', guitar: 'lp', feedback: 'x'.repeat(201), prev }), env, ctx); assert.equal(r.status, 400);
r = await w.fetch(req({ q: 'Like a Hurricane', guitar: 'lp', feedback: ' less  gain, more reverb ', prev }), env, ctx);
assert.equal(r.status, 200); assert.match(sent.input, /They tried them and say: "less gain, more reverb"/);
assert.match(sent.input, /"id":"ACD_Deluxe57GT"/); assert.doesNotMatch(sent.input, /xxxxx/);
// Listen: two WAV clips in base64 and the answer on screen; Gemini returns only feedback.
const wav = 'UklGR' + 'A'.repeat(3000);
r = await w.fetch(req({ q: 'Like a Hurricane', guitar: 'lp', listen: { original: wav, mine: wav } }), env, ctx); assert.equal(r.status, 400);
r = await w.fetch(req({ q: 'Like a Hurricane', guitar: 'lp', prev, listen: { original: wav, mine: 'UklGR' + 'A'.repeat(700001) } }), env, ctx); assert.equal(r.status, 400);
r = await w.fetch(req({ q: 'Like a Hurricane', guitar: 'lp', prev, listen: { original: 'AAAA' + 'A'.repeat(3000), mine: wav } }), env, ctx); assert.equal(r.status, 400);
r = await w.fetch(req({ q: 'Like a Hurricane', guitar: 'lp', prev, listen: { original: wav, mine: wav + '<script>' } }), env, ctx); assert.equal(r.status, 400);
globalThis.fetch = async (url, init) => {
  sent = JSON.parse(init.body);
  return new Response(JSON.stringify({ status: 'completed', steps: [{ type: 'model_output', content: [{ type: 'text', text: '{"feedback":"  less gain,\\n more mids  "}' }] }] }));
};
r = await w.fetch(req({ q: 'Like a Hurricane', guitar: 'lp', prev, listen: { original: wav, mine: wav } }), env, ctx);
assert.equal(r.status, 200); assert.deepEqual(await r.json(), { feedback: 'less gain, more mids' });
assert.deepEqual(sent.input.map((x) => x.type), ['text', 'audio', 'text', 'audio']); assert.equal(sent.input[1].mime_type, 'audio/wav');
assert.match(sent.input[0].text, /"id":"ACD_Deluxe57GT"/); assert.deepEqual(sent.response_format.schema.required, ['record', 'player', 'feedback']);
globalThis.fetch = async () => new Response('quota', { status: 429 });
r = await w.fetch(req({ q: 'Something else', guitar: '' }), env, ctx); assert.equal(r.status, 429); assert.equal((await r.json()).error, 'quota');
// 503 on the first model falls back to the second.
const tried = [];
globalThis.fetch = async (url, init) => {
  tried.push(JSON.parse(init.body).model);
  return tried.length === 1 ? new Response('busy', { status: 503 }) : new Response(JSON.stringify({ status: 'completed', steps: [{ type: 'model_output', content: [{ type: 'text', text: '{"title":"F"}' }] }] }));
};
r = await w.fetch(req({ q: 'Fallback', guitar: '' }), env, ctx);
assert.equal(r.status, 200); assert.equal((await r.json()).title, 'F'); assert.deepEqual(tried, ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite']);
globalThis.fetch = async () => new Response(JSON.stringify({ status: 'incomplete', steps: [] }));
r = await w.fetch(req({ q: 'Third one', guitar: '' }), env, ctx); assert.equal(r.status, 502);

// /synth: SYNTHS must match every synth's PARAMS keys, bounds, selects, and wavetable SHAPES.
const { SYNTHS } = mod;
const synthFiles = {
  sl1: await import('../../js/synths/subtractive.js'),
  fm2: await import('../../js/synths/fm.js'),
  ad3: await import('../../js/synths/additive.js'),
  wt4: await import('../../js/synths/wavetable.js'),
  dr5: await import('../../js/synths/drums.js'),
  vc6: await import('../../js/synths/vocoder.js'),
};
const shapeNames = Object.keys(synthFiles.wt4.SHAPES);
for (const [id, sMod] of Object.entries(synthFiles)) {
  const actual = Object.keys(sMod.PARAMS).sort();
  const declared = Object.keys(SYNTHS[id].params).sort();
  assert.deepEqual(declared, actual, `SYNTHS.${id} param keys differ from js/synths`);
  for (const [k, def] of Object.entries(sMod.PARAMS)) {
    const spec = SYNTHS[id].params[k];
    if (def.type === 'select') assert.deepEqual(spec, def.options, `${id}.${k} select options differ`);
    else if (def.type === 'wave') assert.equal(spec, 'wave', `${id}.${k} should be wave`);
    else assert.deepEqual(spec, [def.min, def.max], `${id}.${k} bounds differ`);
  }
}
assert.deepEqual(shapeNames, ['sine', 'triangle', 'saw', 'square', 'pulse', 'organ', 'formant']);

const sreq = (body, origin = 'https://benvoet.be') => new Request('https://w.dev/synth', { method: 'POST', headers: { Origin: origin, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
r = await w.fetch(sreq({ q: 'Van Halen Jump', synth: '' }, 'https://evil.example'), env, ctx); assert.equal(r.status, 403);
r = await w.fetch(sreq({ q: 'x', synth: '' }), env, ctx); assert.equal(r.status, 400);
r = await w.fetch(sreq({ q: 'a'.repeat(201), synth: '' }), env, ctx); assert.equal(r.status, 400);
r = await w.fetch(sreq({ q: 'Jump', synth: 'invalid' }), env, ctx); assert.equal(r.status, 400);

// Timbre-only query skips Deezer/Wikipedia and sends plain text, trying gemini-helium first.
const calls = [];
globalThis.fetch = async (url, init) => {
  calls.push(String(url));
  sent = JSON.parse(init.body);
  return new Response(JSON.stringify({
    status: 'completed',
    steps: [
      { type: 'model_output', content: [{ type: 'text', text: 'Let me think.' }] },
      {
        type: 'model_output',
        content: [{
          type: 'text',
          text: JSON.stringify({
            original: 'Example artist – Glass Pad',
            synth: 'wt4',
            name: '  Glass  Pad  ',
            note: 'Warm morphing pad',
            params: [
              { key: 'waveA', value: 'organ' },
              { key: 'waveB', value: 'bogus_wave' },
              { key: 'cutoff', value: '999999' },
              { key: 'voiceMode', value: 'poly' },
              { key: 'unknownKey', value: '1' },
            ],
          }),
        }],
      },
    ],
  }));
};
r = await w.fetch(sreq({ q: 'warm analog pad', synth: '' }), env, ctx);
assert.equal(r.status, 200);
assert.equal(calls.length, 1);
assert.equal(sent.model, 'gemini-helium');
assert.equal(sent.tools, undefined);
assert.equal(sent.generation_config.thinking_level, 'medium');
assert.deepEqual(sent.response_format.schema.required, ['original', 'synth', 'name', 'note', 'params']);
assert.match(sent.input, /sl1 \(SL-1 Subtractive\)/);
assert.match(sent.input, /vc6 \(VC-6 Vocoder\)/);
assert.deepEqual(await r.json(), {
  synth: 'wt4',
  name: 'Glass Pad',
  note: 'Warm morphing pad',
  patch: { waveA: 'organ', cutoff: 18000, voiceMode: 'poly' },
});

// Song query resolves Deezer + MP3 preview + Wikipedia and sends multimodal [text, audio].
const fakeMp3 = new Uint8Array(12000).fill(7);
let lookupHits = [];
globalThis.fetch = async (url, init) => {
  const u = String(url);
  lookupHits.push(u);
  if (u.startsWith('https://api.deezer.com/search')) {
    return new Response(JSON.stringify({
      data: [{
        title: 'Saigono Rakuen',
        artist: { name: 'Haruomi Hosono' },
        album: { title: 'PACIFIC' },
        preview: 'https://cdnt-preview.dzcdn.net/test.mp3',
      }],
    }), { headers: { 'Content-Type': 'application/json' } });
  }
  if (u.startsWith('https://cdnt-preview.dzcdn.net/')) {
    return new Response(fakeMp3, { headers: { 'Content-Type': 'audio/mpeg' } });
  }
  if (u.startsWith('https://en.wikipedia.org/')) {
    return new Response(JSON.stringify({
      query: { search: [{ title: 'Pacific (album)', snippet: '1978 <b>ARP Odyssey</b> album' }] },
    }), { headers: { 'Content-Type': 'application/json' } });
  }
  sent = JSON.parse(init.body);
  return new Response(JSON.stringify({
    status: 'completed',
    steps: [{ type: 'model_output', content: [{ type: 'text', text: '{"original":"Haruomi Hosono - Saigono Rakuen","synth":"sl1","name":"Rakuen Lead","note":"Square pulse lead","params":[{"key":"osc1Wave","value":"square"}]}' }] }],
  }));
};
r = await w.fetch(sreq({ q: 'saigo no rakuen', synth: '' }), env, ctx);
assert.equal(r.status, 200);
assert.ok(lookupHits.some((u) => u.startsWith('https://api.deezer.com/')));
assert.ok(lookupHits.some((u) => u.startsWith('https://cdnt-preview.dzcdn.net/')));
assert.ok(lookupHits.some((u) => u.startsWith('https://en.wikipedia.org/')));
assert.equal(sent.model, 'gemini-helium');
assert.ok(Array.isArray(sent.input));
assert.equal(sent.input[0].type, 'text');
assert.match(sent.input[0].text, /Haruomi Hosono — Saigono Rakuen/);
assert.match(sent.input[0].text, /ARP Odyssey/);
assert.equal(sent.input[1].type, 'audio');
assert.equal(sent.input[1].mime_type, 'audio/mp3');
assert.equal((await r.json()).synth, 'sl1');

// Adjust request skips external lookup, validates prev/feedback, forces prev.synth, uses low thinking.
r = await w.fetch(sreq({ q: 'saigo no rakuen', feedback: 'brighter', prev: null }), env, ctx);
assert.equal(r.status, 400);
r = await w.fetch(sreq({ q: 'saigo no rakuen', feedback: 'x'.repeat(201), prev: { synth: 'sl1', name: 'R', patch: {} } }), env, ctx);
assert.equal(r.status, 400);
lookupHits = [];
globalThis.fetch = async (url, init) => {
  lookupHits.push(String(url));
  sent = JSON.parse(init.body);
  return new Response(JSON.stringify({
    status: 'completed',
    steps: [{ type: 'model_output', content: [{ type: 'text', text: '{"original":"X","synth":"ad3","name":"Rakuen Bright","note":"Brighter cutoff","params":[{"key":"cutoff","value":"2200"}]}' }] }],
  }));
};
r = await w.fetch(sreq({
  q: 'saigo no rakuen',
  synth: 'sl1',
  feedback: 'brighter, less reverb',
  prev: { synth: 'sl1', name: 'Rakuen Lead', patch: { cutoff: 900, reverbMix: 0.3, bogus: 9 } },
}), env, ctx);
assert.equal(r.status, 200);
assert.equal(lookupHits.length, 1);
assert.equal(sent.generation_config.thinking_level, 'low');
assert.match(sent.input, /"cutoff":900/);
assert.doesNotMatch(sent.input, /bogus/);
assert.match(sent.input, /brighter, less reverb/);
assert.deepEqual(await r.json(), { synth: 'sl1', name: 'Rakuen Bright', note: 'Brighter cutoff', patch: { cutoff: 2200 } });

// Locked mode targets only the requested synth and forces its id.
globalThis.fetch = async (url, init) => {
  sent = JSON.parse(init.body);
  return new Response(JSON.stringify({
    status: 'completed',
    steps: [{ type: 'model_output', content: [{ type: 'text', text: JSON.stringify({ synth: 'sl1', name: 'FM Jump', note: 'Bright FM brass', params: [{ key: 'm1Index', value: '4.5' }, { key: 'algorithm', value: 'parallel' }] }) }] }],
  }));
};
r = await w.fetch(sreq({ q: 'warm fm brass', synth: 'fm2' }), env, ctx);
assert.equal(r.status, 200);
assert.match(sent.input, /MUST use synth "fm2"/);
assert.doesNotMatch(sent.input, /dr5 \(DR-5 Drums\)/);
assert.deepEqual(await r.json(), { synth: 'fm2', name: 'FM Jump', note: 'Bright FM brass', patch: { m1Index: 4.5, algorithm: 'parallel' } });

globalThis.fetch = async () => new Response('quota', { status: 429 });
r = await w.fetch(sreq({ q: 'warm quota test', synth: '' }), env, ctx); assert.equal(r.status, 429); assert.equal((await r.json()).error, 'quota');

// Falls back across helium (429) -> 3.5-flash-lite (503) -> 3.1-flash-lite (200).
const sTried = [];
globalThis.fetch = async (url, init) => {
  sTried.push(JSON.parse(init.body).model);
  if (sTried.length === 1) return new Response('quota', { status: 429 });
  if (sTried.length === 2) return new Response('busy', { status: 503 });
  return new Response(JSON.stringify({ status: 'completed', steps: [{ type: 'model_output', content: [{ type: 'text', text: '{"synth":"ad3","name":"Doors","note":"Combo organ","params":[{"key":"octave","value":"-1"}]}' }] }] }));
};
r = await w.fetch(sreq({ q: 'bright organ tone', synth: '' }), env, ctx);
assert.equal(r.status, 200); assert.equal((await r.json()).synth, 'ad3'); assert.deepEqual(sTried, ['gemini-helium', 'gemini-3.5-flash-lite', 'gemini-3.1-flash-lite']);

globalThis.fetch = async () => new Response(JSON.stringify({ status: 'incomplete', steps: [] }));
r = await w.fetch(sreq({ q: 'soft pad incomplete', synth: '' }), env, ctx); assert.equal(r.status, 502);
console.log('worker checks passed');
