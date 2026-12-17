// Cloudflare Worker for the Collection page (collection/) and, later, the iPhone app.
// Holds Ben's gear (with maintenance and known problems) and records (vinyl and CD)
// in a D1 database. Anyone may read what is marked public; everything else needs
// a sign-in token.
//
// Sign-in: POST /login { password } returns { token }. Send it as
// "Authorization: Bearer <token>". A bearer token, not a cookie, because the page
// (benvoet.be) and this Worker (*.workers.dev) are different sites and Safari drops
// third-party cookies. Only the token's SHA-256 is stored.
//
// Secret (wrangler secret put ADMIN_PASSWORD, or Settings → Variables and Secrets):
//   ADMIN_PASSWORD
//   DISCOGS_TOKEN    for POST /import/discogs (Discogs → Settings → Developers → personal token)
// Binding: DB (D1), see wrangler.jsonc. See README.md here. No secrets live in this file.

import { fromDiscogs } from './discogs.js';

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
};

// What a visitor who isn't signed in sees. No serials, notes, maintenance or problems.
const PUBLIC_SQL = {
  gear: 'SELECT id, category, make, model, year, finish FROM gear WHERE is_public = 1 AND deleted_at IS NULL ORDER BY category, make, model',
  record: 'SELECT id, artist, title, format, year, pressing_year, label, genre FROM record WHERE is_public = 1 AND deleted_at IS NULL ORDER BY artist, year, title',
};

const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

export default {
  async fetch(request, env) {
    const origin = request.headers.get('Origin');
    // Browsers on other sites are turned away; the app and curl send no Origin.
    if (origin && !ALLOWED_ORIGINS.includes(origin)) return json({ error: 'origin' }, 403);
    const cors = corsHeaders(origin);
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });

    try {
      const res = await route(request, env);
      for (const [k, v] of Object.entries(cors)) res.headers.set(k, v);
      return res;
    } catch (err) {
      console.error(err);
      return json({ error: 'server' }, 500, cors);
    }
  },
};

async function route(request, env) {
  const { pathname, searchParams } = new URL(request.url);
  const parts = pathname.split('/').filter(Boolean);
  const method = request.method;

  if (method === 'GET' && pathname === '/public') {
    const [gear, record] = await Promise.all([
      env.DB.prepare(PUBLIC_SQL.gear).all(),
      env.DB.prepare(PUBLIC_SQL.record).all(),
    ]);
    return json({ gear: gear.results, record: record.results });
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
    await Promise.all(Object.keys(TABLES).map(async (t) => {
      const q = since > 0
        ? env.DB.prepare(`SELECT * FROM ${t} WHERE updated_at > ?`).bind(since)
        : env.DB.prepare(`SELECT * FROM ${t} WHERE deleted_at IS NULL`);
      out[t] = (await q.all()).results;
    }));
    return json(out);
  }

  if (method === 'POST' && pathname === '/import/discogs') {
    return importDiscogs(env, Math.max(1, Number(searchParams.get('page')) || 1));
  }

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
// POST /import/discogs?page=N copies one page of Ben's Discogs collection into `record`.
// The page calls it page by page. Small pages keep each request under the free plan's
// 50 D1 queries per invocation. Running it again adds only what's new: a release
// already here (even one deleted here) is skipped, and a record typed in by hand with
// the same artist, title and format gets its Discogs id and missing details filled in.
// The token (secret DISCOGS_TOKEN) is a personal access token from Discogs → Settings → Developers.

const DISCOGS_PAGE = 40;
const DISCOGS_UA = 'benvoet-collection/1.0 +https://benvoet.be/collection/';

async function importDiscogs(env, page) {
  if (!env.DISCOGS_TOKEN) return json({ error: 'not set up', detail: 'DISCOGS_TOKEN' }, 500);
  const headers = { Authorization: `Discogs token=${env.DISCOGS_TOKEN}`, 'User-Agent': DISCOGS_UA };

  const who = await fetch('https://api.discogs.com/oauth/identity', { headers });
  if (!who.ok) return json({ error: 'discogs', status: who.status }, 502);
  const { username } = await who.json();

  const res = await fetch(`https://api.discogs.com/users/${encodeURIComponent(username)}/collection/folders/0/releases`
    + `?page=${page}&per_page=${DISCOGS_PAGE}&sort=artist`, { headers });
  if (res.status === 429) return json({ error: 'discogs busy' }, 429);
  if (!res.ok) return json({ error: 'discogs', status: res.status }, 502);
  const body = await res.json();

  const existing = (await env.DB.prepare('SELECT id, discogs_id, artist, title, format FROM record').all()).results;
  const known = new Set(existing.map((r) => r.discogs_id).filter(Boolean));
  const key = (r) => `${r.artist.toLowerCase()}\n${r.title.toLowerCase()}\n${r.format}`;
  const byHand = new Map(existing.filter((r) => !r.discogs_id).map((r) => [key(r), r.id]));

  const now = Date.now();
  const out = { page, pages: body.pagination?.pages || 1, added: 0, linked: 0, already: 0, otherFormat: 0 };
  const statements = [];
  for (const item of body.releases || []) {
    const r = fromDiscogs(item);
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
      statements.push(env.DB.prepare(`INSERT INTO record (id, artist, title, format, pressing_year, label, catno, genre,
        discogs_id, is_public, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`)
        .bind(crypto.randomUUID(), r.artist, r.title, r.format, r.pressing_year, r.label, r.catno, r.genre, r.discogs_id, now, now));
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
