# benvoet.be: working notes for AI agents

Personal website of Ben Voet, live at https://benvoet.be. The landing page is a photoreal side street in Tokyo around 1984. Each of its eight shops is a tool, and each tool page is the inside of that shop.

This file is loaded automatically and must stay **under 24,000 bytes** (longer rule files are cut off). The details are in the files below; open them when you need them.

## Read this first

When documents disagree, this order counts:

1. This file.
2. `.claude/CLAUDE.md`: the full history and the details of every part (52 KB). **Search it for the tool you are about to change before you edit.** Its sections dated Dec 27 and Dec 28 2026 win over older text in the same file.
3. The comment at the top of each JS file: says what the file does and which render script belongs to it.
4. `DESIGN.md`: colours, type, principles.
5. `.claude/ARCHITECTURE.md`: Synth Lab's audio engine. Read it before changing audio code.
6. `tools/street/README.md`: how the pictures and films are rendered.
7. `workers/<name>/README.md`: set-up, API and deploy of each Worker.

Known to be out of date, don't follow:

- `PRODUCT.md`: "one black, Apple-style system" and the cover flow. The street replaced them on Dec 25 2026. Its users, purpose and principles still hold.
- `.claude/ARCHITECTURE.md`: the file list at the top (`themes.css` and `home.js` are gone). The audio part holds.
- `DESIGN.md`: the record globe and wall in the motion list are gone.
- `README.md`: links to ARCHITECTURE and CLAUDE in the root; they are in `.claude/`.

**Skills.** Design and animation guides, in `.claude/skills/` and `.agents/skills/` (on Ben's PC only, not in git; `.agents/skills.json` points to the first folder). Ben wants these used on every task: `ponytail` (smallest complete change), `frontend-design`, `apple-design`, `scrolltide-ai-studio` (its scroll ideas, not its stack) and `antialgorithm`. When it fits: `impeccable` for UI work, `animate` and `choreograph` for motion, `animation-performance` for jank, `mobile-native` and `gestures` for touch, `break-ui` for edge cases, `playwright-cli` for checking. The rules in this file win over a skill: ignore advice to add a library, a framework or a fade.

## Working with Ben

- Answer in the language of his latest message (Dutch or English). The site, the code and the docs are in English.
- He has played guitar for 12+ years and knows synth terms: cutoff, ADSR, legato and key tracking need no explanation.
- **Propose before you build** anything visual or any new feature: a few options that really differ, in short. Build after he picks. Small fixes he asks for: just do them.
- **Finished and checked work is committed and pushed to `main` in the same turn**, without asking. Pushing to `main` puts it live within a minute or two. Commit only the files you changed. No attribution or co-author lines.
- "Redesign" means from scratch, not a restyle.
- Say plainly what you couldn't check (Safari, Firefox, a real phone, how something sounds) and ask him to try it.

**Ask first, every time:** deploying a Worker, a database migration, adding or changing a secret, writing to the live collection database, downloading files, a new outside service or script, deleting something you didn't make.

## Hard rules

- **Plain HTML, CSS, ES-module JS and the Web Audio API.** No framework, bundler, TypeScript, npm packages or build step.
- **Relative paths only** (`css/...`, `./js/...`). The site must also work under `bvoet.github.io/WebsiteBenVoet/`.
- **Never delete or edit `CNAME`.** It binds the domain.
- **Filename case must match exactly.** Windows forgives a mismatch, GitHub Pages doesn't.
- **Google Fonts is the only outside source for code and fonts.** Images may also come from the Cover Art Archive, Spotify and Discogs, only where they already do.
- **The repo is public.** Never commit a password, token, API key, refresh token, `.dev.vars`, or anything private from the collection (serial numbers, notes, private wishes).
- **No `alert`, `confirm` or `prompt`.** Use inline UI.
- **Every `localStorage` access goes in `try/catch`.** Check anything that comes from a URL or storage before using it.
- **Text from outside goes in through `textContent`**, never as HTML.
- Keep old addresses working: `songx/` and `dylanchords/` forward old links to `songbook/`, and the landing page forwards old Synth Lab share links to `lab/`.

## What Ben wants it to look like

- **It must pass for a photograph.** Scanned materials, real light, small imperfections. Never low poly, drawn glows or CSS gradients as light.
- **Never a fade between two places or views.** Something always moves: the camera turns or walks, or the page slides. Don't put an `opacity` entrance on `main > *`; it also hits the film's canvas.
- **The tool is an object in its shop**, not a panel floating over a picture. Controls are HTML laid on the photographed object.
- **From the street to a tool is one camera movement**, without a stop at the door and without a page change while the camera moves.
- **Few clicks.** Show a list whole and at once, reached by scrolling. No pages, no cycling through items.
- **What is drawn can be played.** An instrument that does nothing when you touch it is unfinished.
- When he asks for fun things, he means bold visuals, not extra features. **No new microphone features.**
- One accent colour per shop. Buttons are pills. Sentence case, no all-caps labels outside instrument displays.
- **It must not look AI-made:** no blob wallpaper, glass everywhere, fake window frames, heavy glows, neon on black, cream with a serif, made-up model labels or decorative LEDs.

Turned down, don't bring back or propose again: his name in giant or stretchy letters; a years section with Neil Young and Bob Dylan; a photo of him; a B or BV logo; a pixel-art street; a gradient sky; coloured concert tickets; the record globe, colour wall and cover flow; a wishlist in a cabinet, fanned out or in pages; covers falling into tiles; a heap of kana; shattering matchups.

Logos: the Fender name on the Thinline is there at his request. No Epiphone or Bigsby logo.

## The pages

Every page loads `css/site.css` and `js/site.js` first. `body.t-<name>` sets the shop's colours. The table gives what comes on top of that.

| Page | `body` | CSS | Main JS | Data |
|---|---|---|---|---|
| Street `/` | `t-home` | `css/home.css` | `js/street.js`, `js/now-playing.js` | Worker now-playing |
| Synth Lab `/lab/` | `t-lab` | `css/synthlab.css` | `js/main.js` | none |
| Songbook `/songbook/` | `t-songbook` | `css/tools.css`, `css/songbook.css` | `js/songbook.js` | `songx/data/`, `dylanchords/data/` |
| Tuner `/tuner/` | `t-tuner` | `css/tools.css`, `css/tuner.css` | `js/tuner.js` | none |
| Fretboard `/fretboard/` | `t-fret` | `css/tools.css`, `css/fretboard.css` | `js/fretboard.js` | none |
| Kana `/kana/` | `t-kana` | `css/tools.css`, `css/kana.css` | `js/kana.js` | none |
| Tone Match `/tone/` | `t-tone` | `css/tools.css`, `css/tone.css` | `js/tone.js` | Worker tone |
| Collection `/collection/` | `t-collection` | `css/collection.css`, `css/record-shelf.css` | `js/collection.js` | Worker collection |
| Concerts `/concerts/` | `t-concerts` | `css/concerts.css` | `js/concerts.js` | Worker concerts |

What each one does:

- **Street:** ten light images are added up in WebGL with a dial per shop, plus a film of the passers-by, a train, crows, a cat, weather and the visitor's own time of day. Clicking a shop walks you in. The wires are strings you can strum; the record Ben is listening to can be thrown.
- **Synth Lab:** six instruments (SL-1 subtractive, FM-2, AD-3 organ, WT-4 wavetable, DR-5 drums, VC-6 vocoder), a sequencer, arpeggiator, presets, share links, MIDI, guitar input, and Program-bay AI song Match (`POST /synth` on `workers/tone/`, with a lock toggle to stay on the current synth).
- **Songbook:** chords, tabs and lyrics for about 1,490 Neil Young and Bob Dylan songs, on one page with an artist switch. Diagrams and tabs can be played; transpose.
- **Tuner:** needle tuner, reference tones, tune by ear. The mic never goes to the speakers and is released when the tab is hidden.
- **Fretboard:** scales and chords on Ben's own Thinline, in any tuning; notes ring and bend.
- **Kana:** chart, drill, quiz, words, writing with a brush, stroke order.
- **Tone Match:** Gemini gives settings for a Mustang Micro Plus and a Valeton GP-200; the page can play them roughly and send them to the unit over USB or Bluetooth.
- **Collection:** Ben's records on a shelf, spine out; the wishlist in a second spine bay further down the left wall of the shop (click **Wishlist** to glide there, **My shelf** to glide back); discographies, numbers, and his gear, with two guitars you can turn round. Signed in he edits everything there.
- **Concerts:** every concert he went to, as a printed bill on the wall.

### Shared parts

| File | Role |
|---|---|
| `css/site.css` | Tokens per shop, the bar, page head, notes, page transitions, the stage |
| `js/site.js` | Classic script in `<head>`: which transition, prerendering, loads `js/shop-life.js` |
| `js/turn.js` | `createStage()`: the camera's turn from the room to the tool, and HTML in the camera's perspective |
| `js/through.js`, `js/way.js` | One movement from street to tool and back; the next page waits in a hidden frame |
| `js/shop-life.js` | Living rooms behind the tools; the walk to the shop next door |
| `js/music.js`, `js/strum.js`, `js/tab.js`, `js/guitar-pluck.js`, `js/pitch.js` | Tunings, playable diagrams and tabs, plucked string, pitch detection |

A page can be built in advance (prerender, or in a hidden frame). So it must never start sound, the mic or a permission prompt by itself, and must not do anything there that would show twice.

## Pictures and films

Everything under `images/street/`, `images/stage/`, `images/shelf/`, `images/wall/`, `images/things/`, `images/record/` and `images/gear/` is rendered with Blender by the scripts in `tools/street/`. Blender, the scans and the people live outside the repo in `C:\Users\benvo\SITE\street-3d` (2.6 GB).

- **Numbers in the JS and CSS are measured on the renders**: camera positions, millimetres, where lamps, clocks, signs and strings are. Change such a number and its render script together, and render again. Never tweak one side by eye.
- `js/through.js` and `tools/street/through.py` hold the same camera speeds. `DONE` and `DAWN` are in both `js/through.js` and `js/site.js`.
- A shop's walk in, its turn and its walk out always change together, each also in the `-s` size for small windows.
- Rendering takes long: a still 1–2 minutes, a film about 6 minutes, the people on the street about two hours. Give Ben an estimate first.
- Don't replace a rendered picture with a generated or stock image.
- After replacing a picture, raise its own `?v=` wherever it is named.

## The `?v=` rule (easy to get wrong)

Browsers keep files for 10 minutes, so every CSS and JS link **and every import** carries `?v=<date><letter>`, e.g. `?v=20261230q`. When you change a file:

1. Raise its `?v=` everywhere it is named: in HTML, in other JS files and in CSS.
2. That changes those JS files too, so raise theirs as well, on up to the HTML page.
3. One file must have the same `?v=` everywhere. Two versions load the module twice, with separate state.

On Ben's PC two helpers do this (in `.playwright-cli/`, not in git), run from the repo root:

```sh
python .playwright-cli/bump.py 20261231a     # a new version for all changed js/css, up the chain
python .playwright-cli/vers.py               # must not print a line starting with CHECK
```

They compare with `origin/main` and only see files git already tracks: `git add` a new file first. Without them, search for the file name followed by `?v=` in all `.html`, `.js` and `.css` files. By hand in any case: `workers/collection/match.js` and `workers/collection/discogs.js`, which the pages import too.

## Running it

```sh
python -m http.server 8000                # then http://localhost:8000
python .playwright-cli/serve0.py          # same port, and films can be sought (byte ranges); on Ben's PC
```

Use **port 8000**: the Workers only answer benvoet.be, bvoet.github.io and that local port. ES modules don't load over `file://`.

Collection on localhost expects its own Worker on `127.0.0.1:8787`, with a local test database, never the live one. See `workers/collection/README.md`.

## Checking

There is no test suite. Always do these:

1. Open the page you changed in a browser and look at the console: no errors.
2. Look at it at about 1400, 900 and 390 px wide (set the size before loading).
3. Try it with reduced motion: no films, everything at its end state at once.
4. If you touched something shared (`css/site.css`, `js/site.js`, `js/turn.js`, `js/through.js`), check the street, a tool page, and the way in and out.
5. Clicks and keys must be real ones from the browser tool; synthetic `KeyboardEvent`s skip things.

Scripts that need no browser, for what you changed:

| Command | Checks |
|---|---|
| `node tools/check_tabs.mjs` | Every tab in every song |
| `node tools/check_kana_strokes.mjs` | Stroke order data and judging |
| `node tools/check_tone_send.mjs` | The bytes sent to the guitar units |
| `node tools/check_wall.mjs` | Cover colour sorting |
| `node workers/tone/check.mjs` | Model lists equal in page and Worker |
| `node workers/now-playing/check.mjs` | Spotify Worker, mocked |
| `node workers/concerts/check.mjs` | setlist.fm Worker, mocked |
| `node workers/collection/check-match.mjs` | Album title matching |
| `node workers/collection/check-discogs.mjs` | Discogs mapping |
| `node workers/collection/check.mjs` | The collection API; needs `wrangler dev` running, see its README |

Hooks for the browser console: `window.streetLab` (`hour(h)`, `rain()`, `snow()`, `cut()`, `train()`, `climb()`), `window.synthLab`, `window.tunerLab` (`testTone(freq)`), `window.fretboardLab`, `window.kanaLab`, `window.toneLab` (`render(json)`, `dryRun()`), `window.collectionLab` (`open(i)`, `close()`, `go(place)`).

Sound can't be heard here, so measure it. For Synth Lab: `synthLab.switchTo(id)` for `sl1 fm2 ad3 wt4 dr5 vc6`, `synth.noteOn(60)`, read the analyser's level (not zero), `synth.noteOff(60)`, wait for the release, then `synth.activeVoices === 0` and silence.

## Synth Lab and audio

- An instrument is one file in `js/synths/` with `PARAMS`, `LAYOUT` and `PRESETS`, registered in `js/synths/index.js`. The panel is generated from those; don't write knob HTML by hand.
- Files in `js/synths/` never touch the page. Controls in `js/ui/` know nothing about audio. `js/main.js` connects them.
- `noteOn(note, vel, t)` and `noteOff(note, t)` accept an audio time: the sequencer schedules ahead.
- **Stuck notes are the number one bug.** All notes go through `noteOn`/`noteOff` in `js/main.js`. Keep the release-all on `blur` and `visibilitychange`, the window-level pointerup, MIDI note-on with velocity 0 as note-off, and ignoring key repeat.
- Voices must let go of the shared `pitchMod` and `filterMod` in `dispose()`.
- Don't call `osc.stop(t)` on release; voices are cleaned up by a timer.
- Use `Envelope` in `js/engine/envelope.js`. No `cancelAndHoldAtTime` (Firefox lacks it), never an exponential ramp to 0.
- A biquad's `Q` is in dB for lowpass and highpass, linear for bandpass.
- Starting audio must stay synchronous inside the first click or key press.
- Keep the limiter at the end of the master chain.
- Everything from a share link or storage goes through `sanitizePatch()` / `sanitizePattern()`.

## The Workers

Four Cloudflare Workers hold the secrets, because the site itself is static. **Pushing to `main` does not update them**; each is deployed by hand, after Ben says yes. Each README has the exact command.

| Worker | Folder | Deploy | Secrets (in Cloudflare only) |
|---|---|---|---|
| Spotify now playing | `workers/now-playing/` | `npx wrangler@4 deploy` in its folder | `SPOTIFY_CLIENT_ID`, `SPOTIFY_CLIENT_SECRET`, `SPOTIFY_REFRESH_TOKEN` |
| Tone Match | `workers/tone/` | with a name and date, see its README | `GEMINI_API_KEY` |
| Collection (D1 database, KV for covers) | `workers/collection/` | `npx wrangler@4 deploy` in its folder | `ADMIN_PASSWORD`, `DISCOGS_TOKEN`, `GEMINI_API_KEY` |
| Concerts | `workers/concerts/` | with a name and date, see its README | `SETLISTFM_KEY`, `SETLISTFM_USER` |

- **Order:** migration first, then the Worker, then the page that needs it. The other way round the live page breaks.
- A new table or column is a new numbered file in `workers/collection/migrations/`.
- An iPhone app in a separate private repo uses the collection Worker too. If its fields change, that app must change as well: tell Ben.
- The wishlist is its own table, `wish`, never a flag on `record`: wishes must not count as owned.
- Discogs and MusicBrainz refuse Cloudflare's shared addresses, so the browser calls them, not the Worker. MusicBrainz: one request at a time, 1.1 s apart.
- **setlist.fm's terms:** keep its data an hour at most, never in the repo or a database; link every setlist, without `nofollow`.
- **Discogs' terms:** don't show prices older than six hours. So there are no price tags on the wishlist.
- `js/tone-devices.js` and the lists in `workers/tone/worker.js` must be equal.
- The guitar units' protocols come from GPL projects: use the documented byte layouts, never copy their code.
- The stroke data in `js/kana-strokes.js` is CC BY-SA: keep the credit and licence.

## Code style

- 2 spaces, single quotes, semicolons, trailing commas in lists over several lines.
- Take the smallest change that fully solves it. Look for an existing helper first. No abstractions for later.
- Comments say why, in plain English.
- Animate `transform` and `opacity` only; springs where something is dragged. Every animation can be interrupted, stops when nothing moves, and has a reduced-motion version.
- Colour tokens are set on `body`, not `:root`; an override belongs on `body` too.
- Respect `prefers-reduced-motion`, `prefers-reduced-transparency` and `prefers-contrast`. Keep keyboard focus visible.
- When you change how something works, update `.claude/CLAUDE.md`, and this file if it is a rule or a fact mentioned here.

## Not built yet

A modular patch-cable editor and song mode (chained patterns) for Synth Lab, and personal pages (about, projects). Ben writes the text for those; don't invent any.
