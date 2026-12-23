# Collection (collection/index.html)

Mode: Experience (browse and show off records), with Operate tools behind sign-in.

Direction (Dec 18 2026, chosen by Ben after two rejected rounds): "like Apple would do".
The rest of the site then took this look (see DESIGN.md); this contract holds for every
page, with each tool's own system colour in place of the red.

## Contract

- Ground pure black `#000`; text `#f5f5f7`, secondary `#a1a1a6`; tiles `#161617` / `#1c1c1e`.
- One accent, Apple Music red `#fa2d48`: artist names in sheets, gear categories, rings.
  Links and primary buttons are system blue `#2997ff`.
- Type: `-apple-system` / SF Pro, Inter from Google Fonts elsewhere. Large headings tight
  (-0.03em), sentence case with a full stop ("By artist."). No all-caps labels.
- Translucency only on the sticky nav. Flat grounds, no gradients as decoration, no glows.
- The hero element is the cover flow. Motion is spring-driven (damping ratio + response),
  interruptible, with momentum projection and rubber-banding; a record's cover morphs into
  its sheet and back. Section reveals happen once. Reduced motion: no springs, no spin.
- The flow has one other state, By colour: every cover edge to edge as one wall, red round to
  black, named in a strip at the foot of the window. The covers fly between the two.
- Covers from the Cover Art Archive; a record without one gets a paper placeholder with
  its title, never an empty box.
- Private fields (serials, notes, maintenance, problems) only appear signed in.
