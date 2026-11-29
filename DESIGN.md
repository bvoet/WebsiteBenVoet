---
name: Ben Voet
description: An Apple-style dark studio for browser music tools, one blue accent, system type, real screenshots, springy press feedback.
colors:
  ground: "#000000"
  surface: "#1c1c1e"
  surface-2: "#2c2c2e"
  ink: "#f5f5f7"
  muted: "#a1a1a6"
  faint: "#86868b"
  rule: "#38383a"
  black: "#000000"
  accent: "#2997ff"
  good: "#30d158"
  bad: "#ff453a"
typography:
  hero:
    fontFamily: "-apple-system, SF Pro Display, Segoe UI Variable Display, Segoe UI, system-ui, sans-serif"
    fontSize: "clamp(56px, 9vw, 96px)"
    fontWeight: 700
    lineHeight: 1
    letterSpacing: "-0.04em"
  page-title:
    fontFamily: "-apple-system, SF Pro Display, Segoe UI Variable Display, Segoe UI, system-ui, sans-serif"
    fontSize: "clamp(44px, 6.4vw, 80px)"
    fontWeight: 700
    lineHeight: 1.04
    letterSpacing: "-0.04em"
  section-title:
    fontFamily: "-apple-system, SF Pro Display, Segoe UI Variable Display, Segoe UI, system-ui, sans-serif"
    fontSize: "clamp(36px, 5vw, 56px)"
    fontWeight: 700
    lineHeight: 1.07
    letterSpacing: "-0.035em"
  lead:
    fontFamily: "-apple-system, SF Pro Display, Segoe UI Variable Display, Segoe UI, system-ui, sans-serif"
    fontSize: "clamp(19px, 2vw, 26px)"
    fontWeight: 600
    lineHeight: 1.3
    letterSpacing: "-0.022em"
  body:
    fontFamily: "-apple-system, SF Pro Text, Segoe UI Variable Text, Segoe UI, system-ui, sans-serif"
    fontSize: "17px"
    fontWeight: 400
    lineHeight: 1.47
    letterSpacing: "-0.01em"
  label:
    fontFamily: "-apple-system, SF Pro Text, Segoe UI Variable Text, Segoe UI, system-ui, sans-serif"
    fontSize: "13px"
    fontWeight: 600
    letterSpacing: "0"
rounded:
  control: "12px"
  tile: "28px"
  pill: "980px"
  round: "50%"
spacing:
  page: "min(100% - 44px, 1180px)"
  tile-pad: "clamp(28px, 3vw, 40px)"
  grid-gap: "20px"
components:
  button-primary:
    backgroundColor: "{colors.accent}"
    textColor: "{colors.black}"
    typography: "{typography.body}"
    rounded: "{rounded.pill}"
    height: "44px"
  chip:
    backgroundColor: "{colors.surface-2}"
    textColor: "{colors.ink}"
    rounded: "{rounded.pill}"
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
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.tile}"
  site-bar:
    backgroundColor: "rgba(22, 22, 23, 0.72)"
    textColor: "{colors.ink}"
    height: "52px"
---

# Design System: Ben Voet

## Overview

**North Star: "The Dark Studio"**

Ben's tools presented the way Apple presents a product: a black stage, big tightly tracked system type, the real interface as the imagery, and controls that answer the moment you touch them. Colour is spent once, on a single blue accent for actions and live state. The tools bring their own colour in their screenshots (album covers, a fretboard, champion portraits), so the chrome stays neutral.

Redesigned 2026-11-29 at Ben's request ("redesign from the ground up" with the apple-design skill: dark and bold, system font, whole site). It replaces the Loud Label Catalogue (one colour per tool, Bricolage condensed, square corners), which no longer applies anywhere.

**Key characteristics**
- Black ground, near-white ink, grey second voice: headlines pair a white phrase with a grey continuation ("Tuner. A needle tuner through the mic.").
- One accent, `#2997ff`, for buttons, links, the on-state of chips, LCD readouts and focus rings. Black text sits on it (7:1).
- The platform's own type: SF Pro on Apple devices, Segoe UI Variable on Windows. No webfonts except where a script needs them (kana glyphs, SongX's monospace tabs).
- Rounded everything: 28px tiles and panels, 12px fields, pill buttons and chips.
- A translucent site bar the page scrolls under.
- Motion is feedback: press scale on pointer-down, a gentle hover lift on fine pointers, and two scroll-linked moments on the landing page. Everything stops under reduced motion.

## Colors

- **Ground** `#000`: every page background.
- **Surface** `#1c1c1e` / **Surface 2** `#2c2c2e`: tiles, tool panels, then chips and fields on top of them.
- **Ink** `#f5f5f7`, **Muted** `#a1a1a6`, **Faint** `#86868b`: primary text, the grey second voice, fine print.
- **Rule** `#38383a`: hairlines between list rows and above the footer.
- **Accent** `#2997ff`: the only brand colour. Exposed as `--accent`, and as `--c` so the tool stylesheets' older mappings (`--lcd-fg`, `--orange`, chip on-states) all resolve to it.
- **Good / Bad** `#30d158` / `#ff453a`: in-tune and error states only.

Synth Lab keeps its hardware instrument styling (knobs, LEDs, the red PANIC button) inside its own panel; that is the instrument, not site chrome.

## Typography

Two optical families of the system font, chosen by name: `SF Pro Display` / `Segoe UI Variable Display` for 20px and up, `SF Pro Text` / `Segoe UI Variable Text` below. Tracking tightens as size grows (-0.04em at the hero, -0.01em for body), line height tightens with it (1.0 to 1.47). Weight carries emphasis: 700 for titles, 600 for leads and labels, 400 for reading text. No uppercase labels, no letter-spaced caps.

## Elevation and materials

- Flat surfaces separated by tone, not shadow.
- The site bar is the one material: `rgba(22,22,23,.72)` with `saturate(180%) blur(20px)`, solid under `prefers-reduced-transparency`.
- The landing page's now-playing capsule is tinted by a blurred copy of the current cover under a 40% black scrim, so its white text stays readable.
- Screenshots get a 1px `rgba(255,255,255,.1)` hairline where they meet the black ground.

## Components

- **Site bar** (`css/site.css`, `.site-bar`): brand left, the six tools right, current page in ink and 600 weight. On narrow screens the tool row scrolls sideways and fades under the right edge.
- **Page title** (`.band`): the tool name at 44 to 80px, a grey lead under it. No numbers, no colour band.
- **Buttons**: accent pill, black 17px/600 text, 44px tall, `scale(.96)` on press.
- **Chips**: `surface-2` pills, 14px/600 sentence case; on-state is the accent with black text.
- **Tiles** (landing): `surface`, 28px radius, two-tone title, grey description, accent "Open ›" link, and a real screenshot bleeding off the bottom edge. Hover lifts the shot 6px; press scales the tile to .98.
- **Tool screenshots** live in `images/tools/` and are captured from the tools themselves (the origin is embedded in each JPEG). Recapture them after a visible change to a tool.

## Motion

- Press feedback on pointer-down, 100 to 120ms; release and hover use `cubic-bezier(.25, 1, .5, 1)` (critically damped feel, no overshoot).
- Landing only: the hero shot tilts up and settles as it scrolls in, and tiles rise into place (`animation-timeline: view()`, skipped where unsupported).
- `prefers-reduced-motion: reduce` turns all of it off.

## Do and don't

- Do keep one accent; tools add colour through their content, never through chrome.
- Do pair a white phrase with a grey continuation for headings instead of an eyebrow label.
- Don't bring back per-tool colours, condensed display type, uppercase tracked labels or square controls.
- Don't load fonts except for scripts the system font can't cover.
- Don't add resting drop shadows to tiles or panels.
