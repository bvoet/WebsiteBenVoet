# Collection Worker

A Cloudflare Worker with a D1 database behind the Collection page (`collection/`), and later
the iPhone app. It holds Ben's gear (with maintenance and known problems) and records (vinyl
and CD). Visitors get what is marked public; signing in with the admin password gives a token
that can read and change everything.

Unlike the other two Workers this one has a database binding, so it deploys from this folder
with `wrangler.jsonc`, not by pasting code in the dashboard. Still no npm dependencies:
`worker.js` is one file and `wrangler` runs through `npx`.

## One-time setup

All commands run in this folder (`workers/collection`).

1. **Log in** (once per computer): `npx wrangler@4 login`
2. **Create the database:** `npx wrangler@4 d1 create benvoet-collection`. It prints a
   `database_id`. Put it in `wrangler.jsonc` in place of the zeros.
3. **Create the tables** and the four pieces of gear from the landing page's Credits:
   `npx wrangler@4 d1 migrations apply benvoet-collection --remote`
4. **Deploy:** `npx wrangler@4 deploy`. The URL is `https://benvoet-collection.voetben.workers.dev`,
   which is what `WORKER_URL` in `js/collection.js` already points at.
5. **Password:** `npx wrangler@4 secret put ADMIN_PASSWORD` and type a long one. That's the only
   place it lives. To change it, run the same command again (open sessions stay signed in; to
   sign everything out, `npx wrangler@4 d1 execute benvoet-collection --remote --command "DELETE FROM session"`).
6. **Discogs (optional):** on discogs.com → Settings → Developers, generate a personal access
   token, then `npx wrangler@4 secret put DISCOGS_TOKEN` and paste it. The page's Find the album
   and the app's barcode scan and Discogs import then work.
6b. **Gemini (optional):** a key from Google AI Studio (aistudio.google.com/apikey), in a project
   WITHOUT billing so it stays on the free tier; the same kind Tone Match uses. Then
   `npx wrangler@4 secret put GEMINI_API_KEY` (or Settings → Variables and Secrets, type Secret).
   "Identify from photo" in the gear form then works. For local tests put `GEMINI_API_KEY=...` in
   `.dev.vars` too (never committed).
7. **Check:** open `https://benvoet-collection.voetben.workers.dev/public`. It should show the
   four pieces of gear as JSON. Then open https://benvoet.be/collection/ and sign in.

D1 is on Cloudflare's free plan (5 GB, 5 million reads a day); no card needed.

The covers' KV namespace (binding `COVERS`, for `GET /cover`) has no id in `wrangler.jsonc`:
`npx wrangler@4 deploy` should create it the first time. If the deploy complains about it instead,
run `npx wrangler@4 kv namespace create COVERS` and put the printed id in `wrangler.jsonc`
(`{ "binding": "COVERS", "id": "..." }`). KV's free plan has 1 GB, 100,000 reads and 1,000 writes a
day; a cover is ~20 KB (250 px) or ~60 KB (500 px). When reads or writes run out, covers still come
from the archive (slowly), just not from or into KV until the next day.

Deploy the Worker before pushing a page that uses `GET /cover`: the old Worker answers it with 401.

Redeploy after changing `worker.js`: `npx wrangler@4 deploy`. New tables or columns go in a
new numbered file in `migrations/`, then `npx wrangler@4 d1 migrations apply benvoet-collection --remote`.

Never commit the password. `worker.js` and `wrangler.jsonc` contain no secrets.

## Running it locally

```sh
cd workers/collection
echo ADMIN_PASSWORD=some-local-test-password > .dev.vars   # git-ignored
npx wrangler@4 d1 migrations apply benvoet-collection --local
npx wrangler@4 dev --port 8787 --ip 127.0.0.1
node check.mjs                                              # in a second terminal
```

`node check-discogs.mjs` checks the Discogs mapping (`discogs.js`) on hand-written items, `node check-match.mjs` the title matching between records and MusicBrainz albums (`match.js`, also imported by the page). `check.mjs` signs in, adds gear, a maintenance entry, a problem and records, checks what the
public sees, then deletes them again. The page uses `http://127.0.0.1:8787` automatically when
it is served from `localhost` or `127.0.0.1` (`python -m http.server 8000` in the repo root).

## API

Everything is JSON. Ids are UUIDs the client makes (`crypto.randomUUID()`), so the phone can
create rows offline and sync them later.

| Request | Who | What |
|---|---|---|
| `GET /public` | anyone | `{ gear, record, wish, discography }`: public rows only, without serials, notes, maintenance or problems, and the discographies of artists with a public record |
| `GET /cover/<release-group mbid>/<250\|500>` | anyone | the Cover Art Archive's front cover as an image, kept in KV (`COVERS`) after the first request: the archive takes 1–3 s a cover through two redirects, KV tens of ms. Only albums of a record, a wish or a stored discography (else 404 `unknown`); a cover the archive lacks answers 404 `none` and is asked again after a week; archive errors are 502 and not kept. The page's covers all load through it |
| `POST /login` `{ password }` | anyone | `{ token }`, valid 180 days. 5 wrong passwords per IP in 15 min → 429 `{ retry }` (s) |
| `POST /logout` | token | ends that token |
| `GET /all` | token | `{ now, gear, maintenance, issue, record, wish, discography }`, every row that isn't deleted |
| `GET /all?since=<ms>` | token | every row changed after `since`, deleted ones included (`deleted_at` set): for sync |
| `PUT /<table>/<id>` | token | creates or replaces the row, answers with the saved row |
| `DELETE /<table>/<id>` | token | marks it deleted; deleting gear also deletes its maintenance and problems |
| `POST /identify` | token | body `{ image }`: a photo of a piece of gear as a base64 JPEG (at most 1,000,000 characters; the page and app send ~1024 px). Answers Gemini's guess `{ category, make, model, year, finish, confidence, note }` (`year` null when it can't tell). Stores nothing. Needs the `GEMINI_API_KEY` secret: 500 `not set up` without it, 429 `quota` when the free tier is used up |
| `POST /artist-hint` | token | body `{ artist, titles }` (a record credit and up to 5 album titles): when MusicBrainz finds no artist by the credit, Fill in discographies asks Gemini for the names to search with. Answers `{ artist, album }` (empty when it doesn't know); the page checks them against MusicBrainz. Stores nothing. Same `GEMINI_API_KEY` errors as `/identify` |
| `PUT /discography/<artist mbid>` | token | body `{ name, groups: [{ id, title, date, type, sec }] }`: an artist's albums and EPs from MusicBrainz, looked up by the page (MusicBrainz, like Discogs, throttles shared IPs). `type` is `Album` or `EP`, `sec` the secondary types (`Live`, `Compilation`, …) |
| `POST /link` | token | body `{ links: [{ id, artist_mbid, release_group_mbid, year }] }` (at most 500): points records at their artist and album in one statement. Only those columns change; a null `year` keeps the record's own. A record saved with `PUT` without an artist link gets one when another record by the same artist has it (and its album when the title matches, see `match.js`); so do imported records |
| `GET /discogs` | token | `{ token, userAgent, perPage }`: the Discogs token for the signed-in page or app. Discogs throttles by IP and Cloudflare's outgoing IPs are shared (429 on the first call), so the device calls Discogs itself |
| `POST /import/discogs` | token | body `{ releases }`: one page (at most 40) of `/users/<name>/collection/folders/0/releases` as the device fetched it, saved into `record`: `{ added, linked, already, otherFormat }`. Only vinyl and CD; a release already here (even deleted) is skipped; a record typed in by hand with the same artist, title and format gets its Discogs id. The pressing year goes in `pressing_year`; `year` (original release) is left for the discography view |

Send the token as `Authorization: Bearer <token>`. Tables: `gear`, `maintenance`, `issue`,
`record`, `wish` (the wishlist: records Ben doesn't have yet, their own table so they never count as
owned; a wish is linked to its artist and album like a record). Apply a new migration before deploying
the Worker that reads it, or `/all` and `/public` answer 500. The fields and what they accept are in `TABLES` at the top of `worker.js`; `PUT`
replaces the whole row, so send every field (a missing `is_public` means private).

Errors: `400 { error: "input", detail: "<field>" }`, `401 { error: "auth" }` (or `"password"` at
login), `403 { error: "origin" }`, `404`, `429 { error: "wait" }`, `500 { error: "server" }`.

Browsers are only answered from benvoet.be, bvoet.github.io and the local dev server on port
8000. Requests without an `Origin` header (the iPhone app, curl) are allowed; the token is what
protects the data, not the origin.
