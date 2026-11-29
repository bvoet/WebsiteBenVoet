---
name: Ben Voet
description: A flat black launcher for Ben's browser music tools, with real screenshots, system type, one blue accent and no effects.
colors:
  ground: "#000000"
  tile: "#161617"
  surface: "#1c1c1e"
  surface-2: "#2c2c2e"
  ink: "#f5f5f7"
  muted: "#a1a1a6"
  faint: "#86868b"
  rule: "#38383a"
  black: "#000000"
  accent: "#2997ff"
  accent-hover: "#4aa8ff"
  bar: "rgba(22, 22, 23, 0.8)"
  good: "#30d158"
  bad: "#ff453a"
typography:
  intro-title:
    fontFamily: "-apple-system, BlinkMacSystemFont, SF Pro Display, Segoe UI Variable Display, Segoe UI, system-ui, sans-serif"
    fontSize: "56px"
    fontWeight: 600
    lineHeight: 1.05
    letterSpacing: "-0.03em"
  page-title:
    fontFamily: "-apple-system, BlinkMacSystemFont, SF Pro Display, Segoe UI Variable Display, Segoe UI, system-ui, sans-serif"
    fontSize: "clamp(44px, 6.4vw, 80px)"
    fontWeight: 700
    lineHeight: 1.04
    letterSpacing: "-0.04em"
  section-title:
    fontFamily: "-apple-system, BlinkMacSystemFont, SF Pro Display, Segoe UI Variable Display, Segoe UI, system-ui, sans-serif"
    fontSize: "40px"
    fontWeight: 600
    lineHeight: 1.1
    letterSpacing: "-0.025em"
  page-lead:
    fontFamily: "-apple-system, BlinkMacSystemFont, SF Pro Display, Segoe UI Variable Display, Segoe UI, system-ui, sans-serif"
    fontSize: "clamp(19px, 2vw, 26px)"
    fontWeight: 600
    lineHeight: 1.3
    letterSpacing: "-0.022em"
  intro-lead:
    fontFamily: "-apple-system, BlinkMacSystemFont, SF Pro Display, Segoe UI Variable Display, Segoe UI, system-ui, sans-serif"
    fontSize: "21px"
    fontWeight: 400
    lineHeight: 1.38
    letterSpacing: "-0.015em"
  tile-title:
    fontFamily: "-apple-system, BlinkMacSystemFont, SF Pro Display, Segoe UI Variable Display, Segoe UI, system-ui, sans-serif"
    fontSize: "21px"
    fontWeight: 600
    lineHeight: 1.2
    letterSpacing: "-0.02em"
  body:
    fontFamily: "-apple-system, BlinkMacSystemFont, SF Pro Text, Segoe UI Variable Text, Segoe UI, system-ui, sans-serif"
    fontSize: "17px"
    fontWeight: 400
    lineHeight: 1.47
    letterSpacing: "-0.01em"
  caption:
    fontFamily: "-apple-system, BlinkMacSystemFont, SF Pro Text, Segoe UI Variable Text, Segoe UI, system-ui, sans-serif"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: 1.43
    letterSpacing: "-0.01em"
  label:
    fontFamily: "-apple-system, BlinkMacSystemFont, SF Pro Text, Segoe UI Variable Text, Segoe UI, system-ui, sans-serif"
    fontSize: "13px"
    fontWeight: 600
  small:
    fontFamily: "-apple-system, BlinkMacSystemFont, SF Pro Text, Segoe UI Variable Text, Segoe UI, system-ui, sans-serif"
    fontSize: "12px"
    fontWeight: 400
    letterSpacing: "-0.01em"
rounded:
  cover: "6px"
  shot: "10px"
  control: "12px"
  capsule: "14px"
  tile: "18px"
  pill: "980px"
  round: "50%"
spacing:
  page: "min(100% - 48px, 1180px)"
  page-phone: "min(100% - 32px, 1180px)"
  grid-gap: "12px"
  grid-gap-phone: "10px"
  tile-pad: "24px 28px"
  tile-pad-phone: "16px"
  section: "clamp(96px, 14svh, 144px)"
  bar: "48px"
components:
  button-primary:
    backgroundColor: "{colors.accent}"
    textColor: "{colors.black}"
    rounded: "{rounded.pill}"
    padding: "0 22px"
    height: "44px"
  button-primary-hover:
    backgroundColor: "{colors.accent-hover}"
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
    height: "40px"
  tile:
    backgroundColor: "{colors.tile}"
    textColor: "{colors.ink}"
    rounded: "{rounded.tile}"
    padding: "{spacing.tile-pad}"
  now-playing:
    backgroundColor: "{colors.tile}"
    textColor: "{colors.muted}"
    rounded: "{rounded.capsule}"
    padding: "8px 16px 8px 8px"
  site-bar:
    backgroundColor: "{colors.bar}"
    textColor: "{colors.ink}"
    height: "{spacing.bar}"
---

# Design System: Ben Voet

## Overview

**Creative North Star: "Apple, Done Right"**

The restrained version of Apple's product pages: a flat black ground, solid near-black tiles, the platform's own type, and the real tools as the only imagery. Nothing decorative sits between the visitor and a tool. The landing page is a launcher: Ben's name and one line, what he is listening to, then all six tools as tiles on the first screen, each showing a real screenshot of itself cropped off the tile's bottom-right edge.

Colour is spent once, on a single blue accent for the one button, links, chip on-states, live state and focus. The tools bring their own colour through their screenshots and content (album covers, the fretboard, champion portraits), so the chrome stays neutral. Depth comes from tone (black ground, `#161617` tiles, `#2c2c2e` controls), never from shadows, glass or lighting effects.

Rebuilt 2026-11-29 ("Apple, done right"). It replaces "The Dark Studio" and its glass round, which Ben rejected as AI-looking: gradient wallpaper, frosted panels, fake Mac window frames, a pointer glow and two-tone headings. None of those apply anywhere.

**Key Characteristics:**
- Flat `#000` ground, solid `#161617` tiles at 18px radius with no border and no shadow.
- One accent, `#2997ff`, with black text on it (7:1).
- System type only: SF Pro on Apple devices, Segoe UI Variable on Windows.
- Real screenshots from `images/tools/`, flush in their tiles, never framed.
- The sticky toolbars are the only translucent surfaces.
- Motion is feedback only: press scale, a 6px screenshot slide on hover. No scroll-linked motion.

## Colors

A neutral black-and-grey scale with one blue voice.

### Primary
- **Signal Blue** (`accent`): the one button, links, chip and power-button on-states, LCD readouts, the playing indicator, text selection and every focus ring. Exposed as `--accent` and as `--c`, so the tool stylesheets' older names (`--lcd-fg`, `--orange`, `--mustard`, `--chord-color`) all resolve to it. Hover on the solid button lightens to `accent-hover`.

### Neutral
- **Ground** (`ground`): every page background.
- **Tile** (`tile`): landing tiles, the now-playing row, the Synth Lab feature frame, tool device faces and Matchups cards.
- **Surface / Surface 2** (`surface`, `surface-2`): screenshot backing, then chips, selects, the cover well and progress track on top of tiles.
- **Ink** (`ink`): titles and primary text.
- **Muted** (`muted`): leads, tile descriptions, spec-table terms, field labels.
- **Faint** (`faint`): footer fine print.
- **Rule** (`rule`): 1px hairlines between spec rows and above footers.
- **Bar** (`bar`): the sticky toolbar material.
- **Good / Bad** (`good`, `bad`): in tune / out of tune, right / wrong only.

### Named Rules
**The One Accent Rule.** `#2997ff` is the only brand colour on every page. The `t-<tool>` body classes no longer change it. Tools add colour through their content, never through chrome.

**The Body-Scoped Mapping Rule.** Tool stylesheets map their old variable names onto the tokens on `body`, not `:root`, so anything that references `var(--c)` resolves after `site.css` has set it.

Synth Lab keeps its hardware instrument styling (knobs, LEDs, the red PANIC button) inside its own panel; that is the instrument, not site chrome. Data-coding hues such as the Matchups difficulty badges and per-champion colours are content.

## Typography

**Display Font:** the system stack via `--display` (SF Pro Display, Segoe UI Variable Display, then Segoe UI, system-ui, Roboto, Helvetica Neue, Arial)
**Body Font:** the system stack via `--font` (SF Pro Text, Segoe UI Variable Text, same fallbacks)

**Character:** the platform's own voice. Optical family is picked by name: Display for 20px and up, Text below. Tracking tightens as size grows, line height tightens with it.

### Hierarchy
- **Page title** (700, clamp(44px, 6.4vw, 80px), 1.04, -0.04em): the tool name at the top of each tool page.
- **Intro title** (600, 56px, 1.05, -0.03em; 34px on phones): "Ben Voet" on the landing page.
- **Section title** (600, 40px, 1.1, -0.025em; 30px on phones): landing sections (Synth Lab, Signal chain).
- **Page lead** (600, clamp(19px, 2vw, 26px), 1.3, -0.022em, muted, 46ch): one line under a tool page title.
- **Intro lead** (400, 21px, 1.38, -0.015em, muted): the line under Ben's name.
- **Tile title** (600, 21px, 1.2, -0.02em; 17px on phones): tool names in the grid; also the spec-table values at 19px.
- **Body** (400, 17px, 1.47, -0.01em): running text; feature lead at 19px, 62ch.
- **Caption** (400, 14px, 1.43): tile descriptions (34ch, 60ch on wide tiles).
- **Label** (600, 13px): field labels on tool pages.
- **Small** (12px): site-bar links, now-playing status, footer.

### Named Rules
**The Plain Heading Rule.** A heading is one colour and one phrase. No two-tone "Name. Grey line." headings, no eyebrow or kicker labels, no uppercase tracked caps. The lead underneath carries the second voice.

**The System Font Rule.** No webfonts, except where a script or format needs one: kana glyphs (Klee One, Noto Sans JP, DotGothic16) and SongX's monospace tabs (Anonymous Pro).

## Layout

One centred column, `min(100% - 48px, 1180px)`, shared by the site bar, every landing section and the footer; 16px gutters (`min(100% - 32px, 1180px)`) on phones.

The landing grid is four equal columns with 12px gaps, two rows sized to fill the rest of the first screen (`clamp(250px, (100svh - 230px) / 2, 380px)`). Synth Lab and Fretboard span two columns, so the order is Synth Lab, SongX, Tuner / Kana, Matchups, Fretboard and all six are visible at 1440x900. Below 1024px the grid becomes two columns at 300px rows. At 600px and below the six tiles become a 2 x 3 launcher (rows `clamp(120px, (100svh - 210px) / 3, 180px)`), names only, and the now-playing row moves below the grid.

Sections below the fold sit `clamp(96px, 14svh, 144px)` apart. The spec table is a two-column grid (1fr term, 3fr value) with 1px rules between rows, collapsing to one column on phones. Tool pages open with the page title band (`clamp(32px, 6vw, 72px)` top padding, 32px bottom margin).

## Elevation & Depth

Flat. Depth is tonal: black ground, `#161617` tiles, `#2c2c2e` controls on top. Tiles and panels carry no border and no shadow at rest; under `prefers-contrast: more` they gain a 1px ink outline instead.

The sticky toolbars are the only translucent surfaces: the site bar, SongX's search bar and the Matchups controls use `--bar` with `saturate(180%) blur(20px)`. They turn solid under `prefers-reduced-transparency` and pure black under `prefers-contrast: more`.

### Shadow Vocabulary
- **Float** (`box-shadow: 0 8px 24px rgba(0, 0, 0, 0.45)`): SongX popovers and hover panels that genuinely float above the page.
- **Ring** (`box-shadow: 0 0 0 1-3px <colour>`): selection and separation outlines on Matchups portraits and cards. An outline drawn as a shadow, not elevation.

### Named Rules
**The Flat Stage Rule.** A surface either sits flat on the ground or is a sticky toolbar. No resting drop shadows, no frosted panels, no glow.

## Shapes

Soft, consistent corners. Tiles, device faces and the feature frame at 18px (16px for phone tiles, 12px for the phone feature frame); the now-playing row at 14px; selects, fields and focus rings at 12px; screenshot crops at 10px on the top-left corner only, where the shot enters the tile; cover art at 6px. Buttons and chips are full pills (980px). LEDs, dots and portraits are circles.

Screenshots are clipped by their tile: the shot starts under the title, runs 8px past the tile's right and bottom edges, and is cropped per tool with `--sw / --sx / --sy` so all six render at one scale (0.65 of capture size, 0.45 on phones).

## Components

### Buttons
- **Shape:** full pill (980px).
- **Primary:** accent fill, black 17px/500 text, 44px tall, 22px side padding. One per landing page (Open Synth Lab). Tool pages use the same pill as the power button (48px, 600 weight, a black LED dot that rings when on).
- **Hover / Focus:** hover lightens to `accent-hover` (power button: brightness 1.08). Press scales to 0.97 (power 0.96). Focus is a 2px accent outline, 2-3px offset, following the pill.

### Chips
- **Style:** `surface-2` pill, 36px tall, 14px/600 sentence case in 80% ink.
- **State:** hover lightens the fill to `#3a3a3c` and the text to ink; on (`.is-on` / `aria-pressed`) is accent fill with black text. Press scales to 0.95.

### Cards / Containers
- **Corner Style:** 18px.
- **Background:** `tile`.
- **Shadow Strategy:** none (see Elevation & Depth).
- **Border:** none.
- **Internal Padding:** 24px 28px on landing tiles, 16px on phones; device faces 22px 28px 28px.

### Inputs / Fields
- **Style:** select on `surface-2`, 12px radius, 40px tall, 17px/600 ink, a small chevron drawn in the accent. Label above in 13px/600 muted.
- **Focus:** 2px accent outline, 2px offset. Hover adds a `#48484a` border.

### Navigation
- **Site bar:** 48px sticky bar whose material runs to the viewport edges while its content stays on the column. "Ben Voet" left in 17px/600 display; the six tools right in 12px at 72% ink, hover and current page in full ink. On narrow screens the tool row scrolls sideways and fades under the right edge.

### Tool Tile
The landing's signature. A `tile` card with the tool name (tile title) and one grey caption line, and a real screenshot below that bleeds off the bottom-right edge. Press scales the tile to 0.98 (160ms); on fine pointers, hover slides the screenshot 6px up and left out of its crop (400ms). Screenshots live in `images/tools/` and are captured from the tools themselves; recapture them after a visible change to a tool.

### Now Playing
A compact flat row on `tile`, 14px radius: a 48px cover, a 12px status line (accent while a track plays, with three to five animated accent bars and tabular elapsed time), the track in 15px/600 ink, artist and album in 13px muted, and a 2px progress line. Long titles scroll back and forth. Presses to 0.98.

### Spec Table
Signal chain as a definition list: muted 17px terms, 19px/600 ink values with a 15px muted note beneath, separated by 1px rules. Links in the accent, underlined on hover.

## Do's and Don'ts

### Do:
- **Do** keep every page on `#000` with `#161617` tiles at 18px radius, no border, no shadow.
- **Do** use `#2997ff` as the only accent, with black text on it, for buttons, links, on-states and 2px focus rings.
- **Do** show tools through real screenshots from `images/tools/`, cropped off the tile edge, and recapture them when a tool changes.
- **Do** keep all six tools visible on the first screen of the landing page, on desktop and on phones.
- **Do** use `cubic-bezier(0.25, 1, 0.5, 1)` for press and hover feedback (160ms press, 200ms colour, 400ms screenshot slide), and stop all of it under `prefers-reduced-motion: reduce`.
- **Do** use `good` and `bad` for right/wrong and in/out of tune, never the accent.
- **Do** declare tool-page token mappings on `body`, after `css/site.css`.

### Don't:
- **Don't** add gradient wallpaper or any decorative gradient fill behind the page or a panel.
- **Don't** frost panels or tiles with backdrop blur; translucency belongs to the sticky toolbars only.
- **Don't** wrap screenshots in fake window frames (title bars, traffic-light dots).
- **Don't** add pointer glows, spotlights or scroll-linked motion.
- **Don't** set headings in two tones ("Name. Grey line."), or add eyebrow labels above them.
- **Don't** bring back per-tool colours, condensed display type, uppercase tracked labels or square controls.
- **Don't** add resting drop shadows to tiles or panels.
- **Don't** load fonts except for scripts the system font can't cover.
