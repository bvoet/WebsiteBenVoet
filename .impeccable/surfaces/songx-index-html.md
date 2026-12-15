---
version: 1
slug: "songx-index-html"
primary_target: "songx/index.html"
related_targets: ["dylanchords/index.html"]
---

# Songbooks: SongX (songx/index.html) and Dylanchords (dylanchords/index.html)

Mode: Operate. Ben and friends open a song to play it, on a phone or a laptop equally.
Job: find a song (album, A–Z, search, tuning) and play from its sheet: transpose, auto scroll, text size, dark sheet, copy, print, chord diagrams.
Content kept: songs.json / albums.json, every control and filter, routes (?song=, ?album=, #id), chord pop-up. Removed at Ben's request (2026-12-15): logos, intros, community links, quotes, per-song "Submitted by / Tabbed by"; one source line stays in the footer. Both pages are paper by default (Dylanchords was always dark); a Dark button turns only the song sheet into the ink block.
Shared stylesheet css/songbook.css on top of site.css; body.t-songx yellow, body.t-dylanchords blue.

## Direction contract

THESIS: An album opens like the insert inside its sleeve: the sleeve and its A/B tracklist on the left, the chosen song's sheet beside it, so you move from track to track without going back. It refuses the centred logo hero, the dark archive and the grid-of-cards songbook.

OWN-WORLD: Obi Pressing as on every tool page: paper #f7f7f4 on ground #e2e2de, 2px ink rules, M PLUS 1 for the shell, Anonymous Pro only for the sheet, the album colour as a flat field (SongX #f5b800 with black ink, Dylanchords #1f4fd8 with white) on the active track, active tab and the primary control; chord names in --c-ink; dark sheet is the ink block with chords in --lit.

STORY: The visitor sees the songbook's pressing and the albums as sleeves, picks one, sees the sleeve and its tracklist, taps a track and reads its sheet with diagrams for its chords; the next track is one tap away in the same list.

FIRST VIEWPORT: Song open at 1440: site bar; a thin finder row (search, Albums/A–Z, filters); left 360px the album sleeve, title, year and ruled tracklist with A1/B1 numbers, the song's row on the album colour; right a paper sheet: title 40px, album · year · side, tuning and capo chips, a sticky control strip (transpose − 0 +, reset, auto scroll on the album colour, A− A+, dark, copy, print), a row of drawn chord diagrams, then the sheet. Overview: band with the pressing (obi kana + BV number), title and count, the finder, the sleeve grid. Phone: tab bar at the bottom; the sheet full width under a compact album line, controls in one sticky row.

FORM: The record insert, position 4 on my ordered list (the dealt lead, THE ROLL), seed:8e3fd8bde5f88af8. Signature interaction: the tracklist moves from the main column into the left column beside the sheet when a track opens, and the active row carries the album colour. Motion grammar: strong ease-out, print stays flat, only the sleeve holds depth.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
