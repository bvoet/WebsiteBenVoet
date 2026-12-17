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
const disc = (id, format) => ({ basic_information: { id, title: `Disc ${id}`, year: 1999,
  artists: [{ name: 'Check Discogs', join: '' }], formats: [{ name: format }], labels: [{ name: 'L', catno: 'C1' }] } });
assert.equal((await call('POST', '/import/discogs', { releases: [disc(999000001, 'Vinyl')] })).status, 401);
r = await call('POST', '/import/discogs', { releases: [disc(999000001, 'Vinyl'), disc(999000002, 'Cassette')] }, token);
assert.deepEqual(r.body, { added: 1, linked: 0, already: 0, otherFormat: 1 });
r = await call('POST', '/import/discogs', { releases: [disc(999000001, 'Vinyl')] }, token);
assert.equal(r.body.already, 1, 'a second import skips it');
assert.equal((await call('POST', '/import/discogs', { releases: 'x' }, token)).status, 400);
assert.equal((await call('POST', '/import/discogs', { releases: Array(41).fill(disc(1, 'CD')) }, token)).status, 400);
r = await call('GET', '/all', null, token);
const imported = r.body.record.find((x) => x.discogs_id === 999000001);
assert.equal(imported.pressing_year, 1999);
await call('DELETE', `/record/${imported.id}`, null, token);

// Sign out kills the token.
assert.equal((await call('POST', '/logout', null, token)).status, 200);
assert.equal((await call('GET', '/all', null, token)).status, 401);

console.log('collection worker: all checks passed');
