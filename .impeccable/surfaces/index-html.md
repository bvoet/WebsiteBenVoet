---
version: 1
slug: "index-html"
primary_target: "index.html"
related_targets: []
---

# Landing page (index.html)

Mode: Experience. The tools are the work and lead from the first viewport.
Audience: Ben and friends, coming back to open a tool. Job: reach the tool in one click.
Content kept: name + lead, now-playing (js/now-playing.js ids unchanged), six tools with their real descriptions, signal chain gear, GitHub, share-link redirect.
History: rack, pale catalogue, loud label catalogue rejected. 2026-11-29: Apple redesign shipped, then a glass round (blob wallpaper, glass on everything, fake Mac window frames, pointer glow) was rejected as "so AI". Ben chose "Apple, done right" with all six tools on the first screen.

## Direction contract

THESIS: A launcher in Apple's restraint: all six tools on the first screen as tiles that show the real interface, nothing decorative between the visitor and a tool. It refuses gradient wallpapers, glass panels, fake window chrome, cursor glows and the centred name-plus-two-pills hero.

OWN-WORLD: Flat #000 ground, #161617 tiles at 18px radius with no border or shadow, #f5f5f7 ink, #a1a1a6 grey (the shared --muted token every tool page uses), one accent #2997ff for links and the one button. The only translucent surface is the sticky 48px nav bar. Screenshots sit flush in the tiles, cropped off the tile's bottom-right edge with a 10px top-left radius. System type.

STORY: Ben's name and one line, what he's listening to, six tools to open. Below: Synth Lab at full size with what it does, then the signal chain as a spec table, then a one-line footer (copyright, GitHub, Last.fm).

FIRST VIEWPORT: Nav bar. Left-aligned intro row: "Ben Voet" 56px and a one-line lead; now-playing as a compact flat row on the right. Then a 4-column tile grid, two rows: Synth Lab (2 wide), SongX, Tuner / Kana, Matchups, Fretboard (2 wide). All six fully visible at 1440x900. On a phone the six become a 2 x 3 grid of the same tiles (names only, screenshots at 0.45 scale), all visible on the first screen, with now playing moved below them. A grouped list was dropped: at thumbnail size the screenshots stop reading as the tools.

FORM: seed: none (pinned): "Apple, done right" (keep the Apple feel, the restrained version: flat black, big real screenshots, no effects), first screen "All six tools". Signature interaction: tiles press to 0.98 on pointer-down; on hover the screenshot slides 6px up-left out of its crop. No scroll-linked motion.

TYPE: System stack (pinned), Display family 20px and up; tracking -0.03em at 56px, -0.01em body.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
