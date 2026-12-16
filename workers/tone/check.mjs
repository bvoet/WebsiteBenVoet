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
console.log('worker checks passed');
