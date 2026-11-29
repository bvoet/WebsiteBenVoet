---
name: Ben Voet
description: Ben's record crate. Every tool is an album with its own loud sleeve; the quiet dark room around it takes the front album's colour.
colors:
  accent: "#ff6a2b"
  accent-lab: "#ff6a2b"
  accent-songx: "#f0b43c"
  accent-tuner: "#3ad6c6"
  accent-fret: "#a68bff"
  accent-kana: "#ff86b3"
  accent-lol: "#ff5a4a"
  room: "color-mix(in oklab, var(--accent) 7%, #0b0b0c)"
  surface: "color-mix(in oklab, var(--accent) 6%, #19191b)"
  surface-2: "color-mix(in oklab, var(--accent) 8%, #262629)"
  walnut-face: "#714a2d"
  walnut-face-low: "#4a2d1a"
  walnut-rim: "#a26f48"
  walnut-edge: "#c4915f"
  walnut-inside: "#3a2415"
  brass: "#c9a25a"
  inner-sleeve: "#d8d1c2"
  bar: "color-mix(in oklab, var(--room) 78%, transparent)"
  rule: "color-mix(in oklab, #f4f1ec 13%, transparent)"
  ink: "#f4f1ec"
  muted: "#aaa59d"
  faint: "#8a857e"
  black: "#0a0a0b"
  vinyl: "#0b0b0c"
  shade: "#050505"
  good: "#34d27b"
  bad: "#ff5a4a"
typography:
  intro-title:
    fontFamily: "Hanken Grotesk, -apple-system, BlinkMacSystemFont, Segoe UI, system-ui, sans-serif"
    fontSize: "clamp(40px, 4.2vw, 56px)"
    fontWeight: 800
    lineHeight: 1
    letterSpacing: "-0.05em"
  page-title:
    fontFamily: "Hanken Grotesk, -apple-system, BlinkMacSystemFont, Segoe UI, system-ui, sans-serif"
    fontSize: "clamp(36px, 5.4vw, 68px)"
    fontWeight: 800
    lineHeight: 1.02
    letterSpacing: "-0.045em"
  note-title:
    fontFamily: "Hanken Grotesk, -apple-system, BlinkMacSystemFont, Segoe UI, system-ui, sans-serif"
    fontSize: "clamp(32px, 3.3vw, 46px)"
    fontWeight: 800
    lineHeight: 1.02
    letterSpacing: "-0.045em"
  section-title:
    fontFamily: "Hanken Grotesk, -apple-system, BlinkMacSystemFont, Segoe UI, system-ui, sans-serif"
    fontSize: "clamp(28px, 3vw, 40px)"
    fontWeight: 800
    letterSpacing: "-0.04em"
  lead:
    fontFamily: "Hanken Grotesk, -apple-system, BlinkMacSystemFont, Segoe UI, system-ui, sans-serif"
    fontSize: "clamp(16px, 1.6vw, 20px)"
    fontWeight: 500
    lineHeight: 1.4
    letterSpacing: "-0.012em"
  body:
    fontFamily: "Hanken Grotesk, -apple-system, BlinkMacSystemFont, Segoe UI, system-ui, sans-serif"
    fontSize: "16px"
    fontWeight: 400
    lineHeight: 1.45
    letterSpacing: "-0.005em"
  track:
    fontFamily: "Hanken Grotesk, -apple-system, BlinkMacSystemFont, Segoe UI, system-ui, sans-serif"
    fontSize: "15px"
    fontWeight: 400
  bar-home:
    fontFamily: "Hanken Grotesk, -apple-system, BlinkMacSystemFont, Segoe UI, system-ui, sans-serif"
    fontSize: "17px"
    fontWeight: 750
    letterSpacing: "-0.03em"
  bar-link:
    fontFamily: "Hanken Grotesk, -apple-system, BlinkMacSystemFont, Segoe UI, system-ui, sans-serif"
    fontSize: "13px"
    fontWeight: 550
  side-number:
    fontFamily: "Hanken Grotesk, -apple-system, BlinkMacSystemFont, Segoe UI, system-ui, sans-serif"
    fontSize: "12px"
    fontWeight: 700
    fontFeature: "tnum"
  small:
    fontFamily: "Hanken Grotesk, -apple-system, BlinkMacSystemFont, Segoe UI, system-ui, sans-serif"
    fontSize: "13px"
    fontWeight: 600
    fontFeature: "tnum"
  sleeve-lab:
    fontFamily: "Archivo"
    fontWeight: 800
    fontVariation: "'wdth' 125"
  sleeve-songx:
    fontFamily: "Shrikhand"
  sleeve-tuner:
    fontFamily: "Big Shoulders Display"
    fontWeight: 900
  sleeve-fret:
    fontFamily: "Bowlby One"
  sleeve-kana:
    fontFamily: "Noto Sans JP, Yellowtail"
    fontWeight: 900
  sleeve-lol:
    fontFamily: "Metal Mania"
rounded:
  mini: "2px"
  sleeve: "3px"
  bar-link: "10px"
  control: "12px"
  pill: "999px"
  round: "50%"
spacing:
  column: "min(100% - 48px, 1280px)"
  column-phone: "min(100% - 32px, 1280px)"
  bar: "52px"
  shop-gap: "clamp(24px, 4vw, 64px)"
  side-gap: "clamp(28px, 4.4svh, 44px)"
  band-top: "clamp(24px, 4.5vw, 56px)"
  band-gap: "clamp(16px, 2vw, 28px)"
  track-row: "7px 0"
  credits: "clamp(72px, 12svh, 128px)"
  sleeve-desktop: "min(33vw, 58svh, 480px)"
  sleeve-tablet: "min(70vw, 44svh, 420px)"
  sleeve-phone: "min(68vw, 46svh)"
components:
  button-play:
    backgroundColor: "{colors.accent}"
    textColor: "{colors.black}"
    rounded: "{rounded.pill}"
    padding: "0 20px 0 16px"
    height: "44px"
    typography: "{typography.track}"
  button-play-hover:
    backgroundColor: "color-mix(in oklab, var(--accent) 86%, #fff)"
  power-button:
    backgroundColor: "{colors.accent}"
    textColor: "{colors.black}"
    rounded: "{rounded.pill}"
    padding: "8px 24px 8px 20px"
    height: "48px"
  chip:
    backgroundColor: "{colors.surface-2}"
    textColor: "{colors.ink}"
    rounded: "{rounded.pill}"
    padding: "4px 16px"
    height: "36px"
  chip-on:
    backgroundColor: "{colors.accent}"
    textColor: "{colors.black}"
    rounded: "{rounded.pill}"
  select:
    backgroundColor: "{colors.surface-2}"
    textColor: "{colors.ink}"
    rounded: "{rounded.control}"
    padding: "4px 32px 4px 12px"
    height: "40px"
  site-bar:
    backgroundColor: "{colors.bar}"
    textColor: "{colors.ink}"
    height: "{spacing.bar}"
    width: "{spacing.column}"
  mini-sleeve:
    rounded: "{rounded.mini}"
    size: "22px"
  band-sleeve:
    rounded: "{rounded.sleeve}"
    size: "clamp(84px, 10vw, 132px)"
  record-sleeve:
    rounded: "{rounded.sleeve}"
    size: "{spacing.sleeve-desktop}"
  cabinet-face:
    backgroundColor: "{colors.walnut-face}"
  tracklist-row:
    textColor: "{colors.ink}"
    typography: "{typography.track}"
    padding: "{spacing.track-row}"
---

# Design System: Ben Voet

## Overview

**Creative North Star: "The Record Crate"**

The site is Ben's record crate in a dark listening room. Every tool is an album with its own designed sleeve, and each sleeve is loud in its own era: a 70s electronic orange for Synth Lab, folk-rock silkscreen for SongX, a modernist needle meter for the Tuner, op-art for the Fretboard, city pop for Kana, heavy-metal lettering for Matchups. The shell around them is quiet on purpose: one warm off-white ink, one grotesk, flat tinted ground, hairline rules. The sleeves are the only imagery; nothing decorative competes with them.

The room follows the record. One accent is live at a time and it is always the current album's colour: the landing page sets `--accent` from the front record of the crate, and each tool page wears its own album's colour through the `t-<tool>` class on `<body>`. The ground, surfaces, links, focus rings, tracklist side numbers, on-states and the vinyl's centre label all derive from that one value. Flip the crate and the whole room fades (800ms) to the new album.

Motion is physical and interruptible: the crate flips on one continuous position driven by a critically damped spring, the vinyl slides out of its sleeve when you pull a record, and the sleeve morphs into the tool page's header sleeve through a cross-document view transition. It replaces the "Apple, Done Right" tile launcher entirely; the screenshot tiles, the single blue accent, the system font and the no-per-tool-colour rule are retired.

**Key Characteristics:**
- Six loud SVG sleeves in `images/covers.svg`, each with its own palette and lettering face; a quiet shell around them.
- One accent at a time, always the current album's colour, with near-black text on it.
- A dark room tinted 7% toward the accent; surfaces tinted 6-8%, mixed in OKLab.
- Hanken Grotesk for every word outside a sleeve, heavy (800) and tightly tracked at display sizes.
- Sleeves, records and the walnut cabinet are physical objects and cast shadows; panels and the page do not.
- Real black vinyl with grooves and the album colour as centre label, peeking from every sleeve.

## Colors

A warm near-black room and warm off-white ink, with six album colours of which exactly one is live per screen.

### Primary
- **Album Accent** (`--accent`, also exposed as `--c`): one of six album colours, never more than one live at a time. Synth Lab Orange (`accent-lab`), SongX Marigold (`accent-songx`), Tuner Teal (`accent-tuner`), Fretboard Violet (`accent-fret`), Kana Blossom (`accent-kana`), Matchups Red (`accent-lol`). Used for the Play pill, power button and chip on-states, links, tracklist side numbers, the now-playing status and bars, progress fill, LCD readouts, text selection, focus rings, the ring on the current page's mini sleeve and the vinyl's centre label (`currentColor`). Text on it is `black`.

### Neutral
- **Listening Room** (`room`): the page ground, 7% accent into `#0b0b0c`. Also `--ground`.
- **Surface / Surface 2** (`surface`, `surface-2`): tool device faces and panels, then chips, selects and the now-playing cover well on top of them. Also `--tile`.
- **Walnut** (`walnut-face` falling to `walnut-face-low`, `walnut-rim`, `walnut-edge`, `walnut-inside`) and **Brass** (`brass`): the record cabinet on the landing page. Fixed colours: the cabinet is furniture and does not follow the album tint.
- **Inner Sleeve** (`inner-sleeve`): the paper sleeve between jacket and disc.
- **Bar** (`bar`): the sticky site bar's material, the room at 78% over a blur.
- **Rule** (`rule`): 1px hairlines between tracklist rows, credit lines and above the footer.
- **Warm Ink** (`ink`): titles and primary text.
- **Muted Stone** (`muted`): leads, liner-note lines, credit details, now-playing meta.
- **Faint Stone** (`faint`): catalogue numbers (BV 01), the crate hint, the footer.
- **Text on Accent** (`black`): every label set on an accent fill.
- **Vinyl Black** (`vinyl`) and **Shade** (`shade`): the record itself, and the shade js lays over records further back in the crate.
- **Good / Bad** (`good`, `bad`): in tune / out of tune, right / wrong only.

### Named Rules
**The Room Follows the Record Rule.** Exactly one album colour is live on a screen. The room, surfaces, wall and every accent use derive from `--accent` with `color-mix(in oklab, ...)`; never hard-code a tinted surface.

**The Body-Scoped Mapping Rule.** Derived tokens live on `body`, not `:root`, so they follow the body's `t-<tool>` accent. Tool stylesheets map their old names (`--orange`, `--mustard`, `--lcd-fg`, `--panel`) onto these tokens on `body`, after `css/site.css`.

**The Loud Sleeve, Quiet Shell Rule.** Sleeve palettes stay inside the sleeves. The shell never borrows a sleeve's secondary colours; it gets the album's one accent and nothing else.

## Typography

**Display and Body Font:** Hanken Grotesk 400-800 (with -apple-system, Segoe UI, system-ui)
**Sleeve Lettering:** one face per album, used only inside `images/covers.svg`: Archivo at 125% width (Synth Lab), Shrikhand (SongX), Big Shoulders Display 900 (Tuner), Bowlby One (Fretboard), Noto Sans JP 900 with Yellowtail (Kana), Metal Mania (Matchups).

**Character:** a warm, slightly humanist grotesk carries the shell at heavy weight with tight negative tracking, so it reads like printed liner notes; the sleeves supply all the period lettering. Sleeve faces load in one subset Google Fonts link per page (`text=` parameter, `display=block`) so sleeves never flash a fallback.

### Hierarchy
- **Intro Title** (800, clamp(40px, 4.2vw, 56px), 1, -0.05em): "Ben Voet" on the landing page.
- **Page Title** (800, clamp(36px, 5.4vw, 68px), 1.02, -0.045em, balanced): the tool name in each tool page's band.
- **Note Title** (800, clamp(32px, 3.3vw, 46px), 1.02, -0.045em): the front record's title in the liner notes.
- **Section Title** (800, clamp(28px, 3vw, 40px), -0.04em): Credits.
- **Lead** (500, clamp(16px, 1.6vw, 20px), 1.4, muted, 48ch): one line under a page title. The landing intro lead is 400 at 17px, 34ch; the liner-note line 16px, 40ch.
- **Body / Track** (400, 16px / 15px, 1.45): running text, tracklist rows, credit lines at 16px.
- **Side Number** (700, 12px, tabular, accent): A1-B3 in the tracklist.
- **Small** (600, 12-13px, tabular): now-playing status, catalogue numbers, the crate hint, footer.
- **Bar** (750 at 17px for "Ben Voet"; 550 at 13px, 70% ink, for tool names).

### Named Rules
**The One Shell Face Rule.** Every word outside a sleeve is Hanken Grotesk. Period faces belong to their sleeve and never set shell text. Kana glyph faces (Klee One, Noto Sans JP, DotGothic16) are content inside the kana trainer.

**The Plain Heading Rule.** A heading is one colour and one phrase, sentence case. No eyebrow or kicker labels above it, no two-tone headings, no uppercase tracked caps in the shell. Uppercase tracked lettering is sleeve art only.

## Layout

One centred column, `column` (`min(100% - 48px, 1280px)`; `column-phone` below 560px), shared by the site bar, every page body and the footer, so nothing shifts between pages. The bar's material runs to the viewport edges while its content stays on the column.

The landing first screen is a two-column shop (`minmax(320px, 400px)` liner side, `1fr` crate, `shop-gap`) filling `100svh` minus the bar. The left side stacks intro, now-playing and the front record's liner notes at `side-gap`. The crate scales everything from one sleeve size `--S` (`sleeve-desktop`): its height is 1.74 S, its perspective 3.8 S from origin 46% -30%, records stand 0.36 S above the stage bottom (the cabinet floor) and 0.12 S left of centre (centred below 560px). Below 960px the shop becomes one column in the order intro, now-playing, crate (`sleeve-tablet`), liner notes with the Play pill before the tracklist; below 560px the crate bleeds to the screen edges (`sleeve-phone`). Without JS the crate is a plain three-column grid of sleeves.

Tool pages open with the band: the compact sleeve (clamp(84px, 10vw, 132px)) with its vinyl peeking right, then title and lead, `band-top` above and clamp(24px, 3vw, 36px) below. Synth Lab has no band; its rack stays at the top. Credits sit `credits` below the shop as a two-column list (`columns: 2 420px`, 56px gap).

## Elevation & Depth

Hybrid, and strictly split: the shell is flat and tonal (room, surface, surface 2), while physical objects (sleeves, the vinyl, the walnut cabinet) cast real shadows and stack in depth. The crate is real 3D: one perspective camera, but each record is a flat layer stacked by z-index from js, because Safari cannot depth-sort nested 3D. Records further back are darkened by an opacity-driven `shade` layer, not by blur.

The site bar is the one translucent material (`bar` with `saturate(160%) blur(20px)`); it turns solid under `prefers-reduced-transparency`. Under `prefers-contrast: more`, muted and faint lift and rules go to 35% ink.

### Shadow Vocabulary
- **Mini Sleeve** (`box-shadow: 0 1px 2px rgb(0 0 0 / 0.5), 0 0 0 0.5px rgb(255 255 255 / 0.08)`): the bar's mini sleeves; the current page adds a 1.5px accent ring.
- **Band Sleeve** (`box-shadow: 0 1px 2px rgb(0 0 0 / 0.4), 0 18px 36px -12px rgb(0 0 0 / 0.7)`): a tool page's header sleeve.
- **Crate Sleeve** (`box-shadow: 0 1px 1px rgb(0 0 0 / 0.35), 0 24px 48px -16px rgb(0 0 0 / 0.75)`): records in the crate, plus a printed-sleeve sheen (a 125deg white 9%-to-0 highlight and a 1px inset 7% white edge).
- **Cabinet contact shadow**: a blurred black ellipse (55%) on the room floor under the cabinet's legs.

### Named Rules
**The Objects Cast, the Shell Doesn't Rule.** Only things you could hold or stand in a room (a sleeve, a record, the cabinet) get a shadow. Panels, tiles, cards and the page stay flat.

**The Whole Front Cover Rule.** A flipped record tips toward the viewer and comes to rest behind the cabinet's front wall (the records list is clipped at the cabinet's base, so nothing shows between the legs); the front cover is always shown whole, never a resting sliver of flipped sleeves.

## Shapes

Sleeves are square with barely softened corners (3px; the bar's mini sleeves 2px), like printed card. Shell controls are soft: full pills (999px; tool stylesheets use 980px) for the Play pill, power button and chips; 12px for selects and fields; 10px for the bar's link hit areas. Vinyl, LEDs, dots and portraits are circles. Sleeve art is plain shapes only: no clipPath, mask or gradient references, which Safari drops through an external `<use>`.

## Components

### Buttons
- **Shape:** full pill (999px).
- **Play (landing):** accent fill, black 15px/700 text, 44px tall, 16px left / 20px right padding, a 14px inline SVG play triangle. One per liner note ("Open Synth Lab"), followed by its faint catalogue number.
- **Power (tool pages):** the same pill at 48px, with a 9px black LED dot that gains a 3px dark ring when on; flat lit fill, no glow.
- **Hover / Focus / Press:** Play mixes 14% white into the accent; power brightens 1.08. Press scales to 0.97 (power 0.96, 100ms). Focus is a 2px accent outline at 3px offset.

### Chips
- **Style:** `surface-2` pill, 36px tall, 4px 16px padding, 14px/600.
- **State:** on (`.is-on` / `aria-pressed`) is accent fill and border with black text. Press scales to 0.95.

### Inputs / Fields
- **Style:** select on `surface-2`, 12px radius, 40px tall, with a small chevron drawn in the accent. Label above in muted.
- **Focus:** 2px accent outline.

### Navigation
- **Site bar:** sticky, 52px, on the column. "Ben Voet" left; right, the six albums as 22px mini sleeves with their names (13px/550 at 70% ink). Hover lifts the sleeve 2px and tilts it -5deg (320ms) and brings the name to full ink; press scales the sleeve to 0.92; the current page shows full ink and an accent ring on its sleeve. Below 760px names are visually hidden and sleeves grow to 26px; the row scrolls sideways.

### The Crate (signature)
The landing's six records in perspective, standing in a walnut cabinet, the front one upright with its disc lifted up and out of the jacket's open edge (34% right, 19% up, -20deg; on hover 42% / 25% / 40deg) and the paper inner sleeve showing a thin edge (5% / 3%). One continuous position drives every record: drag 1:1, wheel, trackpad and arrows, released into a spring (k 190, damping ratio 1; 0.78 when a flick should bounce), catchable mid-flight. Only the front record takes the pointer; js resolves clicks on records behind. Clicking the front sleeve pulls the disc up and out (58% right, 48% up, 260deg, 560ms), then navigates, and the sleeve morphs into the tool page's band sleeve (`view-transition-name: sleeve`; Synth Lab's mini sleeve catches it). A faint hint under the cabinet disappears after first use. A wheel gesture belongs to the crate or to the page, never both: an uncancellable event (the page already owns the gesture) never flips; a gesture the crate owns keeps blocking page scroll until 250ms without wheel events, even past the last record; only a fresh vertical gesture at either end scrolls the page; sideways wheel never does.

### Cabinet
A mid-century walnut record cabinet drawn in SVG by js through the records' own camera (perspective and origin read from the list's computed style; a point lands at origin + (point - origin) * P / (P - z)). Inner width 1.2 S, walls 0.045 S thick, sides rising from 0.11 S above the floor at the front (just hiding where the records stand) to 0.62 S at the back, the floor rising toward the back at the records' own slope. Flat-shaded faces, no texture: lit rims with a lighter front edge, a darker interior, a front face falling from `walnut-face` to `walnut-face-low` with a reveal line under the top rail, a brass label holder with a "BEN VOET" card, two tapered legs with brass shoes, a contact shadow. A back layer (floor, back wall, everything behind the front record's plane) sits under the records; a front layer (near side walls, rims, front face, legs) over them; both ignore the pointer.

### Record Jacket
Every sleeve, on the landing and in the page heads, is dressed as a printed card jacket over the art in `covers.svg` (never inside it): a laminate sheen, faint ring wear where the disc presses through (a white 10% ring at 46% radius and a label-sized disc), a soft inner edge, and the card's top edge catching the light (`0 -1.5px 0` warm paper at 60%) so the records further back show their edges. A paper inner sleeve (`inner-sleeve`) sits between jacket and disc.

### Liner Notes
The front record's notes, crossfaded in place: note title, a muted line, a numbered tracklist (A1-B3 side numbers in the accent, rows ruled top and bottom with 1px `rule`), then the Play pill and catalogue number. Entering notes fade and rise 8px (240ms opacity, 420ms transform); leaving ones blur 4px and drop (160ms).

### Band (tool page head)
The tool's sleeve, dressed as a jacket, with its paper inner sleeve (14%) and record peeking 46% to the right in the accent label colour; hover slides it to 56% and turns it 70deg (700ms). Title and lead beside it. The sleeve links back to its place in the crate.

### Now Playing
Ben's turntable: a 52px cover with the vinyl peeking 16px and spinning (3.6s linear) while a track plays, a 12px status line in the accent with five animated accent bars and tabular elapsed time, the track at 15px/650 (long titles scroll back and forth), artist and album at 13px muted, and a 2px progress line. No container; it sits flat on the room.

### Credits
Liner-note credit lines: the item in 650 ink, a muted detail, the role last in 13px accent; 1px rules between lines, two columns on wide screens.

## Do's and Don'ts

### Do:
- **Do** give every tool its own album sleeve in `images/covers.svg` with its own era palette and lettering face, drawn from plain shapes.
- **Do** keep exactly one album colour live per screen and derive the room, surfaces and wall from it with `color-mix(in oklab, ...)` on `body`.
- **Do** set all shell text in Hanken Grotesk, headings at 800 with tight negative tracking.
- **Do** keep panels flat and tonal; give shadows only to sleeves, records and the cabinet.
- **Do** keep crate motion on one continuous, interruptible spring and use `cubic-bezier(0.22, 1, 0.36, 1)` for state transitions; stop the room fade, vinyl moves, spins and view transitions under `prefers-reduced-motion: reduce`.
- **Do** use `good` and `bad` only for right/wrong and in/out of tune, never the accent.
- **Do** add new sleeve glyphs to the subset Google Fonts `text=` link on every page.

### Don't:
- **Don't** add gradient or blob wallpaper behind the page or a panel.
- **Don't** frost panels with backdrop blur; the site bar is the only translucent material.
- **Don't** draw fake window chrome (title bars, traffic-light dots) around anything.
- **Don't** add pointer glows, spotlights or LED glows; lit states are flat fills.
- **Don't** let the shell get loud: sleeves may be loud, the room and controls around them stay flat.
- **Don't** put eyebrow or kicker labels above headings, or set shell labels in uppercase tracked caps.
- **Don't** use side-tab borders (a thick coloured edge on one side of a card or row).
- **Don't** use unicode glyphs as icons; icons are inline SVG.
- **Don't** bring back the tile launcher, tool screenshots as imagery, or a single fixed site-wide accent.
- **Don't** use clipPath, mask or gradient references in sleeve art; Safari drops them through external `<use>`.
