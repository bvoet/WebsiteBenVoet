---
name: Ben Voet
description: A shelf of Japanese pressings. Every tool is an album held by a flat paper obi in its own print colour, set on cool paper and solid ink.
colors:
  paper: "#f7f7f4"
  paper-2: "#ecece8"
  ground: "#e2e2de"
  ink: "#121212"
  muted: "#4c4c47"
  faint: "#62625c"
  rule: "rgb(18 18 18 / 0.16)"
  ink-block: "#161616"
  on-ink: "#f1f1ec"
  on-ink-muted: "#a9a9a2"
  good: "#0b8a4f"
  bad: "#c8261b"
  obi-lab: "#ff5a1f"
  obi-songx: "#f5b800"
  obi-dylanchords: "#1f4fd8"
  obi-tuner: "#00a676"
  obi-fret: "#6b3fd4"
  obi-kana: "#ff6fa5"
  obi-lol: "#d8261c"
  obi-tone: "#9a5a2c"
  obi-collection: "#00a0c8"
  on-obi-dark: "#121212"
  on-obi-light: "#ffffff"
  ink-lab: "#7a2709"
  ink-songx: "#755600"
  ink-dylanchords: "#092166"
  ink-tuner: "#004d35"
  ink-fret: "#2f1964"
  ink-kana: "#7a314d"
  ink-lol: "#660c07"
  ink-tone: "#47270f"
  lit-dylanchords: "#7d9bff"
  lit-tuner: "#19c98f"
  lit-fret: "#a98bff"
  lit-lol: "#ff6b5e"
  lit-tone: "#e39a5f"
typography:
  display:
    fontFamily: "M PLUS 1, Hiragino Sans, -apple-system, BlinkMacSystemFont, Segoe UI, system-ui, sans-serif"
    fontSize: "clamp(44px, 4.6vw, 68px)"
    fontWeight: 800
    lineHeight: 0.95
    letterSpacing: "-0.045em"
  headline:
    fontFamily: "M PLUS 1, Hiragino Sans, -apple-system, BlinkMacSystemFont, Segoe UI, system-ui, sans-serif"
    fontSize: "clamp(36px, 5vw, 64px)"
    fontWeight: 800
    lineHeight: 1.02
    letterSpacing: "-0.03em"
  title:
    fontFamily: "M PLUS 1, Hiragino Sans, -apple-system, BlinkMacSystemFont, Segoe UI, system-ui, sans-serif"
    fontSize: "clamp(30px, 2.8vw, 42px)"
    fontWeight: 800
    lineHeight: 1.02
    letterSpacing: "-0.035em"
  obi-kana:
    fontFamily: "M PLUS 1, Hiragino Sans, sans-serif"
    fontSize: "min(8.4cqw, calc(38cqw / var(--n, 6)))"
    fontWeight: 900
    lineHeight: 1
    letterSpacing: "0.02em"
  body:
    fontFamily: "M PLUS 1, Hiragino Sans, -apple-system, BlinkMacSystemFont, Segoe UI, system-ui, sans-serif"
    fontSize: "16px"
    fontWeight: 400
    lineHeight: 1.5
  lead:
    fontFamily: "M PLUS 1, Hiragino Sans, -apple-system, BlinkMacSystemFont, Segoe UI, system-ui, sans-serif"
    fontSize: "clamp(16px, 1.5vw, 19px)"
    fontWeight: 400
    lineHeight: 1.5
  label:
    fontFamily: "M PLUS 1, Hiragino Sans, -apple-system, BlinkMacSystemFont, Segoe UI, system-ui, sans-serif"
    fontSize: "14px"
    fontWeight: 700
    letterSpacing: "-0.01em"
  figure:
    fontFamily: "M PLUS 1, Hiragino Sans, sans-serif"
    fontSize: "13px"
    fontWeight: 700
    fontFeature: "tnum"
  chord-sheet:
    fontFamily: "Anonymous Pro, Courier New, monospace"
    fontWeight: 400
rounded:
  none: "0"
  round: "50%"
spacing:
  hairline: "1px"
  rule: "2px"
  row: "42px"
  bar: "56px"
  bar-phone: "56px"
  gutter: "24px"
  gutter-phone: "16px"
  column: "1280px"
components:
  site-bar:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    height: "{spacing.bar}"
  site-bar-current:
    backgroundColor: "{colors.obi-lab}"
    textColor: "{colors.on-obi-dark}"
  obi:
    backgroundColor: "{colors.obi-lab}"
    textColor: "{colors.on-obi-dark}"
    rounded: "{rounded.none}"
    width: "16.4%"
  flap:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    rounded: "{rounded.none}"
    padding: "clamp(20px, 2vw, 28px)"
  track-row:
    textColor: "{colors.ink}"
    height: "{spacing.row}"
    padding: "0 10px"
  track-row-on:
    backgroundColor: "{colors.obi-lab}"
    textColor: "{colors.on-obi-dark}"
  button-play:
    backgroundColor: "{colors.obi-lab}"
    textColor: "{colors.on-obi-dark}"
    rounded: "{rounded.none}"
    padding: "0 18px 0 16px"
    height: "44px"
  power-key:
    backgroundColor: "{colors.obi-lab}"
    textColor: "{colors.on-obi-dark}"
    rounded: "{rounded.none}"
    padding: "8px 24px 8px 20px"
    height: "48px"
  chip:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    rounded: "{rounded.none}"
    padding: "4px 14px"
    height: "36px"
  chip-on:
    backgroundColor: "{colors.obi-lab}"
    textColor: "{colors.on-obi-dark}"
  select:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    rounded: "{rounded.none}"
    padding: "4px 34px 4px 12px"
    height: "40px"
  panel:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    rounded: "{rounded.none}"
    padding: "22px 28px 28px"
  display:
    backgroundColor: "{colors.ink-block}"
    textColor: "{colors.obi-lab}"
    rounded: "{rounded.none}"
    padding: "12px 16px"
  shelf-step:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    rounded: "{rounded.none}"
    size: "36px"
---

# Design System: Ben Voet

## Overview

**Creative North Star: "Obi Pressing"**

Every tool is a 1970s Japanese LP pressing laid on its printed insert. The sleeve keeps its own art; a paper obi in the tool's print colour stands beside it, carrying the katakana name, the Latin name and a BV-100n catalogue number. Everything around the records is printed matter: cool coated paper on a neutral grey ground, solid ink type, 2px ink rules. Anything that is an instrument (synth panels, LCDs, the fretboard neck, the tuner meter, the vinyl itself) is printed as one solid ink block, with the album colour lit on it.

The system has two materials and seven inks. Paper carries lists, forms and reading; the ink block carries hardware. Each album colour is a flat field of print ink, never a glow, a wash or a tint behind glass. Density is that of a record insert: tight rows, heavy titles, figures set tabular. The turntable on the landing page is drawn as flat print too: paper plinth, ink outline, black vinyl, ink arm.

Motion behaves like a mechanism, not decoration. The tonearm swings to the band of the track you point at; on a pressing swap the obi slides off, the record leaves the platter, the next sleeve arrives and its obi seats as the needle drops. Print stays flat while it moves, and nothing glows.

**Key Characteristics:**
- Two materials: paper (#f7f7f4 on #e2e2de) and the ink block (#161616).
- Seven album colours, each a flat field with its own legible ink on top.
- Square corners everywhere except round hardware.
- One family, M PLUS 1, for kana and Latin alike, 400 to 900.
- The obi stands beside the sleeve, never over its lettering.
- Mechanical motion with strong ease-out; reduced motion keeps every state change and drops the travel.

## Colors

Cool paper and solid ink, with one loud print colour per album and nothing in between.

### Primary
The album colours. `body.t-<tool>` sets three values per album: `--accent` (the obi field), `--on-accent` (the ink printed on it) and `--lit` (the colour as lit segments on a black display). `--c-ink` is derived on `body` as `color-mix(in oklab, var(--accent) 58%, #000)`: the same colour deep enough to read as text on paper; the `ink-*` tokens are its resolved values.

- **Synth Lab Orange** (obi-lab): obi, current-track band and Play key on Synth Lab and the landing default. Ink on it is black; lit on the LCD as itself.
- **SongX Yellow** (obi-songx): SongX's obi and fields; black ink on it; text use is the deep ink-songx.
- **Dylanchords Blue** (obi-dylanchords): white ink on the field; on black displays it lights as lit-dylanchords.
- **Tuner Green** (obi-tuner): black ink on the field; lit as lit-tuner.
- **Fretboard Violet** (obi-fret): white ink on the field; lit as lit-fret.
- **Kana Pink** (obi-kana): black ink on the field; lit as itself.
- **Top Lane Red** (obi-lol): white ink on the field; lit as lit-lol.
- **Tone Match Tolex** (obi-tone): an amp-covering brown; white ink on the field; lit as lit-tone.
- **Collection Cyan** (obi-collection): black ink on the field; lit as itself. The open gear item is a band of it; the Vinyl format tag is the only ink block on that page.

### Neutral
- **Obi Paper** (paper): every printed surface: the site bar, the tracklist flap, tool panels, chips, selects.
- **Paper Shade** (paper-2): hover on paper controls, the spindle, empty cover wells.
- **Insert Grey** (ground): the page itself, the insert the record sits on.
- **Print Ink** (ink): type, 2px rules, outlines, focus rings.
- **Muted / Faint** (muted, faint): leads and secondary lines; side numbers (A1), meta and timestamps.
- **Hairline** (rule): 1px row dividers between tracks and list items.
- **Ink Block** (ink-block): instrument hardware and black displays; type on it is on-ink and on-ink-muted.
- **Good / Bad** (good, bad): in-tune, correct answer, error. Functional only.

### Named Rules
**The Flat Field Rule.** An album colour is a solid field with `--on-accent` printed on it. It is never a glow, gradient, tinted wash or translucent overlay.

**The Three Readings Rule.** On paper, the album colour as text is `--c-ink`; as a field it is `--accent` with `--on-accent`; on the ink block it is `--lit`. Never set raw `--accent` as text on paper (yellow and pink fail) and never set `--accent` on black where `--lit` differs.

**The Two Materials Rule.** A surface is either paper or the ink block. Hardware (panels with knobs, displays, the neck, the record) goes black; everything you read or fill in stays paper. Exception: Tone Match prints its settings on paper (a chain of paper blocks on an ink cable, ink-cap knobs below), because the settings are something you read off and set elsewhere, and Ben found black panels on that page wrong (2026-12-14).

## Typography

**Display Font:** M PLUS 1 (with Hiragino Sans, system sans)
**Body Font:** M PLUS 1
**Label/Mono Font:** Anonymous Pro, for chord sheets only (SongX, Dylanchords)

**Character:** One Japanese-made grotesque sets katakana and Latin alike, heavy (800 to 900) for titles and the obi, regular for reading. Figures are tabular wherever they count or catalogue.

### Hierarchy
- **Display** (800, clamp(44px, 4.6vw, 68px), 0.95, -0.045em): "Ben Voet" on the landing page.
- **Headline** (800, clamp(36px, 5vw, 64px), 1.02, -0.03em): the tool page title in the `.band` head.
- **Title** (800, clamp(30px, 2.8vw, 42px), 1.02, -0.035em): the album title on the flap; section titles like Credits run 28 to 40px.
- **Obi kana** (900, `min(8.4cqw, 38cqw / --n)`, vertical-rl): the katakana name on the obi, sized by container width and the kana count `--n` so long names still fit. Obi Latin is 800 at 3.4cqw, uppercase, vertical; the catalogue number 700 at 2.6cqw, tabular.
- **Body / Lead** (400, 16px / clamp(16px, 1.5vw, 19px), 1.5): leads in muted ink, max 36 to 48ch.
- **Label** (600 to 800, 13 to 15px): track rows (500, 15px), chips and selects (700), keys (800).
- **Figure** (700, 13px, tabular): side numbers, catalogue numbers, track counts, timers.

### Named Rules
**The One Family Rule.** The shell and every control use M PLUS 1. Other faces appear only as content: Anonymous Pro for chord sheets, the kana trainer's glyph styles (Klee One, Noto Sans JP, DotGothic16) as the thing being studied, and the sleeve lettering through its own subset font link.

**The Tabular Figure Rule.** Any number that counts, times or catalogues uses `font-variant-numeric: tabular-nums`.

## Layout

One centred column, `min(100% - 48px, 1280px)` (32px of margin under 560px), shared by the site bar and every page so the bar never shifts between pages. The site bar is sticky at 56px and its paper runs to the viewport edges; sticky toolbars dock under it via `--bar-space`. Under 760px it becomes a tab bar fixed to the bottom (56px plus the safe-area inset, `--bar-space` 0, body padded by `--tab-space`).

The landing page is a 46/54 grid: the big pressing and its flap on the left spanning all rows; name and lead, now playing, the turntable (max 600px) and the shelf stacked on the right. Under 960px it becomes one column and the small pressing and turntable dock as a sticky band under the bar, so the needle stays visible while you go down the tracklist. Tool pages open with the `.band` head (pressing, peeking vinyl, title, lead) closed by a 2px ink rule; small tools sit in a 1100px room.

Rhythm comes from rules, not boxes: 2px ink rules open and close sections, 1px hairlines divide rows, track rows are 42px. Sections breathe with clamp() padding (48 to 88px vertically on the landing page).

## Elevation & Depth

Print is flat. Depth appears only where a physical object sits on the printed insert, and it is soft, never offset.

### Shadow Vocabulary
- **Sleeve** (`box-shadow: 0 1px 2px rgb(0 0 0 / 0.18), 0 14px 28px -14px rgb(0 0 0 / 0.4)`): the record sleeve lifting off the insert.
- **Obi wrap** (`box-shadow: 1px 0 0 rgb(0 0 0 / 0.2), 4px 0 8px -4px rgb(0 0 0 / 0.3)`): the strip's thickness where it wraps the spine; the shelf slivers use the 1px edge only.
- **Tonearm** (drawn shadow, offset 6px 9px resting, 15px 22px lifted at 0.65 opacity): the arm's own shadow on the plinth, moving when the cue lifts it.
- **Hardware relief** (inset shadows, knurled knob skirt): small inset depth on controls inside the ink block only.
- **Mini sleeve edge** (`box-shadow: 0 0 0 1px rgb(18 18 18 / 0.25 to 0.3)`): a printed keyline round small covers.

### Named Rules
**The Objects Only Rule.** Only physical objects (sleeve, obi, tonearm, hardware controls, the lifted block on Tone Match's signal chain) cast or hold depth. Panels, flaps, chips and lists are flat paper with ink rules.

**The No Offset Rule.** No hard offset shadows, no glows, no blur behind glass. Emphasis is an ink rule or a flat field.

## Shapes

Corners are square: radius 0 on every panel, flap, key, chip, select, display, bar and sleeve. Round shapes belong to round hardware only: the record and its label and spindle, knobs, LEDs, the tuner's needle hub, fretboard note dots. Lines are the form language: 2px ink borders and rules, 1px hairlines, 1.5px ink rings for unlit LEDs. Gradients exist only as drawing tools with hard stops (the select chevron, hairline grids on the black displays, knob knurling, fader ticks), never as shading.

**The Square Print Rule.** If it is printed, its corners are square; if it turns, it is round.

## Components

### Buttons
- **Shape:** square (0).
- **Play / Open key:** the album field with `--on-accent` 800 text, 44px high, a 2px inset ink keyline, an arrow that nudges 3px right on hover; presses to scale 0.97.
- **Power key (tools):** the album field, 2px ink border, 17px 800, 48px high, with a round LED that fills with `currentColor` when `aria-pressed`.
- **Shelf step:** 36px paper square, 2px ink border; hover inverts to ink with paper icon; disabled at 0.3 opacity.
- **Focus:** 2px solid ink outline, 2 to 3px offset; on an accent band the outline takes `--on-accent`.

### Chips
- **Style:** paper, 2px ink border, 14px 700, 36px high.
- **State:** hover paper-2; on (`.is-on` / `aria-pressed`) the album field with `--on-accent`; press scale 0.96.

### Cards / Containers
- **Corner Style:** square (0).
- **Background:** paper on the ground.
- **Shadow Strategy:** none (see Objects Only).
- **Border:** 2px ink.
- **Internal Padding:** 22px 28px 28px (16px 16px 20px on phones); the label row closes with a 2px ink rule.

### Inputs / Fields
- **Style:** the select is paper, 2px ink border, square, 16px 700, a two-triangle ink chevron at the right; label above in 13px 700 muted.
- **Focus:** 2px ink outline.

### Navigation
- **Site bar:** paper with a 2px ink rule under it; "Ben Voet" at 18px 800 left; tools right, each with its 22px mini sleeve and name (names visually hidden at 1000px and under). The current tool's obi colour fills its cell, rising from the rule; hover raises a 10% sliver, press 16%. Under 760px it sits at the bottom with its rule on top: ten equal cells, home as a 28px record (`covers.svg#vinyl`, orange label as on the home-screen icon) and each tool as its 28px sleeve, names kept for screen readers; the obi colour drops from the rule.

### The Pressing (signature)
A container (`aspect-ratio: 1.14`) holding the square sleeve on the right and the obi (16.4% wide) on the left: a flat field in `--accent` with a 1px fold line, the vertical katakana, the vertical uppercase Latin name and the BV-100n catalogue number. Sized in container units, so the same rule serves the landing pressing, the phone deck, the tool page head and (as a sliver) the shelf; under 180px the Latin name and number drop.

### The Flap and Tracklist (signature)
A paper flap with a 2px ink border laid over the sleeve's lower right, meeting the obi's edge. Album title, a muted line, then 42px track rows under a 2px rule: side number (A1) in faint tabular figures, name in 500. The playing track is a band of the album colour that slides between rows (240ms) with the needle; text on it turns `--on-accent`.

### The Ink Block Hardware
Synth panels, LCDs, the tuner meter, the fretboard neck and the readouts are the ink block: `--ink-block` ground, `--on-ink` type, the album colour as `--lit`, hairline grids drawn with hard-stop gradients at 5 to 12% of `--lit`. The Synth Lab rack tab that is active turns ink with a 3px `--accent` top line.

### The Flat Turntable
Paper plinth, ink outline, flat black record (#161616) with grooves printed as hairlines and the playing track's band edges in the accent, an ink arm whose mark and start key take the accent. The arm's turn per band is solved from pivot, spindle and arm length (620ms, ease-in-out, retargets mid-flight).

## Do's and Don'ts

### Do:
- **Do** set every album colour as a flat field with its `--on-accent` ink, `--c-ink` for text on paper and `--lit` on black.
- **Do** derive `--c`, `--c-ink`, `--room` and `--surface` on `body`, not `:root`, so they follow `body.t-<tool>`.
- **Do** draw structure with 2px ink rules and 1px hairlines instead of boxes and shadows.
- **Do** put instrument hardware on the ink block and everything readable on paper (Tone Match's settings are readable, so they stay paper).
- **Do** size the obi's kana in container units with `--n`, so a long name still fits the strip.
- **Do** use tabular figures for side numbers, catalogue numbers, counts and timers.
- **Do** use strong ease-out (`cubic-bezier(0.23, 1, 0.32, 1)`) for state changes and ease-in-out only for the tonearm swing.
- **Do** keep every state change under reduced motion (active row, album, needle position) and drop the travel, spin and stagger.

### Don't:
- **Don't** use tonal or colour gradients, sheens, glows, glass or `backdrop-filter` blur. Hard-stop gradients that draw lines, chevrons or knurling are allowed.
- **Don't** use hard offset shadows or any shadow on a flat printed surface.
- **Don't** round corners on printed things; radius belongs to round hardware only.
- **Don't** use cream, a serif or a second shell typeface.
- **Don't** let the obi cover a sleeve's lettering; it stands beside the art with only a thin lip over the front.
- **Don't** write Ben's name in kana.
- **Don't** put the album colour on black where its `--lit` value differs, or raw `--accent` as text on paper.
