---
version: 1
slug: "tone-index-html"
primary_target: "tone/index.html"
related_targets: ["css/tone.css","js/tone.js"]
---

# Tone Match (tone/index.html)

Mode: Operate. Ben, at a desk or with a phone next to the gear, turns a song or a described sound into settings for one device at a time (Mustang Micro Plus or GP-200).
Audience and job: Ben and friends; type the tone, pick the guitar, read the chain, set each block's knobs.
Content kept: the question form (song or sound, guitar select, examples), Gemini's answer (title, summary, on the record, guitar advice, per-device blocks with model, based-on, unsure flag, params, notes; tips), recent answers, the footer notes, the Worker contract.
Constraint from Ben (2026-12-14): the black panels on the light page looked wrong; settings stay on paper. One device at a time. Desktop and phone equally.

## Direction contract

THESIS: The answer is the chosen device's signal chain drawn as one cabled row of paper blocks; pick a block and its knobs open large below it. It refuses two dark dashboard panels side by side.

OWN-WORLD: Obi Pressing as on every page: coated paper (#f7f7f4) tiles with 2px ink edges on insert grey (#e2e2de), a 6px ink cable through the chain, the selected block lifted and printed on the obi brown (#9a5a2c) with white type, empty slots dashed, knobs as solid ink caps with a paper pointer (gain in brown) like the sleeve, M PLUS 1 with tabular values. No ink-block panels.

STORY: Ben types a song or a sound and picks his guitar; sees the tone's title and summary; picks Mustang or GP-200; reads the chain left to right; taps each block and sets its knobs from the large dials; the side column says what was on the record, how to set the guitar, and tips.

FIRST VIEWPORT: Desktop 1440: site bar; one question row (input, guitar select, brown Find button); head with the answer title and summary left, the two device tabs right, on a 2px rule; then 1fr / 340px: the cabled chain with the selected block lifted, under it the detail panel with 72px knobs and the block note; right, On the record, Guitar, Tips. Phone 390: question stacked, tabs full width, the chain a vertical cable of compact blocks, the detail panel under it, notes after.

FORM: The signal chain, position 3 on my ordered list, dealt lead; seed:3bee9d8d78b94d81. Signature interaction: selecting a block lifts it off the cable and the detail knobs turn to their positions with a strong ease-out. Motion grammar: strong ease-out, print stays flat, nothing glows.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
