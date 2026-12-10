---
version: 1
slug: "index-html"
primary_target: "index.html"
related_targets: ["lab/index.html","songx/index.html","dylanchords/index.html","tuner/index.html","fretboard/index.html","kana/index.html","lol/index.html"]
---

# Landing page (index.html) and the tool pages that wear its sleeves

Mode: Experience. The tools are records; the pressing and its turntable lead from the first viewport.
Audience: Ben and friends, coming back to open a tool. Job: reach the tool in one click (a track, the catalogue action, or the site bar).
Content kept: name + lead, now-playing (js/now-playing.js ids and is-playing / has-progress / is-long hooks unchanged), the tools with their real descriptions and feature tracklists, the seven sleeves in images/covers.svg, credits, GitHub, Last.fm, share-link redirect script.
History: rack, pale catalogue, loud label catalogue, glass round, flat tile launcher rejected. 2026-11-30 record crate. 2026-12-09 Braun hi-fi turntable (needle moves to the track you point at; album-per-tool with a sleeve shelf kept, one-record variant dropped). 2026-12-10: Ben asked for a total visual makeover from zero, tool interfaces included; keep the needle mechanic, redraw everything else; his one stated deal-breaker is the AI-template look (cream + serif, neon on black, glass and gradients). He picked Obi Pressing from the roll.

## Direction contract

THESIS: Every tool is a Japanese pressing: its loud sleeve held by a paper obi in the tool's colour that carries the title in katakana and Latin, the catalogue number and the tracklist; the needle still finds the track you point at. It refuses the dark music-app room, the hero template and the card grid.

OWN-WORLD: 1970s Japanese LP pressing on its printed insert: cool coated-white paper (#f7f7f4) on a neutral insert-grey ground (#e2e2de), solid ink (#121212) for type, 2px ink rules and the hardware blocks (synth panels, LCDs, fretboard neck), each tool's obi a full flat field of print ink (orange, yellow, blue, green, violet, pink, red). One family, M PLUS 1, sets kana and Latin alike, heavy for obi titles, tabular figures for numbers. No serif, no cream, no glow, no glass, no gradient; the sleeves keep their own art.

STORY: The visitor sees Ben's name, what he is listening to, and a pressing on the table: the sleeve with its obi, the tracklist printed on the obi's flap, the record on the turntable. Point at a track and the needle swings to its band; switch pressings from the shelf, keys or a swipe; click a track or the catalogue action to open the tool, whose page wears the same obi.

FIRST VIEWPORT: Site bar: paper with a 2px ink rule, "Ben Voet" left, tool names right, the current one on its obi colour. Desktop 1440: left ~45%, the sleeve ~560px square, the obi field over its left fifth with vertical katakana, Latin name and catalogue number BV-100n; the obi flap (paper, ink-ruled) overlaps the sleeve's lower right with the album title, line and tracklist rows (A1 side number, name), active row filled with the obi colour, then the "Open <tool>" action on the obi colour. Right ~50%: h1 "Ben Voet", lead and the now-playing row, the turntable drawn as flat print (paper plinth, ink outline, black vinyl, ink arm) ~600px wide, the shelf of seven mini sleeves each with its obi sliver. Phone 390: bar, name and now playing, a sticky band with the small obi'd sleeve and the turntable side by side so the needle stays visible, then the flap's tracklist (first tap moves the needle, second opens), shelf.

FORM: Obi Pressing, my top grounded candidate (the pick), seed:98ff1b884c7a6157. Signature interaction: tonearm geometry solved per band radius, swing that retargets mid-flight. Authored moment: on a pressing swap the obi slides off the old sleeve, the record leaves the platter, the new sleeve arrives and its obi slides back on with the new title as the arm drops on A1. Motion grammar: strong ease-out, print stays flat, nothing glows.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
