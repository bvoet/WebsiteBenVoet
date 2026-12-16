# CLAUDE.md

Personal website of Ben Voet. The core is **Synth Lab**, a rack of browser synthesizers. Personal pages (about, projects) come later.

Read [ARCHITECTURE.md](ARCHITECTURE.md) before changing audio code. It documents the signal graph, voice lifecycle and envelope design.

## About the owner

Ben is an experienced musician (12+ years guitar) and knows synth terminology. UI labels and docs can use proper synth language (cutoff, resonance, ADSR, legato, key tracking) without explaining it.

## Stack and hard rules

- **Plain HTML / CSS / ES-module JS + Web Audio API.** No framework, bundler, TypeScript or npm dependencies unless Ben explicitly asks.
- **Relative paths only** (`css/...`, `./js/...`). The site is live at https://benvoet.be, but it must also keep working under the fallback sub-path `bvoet.github.io/WebsiteBenVoet/`.
- **Never delete or edit the `CNAME` file.** It binds the custom domain `benvoet.be`.
- **Pushing to `main` deploys to the live site.**
- **Filename case must match imports exactly.** Windows forgives mismatches; GitHub Pages doesn't.
- External resources: Google Fonts only. Don't add CDN scripts without asking. Exceptions: the LoL page (`lol/`) loads champion/item/spell images from Riot's Data Dragon (`ddragon.leagueoflegends.com`, pinned version in `js/lol-data.js`), and SongX (`songx/`) uses the Cover Art Archive (`coverartarchive.org`) for the large album cover; grid thumbnails are self-hosted in `songx/images/covers/<mbid>.jpg` (downloaded by `tools/songx_albums.py`) because the archive is slow. The now-playing radio in the landing page hero (`js/now-playing.js`) polls Ben's Cloudflare Worker (`workers/now-playing/`, URL in `WORKER_URL`) every 10 s while the tab is visible; the Worker holds the Spotify secrets and calls the Spotify Web API. If the Worker fails it falls back to the Last.fm API (`ws.audioscrobbler.com`, user `manassas777`, every 30 s). Cover images come from Spotify (`i.scdn.co`) or Last.fm. The Last.fm API key is public and read-only; never commit the Last.fm shared secret, the Spotify client secret or the refresh token. The Worker is deployed by hand in the Cloudflare dashboard (see its README); pushing to `main` does not update it. Tone Match (`tone/`) posts `{ q, guitar }` to a second Worker (`workers/tone/`, URL in `WORKER_URL` in `js/tone.js`), which holds a free-tier Google Gemini API key, builds the prompt itself and returns the settings as JSON; never commit that key either, and it is deployed by hand the same way.
- **Don't commit or push unless asked.** Deploys come from `main` / root via GitHub Pages.

## Running

```sh
python -m http.server 8000   # then open http://localhost:8000 (landing) or /lab/ (Synth Lab)
```

ES modules don't load over `file://`.

The landing page is `index.html` + `css/home.css` + `js/home.js` + `js/now-playing.js`, on top of `css/site.css`: a shelf of Japanese pressings with a flat-printed turntable (Dec 10 2026 makeover, "Obi Pressing" direction, contract in `.impeccable/surfaces/index-html.md`, product brief in `PRODUCT.md`). Two materials: paper (`--paper` on `--ground`, ink rules) and the ink block (`--ink-block`) for instrument hardware (synth panels, LCDs, the fretboard neck, the record well). Each album colour is a flat field (`--accent` with `--on-accent` text); as text on paper use `--c-ink`, as lit segments on a black display use `--lit`. Every tool is an album; the sleeves are SVG `<symbol>`s in `images/covers.svg` (used via `<svg><use href="images/covers.svg#<id>"/></svg>`; ids `lab songx dylanchords tuner fretboard kana lol` plus `vinyl`, whose label is `currentColor`). The sleeves are one series on a 600-unit grid: paper ground, the left 100 units left blank (the obi lies there), a small descriptor at y 84, one motif in the accent colour plus ink inside x 136–560 / y 120–440, an ink rule at y 468 and the title at y 540, all lettered in M PLUS 1. Draw sleeves with plain shapes only: Safari drops `clipPath`/`mask`/gradient/pattern references through an external `<use>` (gradients defined inline in `index.html`, like the plinth's, are fine). `covers.svg` is versioned too (`covers.svg?v=...` in every page and the `COVERS` constant in `js/home.js`); bump all of them when you change it. The left column shows the album as a `.pressing` (a square: the sleeve plus a paper obi with the tool's katakana and catalogue number BV-100n, lying flush on the sleeve's blank left sixth; obi type is sized in `cqw`, not `cqi`, which breaks inside vertical text) and, laid over its corner, a paper flap holding the tracklist (`.note`, one per tool, all stacked in one grid cell so the flap never changes height); its tracklist rows are the tool's features. `--n` on `.obi__kana` is its number of kana and scales it to fit. Never write Ben's name in kana. `js/home.js` swings the tonearm to the start of a track's band when a row is hovered, focused, tapped or reached with ↑/↓: `armAngle(r)` solves the arm's turn for a groove radius from the pivot, spindle and arm length in the player's 1000 × 740 SVG units, so keep those constants in step with the SVG in `index.html`. The shelf of sleeves (each with an obi sliver; no step buttons), ←/→ and a sideways swipe on the player switch albums (arm parks, the obi slides off and the record leaves, the next sleeve arrives, its obi slides back on as the arm drops on A1). Clicking a row, the platter or Play navigates; the pressing in view (the big one on desktop, the small one in the sticky deck on a phone) morphs into the tool page's sleeve through a cross-document view transition (`view-transition-name: sleeve`, one per page). `#<id>` on the landing URL selects that album. `images/tools/*.jpg` (old tool screenshots) are no longer used by the landing page. The home-screen icon is `images/icons/*.png` (drawn by `python tools/make_icons.py`) with `site.webmanifest`, linked from every page except SongX and Dylanchords, which keep their own icons. CSS/JS links carry a `?v=` version; bump it whenever you change those files, because GitHub Pages lets browsers cache them for 10 minutes and visitors otherwise get new HTML with old CSS/JS. Every tool page loads `css/site.css` first (tokens, the site bar of mini sleeves, which under 760px is a tab bar fixed to the bottom with the home link as a record, the `.pressing`/`.obi` component, the `.band` page head with the tool's pressing and peeking vinyl). Each album has its own colour: `body.t-<tool>` sets `--accent`, and `--c`, `--room`, `--surface` etc. are derived on `body` (not `:root`) so they follow it; tool stylesheets map their old variable names onto these tokens on `body`. The shell font is M PLUS 1 (Google Fonts, Latin and kana) on every page, SongX and Dylanchords included (they keep Anonymous Pro for chord sheets). SongX and Dylanchords share one layout and `css/songbook.css` (on top of `site.css` and `tools.css`; Dec 15 2026 redesign, contract in `.impeccable/surfaces/songx-index-html.md`): the overview is the band plus a grid of sleeves; an open album is "the record insert", its sleeve and tracklist on the left and the song's sheet on the right (`body.is-insert`, `body.has-song`), with drawn chord diagrams and a sticky control strip. Both are paper; Dark turns only the sheet into the ink block (`localStorage` `songx_theme` / `dylanchords_theme`). Their two `index.html` files share one structure: change both. No logos or community credits, only one source line in the footer (Ben's choice). SongX (`songx/`) is Ben's own Neil Young songbook: `songx/data/songs.json` (songs, written by Ben) and `songx/data/albums.json` (MusicBrainz ids + track order, generated by `python tools/songx_albums.py`). Chord diagrams come from each song's `chord_defs`, with a standard-tuning library in `songx/js/chords.js` as fallback. The LoL matchup page is `lol/index.html` + `css/lol.css` + `js/lol.js` + `js/lol-data.js` (tips are paraphrased summaries of two community guides; keep them in our own words and keep the credit and Riot notice in the footer). The tuner (`tuner/`, `js/tuner.js`) and fretboard explorer (`fretboard/`, `js/fretboard.js`) share `css/tools.css` and `js/music.js` (tunings + spelling). The tuner never connects the mic to the speakers and releases it when the tab is hidden; `window.tunerLab.testTone(freq)` feeds a test oscillator through the detector for verification. The fretboard plays through `AudioEngine` + SL-1/FM-2 and schedules note-off together with note-on. SongX links each six-note tuning to `tuner/?tuning=...`. Both songbooks link each sheet to Tone Match (`tone/?q=<artist – title>`, in the chips row). Synth Lab's Guitar button (`js/ui/guitar.js`) turns an audio input into notes, one at a time, through `main.js`'s `noteOn`/`noteOff`: a YIN tracker in an AudioWorklet (`js/ui/guitar-worklet.js`, every ~5 ms on a half-rate copy, ~15–40 ms to a note) with velocity relative to the recent peak. Best through a cable into an interface (the GP-200's USB audio is picked automatically the first time); the input picker under the button is remembered in `localStorage['synthlab.guitarInput']`. The input never reaches the speakers and is released when the tab is hidden; `synthLab.testGuitar(freq)` feeds a test tone (null stops it). The tuner's detector lives in `js/pitch.js`. Tone Match (`tone/`, `css/tone.css`, `js/tone.js`) prints Gemini's answer as a Mustang Micro Plus panel and a GP-200 chain with drawn knobs; everything from the Worker goes in through `textContent`, recent answers live in `localStorage['benvoet.tone']`, the Adjust field under the answer sends `{ q, guitar, feedback, prev }` so Gemini reworks the answer on screen (it replaces that song's entry in Recent), Listen (`js/tone-listen.js`) records 10 s of the record and 10 s of the player as 16 kHz WAV and sends both with `prev` so Gemini writes that feedback into the Adjust field (the clips aren't stored), `tone/?q=<artist – title>` shows that song's answer from Recent or asks for it (the songbooks' Tone Match link), and `window.toneLab.render(json)` draws a sample answer for checks without the Worker. The page can also send an answer to the unit: `js/tone-gp200.js` loads it into the GP-200's edit buffer over USB (Web MIDI SysEx, protocol from Preset Forge; nothing is saved until Save is pressed on the unit), `js/tone-mustang.js` saves it as a new preset in the Micro Plus's first empty slot over Web Bluetooth and reads it back (protocol from Maneline and the Micro Plus editor; it never overwrites a preset). Both only send models from `js/tone-devices.js`, which the Worker's prompt copies; `node tools/check_tone_send.mjs` checks the bytes without a device, and `window.toneLab.dryRun()` shows what a send would do. Those protocol projects are GPL: don't copy their code, only the documented byte layouts. Version chain: changing `tone-devices.js` means bumping its `?v=` in both device modules, then theirs in `tone.js`, then `tone.js` in `tone/index.html`. The kana trainer (`kana/`, `css/kana.css`, `js/kana.js` + `js/kana-data.js` + `js/kana-words.js`, all linked/imported with a `?v=` to bump) drills hiragana/katakana and whole words (romaji derived from the kana by `tokenize()`); pronunciation uses the browser's Japanese `speechSynthesis` voice, single kana spoken in katakana so は/へ aren't read as particles; only hiragana is written out, katakana is derived by code point (+0x60); Japanese glyphs come from Google Fonts (Klee One, Noto Sans JP, DotGothic16) since Barlow/VT323 have no kana. Settings and per-kana Leitner boxes live in `localStorage['benvoet.kana']`; `window.kanaLab` exposes state for checks. Synth Lab lives at `lab/index.html` and loads `../css/synthlab.css` and `../js/main.js`. Share links point at `lab/#<id>=...`; the landing page forwards old root share links there, so keep that redirect.

## Code conventions

- 2-space indent, single quotes, semicolons, trailing commas in multi-line literals.
- UI widgets in `js/ui/` stay audio-agnostic (definition + `onChange`). Instruments in `js/synths/` never touch the DOM. `main.js` wires them together.
- Each instrument lives in `js/synths/<name>.js` with its own `PARAMS`, `LAYOUT` and `PRESETS`, and is registered in `js/synths/index.js`. New parameters: add to `PARAMS`, handle in `applyParam()` (or read in the voice's `trigger()`), and add to `LAYOUT`. The panel is generated from these, so don't hand-write knob HTML.
- Melodic instruments extend `VoiceSynth` / `BaseVoice` (`voice-synth.js`). Register voice nodes with `source()` / `node()` / `link()` so `dispose()` cleans them up.
- Instruments must accept an optional AudioContext time on `noteOn(note, vel, t)` / `noteOff(note, t)`. The sequencer schedules ahead with it.
- Wrap every `localStorage` access in `try/catch`.
- Validate anything from a URL or storage through `sanitizePatch()` / `sanitizePattern()`.
- Never use blocking dialogs (`alert` / `confirm` / `prompt`). Use inline UI and the LCD `flash()` instead.

## Web Audio pitfalls (already handled — keep them handled)

- **Stuck notes are the #1 bug.** Every note source goes through `noteOn` / `noteOff` in `main.js`. Keep the release-all on `blur` / `visibilitychange`, window-level pointerup, the MIDI velocity-0 note-off, and ignoring key repeat.
- **Voices must disconnect from the shared `pitchMod` / `filterMod`** in `dispose()`, or nodes leak.
- **Don't schedule `osc.stop(t)` on release.** Mono mode retriggers releasing voices, so disposal is timer-based.
- **Envelopes:** use `Envelope` (analytic level tracking), not `param.value` reads or `cancelAndHoldAtTime`, which Firefox lacks. Never exponential-ramp to 0. Keep the minimum attack.
- **Biquad `Q`** is in dB for lowpass/highpass and linear for bandpass.
- **Audio unlock** must stay synchronous (`ensureAudio()`), so a first-gesture note is never lost or stuck.
- Keep the limiter at the end of the master chain. Debounce expensive work during knob drags, e.g. reverb impulse regeneration.

## Verifying changes

There's no test suite. Audio can't be verified by ear here, so check it programmatically. Drive the browser with **`playwright-cli`** (load the `playwright-cli` skill), not hand-written CDP scripts:

1. Serve locally, then `playwright-cli open http://localhost:8000/lab/` (and `/` for the landing page). Run `playwright-cli console` and check for errors.
2. Use `playwright-cli eval` on `window.synthLab`:
   - `switchTo(id)` for each instrument (`sl1 fm2 ad3 wt4 dr5`).
   - `synth.noteOn(60)`, then read the analyser RMS (`engine.analyser.getFloatTimeDomainData`). It should be non-zero.
   - `synth.noteOff(60)`, wait past the release, and confirm `synth.activeVoices === 0` and RMS ≈ 0.
3. Test real key handling with `playwright-cli press <key>`, which sends **trusted** input. Synthetic `KeyboardEvent`s skip browser default actions, such as button activation and select type-ahead.
4. `playwright-cli screenshot` at ~1400 px, ~900 px and 390 px wide (`playwright-cli resize <w> <h>`). For mobile, resize *before* `goto`.
5. `playwright-cli close` when done.

Tell Ben plainly what couldn't be verified (e.g. Firefox/Safari, actual sound quality), and ask him to play-test.

## Skills to use

Load the matching skill *before* writing anything. Repo rules (no framework, no npm deps, the system in `DESIGN.md`) override skill advice, e.g. ignore library picks like Vaul or Motion.

- **Every coding task:** ponytail rules (smallest complete change).
- **Any UI, CSS or layout work:** `impeccable` first; `taste-skill` for new pages or redesigns; `emil-design-eng` for component polish.
- **Motion:** `animate` to build, `review-animations` to critique, `choreograph` for groups, `animation-performance` for jank, `remove-animations` when it's too much. `ask-emil` routes if unsure.
- **Mobile / touch:** `mobile-native`, `gestures`.
- **Edge cases in a UI:** `break-ui`.
- **Verification:** `playwright-cli` (see Verifying changes).

## Roadmap

Done: SL-1, FM-2, AD-3, WT-4, DR-5, plus the step sequencer (a track per instrument) and the arpeggiator.

Next: a modular patch-cable editor, song mode (chaining patterns), and personal pages (about/projects; Ben supplies the content).
