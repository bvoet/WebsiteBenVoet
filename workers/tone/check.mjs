import assert from 'node:assert';
// Run: node workers/tone/check.mjs  (mocks Gemini and Cloudflare's cache)
const mod = await import('./worker.js');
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
assert.equal(sent.model, 'gemini-flash-latest'); assert.equal(sent.response_format.mime_type, 'application/json'); assert.match(sent.input, /Les Paul/); assert.match(sent.input, /"Like a Hurricane"/);
globalThis.fetch = async () => new Response('quota', { status: 429 });
r = await w.fetch(req({ q: 'Something else', guitar: '' }), env, ctx); assert.equal(r.status, 429); assert.equal((await r.json()).error, 'quota');
globalThis.fetch = async () => new Response(JSON.stringify({ status: 'incomplete', steps: [] }));
r = await w.fetch(req({ q: 'Third one', guitar: '' }), env, ctx); assert.equal(r.status, 502);
console.log('worker checks passed');
