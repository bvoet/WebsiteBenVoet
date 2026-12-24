// Cloudflare Worker behind the Concerts page (concerts/): every concert Ben marked "I was there"
// on setlist.fm, newest first, as one JSON list. The browser can't ask setlist.fm itself without
// giving the API key away, so the key stays here.
//
// Secrets (Worker → Settings → Variables and Secrets, type "Secret"):
//   SETLISTFM_KEY   the API key from https://www.setlist.fm/settings/api
//   SETLISTFM_USER  Ben's setlist.fm username
// Whose concerts they are is never taken from the request, so nobody can use the key for anything
// else. No secrets live in this file.
//
// setlist.fm's terms only allow keeping its data for a short time: an hour here, in memory and in
// Cloudflare's cache. Every concert keeps its link to setlist.fm, which the page has to show.

const ALLOWED_ORIGINS = [
  'https://benvoet.be',
  'https://www.benvoet.be',
  'https://bvoet.github.io',
  'http://localhost:8000',
  'http://127.0.0.1:8000',
];

const API = 'https://api.setlist.fm/rest/1.0';
const FRESH = 3600; // s
const CACHE_KEY = 'https://concerts.internal/v1';
const PAUSE = 550; // ms between two pages: a free key gets about two calls a second
const MAX_PAGES = 45; // a free Worker may make 50 requests per visit

let memory = null; // { at, body } for as long as the isolate lives
let loading = null; // one round of pages, however many visitors are waiting for it

export default {
  async fetch(request, env, ctx) {
    const cors = corsHeaders(request.headers.get('Origin') || '');
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    if (request.method !== 'GET') return json('{"error":"method"}', 405, cors);
    if (!env.SETLISTFM_KEY || !env.SETLISTFM_USER) return json('{"error":"setup"}', 500, cors);

    if (memory && Date.now() - memory.at < FRESH * 1000) return json(memory.body, 200, { ...cors, 'X-Concerts': 'memory' });
    const key = new Request(CACHE_KEY);
    const hit = await caches.default.match(key);
    if (hit) return json(await hit.text(), 200, { ...cors, 'X-Concerts': 'cache' });

    try {
      loading ||= attended(env).finally(() => { loading = null; });
      const body = JSON.stringify(await loading);
      memory = { at: Date.now(), body };
      ctx.waitUntil(caches.default.put(key, new Response(body, {
        headers: { 'Content-Type': 'application/json', 'Cache-Control': `max-age=${FRESH}` },
      })));
      return json(body, 200, { ...cors, 'X-Concerts': 'fresh' });
    } catch (err) {
      // key: refused (a wrong key, or setlist.fm blocks Cloudflare); user: no such name
      const error = { 401: 'key', 403: 'key', 404: 'user', 429: 'busy' }[err.status] || 'upstream';
      // Only the status: setlist.fm's own message can repeat what's in the secrets.
      return json(JSON.stringify({ error, status: err.status || 0 }), 502, cors);
    }
  },
};

// All pages, or an error: half a list would look like the whole one.
async function attended(env) {
  const concerts = [];
  for (let p = 1; p <= MAX_PAGES; p++) {
    if (p > 1) await sleep(PAUSE);
    const page = await setlistfm(env, `/user/${encodeURIComponent(env.SETLISTFM_USER)}/attended?p=${p}`);
    const list = [page.setlist || []].flat();
    concerts.push(...list.map(trim));
    if (!list.length || p * (Number(page.itemsPerPage) || 20) >= Number(page.total)) break;
  }
  return { concerts };
}

async function setlistfm(env, path, again = true) {
  const res = await fetch(API + path, { headers: { Accept: 'application/json', 'x-api-key': env.SETLISTFM_KEY } });
  if (res.status === 429 && again) {
    await sleep(PAUSE * 3);
    return setlistfm(env, path, false);
  }
  if (!res.ok) {
    const err = new Error(`setlist.fm ${res.status}`);
    err.status = res.status;
    throw err;
  }
  return res.json();
}

// Only what the page draws. The docs show the sets as `set`, the API has them under `sets.set`.
function trim(s) {
  const [d, m, y] = String(s.eventDate || '').split('-');
  const city = s.venue?.city || {};
  return {
    id: String(s.id || ''),
    date: y ? `${y}-${m}-${d}` : '',
    artist: s.artist?.name || '',
    venue: s.venue?.name || '',
    city: city.name || '',
    country: city.country?.name || '',
    tour: s.tour?.name || '',
    info: s.info || '',
    url: s.url || '',
    sets: [s.sets?.set ?? s.set ?? []].flat().map((set) => ({
      name: set.name || '',
      encore: Number(set.encore) || 0,
      songs: [set.song ?? []].flat().map((song) => ({
        name: song.name || '',
        cover: song.cover?.name || '',
        with: song.with?.name || '',
        info: song.info || '',
        tape: !!song.tape,
      })),
    })),
  };
}

const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

function corsHeaders(origin) {
  const headers = { Vary: 'Origin' };
  if (ALLOWED_ORIGINS.includes(origin)) {
    headers['Access-Control-Allow-Origin'] = origin;
    headers['Access-Control-Allow-Methods'] = 'GET, OPTIONS';
    headers['Access-Control-Expose-Headers'] = 'X-Concerts';
  }
  return headers;
}

function json(body, status, extra) {
  return new Response(body, { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...extra } });
}
