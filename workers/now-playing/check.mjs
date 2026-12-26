// node check.mjs: the Worker against a made-up Spotify, with its own clock and cache.
import assert from 'node:assert/strict';
import worker from './worker.js';

let now = 1e12;
Date.now = () => now;
let kept = null;
globalThis.caches = { default: { match: async () => kept && new Response(kept), put: async (k, r) => { kept = await r.text(); } } };
let asked = 0;
let reply;
globalThis.fetch = async (url) => {
  if (String(url).includes('/api/token')) return Response.json({ access_token: 'x', expires_in: 3600 });
  asked++;
  return reply(String(url));
};
const get = async () => {
  const waits = [];
  const res = await worker.fetch(new Request('https://w/', { headers: { Origin: 'https://benvoet.be' } }), {}, { waitUntil: (p) => waits.push(p) });
  await Promise.all(waits);
  return { status: res.status, ...(await res.json()) };
};
const refuse = (wait) => () => new Response('', { status: 429, headers: { 'Retry-After': String(wait) } });
const song = () => Response.json({ is_playing: true, progress_ms: 1000, item: { name: 'Harvest', duration_ms: 60000, artists: [{ name: 'Neil Young' }] } });

reply = refuse(100); // refused from the start: an error, asked once
assert.equal((await get()).status, 502);
now += 99000;
assert.equal((await get()).status, 502);
assert.equal(asked, 1);

now += 2000; // the wait is over
reply = song;
assert.equal((await get()).name, 'Harvest');
now += 3000; // shared
assert.equal((await get()).progress, 4000);
assert.equal(asked, 2);

reply = refuse(600); // refused while it plays: the song goes on, then it was the last one
now += 3000;
let r = await get();
assert.deepEqual([r.status, r.playing, r.progress], [200, true, 7000]);
now += 100000;
r = await get();
assert.deepEqual([r.name, r.playing, r.when], ['Harvest', false, 1e12 + 101000 + 59000]);
assert.equal(asked, 3);

now += 600000; // nothing playing: the last one from the history, asked every 15 s
reply = (url) => url.includes('currently') ? new Response(null, { status: 204 }) : Response.json({ items: [{ played_at: '2001-01-01T00:00:00Z', track: { name: 'Old Man' } }] });
assert.equal((await get()).name, 'Old Man');
now += 14000;
await get();
assert.equal(asked, 5);
now += 2000;
await get();
assert.equal(asked, 7);
console.log('now-playing: ok');
