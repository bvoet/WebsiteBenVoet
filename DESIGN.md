---
name: Ben Voet
description: A side street in Tokyo at blue hour, after rain, around 1984. Every shop is a tool, and every tool page is the inside of its shop, in that shop's colours, under its lit sign.
colors:
  street: "#0b0d16"
  ink: "#f7f0e4"
  muted: "#c4b9ab"
  tuner-ground: "#1d1710"
  tuner-accent: "#35c06f"
  lab-ground: "#0d1c21"
  lab-accent: "#ff7a2e"
  songbook-ground: "#21140d"
  songbook-accent: "#f3c93c"
  songbook-accent-dylan: "#7cc0e6"
  collection-ground: "#111a2e"
  collection-accent: "#ff6b57"
  concerts-ground: "#1f0f22"
  concerts-accent: "#6fe3f2"
  kana-ground: "#161a33"
  kana-accent: "#ff5c4d"
  tone-ground: "#24170c"
  tone-accent: "#f0b848"
  fret-ground: "#28130f"
  fret-accent: "#ff8d6b"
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

Dec 25 2026. Ben asked for a 70s/80s Japan look, away from all black. It replaced the black
Apple look; the tool pages kept that look's layout, controls and motion. He turned down, so
don't bring back: his name in giant or stretchy letters, the years section, a photo, a B or BV
logo, a pixel-art street, a gradient sky.

## Principles

- **The picture is real light.** The street and the rooms are modelled and path traced in
  Blender by `tools/street/` (its README has the steps), never drawn as CSS glows or gradients.
  The page only turns the lamps up and down. A new shop is built in `street.py` and rendered.
- **It has to pass for a photograph (Dec 26 2026, Ben: "hyperrealistic", not low poly).** Every
  surface is a scanned material with dirt on it, things stand a little crooked, and what's in
  a shop is what would really be there: clocks, patch leads, price cards. Compare anything new
  with photos of the real thing before it goes in. Mount Fuji stands over the roofs and nothing
  covers it, so the street's one line sits on the road like a film's subtitle.
- **The tool is a thing in the shop (Dec 27 2026, Ben).** You come in on the room, and the
  camera goes on in one movement to the object the tool is: records on the shelf, clocks and a
  sounding box, his Thinline on the bench, a combo with pedals before it, paper on a writing
  table, bills on the club's wall, books in a case, the synth itself. What can be pressed or read
  is HTML in that object's millimetres, laid on its photograph; nothing floats over the room.
  Plain controls stay filled pills. In exactly one place an accent takes the whole window,
  flat: the tuner, when a string is held in tune.
- **Never a fade between two places (Dec 27 2026, Ben: "never fade always animations").** The
  camera turns, walks or turns back; a thing you pick comes along with it. A film that isn't
  there in time: the page slides. Reduced motion: it simply changes.
- **What's drawn can be played (Dec 23 2026).** The wires over the street are strings you
  strum, a chord diagram is a small guitar, a note on the fretboard bends, a kana is written
  with a brush. A tab in the songbook plays when you tap it, a drawn amp's knobs turn and are
  heard, the wave on the synth's display stretches, the tuner's peg tunes a string. A drawing
  of an instrument that does nothing when you touch it is unfinished.
- **One shop, one set of colours.** `body.t-<tool>` in `site.css` sets the room, the sign, the
  ground, the tiles and the accent; everything else is derived from those on `body`. The accent
  is the light the tool works with: lit segments, the selected chip, the main action.
  Concerts is the exception: every venue prints its bills on its own paper in its own ink.
- **System type.** SF on Apple devices, Inter from Google Fonts elsewhere. Big titles
  are tight (-0.03 to -0.045em) and bold (700), never 800/900. Sentence case; no
  all-caps labels outside instrument displays. The
  street's one line is Zen Old Mincho 600. Japanese on a sign says what the shop is, correctly.
- **Controls are pills.** Buttons and chips are `border-radius: 980px`, filled with
  `--paper-2`; selects and inputs are filled, 10–14px radius.
- **The nav is the one translucent layer.** `.site-bar` is sticky, `rgb(22 22 23 / .8)`
  with a backdrop blur. Under 900px the tool links fold into a Popover API sheet.
- **The street never stands still** (landing page, Dec 26 2026): the camera leans with the
  pointer, showers come over, signs run, lanterns and wires give in the wind, crows scatter,
  people and a bicycle cross in front of the shops. One big thing at a time in front, small things all over
  behind, each at its own pace. None of it with reduced motion.
- **From the street to a tool, back, and to the shop next door is one camera move** (Dec 28 2026):
  about three seconds, never a stop inside the door, and no page change while the camera moves.
- **A page switch is one movement** (Dec 26 2026): the next tool is pushed in over this one. The
  way into a shop is one shot by the street's camera, through the opening door to the room the
  tool page has at its top, and the way out is that shot backwards; that room never moves or fades when the page takes over, only the
  page's content slides up in front of it. The page is already built when you click.
  Nothing else moves along with it, and the page doesn't make an entrance of its own after it.
- **The street has its own time and weather**: the visitor's hour (darker at night, windows
  upstairs going out, a clock that is right), snow in winter, a power cut when a wire is hit too
  hard. Things a real street would do, never an effect over the picture.
- **The room answers the tool** (Tuner): the clocks already in the picture react to what sounds.
  In silence the room is exactly its picture (the clocks tick).
- **People are people**: scanned bodies (MakeHuman) in real clothes for a December evening,
  walking the way somebody once walked (motion capture), mostly against the light. They are
  filmed inside the traced scene, so the shops light them and the road mirrors them. Nobody
  fades in or out (you leave behind a corner) and nobody stands frozen: whoever waits shifts,
  looks round, turns a page. A shadow behind a curtain is somebody doing something you can read
  from the outline: a guitar, a cup of tea.
- **Motion answers the visitor, and the site has more of it since Dec 19 2026 (Ben asked for
  more, and more drastic).** Landing: a shop you point at lights up and
  something of it moves, the wires ring, the record can be thrown, a cat looks up from a sign,
  Fuji takes you up to the roofs, and a click walks you in through the door while everybody
  walks on. The street has a morning, a closing time, umbrellas and snow that stays. Tool pages:
  the title and instrument rise in on load, the notes come in on scroll (`site.css`), the
  tuner's needle swings across on load, fretboard notes pop in from the nut, songbook covers
  rise in a wave, Synth Lab's modules cascade in on load
  and a glissando runs up its keys on load, the tools menu's links drop in
  one after another. Then ten more: a songbook cover grows into the open
  album's sleeve (same-page view transition), chord diagrams pop in, the tuner's note jumps when
  it locks in tune, Kana's chart comes in as
  a wave, and on Collection the camera turns to the shelf and the records slide into it
  (and one floor down, where you scroll to, the whole wishlist hangs on a lit wall, fronts to you),
  the artists' shelves come in as you reach them, the year blocks fall into their piles and the gear rises in. A third round (Dec 20): footer links draw
  their underline; Synth Lab's knobs turn to a loaded preset, the playing step lifts, the
  display flickers on and Panic shakes; a songbook track title flies into the sheet, chord
  names roll on transpose and segmented controls get a sliding thumb; the tuner's strings
  light in order and its ♭/♯ marks pulse faster the further out; fretboard notes shrink away; Tone Match's knobs idle while it waits; Kana's
  score counts up and a kana you point at is written in stroke order. Dec 22: the tuner's strings run through their buttons and swing while their tone rings or
  you play them. A playing tab has a column of the accent running through it and each number
  jumps as it's plucked; a stretched wave springs back when you let go. Dec 23: a strummed chord diagram's strings swing from the finger to the bridge,
  a bent string springs back, and a well-written kana gets a seal. A fifth
  round (also Dec 23): Kana's chart bends stroke by stroke into the
  other script; a songbook album is a gatefold sleeve that opens in 3D (downwards on a phone)
  and folds shut; Synth Lab's rack is a heavy block that turns a quarter to
  the next synth; Tone Match's cable runs from the guitar through the blocks to the speaker and
  lights each one it reaches. A sixth round (also Dec 23): the fretboard tilts back and a scale falls towards you; a guitar in Collection comes
  apart into its parts and can be turned; Synth Lab's waves pile up into a landscape of lines
  behind the live one; changing key slides the fingers in a chord diagram, or slides a capo on;
  a tuner string tuned below standard hangs slack and pulls tight with a tremble; a right answer
  in Kana dissolves like ink in water into the next character. A seventh round (also Dec 23), things
  with weight: the landing's record can be thrown at the strings and rolls home; sand on the
  tuner's ground jumps into a figure per string. An eighth round (also Dec 23), where a whole
  thing moves as one, with weight and without loose particles: the big kana turns in
  space and closes from the front; the record wall bends into a globe you can spin; Tone
  Match's speaker pushes air that shakes the words nearest to it; another root slides the
  notes along the neck and the strings bend with them.
  Scroll-in moves (`animation-timeline: view()`) end at `entry 100%`: a later end leaves a page's last row half faded, because it can't
  scroll any further. Everything is `transform`/`opacity`, 1:1 where it follows the scroll,
  presses scale to 0.97. Springs where something is dragged or follows the pointer (a record
  taken off Collection's shelf). Respect `prefers-reduced-motion`, `prefers-reduced-transparency`
  and `prefers-contrast`.

## The mark

None. The home link is the name alone, and the favicon is a plain record.

## Pages

- **Landing (`index.html`):** one screen, the street, with eight shops as links and one line of
  text. Pointing shows a card with the tool's name and what it does. On a phone you swipe along
  the street; the first tap shows the card, the second goes in.
- **Tool pages:** one sticky bar: the `.tbar` sits inside the site bar (on phones it scrolls
  away and has no material, so the title sits on the ground):
  the tool's name on the left, the switches that change the whole tool on the right as
  segmented controls (`.seg-ctl`, pressed segment `#636366`) and filled selects. The
  instrument itself fills the first screen; how-to notes sit at the bottom in a `.tnotes`
  grid. The object is a render (`images/stage/<shop>/`), its loose parts (knobs, faders, pedals)
  are pictures from `images/things/`, all under live HTML; no fake model labels or decorative LEDs. An LCD
  readout may stay uppercase: it's a real instrument display.
- **Songbooks:** the albums stand face out in a case; the one you take comes along to the table and
  opens there. The chord sheet is its page, on paper; Dark gives the old dark sheet.
- **Collection:** keeps its own sticky nav under the global bar; see
  `.impeccable/surfaces/collection-index-html.md`.
