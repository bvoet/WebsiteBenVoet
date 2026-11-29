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
History: rack, pale catalogue and loud label catalogue all rejected. 2026-11-29: Ben asked for a from-scratch Apple redesign of the whole site ("forget everything else built"): whole look replaced, tool pages share it through css/site.css.

## Direction contract

THESIS: Present Ben's tools the way Apple presents a product: his name huge on a black stage, the real Synth Lab interface as the hero image, and a grid of tiles that each show the actual tool. It refuses colour-coded catalogues, illustrated stand-ins and card grids of icons.

OWN-WORLD: Black ground, #f5f5f7 ink, #a1a1a6 grey second voice, one accent #2997ff with black text on fills. #1c1c1e tiles at 28px radius, pill buttons and chips, translucent site bar, system type (SF Pro / Segoe UI Variable). Real screenshots from images/tools/ are the only imagery.

STORY: You see "Ben Voet", "Guitarist. Synth tinkerer." and what he is listening to; one button opens Synth Lab. Scrolling settles the Synth Lab shot into place, then six tiles show each tool with an Open link. Below: the signal chain as a spec list and a directory footer.

FIRST VIEWPORT: Site bar (Ben Voet, six tools). Centred: name at 96px, two-tone lead at 30px, accent "Open Synth Lab" pill plus "All six tools ›", the now-playing capsule, then the top of the Synth Lab screenshot.

FORM: seed: none (pinned): "Can you totally redesign the landing page from the ground up using that skill", "redesign from the ground up forget everything else built", answers "Dark and bold", "System font", "Whole look", "Whole site". Signature interaction: the hero shot tilts up and settles as it scrolls in (animation-timeline: view()), tiles rise into place, press feedback on pointer-down everywhere. Motion grammar: scroll-linked and press-driven only; off under reduced motion.

TYPE: System stack, Display family 20px and up, Text family below; tracking -0.04em at the hero to -0.01em in body.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
