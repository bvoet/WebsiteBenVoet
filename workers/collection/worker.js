// Cloudflare Worker for the Collection page (collection/) and, later, the iPhone app.
// Holds Ben's gear (with maintenance and known problems), records (vinyl and CD)
// and the records still wanted in a D1 database. Anyone may read what is marked public; everything else needs
// a sign-in token.
//
// Sign-in: POST /login { password } returns { token }. Send it as
// "Authorization: Bearer <token>". A bearer token, not a cookie, because the page
// (benvoet.be) and this Worker (*.workers.dev) are different sites and Safari drops
// third-party cookies. Only the token's SHA-256 is stored.
//
// Secret (wrangler secret put ADMIN_PASSWORD, or Settings → Variables and Secrets):
//   ADMIN_PASSWORD
//   DISCOGS_TOKEN    handed to the signed-in page/app by GET /discogs (Discogs → Settings → Developers)
//   GEMINI_API_KEY   for POST /identify and /artist-hint (Google AI Studio, in a project WITHOUT billing)
// Bindings: DB (D1) and COVERS (KV, cover images for GET /cover), see wrangler.jsonc. See README.md here. No secrets live in this file.

import { fromDiscogs } from './discogs.js';
import { artistKey, findGroup, leadOf, yearOf } from './match.js';

const ALLOWED_ORIGINS = [
  'https://benvoet.be',
  'https://www.benvoet.be',
  'https://bvoet.github.io',
  'http://localhost:8000',
  'http://127.0.0.1:8000',
];

const SESSION_DAYS = 180; // the phone stays signed in for half a year
const MAX_FAILS = 5; // failed sign-ins per IP …
const FAIL_WINDOW = 15 * 60 * 1000; // … in 15 minutes, then 429 until the window ends

// What each table accepts. Anything else in a request body is ignored.
// [type, max length or allowed values, required]
const TABLES = {
  gear: {
    category: ['enum', ['guitar', 'bass', 'amp', 'effects', 'synth', 'other'], true],
    make: ['text', 80, true],
    model: ['text', 120, true],
    year: ['int', [1900, 2100]],
    serial: ['text', 60],
    finish: ['text', 80],
    strings: ['text', 120],
    tuning: ['text', 60],
    notes: ['text', 2000],
    is_public: ['bool'],
  },
  maintenance: {
    gear_id: ['id', 0, true],
    date: ['date', 0, true],
    type: ['enum', ['strings', 'setup', 'cleaning', 'frets', 'electronics', 'tubes', 'repair', 'other'], true],
    notes: ['text', 2000],
    cost: ['num', [0, 100000]],
  },
  issue: {
    gear_id: ['id', 0, true],
    title: ['text', 120, true],
    notes: ['text', 2000],
    severity: ['enum', ['low', 'medium', 'high'], true],
    status: ['enum', ['open', 'resolved'], true],
    opened: ['date'],
    resolved: ['date'],
  },
  record: {
    artist: ['text', 200, true],
    title: ['text', 200, true],
    format: ['enum', ['vinyl', 'cd'], true],
    year: ['int', [1900, 2100]],
    pressing_year: ['int', [1900, 2100]],
    label: ['text', 120],
    catno: ['text', 60],
    barcode: ['text', 20],
    genre: ['text', 60],
    condition: ['enum', ['M', 'NM', 'VG+', 'VG', 'G+', 'G', 'F', 'P']],
    notes: ['text', 2000],
    artist_mbid: ['id'],
    release_group_mbid: ['id'],
    discogs_id: ['int', [1, 2 ** 31]],
    is_public: ['bool'],
  },
  // Records he doesn't have yet. Their own table, so they never count as owned.
  wish: {
    artist: ['text', 200, true],
    title: ['text', 200, true],
    year: ['int', [1900, 2100]],
    genre: ['text', 60],
    notes: ['text', 2000],
    artist_mbid: ['id'],
    release_group_mbid: ['id'],
    is_public: ['bool'],
  },
};

// What a visitor who isn't signed in sees. No serials, notes, maintenance or problems.
const PUBLIC_SQL = {
  gear: 'SELECT id, category, make, model, year, finish FROM gear WHERE is_public = 1 AND deleted_at IS NULL ORDER BY category, make, model',
  record: `SELECT id, artist, title, format, year, pressing_year, label, genre, artist_mbid, release_group_mbid
    FROM record WHERE is_public = 1 AND deleted_at IS NULL ORDER BY artist, year, title`,
  wish: `SELECT id, artist, title, year, genre, artist_mbid, release_group_mbid, created_at
    FROM wish WHERE is_public = 1 AND deleted_at IS NULL ORDER BY created_at DESC`,
  // The discographies of artists with a public record (MusicBrainz data, nothing private).
  discography: `SELECT * FROM discography WHERE deleted_at IS NULL AND id IN
    (SELECT artist_mbid FROM record WHERE is_public = 1 AND deleted_at IS NULL)`,
};

const discographies = (rows) => rows.map((d) => ({ ...d, groups: JSON.parse(d.groups) }));

const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

export default {
  async fetch(request, env, ctx) {
    const origin = request.headers.get('Origin');
    // Browsers on other sites are turned away; the app and curl send no Origin.
    if (origin && !ALLOWED_ORIGINS.includes(origin)) return json({ error: 'origin' }, 403);
    const cors = corsHeaders(origin);
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });

    try {
      const res = await route(request, env, ctx);
      for (const [k, v] of Object.entries(cors)) res.headers.set(k, v);
      return res;
    } catch (err) {
      console.error(err);
      return json({ error: 'server' }, 500, cors);
    }
  },
};

async function route(request, env, ctx) {
  const { pathname, searchParams } = new URL(request.url);
  const parts = pathname.split('/').filter(Boolean);
  const method = request.method;

  if (method === 'GET' && parts[0] === 'cover' && parts.length === 3) return cover(parts[1], parts[2], env, ctx);

  if (method === 'GET' && pathname === '/public') {
    const [gear, record, wish, discography] = await Promise.all([
      env.DB.prepare(PUBLIC_SQL.gear).all(),
      env.DB.prepare(PUBLIC_SQL.record).all(),
      env.DB.prepare(PUBLIC_SQL.wish).all(),
      env.DB.prepare(PUBLIC_SQL.discography).all(),
    ]);
    return json({ gear: gear.results, record: record.results, wish: wish.results, discography: discographies(discography.results) });
  }

  if (method === 'POST' && pathname === '/login') return login(request, env);

  // Everything below needs a valid token.
  const tokenHash = await signedIn(request, env);
  if (!tokenHash) return json({ error: 'auth' }, 401);

  if (method === 'POST' && pathname === '/logout') {
    await env.DB.prepare('DELETE FROM session WHERE token_hash = ?').bind(tokenHash).run();
    return json({ ok: true });
  }

  // GET /all?since=<ms>: every row changed since then, tombstones included (for sync).
  // Without since: every row that isn't deleted.
  if (method === 'GET' && pathname === '/all') {
    const since = Number(searchParams.get('since'));
    const out = { now: Date.now() };
    await Promise.all([...Object.keys(TABLES), 'discography'].map(async (t) => {
      const q = since > 0
        ? env.DB.prepare(`SELECT * FROM ${t} WHERE updated_at > ?`).bind(since)
        : env.DB.prepare(`SELECT * FROM ${t} WHERE deleted_at IS NULL`);
      out[t] = (await q.all()).results;
    }));
    out.discography = discographies(out.discography);
    return json(out);
  }

  // PUT /discography/<artist mbid> { name, groups }: an artist's albums and EPs from MusicBrainz.
  if (method === 'PUT' && parts[0] === 'discography' && parts.length === 2 && ID.test(parts[1])) {
    return putDiscography(request, env, parts[1].toLowerCase());
  }
  // POST /link { links: [{ id, artist_mbid, release_group_mbid, year }] }: points records at
  // their artist and album. Only those columns change; a null year keeps the record's own.
  if (method === 'POST' && pathname === '/link') return link(request, env);

  if (method === 'GET' && pathname === '/discogs') {
    if (!env.DISCOGS_TOKEN) return json({ error: 'not set up', detail: 'DISCOGS_TOKEN' }, 500);
    return json({ token: env.DISCOGS_TOKEN, userAgent: DISCOGS_UA, perPage: DISCOGS_PAGE });
  }
  if (method === 'POST' && pathname === '/import/discogs') return importDiscogs(request, env);
  // POST /identify { image }: a photo of a piece of gear → Gemini's guess at what it is.
  if (method === 'POST' && pathname === '/identify') return identify(request, env);
  // POST /artist-hint { artist, titles }: Gemini's search terms for an artist MusicBrainz didn't find.
  if (method === 'POST' && pathname === '/artist-hint') return artistHint(request, env);

  // PUT /<table>/<id> creates or updates; DELETE /<table>/<id> leaves a tombstone.
  const [table, id] = parts;
  if (parts.length === 2 && Object.hasOwn(TABLES, table) && ID.test(id)) {
    if (method === 'PUT') return put(request, env, table, id.toLowerCase());
    if (method === 'DELETE') {
      const now = Date.now();
      const r = await env.DB.prepare(`UPDATE ${table} SET deleted_at = ?, updated_at = ? WHERE id = ? AND deleted_at IS NULL`)
        .bind(now, now, id.toLowerCase()).run();
      if (!r.meta.changes) return json({ error: 'not found' }, 404);
      // Deleting gear also deletes its maintenance and problems.
      if (table === 'gear') {
        await env.DB.batch(['maintenance', 'issue'].map((t) =>
          env.DB.prepare(`UPDATE ${t} SET deleted_at = ?, updated_at = ? WHERE gear_id = ? AND deleted_at IS NULL`)
            .bind(now, now, id.toLowerCase())));
      }
      return json({ ok: true, updated_at: now });
    }
  }

  return json({ error: 'not found' }, 404);
}

async function put(request, env, table, id) {
  let body;
  try { body = await request.json(); } catch { return json({ error: 'input', detail: 'json' }, 400); }
  if (!body || typeof body !== 'object') return json({ error: 'input', detail: 'json' }, 400);

  const row = {};
  for (const [field, [type, rule, required]] of Object.entries(TABLES[table])) {
    const v = clean(body[field], type, rule);
    if (v === undefined) return json({ error: 'input', detail: field }, 400);
    if (v === null && required) return json({ error: 'input', detail: field }, 400);
    row[field] = v;
  }
  if (row.gear_id) {
    const g = await env.DB.prepare('SELECT 1 FROM gear WHERE id = ? AND deleted_at IS NULL').bind(row.gear_id).first();
    if (!g) return json({ error: 'input', detail: 'gear_id' }, 400);
  }
  if ((table === 'record' || table === 'wish') && !row.artist_mbid) await autoLink(env, row);

  const now = Date.now();
  const cols = Object.keys(row);
  // An upsert that also brings a deleted row back, and keeps its created_at.
  const sql = `INSERT INTO ${table} (id, ${cols.join(', ')}, created_at, updated_at, deleted_at)
    VALUES (?, ${cols.map(() => '?').join(', ')}, ?, ?, NULL)
    ON CONFLICT (id) DO UPDATE SET ${cols.map((c) => `${c} = excluded.${c}`).join(', ')},
      updated_at = excluded.updated_at, deleted_at = NULL`;
  await env.DB.prepare(sql).bind(id, ...cols.map((c) => row[c]), now, now).run();
  const saved = await env.DB.prepare(`SELECT * FROM ${table} WHERE id = ?`).bind(id).first();
  return json(saved);
}

// ── Discographies ─────────────────────────────────────────────────────
// The page looks artists up on MusicBrainz and stores their albums here; records point
// at them. A record saved without an artist link (one added on the phone, say) is linked
// here when its artist is looked up already, so the grid stays current without another
// lookup: by the discography's name, or the credit of a record linked to it, and for a
// credit like 'Neil Young & Crazy Horse' by its leader (see mainArtist in match.js).

// A function from a credit to the looked-up discography it's filed under, or null.
async function lookedUp(env) {
  const [discos, credits] = await env.DB.batch([
    env.DB.prepare('SELECT id, name, groups FROM discography WHERE deleted_at IS NULL'),
    env.DB.prepare('SELECT DISTINCT artist, artist_mbid FROM record WHERE artist_mbid IS NOT NULL AND deleted_at IS NULL'),
  ]);
  const byId = new Map(discos.results.map((d) => [d.id, d]));
  const known = new Map();
  for (const d of discos.results) known.set(artistKey(d.name), d);
  for (const r of credits.results) if (byId.has(r.artist_mbid) && !known.has(artistKey(r.artist))) known.set(artistKey(r.artist), byId.get(r.artist_mbid));
  return (credit) => {
    const lead = leadOf(credit);
    const d = (lead && known.get(artistKey(lead))) || known.get(artistKey(credit));
    if (d) d.parsed ??= JSON.parse(d.groups);
    return d || null;
  };
}

async function autoLink(env, row) {
  const known = (await lookedUp(env))(row.artist);
  if (!known) return;
  row.artist_mbid = known.id;
  const g = row.release_group_mbid ? null : findGroup(row.title, known.parsed);
  if (g) {
    row.release_group_mbid = g.id;
    row.year ??= yearOf(g);
  }
}

const GROUP_TYPES = ['Album', 'EP'];

async function putDiscography(request, env, id) {
  let body;
  try { body = await request.json(); } catch { body = null; }
  const name = clean(body?.name, 'text', 200);
  if (!name) return json({ error: 'input', detail: 'name' }, 400);
  if (!Array.isArray(body.groups) || body.groups.length > 2000) return json({ error: 'input', detail: 'groups' }, 400);
  const groups = [];
  for (const g of body.groups) {
    const ok = g && ID.test(g.id) && typeof g.title === 'string' && g.title.length <= 300
      && (!g.date || /^\d{4}(-\d{2}(-\d{2})?)?$/.test(g.date)) && GROUP_TYPES.includes(g.type)
      && (g.sec === undefined || (Array.isArray(g.sec) && g.sec.length <= 8 && g.sec.every((s) => typeof s === 'string' && s.length <= 40)));
    if (!ok) return json({ error: 'input', detail: 'groups' }, 400);
    groups.push({ id: g.id.toLowerCase(), title: g.title, date: g.date || '', type: g.type, sec: g.sec || [] });
  }
  const now = Date.now();
  await env.DB.prepare(`INSERT INTO discography (id, name, groups, created_at, updated_at, deleted_at)
    VALUES (?, ?, ?, ?, ?, NULL) ON CONFLICT (id) DO UPDATE SET name = excluded.name, groups = excluded.groups,
      updated_at = excluded.updated_at, deleted_at = NULL`).bind(id, name, JSON.stringify(groups), now, now).run();
  return json({ id, name, groups, updated_at: now });
}

async function link(request, env) {
  let body;
  try { body = await request.json(); } catch { body = null; }
  const links = body?.links;
  if (!Array.isArray(links) || !links.length || links.length > 500) return json({ error: 'input', detail: 'links' }, 400);
  const rows = [];
  for (const l of links) {
    const row = {
      id: clean(l?.id, 'id'),
      artist_mbid: clean(l?.artist_mbid, 'id'),
      release_group_mbid: clean(l?.release_group_mbid, 'id'),
      year: clean(l?.year, 'int', [1900, 2100]),
    };
    if (!row.id || Object.values(row).includes(undefined)) return json({ error: 'input', detail: 'links' }, 400);
    rows.push(row);
  }
  // One statement for the lot: the free plan allows 50 queries per request.
  const now = Date.now();
  const r = await env.DB.prepare(`UPDATE record SET
      artist_mbid = json_extract(l.value, '$.artist_mbid'),
      release_group_mbid = json_extract(l.value, '$.release_group_mbid'),
      year = COALESCE(json_extract(l.value, '$.year'), record.year),
      updated_at = ?
    FROM json_each(?) AS l
    WHERE record.id = json_extract(l.value, '$.id') AND record.deleted_at IS NULL`)
    .bind(now, JSON.stringify(rows)).run();
  return json({ linked: r.meta.changes, updated_at: now });
}

// Returns the cleaned value, null for empty, or undefined when it's invalid.
function clean(v, type, rule) {
  if (v === undefined || v === null || v === '') return type === 'bool' ? 0 : null;
  switch (type) {
    case 'text': {
      if (typeof v !== 'string') return undefined;
      const s = v.trim();
      return s.length > rule ? undefined : s || null;
    }
    case 'enum': return rule.includes(v) ? v : undefined;
    case 'bool': return v === true || v === 1 ? 1 : v === false || v === 0 ? 0 : undefined;
    case 'int':
    case 'num': {
      const n = Number(v);
      if (!Number.isFinite(n) || (type === 'int' && !Number.isInteger(n))) return undefined;
      return n >= rule[0] && n <= rule[1] ? n : undefined;
    }
    case 'date': return typeof v === 'string' && DATE.test(v) && !Number.isNaN(Date.parse(v)) ? v : undefined;
    case 'id': return typeof v === 'string' && ID.test(v) ? v.toLowerCase() : undefined;
  }
  return undefined;
}

// ── Discogs import ────────────────────────────────────────────────────
// Discogs throttles by source IP, and Cloudflare's outgoing IPs are shared by many
// Workers, so calls from here get 429 before the first one. So the page and the app call
// Discogs themselves (from Ben's own IP) with the token from GET /discogs (signed in
// only; the secret DISCOGS_TOKEN is a personal token from Discogs → Settings →
// Developers), and post each page of releases here:
// POST /import/discogs { releases: [...] } saves them as records. Pages of 40 keep each
// request under the free plan's 50 D1 queries. Running it again adds only what's new:
// a release already here (even one deleted here) is skipped, and a record typed in by
// hand with the same artist, title and format gets its Discogs id and missing details.

const DISCOGS_PAGE = 40;
const DISCOGS_UA = 'benvoet-collection/1.0 +https://benvoet.be/collection/';

async function importDiscogs(request, env) {
  let body;
  try { body = await request.json(); } catch { body = null; }
  const releases = body?.releases;
  if (!Array.isArray(releases) || releases.length > DISCOGS_PAGE) return json({ error: 'input', detail: 'releases' }, 400);

  const existing = (await env.DB.prepare('SELECT id, discogs_id, artist, title, format FROM record').all()).results;
  const known = new Set(existing.map((r) => r.discogs_id).filter(Boolean));
  const key = (r) => `${r.artist.toLowerCase()}\n${r.title.toLowerCase()}\n${r.format}`;
  const byHand = new Map(existing.filter((r) => !r.discogs_id).map((r) => [key(r), r.id]));
  // Artists already looked up on MusicBrainz: their new records go straight into the grid.
  const looked = await lookedUp(env);

  const now = Date.now();
  const out = { added: 0, linked: 0, already: 0, otherFormat: 0 };
  const statements = [];
  for (const item of releases) {
    const r = item && typeof item === 'object' ? fromDiscogs(item) : null;
    if (!r) { out.otherFormat++; continue; }
    if (known.has(r.discogs_id)) { out.already++; continue; }
    known.add(r.discogs_id);
    const match = byHand.get(key(r));
    if (match) {
      byHand.delete(key(r));
      statements.push(env.DB.prepare(`UPDATE record SET discogs_id = ?, pressing_year = COALESCE(pressing_year, ?),
        label = COALESCE(label, ?), catno = COALESCE(catno, ?), genre = COALESCE(genre, ?), updated_at = ? WHERE id = ?`)
        .bind(r.discogs_id, r.pressing_year, r.label, r.catno, r.genre, now, match));
      out.linked++;
    } else {
      const d = looked(r.artist);
      const g = d ? findGroup(r.title, d.parsed) : null;
      statements.push(env.DB.prepare(`INSERT INTO record (id, artist, title, format, year, pressing_year, label, catno, genre,
        discogs_id, artist_mbid, release_group_mbid, is_public, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`)
        .bind(crypto.randomUUID(), r.artist, r.title, r.format, yearOf(g), r.pressing_year, r.label, r.catno, r.genre,
          r.discogs_id, d?.id ?? null, g?.id ?? null, now, now));
      out.added++;
    }
  }
  if (statements.length) await env.DB.batch(statements);
  return json(out);
}

async function login(request, env) {
  if (!env.ADMIN_PASSWORD) return json({ error: 'not set up' }, 500);
  const ip = request.headers.get('CF-Connecting-IP') || 'local';
  const now = Date.now();
  const fail = await env.DB.prepare('SELECT count, since FROM login_fail WHERE ip = ?').bind(ip).first();
  const fresh = fail && now - fail.since < FAIL_WINDOW;
  if (fresh && fail.count >= MAX_FAILS) {
    return json({ error: 'wait', retry: Math.ceil((fail.since + FAIL_WINDOW - now) / 1000) }, 429);
  }

  let body;
  try { body = await request.json(); } catch { body = null; }
  const password = typeof body?.password === 'string' ? body.password : '';
  // Compare hashes so the time taken doesn't depend on how much of the password matched.
  const ok = password && (await sha256(password)) === (await sha256(env.ADMIN_PASSWORD));
  if (!ok) {
    await env.DB.prepare(`INSERT INTO login_fail (ip, count, since) VALUES (?, 1, ?)
      ON CONFLICT (ip) DO UPDATE SET count = CASE WHEN ? - since < ? THEN count + 1 ELSE 1 END,
        since = CASE WHEN ? - since < ? THEN since ELSE ? END`)
      .bind(ip, now, now, FAIL_WINDOW, now, FAIL_WINDOW, now).run();
    return json({ error: 'password' }, 401);
  }

  const bytes = crypto.getRandomValues(new Uint8Array(32));
  const token = btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  await env.DB.batch([
    env.DB.prepare('DELETE FROM login_fail WHERE ip = ?').bind(ip),
    env.DB.prepare('DELETE FROM session WHERE expires_at < ?').bind(now),
    env.DB.prepare('INSERT INTO session (token_hash, created_at, expires_at) VALUES (?, ?, ?)')
      .bind(await sha256(token), now, now + SESSION_DAYS * 86400000),
  ]);
  return json({ token });
}

// The token's hash when the request carries a valid one, else null.
async function signedIn(request, env) {
  const m = /^Bearer ([\w-]{20,100})$/.exec(request.headers.get('Authorization') || '');
  if (!m) return null;
  const hash = await sha256(m[1]);
  const s = await env.DB.prepare('SELECT 1 FROM session WHERE token_hash = ? AND expires_at > ?').bind(hash, Date.now()).first();
  return s ? hash : null;
}

async function sha256(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

// GET /cover/<release-group mbid>/<250|500>: the Cover Art Archive's front cover, kept in KV.
// The archive answers through two redirects in 1–3 s a cover; KV answers in tens of ms.
// Only albums the collection knows (a record, a wish or a discography) are fetched, so it's no open proxy.
const COVER_SIZES = ['250', '500'];
const COVER_MISS_DAYS = 7; // a cover the archive doesn't have is asked for again after a week
const COVER_MAX = 2 * 1024 * 1024;

async function cover(rawId, size, env, ctx) {
  const id = rawId.toLowerCase();
  if (!ID.test(id) || !COVER_SIZES.includes(size)) return json({ error: 'input' }, 400);
  const key = `${id}/${size}`;
  const send = (body, type) => new Response(body, {
    headers: { 'Content-Type': type, 'Cache-Control': 'public, max-age=604800' },
  });
  const kept = await env.COVERS?.getWithMetadata(key, 'arrayBuffer').catch(() => null); // KV down: ask the archive
  if (kept?.value) return kept.value.byteLength ? send(kept.value, kept.metadata?.type || 'image/jpeg') : json({ error: 'none' }, 404);

  const known = await env.DB.prepare(`SELECT 1 FROM record WHERE lower(release_group_mbid) = ?1 AND deleted_at IS NULL
    UNION ALL SELECT 1 FROM wish WHERE release_group_mbid = ?1 AND deleted_at IS NULL
    UNION ALL SELECT 1 FROM discography d, json_each(d.groups) g
      WHERE d.deleted_at IS NULL AND instr(d.groups, ?1) > 0 AND json_extract(g.value, '$.id') = ?1 LIMIT 1`)
    .bind(id).first();
  if (!known) return json({ error: 'unknown' }, 404);

  const res = await fetch(`https://coverartarchive.org/release-group/${id}/front-${size}`, {
    headers: { 'User-Agent': 'benvoet-collection/1.0 (+https://benvoet.be/collection/)' },
  });
  const type = res.headers.get('Content-Type') || '';
  const keep = (value, opts) => env.COVERS && ctx.waitUntil(env.COVERS.put(key, value, opts).catch(console.error));
  if (res.status === 404) {
    keep(new ArrayBuffer(0), { expirationTtl: COVER_MISS_DAYS * 86400 });
    return json({ error: 'none' }, 404);
  }
  if (!res.ok || !type.startsWith('image/')) return json({ error: 'upstream', status: res.status }, 502);
  const buf = await res.arrayBuffer();
  if (buf.byteLength > COVER_MAX) return json({ error: 'upstream' }, 502);
  keep(buf, { metadata: { type } });
  return send(buf, type);
}

function corsHeaders(origin) {
  const headers = { Vary: 'Origin' };
  if (origin && ALLOWED_ORIGINS.includes(origin)) {
    headers['Access-Control-Allow-Origin'] = origin;
    headers['Access-Control-Allow-Methods'] = 'GET, PUT, DELETE, POST, OPTIONS';
    headers['Access-Control-Allow-Headers'] = 'Content-Type, Authorization';
    headers['Access-Control-Max-Age'] = '86400';
  }
  return headers;
}

function json(body, status = 200, extra) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...extra },
  });
}

// Photo identification. Gemini is called from here (unlike Discogs and MusicBrainz, Google doesn't
// throttle Cloudflare's shared IPs), with the prompt and schema fixed here so the route can't be used
// as an open proxy. It only answers: nothing is stored, the photo included.
const GEMINI_API = 'https://generativelanguage.googleapis.com/v1beta/interactions';
const GEMINI_MODELS = ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite']; // the second when the first is busy
const IMAGE_MAX = 1000000; // base64 characters (~730 KB); the page and app send ~1024 px JPEGs of 100-300 KB
const GEAR_GUESS = {
  type: 'object',
  properties: {
    category: { type: 'string', enum: TABLES.gear.category[1] },
    make: { type: 'string' },
    model: { type: 'string' },
    year: { type: 'integer' },
    finish: { type: 'string' },
    confidence: { type: 'string', enum: ['high', 'medium', 'low'] },
    note: { type: 'string' },
  },
  required: ['category', 'make', 'model', 'year', 'finish', 'confidence', 'note'],
};
const IDENTIFY_PROMPT = `This photo shows a piece of music gear: a guitar, bass, amplifier, effects pedal or unit, synthesizer, or something else a musician owns. Identify it.
- "category": one of the listed values. Amps include cabinets; "effects" covers pedals and multi-effects units.
- "make": the brand, e.g. "Fender", "Boss", "Marshall". "model": the model as specifically as the photo shows, e.g. "American Vintage II 1972 Telecaster Thinline", "DS-1", "JCM800 2203". Leave either empty rather than guess when you can't tell.
- "year": the year it was made, only when the photo really shows it (a dated model, a serial plate); otherwise 0.
- "finish": its colour or finish name, e.g. "3-Color Sunburst", "Olympic White"; empty when it doesn't apply.
- "confidence": how sure you are of make and model.
- "note": one short sentence on what you recognised it by or what you're unsure of, at most 160 characters, in English, no markdown.
If the photo shows no music gear, leave make and model empty, use "other" and say so in the note.`;

// Gemini's JSON answer to `input` in the shape of `schema`, or an error Response.
async function gemini(env, input, schema) {
  if (!env.GEMINI_API_KEY) return json({ error: 'not set up', detail: 'GEMINI_API_KEY' }, 500);
  let res;
  for (const model of env.GEMINI_MODEL ? [env.GEMINI_MODEL, ...GEMINI_MODELS] : GEMINI_MODELS) {
    res = await fetch(GEMINI_API, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': env.GEMINI_API_KEY, 'Api-Revision': '2026-05-20' },
      body: JSON.stringify({
        model,
        input,
        store: false,
        generation_config: { thinking_level: 'low' },
        response_format: { type: 'text', mime_type: 'application/json', schema },
      }),
    });
    if (res.status !== 503) break;
  }
  if (!res.ok) {
    const detail = (await res.text()).slice(0, 160);
    return json({ error: res.status === 429 ? 'quota' : 'upstream', detail }, res.status === 429 ? 429 : 502);
  }
  let g;
  try {
    const out = await res.json();
    const text = (out.steps || []).filter((x) => x?.type === 'model_output').flatMap((x) => x.content || [])
      .filter((c) => c?.type === 'text').map((c) => c.text).join('');
    // Models sometimes wrap JSON in a code fence even in JSON mode.
    g = JSON.parse(text.replace(/^\s*```(?:json)?\s*|\s*```\s*$/g, ''));
  } catch {
    g = null;
  }
  return g && typeof g === 'object' ? g : json({ error: 'upstream', detail: 'no answer' }, 502);
}

async function identify(request, env) {
  let body;
  try { body = await request.json(); } catch { body = null; }
  const image = body?.image;
  if (typeof image !== 'string' || image.length < 1000 || image.length > IMAGE_MAX || !image.startsWith('/9j/')
    || !/^[A-Za-z0-9+/]+=*$/.test(image)) return json({ error: 'input', detail: 'image' }, 400);

  const g = await gemini(env, [{ type: 'text', text: IDENTIFY_PROMPT }, { type: 'image', data: image, mime_type: 'image/jpeg' }], GEAR_GUESS);
  if (g instanceof Response) return g;
  const str = (v, max) => (typeof v === 'string' ? v.trim().replace(/\s+/g, ' ').slice(0, max) : '');
  return json({
    category: TABLES.gear.category[1].includes(g.category) ? g.category : 'other',
    make: str(g.make, TABLES.gear.make[1]),
    model: str(g.model, TABLES.gear.model[1]),
    year: Number.isInteger(g.year) && g.year >= 1900 && g.year <= 2100 ? g.year : null,
    finish: str(g.finish, TABLES.gear.finish[1]),
    confidence: ['high', 'medium', 'low'].includes(g.confidence) ? g.confidence : 'low',
    note: str(g.note, 200),
  });
}

// Names for MusicBrainz's search when a record's credit finds nothing there: a credit like
// 'Mike Bloomfield Al Kooper' (no join) or one in two scripts. Gemini only suggests search
// terms; the page checks them against MusicBrainz, since a model makes up ids. Nothing is stored.
const ARTIST_HINT = {
  type: 'object',
  properties: { artist: { type: 'string' }, album: { type: 'string' } },
  required: ['artist', 'album'],
};

async function artistHint(request, env) {
  let body;
  try { body = await request.json(); } catch { body = null; }
  const artist = clean(body?.artist, 'text', 200);
  const titles = Array.isArray(body?.titles) ? body.titles.slice(0, 5).map((t) => clean(t, 'text', 200)).filter(Boolean) : [];
  if (!artist || !titles.length) return json({ error: 'input', detail: 'artist' }, 400);
  const prompt = `A record collection credits these albums to the artist ${JSON.stringify(artist)}: ${JSON.stringify(titles)}.
MusicBrainz can't find that artist name. Give the names to search MusicBrainz with:
- "artist": the one artist MusicBrainz files the first album under, written as MusicBrainz writes it. For a collaboration of named people (e.g. "Mike Bloomfield Al Kooper"), the first person named. Leave out translations, Discogs numbers like "(2)" and anything that isn't part of the name. Use the Latin-script name when the artist has one.
- "album": the first album's title as MusicBrainz writes it, without translations or edition notes.
Leave a field empty rather than guess when you don't know.`;
  const g = await gemini(env, [{ type: 'text', text: prompt }], ARTIST_HINT);
  if (g instanceof Response) return g;
  const str = (v) => (typeof v === 'string' ? v.trim().replace(/\s+/g, ' ').slice(0, 200) : '');
  return json({ artist: str(g.artist), album: str(g.album) });
}
