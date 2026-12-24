# Concerts Worker

A Cloudflare Worker behind the Concerts page (`concerts/`). It asks setlist.fm for every
concert Ben marked "I was there" and returns them as one JSON list. The API key and the
username live here; neither can be chosen by whoever calls it.

## One-time setup

1. **API key.** Logged in on setlist.fm: https://www.setlist.fm/settings/api. Non-commercial.
2. **Deploy**, from the repo root (`npx wrangler@4 login` first if it asks):

   ```sh
   npx wrangler@4 deploy workers/concerts/worker.js --name benvoet-concerts --compatibility-date 2026-12-01
   ```

3. **Secrets.** Each command asks for the value. The user is the name in your setlist.fm
   profile's address, `setlist.fm/user/<name>`.

   ```sh
   npx wrangler@4 secret put SETLISTFM_KEY --name benvoet-concerts
   npx wrangler@4 secret put SETLISTFM_USER --name benvoet-concerts
   ```

4. **Check.** Open `https://benvoet-concerts.voetben.workers.dev`: it should list the concerts.
   The page has that address in `WORKER_URL` at the top of `js/concerts.js`.

Redeploy with step 2 after changing `worker.js`; the secrets stay. Never commit the key.

## Response

`{ "concerts": [{ id, date: "2019-07-05", artist, venue, city, country, tour, info, url, sets: [{ name, encore, songs: [{ name, cover, with, info, tape }] }] }] }`

Errors are status 502 (500 for `setup`) with `{ error, status }` (setlist.fm's status):

- `setup`: a secret is missing
- `key`: setlist.fm refused (wrong key, or it blocks Cloudflare)
- `user`: no such username
- `busy`: too many requests, try later
- `upstream`: anything else

setlist.fm's terms only allow keeping its data for a short time, so a list is kept for an hour
at most, and every concert keeps its `url`, which the page must link to. `X-Concerts` in the
response says where it came from: `fresh`, `cache` or `memory`. A new concert can take that
hour to show up.

`node workers/concerts/check.mjs` tests it with setlist.fm mocked.
