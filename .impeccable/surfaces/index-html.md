---
version: 1
slug: "index-html"
primary_target: "index.html"
related_targets: ["lab/index.html","songx/index.html","tuner/index.html","fretboard/index.html","kana/index.html","lol/index.html"]
---

# Landing page (index.html) and the tool pages that wear its sleeves

Mode: Experience. The six tools are the records; the crate leads from the first viewport.
Audience: Ben and friends, coming back to open a tool. Job: reach the tool in one click (front record, or any link in the site bar).
Content kept: name + lead, now-playing (js/now-playing.js ids and is-playing / has-progress / is-long hooks unchanged), six tools with their real descriptions, signal chain gear (as album credits), GitHub, Last.fm, share-link redirect script. The separate Synth Lab feature section folds into Synth Lab's liner notes.
History: rack, pale catalogue, loud label catalogue, glass round (blob wallpaper, glass everywhere, fake window chrome, glows: "so AI") and the flat "Apple, done right" tile launcher all rejected. 2026-11-29: Ben asked to rebuild the visual layer from scratch as a vinyl cabinet.

## Direction contract

THESIS: The site is Ben's record crate. Each tool is an album with its own designed sleeve; you flip through the crate and the record standing up front shows its cover and liner notes. It refuses the tile grid, the launcher-of-screenshots and every hero template.

OWN-WORLD: A dark listening room whose flat ground takes a deep tint of the front album (Apple Music's lesson: the room follows the record). Six loud SVG sleeves, each its own era (70s electronic, folk-rock silkscreen, modernist jazz, op-art, city pop, heavy metal); the shell around them stays quiet: Hanken Grotesk, warm off-white ink, one accent that is always the current album's colour, no glass panels, no glows, no gradients behind the page. Vinyl is real black vinyl with grooves and the album's centre label.

STORY: Ben's name, one line, what is on his turntable now. Flip the crate to see six records; the front one's liner notes give the title, a line, a tracklist of what the tool does. Click it: the vinyl slides out and the tool opens. Below: credits (guitars, effects, amp, code), footer.

FIRST VIEWPORT: Site bar (Ben Voet left; six mini sleeves with names right). Left column ~38%: name + lead, now-playing row, then liner notes of the front record (title 48-64px, line, numbered tracklist, Play link). Right ~62%: the crate in perspective, standing in a walnut record cabinet (Ben's choice 2026-11-30: lit rims, sides rising to the back, brass label holder, tapered legs; front wall no higher than the records' bottom edge), front sleeve ~440px dressed as a card jacket (sheen, ring wear, lit top edge, paper inner sleeve) with its disc lifted up and out of the open edge, the records behind showing their top edges; a flipped record tips toward the viewer and comes to rest behind the crate's front wall, so the front cover is always whole (changed after the finish review: a resting sliver of flipped sleeves read as an unreadable band and clipped bottom wordmarks). Phone: crate on top (~78vw sleeve), liner notes below, horizontal swipe.

FORM: seed: none (pinned): "can you make it like a vinyl cabinet where all the features are albums (so design album like covers) and you cycle through them with the selected one showing the cover art, the same feeling as flipping through a record cabinet"; answers: "Eclectic crate", "Pull it out, then open", "Each page wears its sleeve". Signature interaction: the 3D crate flip driven by one continuous position (drag 1:1, wheel and trackpad, arrows, spring snap, interruptible); clicking the front sleeve pulls the vinyl out, then navigates, the sleeve morphing into the tool page's header sleeve via a cross-document view transition where supported. Tool pages: the album's sleeve and colour in a compact header, accent and room tint from the album; Synth Lab keeps its rack at the top (sleeve stays compact).

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
