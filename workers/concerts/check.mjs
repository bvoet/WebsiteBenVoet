// The Worker behind the Concerts page, with setlist.fm and Cloudflare's cache mocked:
//   node workers/concerts/check.mjs
import assert from 'node:assert/strict';

const env = { SETLISTFM_KEY: 'K', SETLISTFM_USER: 'some one' };
let asked = [];
let answer; // (page) => Response
let store;
globalThis.fetch = async (url, init) => {
  asked.push(String(url));
  assert.equal(init.headers['x-api-key'], 'K');
  assert.equal(init.headers.Accept, 'application/json');
  return answer(Number(new URL(url).searchParams.get('p')));
};
globalThis.caches = { default: { match: async (r) => store.get(r.url)?.clone(), put: async (r, res) => { store.set(r.url, res); } } };
const wait = globalThis.setTimeout;
globalThis.setTimeout = (f) => wait(f, 0);

// A fresh isolate, so nothing is remembered from the check before.
let n = 0;
const fresh = async () => {
  asked = [];
  store = new Map();
  return (await import(`./worker.js?${n++}`)).default;
};
const get = (w, { url = 'https://w.dev/', origin = 'https://benvoet.be', method = 'GET', e = env } = {}) => w.fetch(new Request(url, { method, headers: { Origin: origin } }), e, { waitUntil: (p) => p });

const songs = [{ name: 'Powderfinger' }, { name: 'All Along the Watchtower', cover: { name: 'Bob Dylan' }, tape: false }];
const show = (id, sets) => ({
  id, eventDate: '05-07-2019', url: `https://www.setlist.fm/setlist/${id}.html`, artist: { name: 'Neil Young', mbid: 'x' },
  venue: { name: 'Hall', city: { name: 'Town', country: { code: 'BE', name: 'Belgium' } } }, tour: { name: 'Tour' }, ...sets,
});
const page = (p) => Response.json({
  total: 5, page: p, itemsPerPage: 2,
  setlist: [show(`a${p}`, { sets: { set: [{ song: songs }, { encore: 1, song: [songs[0]] }] } }), show(`b${p}`, { set: [{ name: 'Acoustic', song: songs }] })].slice(0, p === 3 ? 1 : 2),
});

// Three pages, once: then from memory, and from the cache in the next isolate.
let w = await fresh();
answer = page;
let r = await get(w, { url: 'https://w.dev/?user=other&p=9' });
let { concerts } = await r.json();
assert.equal(r.status, 200);
assert.equal(r.headers.get('Access-Control-Allow-Origin'), 'https://benvoet.be');
assert.deepEqual(asked, [1, 2, 3].map((p) => `https://api.setlist.fm/rest/1.0/user/some%20one/attended?p=${p}`)); // whatever was asked for
assert.deepEqual(concerts.map((c) => c.id), ['a1', 'b1', 'a2', 'b2', 'a3']);
assert.equal(concerts[0].date, '2019-07-05');
assert.deepEqual(concerts[0].sets.map((s) => [s.encore, s.songs.length]), [[0, 2], [1, 1]]);
assert.equal(concerts[0].sets[0].songs[1].cover, 'Bob Dylan');
assert.deepEqual(concerts[1].sets.map((s) => [s.name, s.songs.length]), [['Acoustic', 2]]); // the shape in the docs
r = await get(w);
assert.equal(r.headers.get('X-Concerts'), 'memory');
const kept = store;
w = await fresh();
store = kept;
r = await get(w);
assert.equal(r.headers.get('X-Concerts'), 'cache');
assert.equal((await r.json()).concerts.length, 5);
assert.equal(asked.length, 0);

// Two visitors at once share one round.
w = await fresh();
await Promise.all([get(w), get(w)]);
assert.equal(asked.length, 3);

// Too fast is tried once more; an error on the way gives no half list, and isn't kept.
w = await fresh();
let slow = true;
answer = (p) => { if (p === 2 && slow) { slow = false; return new Response('', { status: 429 }); } return page(p); };
assert.equal((await (await get(w)).json()).concerts.length, 5);
for (const [status, error] of [[403, 'key'], [404, 'user'], [429, 'busy'], [500, 'upstream']]) {
  w = await fresh();
  answer = (p) => (p === 2 ? new Response(`${env.SETLISTFM_KEY} ${env.SETLISTFM_USER} not found`, { status }) : page(p));
  r = await get(w);
  assert.equal(r.status, 502);
  assert.deepEqual(await r.json(), { error, status }); // nothing setlist.fm said: it can repeat a secret
  assert.equal(store.size, 0);
}
answer = page;
assert.equal((await get(w)).status, 200);

// Nothing attended, a concert with hardly anything known, strangers and other methods.
w = await fresh();
answer = () => Response.json({ total: 0, page: 1, itemsPerPage: 20 });
assert.deepEqual(await (await get(w)).json(), { concerts: [] });
w = await fresh();
answer = () => Response.json({ total: 1, page: 1, itemsPerPage: 20, setlist: [{ id: 'c', eventDate: '01-02-2003', sets: { set: [] } }] });
[concerts] = (await (await get(w)).json()).concerts;
assert.deepEqual([concerts.date, concerts.artist, concerts.sets], ['2003-02-01', '', []]);
assert.equal((await get(w, { origin: 'https://evil.example' })).headers.get('Access-Control-Allow-Origin'), null);
assert.equal((await get(w, { method: 'POST' })).status, 405);
assert.equal((await get(w, { method: 'OPTIONS' })).status, 204);
w = await fresh();
assert.equal((await (await get(w, { e: {} })).json()).error, 'setup');

console.log('concerts worker: ok');
