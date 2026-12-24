---
name: Ben Voet
description: One black, Apple-style system for every page. Flat black ground, filled tiles, system type, one Apple system colour per tool, translucency only on the nav.
colors:
  ground: "#000000"
  paper: "#1c1c1e"
  paper-2: "#2c2c2e"
  paper-3: "#3a3a3c"
  tile: "#161617"
  ink: "#f5f5f7"
  muted: "#a1a1a6"
  faint: "#8e8e93"
  line: "#38383a"
  ink-block: "#0c0c0d"
  blue: "#2997ff"
  good: "#30d158"
  bad: "#ff453a"
  accent-lab: "#ff9f0a"
  accent-songx: "#ffd60a"
  accent-dylanchords: "#64d2ff"
  accent-tuner: "#30d158"
  accent-fret: "#bf5af2"
  accent-kana: "#ff375f"
  accent-lol: "#ff453a"
  accent-tone: "#c69c6d"
  accent-collection: "#fa2d48"
  accent-concerts: "#7d7aff"
typography:
  display:
    fontFamily: "-apple-system, BlinkMacSystemFont, SF Pro Text, Inter, Hiragino Sans, Noto Sans JP, system-ui, sans-serif"
    fontSize: "clamp(56px, 9vw, 120px)"
    fontWeight: 700
    lineHeight: 1
    letterSpacing: "-0.045em"
  headline:
    fontSize: "clamp(36px, 5vw, 56px)"
    fontWeight: 700
    lineHeight: 1.05
    letterSpacing: "-0.03em"
  lead:
    fontSize: "clamp(17px, 1.6vw, 21px)"
    fontWeight: 400
    lineHeight: 1.4
    color: muted
  body:
    fontSize: "16px"
    fontWeight: 400
    lineHeight: 1.5
  label:
    fontSize: "12px"
    fontWeight: 500
  sheet:
    fontFamily: "Anonymous Pro, ui-monospace, monospace"
radii:
  control: "10px"
  panel: "14px"
  tile: "28px"
  pill: "980px"
---

# Ben Voet: design system

Dec 18 2026. The whole site took the look the Collection page started with (Ben's choice:
"like Apple would do"). It replaced the Obi Pressing system (paper, obis, sleeves and a
turntable). Don't bring those back.

## Principles

- **Black and flat.** Pure `#000` ground. Content sits on filled tiles (`#161617`,
  `#1c1c1e`, `#2c2c2e`) with generous radii and no borders. No gradients as decoration,
  no glows, no glass except the nav. In exactly one place an accent takes the whole
  window, flat and full strength: the tuner, when a string is held in tune. It means "yes",
  so don't add a decorative one. On it all type and every control is black.
- **What's drawn can be played (Dec 23 2026).** The name on the landing page is strings you
  strum, a chord diagram is a small guitar, a note on the fretboard bends, a kana is written
  with a brush. A tab in the songbooks plays when you tap it, a drawn amp's knobs turn and are
  heard, the wave on the synth's display stretches, the tuner's peg tunes a string. A drawing
  of an instrument that does nothing when you touch it is unfinished.
- **One colour per tool.** `body.t-<tool>` sets `--accent` (an Apple dark-mode system
  colour) and `--on-accent`. The accent marks the tool's own instrument: lit LCD
  segments, the selected chip, the tile drawing on the landing page. Links, focus rings
  and generic primary actions are system blue `#2997ff`.
  Concerts is the exception: an artist Ben saw more than once has a ticket colour of their own,
  so you can find them on the wall.
- **System type.** SF on Apple devices, Inter from Google Fonts elsewhere. Big titles
  are tight (-0.03 to -0.045em) and bold (700), never 800/900. Sentence case; no
  all-caps labels outside instrument displays. The one exception is the landing page's
  string lettering: 800 and capitals, because six strings need the thick, even strokes.
- **Controls are pills.** Buttons and chips are `border-radius: 980px`, filled with
  `--paper-2`; selects and inputs are filled, 10–14px radius.
- **The nav is the one translucent layer.** `.site-bar` is sticky, `rgb(22 22 23 / .8)`
  with a backdrop blur. Under 900px the tool links fold into a Popover API sheet.
- **Motion answers the visitor, and the site has more of it since Dec 19 2026 (Ben asked for
  more, and more drastic).** Landing: the strings come in on load, "Ben Voet" fades
  into the bar as you scroll (scroll-driven CSS), a
  quick scroll sets the strings ringing (seen, not heard), phone rows draw their drawings as
  they scroll in, and the year clock
  rolls its figures while the albums fly past. Tool pages:
  the title and instrument rise in on load, the notes come in on scroll (`site.css`), the
  tuner's needle swings across on load, fretboard notes pop in from the nut, songbook covers
  rise in a wave, LoL champions come in as a wave, Synth Lab's modules cascade in on load
  and a glissando runs up its keys on load, the tools menu's links drop in
  one after another, and a new now-playing record drops onto the spindle. Then ten more: a landing tool name flies
  into its tool's bar title (cross-page view transition), a songbook cover grows into the open
  album's sleeve (same-page view transition), chord diagrams pop in, the tuner's note jumps when
  it locks in tune, Kana's chart comes in as
  a wave, and on Collection the records fly in from the right on load,
  the artists' shelves come in as you reach them, the year blocks fall into their piles and the gear rises in. A third round (Dec 20): between two tool pages the old page
  slides out sideways in the bar's order and the bar mark crossfades to the new colour
  (`js/site.js`); the year clock rolls fast through years with no album; footer links draw
  their underline; Synth Lab's knobs turn to a loaded preset, the playing step lifts, the
  display flickers on and Panic shakes; a songbook track title flies into the sheet, chord
  names roll on transpose and segmented controls get a sliding thumb; the tuner's strings
  light in order and its ♭/♯ marks pulse faster the further out; fretboard notes shrink away; Tone Match's knobs idle while it waits; Kana's
  score counts up and a kana you point at is written in stroke order. Collection's
  facts arrive after the cover, the flow leans toward the cursor and searched-out records fall
  away. Dec 22: the tuner's strings run through their buttons and swing while their tone rings or
  you play them. A playing tab has a column of the accent running through it and each number
  jumps as it's plucked; a stretched wave springs back when you let go. The record covers fly out of
  Collection's flow into one wall sorted by colour, and fold back around the one you pick. Dec 23: a strummed chord diagram's strings swing from the finger to the bridge,
  a bent string springs back, and a well-written kana gets a seal. A fifth
  round (also Dec 23): the landing's strings pull straight and become the tool page's own (the
  neck, the tuner's strings, the scope's wave, a chord diagram's, else they wind into the mark)
  and turn back into the name on the way back; Kana's chart bends stroke by stroke into the
  other script; a songbook album is a gatefold sleeve that opens in 3D (downwards on a phone)
  and folds shut; picking a matchup fills the window with both champions along one slanting cut,
  then shrinks into the answer's head; Synth Lab's rack is a heavy block that turns a quarter to
  the next synth; Tone Match's cable runs from the guitar through the blocks to the speaker and
  lights each one it reaches. A sixth round (also Dec 23): the years are a tunnel of covers you fly
  through; the fretboard tilts back and a scale falls towards you; a guitar in Collection comes
  apart into its parts and can be turned; Synth Lab's waves pile up into a landscape of lines
  behind the live one; changing key slides the fingers in a chord diagram, or slides a capo on;
  a tuner string tuned below standard hangs slack and pulls tight with a tremble; a right answer
  in Kana dissolves like ink in water into the next character. A seventh round (also Dec 23), things
  with weight: the landing's record can be thrown at the strings and rolls home; sand on the
  tuner's ground jumps into a figure per string. An eighth round (also Dec 23), where a whole
  thing moves as one, with weight and without loose particles: the name's six wires come along
  down the landing page, become the walls of the tunnel of years and end the page as a B as
  tall as the window; the big kana turns in
  space and closes from the front; the record wall bends into a globe you can spin; Tone
  Match's speaker pushes air that shakes the words nearest to it; another root slides the
  notes along the neck and the strings bend with them; the cut between two champions is a tug
  of war you can pull. Dec 24: the landing's name is rubber, a letter pulled out of it stretches over
  the page and snaps back past its place, and shaking the browser window swings everything on
  the page but the bar. Scroll-in moves (`animation-timeline: view()`) end at `entry 100%`, except the
  landing's phone drawings: a later end leaves a page's last row half faded, because it can't
  scroll any further. Everything is `transform`/`opacity`, 1:1 where it follows the scroll,
  presses scale to 0.97. Springs where something is dragged or follows the pointer (the
  Collection cover flow). Respect `prefers-reduced-motion`, `prefers-reduced-transparency`
  and `prefers-contrast`.

## The mark

A B made of six strings, thin on top to thick at the bottom, the way the landing page draws
Ben's name. One flat colour, the page's own (`--mark`), on black. Never a record or a dot, and
never on a ground of its own colour. It's drawn on a 24-unit grid; show it at 24px or larger
multiples so the strings stay crisp.

## Pages

- **Landing (`index.html`):** "BEN VOET" made of six guitar strings, edge to edge, that you
  can strum. Point at a tool and the strings spell its name in its colour. The full stop is a
  record, what Ben's listening to, that rolls to the end of each word. Under it, one line
  and what's playing on the left, the nine tools as big names in three columns on the right,
  all on the first screen. The column is the bar's and the tool pages' (1280px). On a phone the
  strings stick under the bar and spell the row you've scrolled to; each tool is a row with its
  line and drawing.
  Under the tools, a sticky stage runs a big year clock (1962 to 2024) as you scroll, with
  Neil Young's and Bob Dylan's albums from the two songbooks as covers in depth that
  fly past it, Neil on the left and Dylan on the right; with reduced motion they're two plain rows.
- **Tool pages:** one sticky bar: the `.tbar` sits inside the site bar (on phones it scrolls
  away and has no material, so the title sits on the ground):
  the tool's name on the left, the switches that change the whole tool on the right as
  segmented controls (`.seg-ctl`, pressed segment `#636366`) and filled selects. The
  instrument itself fills the first screen; how-to notes sit at the bottom in a `.tnotes`
  grid. Instrument parts (synth modules, the neck, the meter, the rig) are `#161617`
  tiles with 16–24px radii; no fake model labels, knurling or decorative LEDs. An LCD
  readout may stay uppercase: it's a real instrument display.
- **Songbooks:** the chord sheet is dark like the site; Light prints it black on white. An open
  album's page takes its cover's main colour as a flat, dark ground (one fixed luminance, so
  the grey text keeps 4.5:1); black-and-white covers and open songs stay black.
- **Collection:** keeps its own sticky nav under the global bar; see
  `.impeccable/surfaces/collection-index-html.md`.
