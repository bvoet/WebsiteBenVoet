---
version: 1
slug: "index-html"
primary_target: "index.html"
related_targets: ["lab/index.html","songx/index.html","dylanchords/index.html","tuner/index.html","fretboard/index.html","kana/index.html","lol/index.html"]
---

# Landing page (index.html) and the tool pages that wear its sleeves

Mode: Experience. The tools are records; the turntable leads from the first viewport.
Audience: Ben and friends, coming back to open a tool. Job: reach the tool in one click (a track, the Play key, or the site bar).
Content kept: name + lead, now-playing (js/now-playing.js ids and is-playing / has-progress / is-long hooks unchanged), the tools with their real descriptions and feature tracklists, credits, GitHub, Last.fm, share-link redirect script.
History: rack, pale catalogue, loud label catalogue, glass round, flat tile launcher rejected. 2026-11-30 record crate in a walnut cabinet. 2026-12-09: Ben asked to replace the cabinet with a turntable whose needle moves to the track in the list, in a more professional theme with crisp motion; he chose the Braun hi-fi direction and wants to see both switching models (album-per-tool with a sleeve shelf, and one record with every tool as a track).

## Direction contract

THESIS: The landing page is Ben's record player. The album on the platter is a tool; its tracklist is what the tool does, and the tonearm swings to the groove of the track you point at. It refuses the hero template, the tile grid and the crate-as-carousel.

OWN-WORLD: Braun hi-fi, late 60s (PS 500 / SK 4 lineage) in a dark listening room: an off-white enamelled plinth, brushed aluminium platter ring and arm, black vinyl with visible track bands, a precise lowercase grotesk (Schibsted Grotesk) with tabular figures, hairline rules, small keys. Colour is functional only: the album's accent lights the start key, the active track and the primary action; the room keeps a faint tint of it. Sleeves stay loud, the shell stays quiet. No glass, no glows, no wallpaper.

STORY: Ben's name, one line, what he is listening to now. On the platter: the current album's title, line and tracklist; point at a track and the needle moves to its band. Switch albums from the shelf of sleeves (or keys / swipe): the arm lifts and parks, the record slides off, the next one slides out of its sleeve onto the platter, the arm drops on A1. Click a track or Play to open the tool. Below: credits, footer.

FIRST VIEWPORT: Site bar. Left ~36%: name + lead, now-playing row, album meta line, title 40-52px, line, tracklist rows (side number, name), Play key. Right ~64%: the turntable seen from above, ~760px wide, the album's sleeve lying under its left edge, a shelf of seven mini sleeves beneath. Phone: name, now playing, turntable full width, shelf, tracklist.

FORM: seed: none (pinned): "Vervang rechts de record cabinet door een vinylspeler met een plaat erop. Als de gebruiker door de features heen gaat, moet de naald van de speler per feature verplaatsen naar de bijbehorende track in de lijst links"; theme answer: "Braun hi-fi". Signature interaction: tonearm geometry solved per band radius, CSS-transition swing that retargets mid-flight, lift shadow, record swap choreography ~1.2s.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
