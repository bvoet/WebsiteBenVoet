// Self-check for the collection Worker. Run it against `npx wrangler@4 dev` in this folder:
//   node check.mjs                      (uses http://127.0.0.1:8787 and the password in .dev.vars)
// It adds a test record and gear entries, checks what the public sees, then deletes them again.
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';

const BASE = process.argv[2] || 'http://127.0.0.1:8787';
const password = /ADMIN_PASSWORD=(.*)/.exec(readFileSync(new URL('.dev.vars', import.meta.url), 'utf8'))[1].trim();

async function call(method, path, body, token, origin) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (origin) headers.Origin = origin;
  const res = await fetch(BASE + path, { method, headers, body: body && JSON.stringify(body) });
  return { status: res.status, body: await res.json().catch(() => null), headers: res.headers };
}

// Public view: the seeded gear, no private fields.
let r = await call('GET', '/public');
assert.equal(r.status, 200);
assert.ok(r.body.gear.length >= 4, 'seeded gear is public');
assert.ok(!('serial' in r.body.gear[0]) && !('notes' in r.body.gear[0]), 'no private gear fields');

// Origins: benvoet.be gets CORS headers, other sites are refused.
r = await call('GET', '/public', null, null, 'https://benvoet.be');
assert.equal(r.headers.get('access-control-allow-origin'), 'https://benvoet.be');
assert.equal((await call('GET', '/public', null, null, 'https://evil.example')).status, 403);

// Without a token nothing private is reachable.
assert.equal((await call('GET', '/all')).status, 401);
assert.equal((await call('PUT', `/record/${randomUUID()}`, { artist: 'x', title: 'y', format: 'cd' })).status, 401);
assert.equal((await call('POST', '/login', { password: 'wrong' })).status, 401);

r = await call('POST', '/login', { password });
assert.equal(r.status, 200);
const token = r.body.token;

// Gear with a maintenance entry and a known problem.
const gearId = randomUUID();
r = await call('PUT', `/gear/${gearId}`, { category: 'bass', make: 'Check', model: 'Test bass', serial: 'SN-1', is_public: true }, token);
assert.equal(r.status, 200);
assert.equal(r.body.is_public, 1);
const mId = randomUUID();
assert.equal((await call('PUT', `/maintenance/${mId}`, { gear_id: gearId, date: '2026-12-17', type: 'strings', notes: '10-46' }, token)).status, 200);
const iId = randomUUID();
assert.equal((await call('PUT', `/issue/${iId}`, { gear_id: gearId, title: 'Scratchy pot', severity: 'low', status: 'open' }, token)).status, 200);

// Validation at the boundary.
assert.equal((await call('PUT', `/gear/${randomUUID()}`, { category: 'kazoo', make: 'a', model: 'b' }, token)).body.detail, 'category');
assert.equal((await call('PUT', `/maintenance/${randomUUID()}`, { gear_id: randomUUID(), date: '2026-12-17', type: 'strings' }, token)).body.detail, 'gear_id');
assert.equal((await call('PUT', `/record/${randomUUID()}`, { artist: 'a', title: 'b', format: 'vinyl', year: 1800 }, token)).body.detail, 'year');

// A private record stays out of the public view; a public one shows up.
const recPrivate = randomUUID();
const recPublic = randomUUID();
await call('PUT', `/record/${recPrivate}`, { artist: 'Check', title: 'Private', format: 'cd' }, token);
await call('PUT', `/record/${recPublic}`, { artist: 'Check', title: 'Public', format: 'vinyl', year: 1970, is_public: true }, token);
r = await call('GET', '/public');
const titles = r.body.record.map((x) => x.title);
assert.ok(titles.includes('Public') && !titles.includes('Private'));
assert.ok(r.body.gear.some((g) => g.id === gearId) && !JSON.stringify(r.body).includes('Scratchy'), 'problems never public');

// Sync: everything since a moment ago, then delete leaves tombstones.
r = await call('GET', '/all', null, token);
assert.ok(r.body.maintenance.some((m) => m.id === mId) && r.body.issue.some((i) => i.id === iId));
const since = r.body.now - 1;
assert.equal((await call('DELETE', `/gear/${gearId}`, null, token)).status, 200);
r = await call('GET', `/all?since=${since}`, null, token);
assert.ok(r.body.gear.find((g) => g.id === gearId).deleted_at, 'gear tombstone');
assert.ok(r.body.maintenance.find((m) => m.id === mId).deleted_at, 'its maintenance went with it');
assert.ok(r.body.issue.find((i) => i.id === iId).deleted_at, 'its problems went with it');
await call('DELETE', `/record/${recPrivate}`, null, token);
await call('DELETE', `/record/${recPublic}`, null, token);
assert.ok(!(await call('GET', '/public')).body.record.some((x) => x.artist === 'Check'));

// Discogs: the token only for a signed-in device; a page of releases fetched there is saved here.
assert.equal((await call('GET', '/discogs')).status, 401);
const D = 900000000 + Math.floor(Math.random() * 1e8); // fresh ids: a deleted import still counts as imported
const disc = (id, format) => ({ basic_information: { id, title: `Disc ${id}`, year: 1999,
  artists: [{ name: 'Check Discogs', join: '' }], formats: [{ name: format }], labels: [{ name: 'L', catno: 'C1' }] } });
assert.equal((await call('POST', '/import/discogs', { releases: [disc(D + 1, 'Vinyl')] })).status, 401);
r = await call('POST', '/import/discogs', { releases: [disc(D + 1, 'Vinyl'), disc(D + 2, 'Cassette')] }, token);
assert.deepEqual(r.body, { added: 1, linked: 0, already: 0, otherFormat: 1 });
r = await call('POST', '/import/discogs', { releases: [disc(D + 1, 'Vinyl')] }, token);
assert.equal(r.body.already, 1, 'a second import skips it');
assert.equal((await call('POST', '/import/discogs', { releases: 'x' }, token)).status, 400);
assert.equal((await call('POST', '/import/discogs', { releases: Array(41).fill(disc(1, 'CD')) }, token)).status, 400);
r = await call('GET', '/all', null, token);
const imported = r.body.record.find((x) => x.discogs_id === D + 1);
assert.equal(imported.pressing_year, 1999);
await call('DELETE', `/record/${imported.id}`, null, token);

// Discographies: stored per artist, records linked by /link, by a save, and by an import.
const artistId = '00000000-0000-4000-8000-0000000000a1';
const gGold = '00000000-0000-4000-8000-0000000000b1';
const gRust = '00000000-0000-4000-8000-0000000000b2';
const groups = [
  { id: gGold, title: 'After the Gold Rush', date: '1970-09-19', type: 'Album' },
  { id: gRust, title: 'Live Rust', date: '1979-11-14', type: 'Album', sec: ['Live'] },
];
assert.equal((await call('PUT', `/discography/${artistId}`, { name: 'Check Artist', groups })).status, 401);
assert.equal((await call('PUT', `/discography/${artistId}`, { name: 'Check Artist', groups: [{ id: 'x', title: 't', type: 'Album' }] }, token)).status, 400);
assert.equal((await call('PUT', `/discography/${artistId}`, { name: 'Check Artist', groups: [{ ...groups[0], type: 'Single' }] }, token)).status, 400);
r = await call('PUT', `/discography/${artistId}`, { name: 'Check Artist', groups }, token);
assert.equal(r.status, 200);
assert.deepEqual(r.body.groups[0].sec, []);

const recA = crypto.randomUUID();
await call('PUT', `/record/${recA}`, { artist: 'Check Artist', title: 'After the Gold Rush (Remastered)', format: 'vinyl', is_public: true }, token);
assert.equal((await call('POST', '/link', { links: [{ id: recA, artist_mbid: artistId }] })).status, 401);
assert.equal((await call('POST', '/link', { links: [{ id: 'nope' }] }, token)).status, 400);
r = await call('POST', '/link', { links: [{ id: recA, artist_mbid: artistId, release_group_mbid: gGold, year: 1970 }] }, token);
assert.equal(r.body.linked, 1);
r = await call('GET', '/all', null, token);
let a = r.body.record.find((x) => x.id === recA);
assert.equal(a.release_group_mbid, gGold);
assert.equal(a.year, 1970);
assert.ok(Array.isArray(r.body.discography.find((d) => d.id === artistId).groups), '/all parses groups');
// A null year in a link keeps the record's own.
await call('POST', '/link', { links: [{ id: recA, artist_mbid: artistId, release_group_mbid: gGold, year: null }] }, token);
assert.equal((await call('GET', '/all', null, token)).body.record.find((x) => x.id === recA).year, 1970);

// A record saved by the same artist without links gets them (the phone adds one, say).
const recB = crypto.randomUUID();
r = await call('PUT', `/record/${recB}`, { artist: 'Check Artist', title: 'Live Rust', format: 'cd' }, token);
assert.equal(r.body.artist_mbid, artistId);
assert.equal(r.body.release_group_mbid, gRust);
assert.equal(r.body.year, 1979);
const recC = crypto.randomUUID();
r = await call('PUT', `/record/${recC}`, { artist: 'Check Artist', title: 'Not An Album', format: 'cd' }, token);
assert.equal(r.body.artist_mbid, artistId, 'linked to the artist even without an album');
assert.equal(r.body.release_group_mbid, null);
// A credit with a band behind the artist is filed under the artist; another act isn't.
const recD = crypto.randomUUID();
r = await call('PUT', `/record/${recD}`, { artist: 'Check Artist & The Backing Band', title: 'Live Rust', format: 'vinyl' }, token);
assert.equal(r.body.artist_mbid, artistId, 'filed under the leader');
assert.equal(r.body.release_group_mbid, gRust);
const recE = crypto.randomUUID();
r = await call('PUT', `/record/${recE}`, { artist: 'Check & Artist', title: 'Live Rust', format: 'vinyl' }, token);
assert.equal(r.body.artist_mbid, null, 'an act of its own stays unlinked');

// An import by a known artist lands in the grid too.
r = await call('POST', '/import/discogs', { releases: [disc(D + 3, 'CD')].map((x) => ({
  basic_information: { ...x.basic_information, title: 'After the Gold Rush', artists: [{ name: 'Check Artist', join: '' }] } })) }, token);
assert.equal(r.body.added, 1);
let imp = (await call('GET', '/all', null, token)).body.record.find((x) => x.discogs_id === D + 3);
assert.equal(imp.release_group_mbid, gGold);
assert.equal(imp.year, 1970);
assert.equal(imp.pressing_year, 1999);

// Visitors see the discography of an artist with a public record, and the links.
r = await call('GET', '/public');
assert.ok(r.body.discography.some((d) => d.id === artistId));
assert.equal(r.body.record.find((x) => x.id === recA).release_group_mbid, gGold);
for (const id of [recA, recB, recC, recD, recE, imp.id]) await call('DELETE', `/record/${id}`, null, token);
assert.ok(!(await call('GET', '/public')).body.discography.some((d) => d.id === artistId), 'gone with its last public record');

// The wishlist: a public wish shows without its notes, a private one doesn't, neither is a record,
// and one by an artist looked up already gets its album.
const wishA = crypto.randomUUID();
const wishB = crypto.randomUUID();
assert.equal((await call('PUT', `/wish/${wishA}`, { artist: 'a', title: 'b' })).status, 401);
assert.equal((await call('PUT', `/wish/${wishA}`, { artist: 'a' }, token)).body.detail, 'title');
r = await call('PUT', `/wish/${wishA}`, { artist: 'Check Artist', title: 'Live Rust', notes: 'First pressing', is_public: true }, token);
assert.deepEqual([r.body.release_group_mbid, r.body.year], [gRust, 1979]);
await call('PUT', `/wish/${wishB}`, { artist: 'Check Artist', title: 'Private wish' }, token);
r = await call('GET', '/public');
assert.ok(r.body.wish.some((w) => w.id === wishA) && !r.body.wish.some((w) => w.id === wishB));
assert.ok(!JSON.stringify(r.body).includes('First pressing') && !r.body.record.some((x) => x.id === wishA));
assert.ok((await call('GET', '/all', null, token)).body.wish.some((w) => w.id === wishB));
for (const id of [wishA, wishB]) assert.equal((await call('DELETE', `/wish/${id}`, null, token)).status, 200);
assert.ok(!(await call('GET', '/public')).body.wish.some((w) => w.id === wishA));

// Photo identification: token only, a JPEG in base64, and the Gemini key on the server.
const jpeg = '/9j/' + 'A'.repeat(2000);
assert.equal((await call('POST', '/identify', { image: jpeg })).status, 401);
assert.equal((await call('POST', '/identify', { image: 'iVBORw0KGgo' + 'A'.repeat(2000) }, token)).status, 400, 'not a JPEG');
assert.equal((await call('POST', '/identify', { image: '/9j/' + 'A'.repeat(1000001) }, token)).status, 400, 'too big');
assert.equal((await call('POST', '/identify', {}, token)).status, 400);
if (!/GEMINI_API_KEY=/.test(readFileSync(new URL('.dev.vars', import.meta.url), 'utf8'))) {
  r = await call('POST', '/identify', { image: jpeg }, token);
  assert.deepEqual([r.status, r.body.error], [500, 'not set up']);
}

// Artist hint: token only, a credit and at least one title.
assert.equal((await call('POST', '/artist-hint', { artist: 'X', titles: ['Y'] })).status, 401);
assert.equal((await call('POST', '/artist-hint', { artist: 'X', titles: [] }, token)).status, 400);
assert.equal((await call('POST', '/artist-hint', { artist: 'X'.repeat(201), titles: ['Y'] }, token)).status, 400);
if (!/GEMINI_API_KEY=/.test(readFileSync(new URL('.dev.vars', import.meta.url), 'utf8'))) {
  r = await call('POST', '/artist-hint', { artist: 'X', titles: ['Y'] }, token);
  assert.deepEqual([r.status, r.body.error], [500, 'not set up']);
}

// Sign out kills the token.
assert.equal((await call('POST', '/logout', null, token)).status, 200);
assert.equal((await call('GET', '/all', null, token)).status, 401);

console.log('collection worker: all checks passed');
