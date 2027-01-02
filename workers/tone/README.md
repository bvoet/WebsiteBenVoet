# Tone Match Worker

A Cloudflare Worker behind the Tone Match page (`tone/`). The page sends a song or a
described sound plus which guitar; the Worker asks Google Gemini for Mustang Micro Plus
and GP-200 settings and returns them as JSON. The browser can't call Gemini directly
without exposing the API key, so the key lives here.

The page only sends `{ q, guitar }` (plus `feedback` and `prev` to adjust an answer). The prompt is built in the Worker, so the key can't
be used for anything else.

## One-time setup

1. **API key.** In [Google AI Studio](https://aistudio.google.com) → Get API key →
   Create API key, in a **new project without billing**. Without billing Google can't
   charge anything: when the free quota runs out, the page shows "try again later" until
   the next day. Free-tier prompts may be used by Google to improve its products.
2. **Model.** The Worker uses `gemini-3.5-flash-lite` with thinking set to `low` (an answer
   in 3-6 s; the Flash models took 30-55 s on the free tier), and falls back to
   `gemini-3.1-flash-lite` when the first one answers 503 (overloaded). If Google renames
   or retires them, check the free models on AI Studio's pricing page and set a plain
   variable `GEMINI_MODEL` (step 4); it is tried first, before those two.
3. **Worker.** In the [Cloudflare dashboard](https://dash.cloudflare.com): Workers & Pages →
   Create → Worker → name it e.g. `benvoet-tone` → Deploy. Then Edit code, replace
   everything with [`worker.js`](worker.js) and Deploy.
4. **Secret.** Worker → Settings → Variables and Secrets → add `GEMINI_API_KEY`, type
   *Secret*. Optionally `GEMINI_MODEL`, type *Text*.
5. **Hook it up.** Put the Worker URL (`https://benvoet-tone.<name>.workers.dev`) in
   `WORKER_URL` at the top of `js/tone.js`, bump its `?v=` in `tone/index.html`, push.
6. **Check.** Opening the Worker URL in a browser gives `{"error":"method"}`; that's fine,
   it only answers POSTs from the site. Test it from a terminal:

   ```sh
   curl -X POST -H "Origin: https://benvoet.be" -H "Content-Type: application/json" \
     -d '{"q":"Like a Hurricane","guitar":"lp"}' https://benvoet-tone.<name>.workers.dev
   ```

   It should print the JSON below. Then open https://benvoet.be/tone/ and ask for a song.
   If something fails, the curl output (or the browser console on the page) shows the
   Worker's error, with the start of Gemini's reply in `detail`. If the very first request already fails with 429 or 403, the
   model may have no free tier: set `GEMINI_MODEL` to another free model, e.g. `gemini-3.1-flash-lite`.

Live at `https://benvoet-tone.voetben.workers.dev`. Redeploy after changing `worker.js`
from this folder with `npx wrangler@4 deploy worker.js --name benvoet-tone
--compatibility-date 2026-12-01` (log in once with `npx wrangler@4 login`); replace the key
with `npx wrangler@4 secret put GEMINI_API_KEY --name benvoet-tone`.

Never commit the API key. `worker.js` itself contains no secrets.

## Request and response

`POST` with `{ "q": "Neil Young – Like a Hurricane", "guitar": "lp" }`. `q` is 2–200
characters; `guitar` is `lp`, `tele` or `""`. To adjust an answer, add `feedback` (2–200
characters, e.g. "less gain") and `prev`, the answer it is about; the Worker trims `prev` to
the fields below and asks for the whole answer again with that change.

Listen: `{ q, guitar, prev, listen: { original, mine } }`, two clips as base64 16 kHz mono WAV
(at most 700,000 characters each, about 16 s): the record, and the guitarist playing through
`prev`. Gemini compares the guitar tone and the Worker answers `{ "feedback": "..." }` (at most
200 characters), which the page puts in its Adjust field. Not cached.

```json
{
  "title": "...", "summary": "...", "reference": "...", "guitar": "...",
  "mustang": { "blocks": [{ "slot": "AMP", "id": "ACD_Deluxe57GT", "model": "'57 Deluxe", "basedOn": "...",
    "params": [{ "name": "Gain", "value": "6", "max": 10 }], "note": "..." }], "notes": "..." },
  "gp200": { "chain": [{ "slot": "DST", "id": "03000000", "model": "Green OD", "basedOn": "...",
    "params": [{ "name": "Gain", "value": "55", "max": 100 }] }], "notes": "..." },
  "tips": ["..."]
}
```

Gemini picks every model from the lists in the `CATALOG` section of `worker.js`, so each
block carries the id the page needs to send it to the unit. Those lists are a copy of
`js/tone-devices.js`; `node workers/tone/check.mjs` fails when the two differ, so change
both together and redeploy the Worker. Micro Plus slots are its five fixed positions
`STOMP MOD AMP DLY RVB`; GP-200 slots are its module keys.

Errors: `400 { "error": "input" }`, `403 { "error": "origin" }`, `429 { "error": "quota" }`
when the free quota is used up, `502 { "error": "upstream" }` otherwise.

Only requests from benvoet.be, bvoet.github.io and the local dev server on port 8000 are
answered. Identical questions are cached for 7 days, but only if the Worker runs on a
custom domain (Cloudflare skips the cache on `*.workers.dev`).

## Synth Lab route (`POST /synth`)

`POST /synth` takes `{ "q": "Van Halen - Jump", "synth": "" }` (`q` is 2–200 characters;
`synth` is `""` to auto-pick from `sl1 fm2 ad3 wt4 dr5 vc6`, or one of those ids to lock
to it). For song queries (not pure timbre descriptions), it looks up the track on Deezer
(sending its short MP3 preview to Gemini when found, never stored or cached) and grabs
a short Wikipedia snippet for recording context. It tries `gemini-helium` first, falling
back to `gemini-3.5-flash-lite` and `gemini-3.1-flash-lite`, reuses `GEMINI_API_KEY`,
the same CORS list, and error codes, and answers:

```json
{ "synth": "sl1", "name": "Jump Brass", "note": "...", "patch": { "cutoff": 900 } }
```

To adjust an existing matched patch without re-fetching audio, send `feedback` (2–200
characters) and `prev` (`{ synth, name, patch }`).

`SYNTHS` in `worker.js` mirrors `js/synths/*.js`; `node workers/tone/check.mjs` verifies
every key, select option, wave shape, and numeric bound matches.
