// Cloudflare Worker for the Tone Match page (tone/).
// Takes a song or a described sound plus which guitar, asks Google Gemini for
// settings on a Fender Mustang Micro Plus and a Valeton GP-200, and returns
// the JSON. The prompt is built here, so the Worker can't be used as an open
// Gemini proxy: the page only sends { q, guitar }.
//
// Secret (Worker → Settings → Variables and Secrets, type "Secret"):
//   GEMINI_API_KEY   from Google AI Studio, in a project WITHOUT billing
// Optional plain variable:
//   GEMINI_MODEL     defaults to gemini-3.5-flash-lite
// See README.md here. No secrets live in this file.
//
// shortcut: no per-IP rate limit; the free tier's own quota is the ceiling
// (worst case it runs out for the day). Add a Cloudflare rate-limit rule if
// strangers start using it.

const ALLOWED_ORIGINS = [
  'https://benvoet.be',
  'https://www.benvoet.be',
  'https://bvoet.github.io',
  'http://localhost:8000',
  'http://127.0.0.1:8000',
];

const GUITARS = {
  lp: 'Epiphone Les Paul Standard (two humbuckers, Bigsby B7 vibrato)',
  tele: 'Fender American Vintage II Telecaster Thinline (semi-hollow, single coils)',
  '': 'not specified',
};

// The same question twice costs one Gemini call (a repeat answers in ~0.1 s).
const CACHE_DAYS = 7;
const API = 'https://generativelanguage.googleapis.com/v1beta/interactions';
// Flash-Lite answers in 3-6 s; the Flash models took 30-55 s on the free tier
// even with thinking low. The second model is the fallback when the first is
// overloaded (503).
const MODELS = ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite'];

const DEVICES = `FENDER MUSTANG MICRO PLUS
- Headphone amp that plugs into the guitar's jack; display, tuner, 100 presets.
- 25 amp models and 25 effects (a 2026 firmware also added 10 bass amps).
- Every preset has 5 blocks: exactly 1 amp block and 4 effect blocks. Deep editing is in the Fender Tone app over Bluetooth.
- Use amp and effect names as the Fender Tone app shows them for the Mustang Micro Plus. Don't use models from other Mustang amps that the Micro Plus doesn't have.

VALETON GP-200
- Multi-effects with 11 freely movable modules at once. Module keys: PRE, WAH, DST, AMP, NR, CAB, EQ, MOD, DLY, RVB. Also a VOL module (belongs at the end of the chain) and an FX loop (S/R, with Send Level and Return Level).
- 140+ amp and cab models, 100+ effects; 20 factory and 20 user IR slots for CAB; AMP and DST can also load NAM captures.
- NR is a noise gate with Threshold among its parameters.
- Use model names as the GP-200's screen shows them (Valeton uses its own names that hint at the original).`;

const BLOCK = {
  type: 'object',
  properties: {
    slot: { type: 'string' },
    model: { type: 'string' },
    basedOn: { type: 'string' },
    sure: { type: 'boolean' },
    params: {
      type: 'array',
      items: {
        type: 'object',
        properties: { name: { type: 'string' }, value: { type: 'string' }, max: { type: 'number' } },
        required: ['name', 'value'],
      },
    },
    note: { type: 'string' },
  },
  required: ['slot', 'model', 'basedOn', 'sure', 'params'],
};

const SCHEMA = {
  type: 'object',
  properties: {
    title: { type: 'string' },
    summary: { type: 'string' },
    reference: { type: 'string' },
    guitar: { type: 'string' },
    mustang: { type: 'object', properties: { blocks: { type: 'array', items: BLOCK }, notes: { type: 'string' } }, required: ['blocks'] },
    gp200: { type: 'object', properties: { chain: { type: 'array', items: BLOCK }, notes: { type: 'string' } }, required: ['chain'] },
    tips: { type: 'array', items: { type: 'string' } },
  },
  required: ['title', 'summary', 'guitar', 'mustang', 'gp200', 'tips'],
};

function prompt(q, guitar) {
  return `You are an experienced guitar tech. A guitarist wants to recreate this tone: "${q}".
Their guitar: ${guitar}.

Give settings for two devices. Facts about the devices (stick to them):
${DEVICES}

Rules:
- Only use blocks and modules that exist on that device. Mustang: exactly 1 block with slot "AMP" and at most 4 effect blocks with slots "FX1"-"FX4", in signal order. GP-200: only the modules you actually use, in chain order, slot = the module key (PRE, WAH, DST, AMP, NR, CAB, EQ, MOD, DLY, RVB, VOL, S/R).
- Model names exactly as on the device or in the app. If you aren't sure of an exact name, set "sure" to false; always fill "basedOn" with the original gear (e.g. "Marshall JCM800", "Ibanez TS808").
- Values as on the device: Mustang knobs on 0-10, GP-200 parameters usually 0-100. Set "max" to that scale. For values that are not a knob position (e.g. "1/8", "420 ms", "Bridge", "On") leave out "max" and put the unit in "value".
- For each amp give at least Gain, Volume and that model's EQ knobs. Delay: time, feedback, mix. Reverb: decay and mix.
- "guitar": advice for the guitar itself (pickup, volume and tone knob, picking).
- If it's a song: say briefly in "reference" what was used on the recording, and be honest when that is uncertain. Otherwise leave "reference" empty.
- "tips": at most 4 short tips to finish the tone.
- Write in the language of the request (Dutch or English). Short and practical, no markdown.`;
}

export default {
  async fetch(request, env, ctx) {
    const origin = request.headers.get('Origin') || '';
    const cors = corsHeaders(origin);

    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    if (request.method !== 'POST') return json({ error: 'method' }, 405, cors);
    if (!ALLOWED_ORIGINS.includes(origin)) return json({ error: 'origin' }, 403, cors);

    let body;
    try {
      body = await request.json();
    } catch {
      return json({ error: 'input' }, 400, cors);
    }
    const q = typeof body.q === 'string' ? body.q.trim().replace(/\s+/g, ' ') : '';
    const g = typeof body.guitar === 'string' ? body.guitar : '';
    if (q.length < 2 || q.length > 200 || !(g in GUITARS)) return json({ error: 'input' }, 400, cors);

    const cache = caches.default;
    const key = new Request(`https://tone.internal/v1/${await hash(`${g}|${q.toLowerCase()}`)}`);
    const hit = await cache.match(key);
    if (hit) return json(await hit.json(), 200, cors);

    let data;
    try {
      data = await ask(env, prompt(q, GUITARS[g]));
    } catch (err) {
      const msg = String(err.message || err);
      const status = /\b429\b/.test(msg) ? 429 : 502;
      return json({ error: status === 429 ? 'quota' : 'upstream', detail: msg.slice(0, 160) }, status, cors);
    }

    const stored = new Response(JSON.stringify(data), {
      headers: { 'Content-Type': 'application/json', 'Cache-Control': `max-age=${CACHE_DAYS * 86400}` },
    });
    ctx.waitUntil(cache.put(key, stored));
    return json(data, 200, cors);
  },
};

async function ask(env, input) {
  const models = env.GEMINI_MODEL ? [env.GEMINI_MODEL, ...MODELS] : MODELS;
  let res;
  for (const model of models) {
    res = await fetch(API, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': env.GEMINI_API_KEY,
        'Api-Revision': '2026-05-20',
      },
      body: JSON.stringify({
        model,
        input,
        store: false,
        generation_config: { thinking_level: 'low' },
        response_format: { type: 'text', mime_type: 'application/json', schema: SCHEMA },
      }),
    });
    if (res.status !== 503) break;
  }
  if (!res.ok) throw new Error(`Gemini ${res.status} ${(await res.text()).slice(0, 120)}`);
  const out = await res.json();
  if (out.status !== 'completed') throw new Error(`Gemini status ${out.status}`);
  const text = (out.steps || [])
    .filter((s) => s && s.type === 'model_output')
    .flatMap((s) => s.content || [])
    .filter((c) => c && c.type === 'text')
    .map((c) => c.text)
    .join('');
  // Models sometimes wrap JSON in a code fence even in JSON mode.
  const data = JSON.parse(text.replace(/^\s*```(?:json)?\s*|\s*```\s*$/g, ''));
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('Gemini returned no object');
  return data;
}

async function hash(s) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function corsHeaders(origin) {
  const headers = { Vary: 'Origin' };
  if (ALLOWED_ORIGINS.includes(origin)) {
    headers['Access-Control-Allow-Origin'] = origin;
    headers['Access-Control-Allow-Methods'] = 'POST, OPTIONS';
    headers['Access-Control-Allow-Headers'] = 'Content-Type';
    headers['Access-Control-Max-Age'] = '86400';
  }
  return headers;
}

function json(body, status, extra) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...extra },
  });
}
