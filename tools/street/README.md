# The street, in 3D

The pictures in `images/street/` come out of these scripts: Blender (Cycles, no window) builds the
street from code and path traces it. Nothing here runs on the site, and the downloads aren't in the
repo.

## Setting up

A folder of its own, next to the repo:

```
street-3d/
  app/blender-5.2.6-windows-x64/   Blender, unzipped, with the MPFB add-on installed
  dl/polyhaven, dl/ambientcg       scans and materials (CC0)
  dl/packs                         MakeHuman asset packs: system, hair01, shirts01, pants01, skirts01, suits01, shoes01, skins01, skins02
  dl/cmu                           walks, as BVH: 07_01 07_12 08_01 08_04 16_15 16_33 35_01
  work/                            these scripts
```

## Running

From `street-3d/`, each as `blender -b [scene.blend] -P work/<script>.py -- <arguments>`:

| Script | Makes |
|---|---|
| `art2.py`, `fuji.py` | `work/art`: signs, posters, the eroded Mount Fuji |
| `street.py -- 0` | `work/street.blend`: everything but the people |
| `shoot.py -- groups 128 160` | one picture per lamp group (0 sky, 1 to 8 the shops, 9 the street) |
| `shoot.py -- depth 1 100`, `-- wet 16 100` | how far away everything is, and what is wet |
| `ENDS=1 OUT=walkset.blend street.py -- 0`, then `OUT=walk.blend play.py -- customer,reader,queue0,queue1,queue2,queue3,teacher,watchmaker,engineer,seller,buyer,tea,player` | the street with its ends built shut and doors that slide |
| `walk.py -- <shop> 0:54:1 40` | the walk into a shop, 54 frames, about 9 s each; ends on the view the tool page shows |
| `walkback.py` | after `walkpack.py`: the same films backwards, for walking out (`out-<shop>.mp4`) |
| `faces_blank.py`, then `clocks.py` | the Tuner's room with clock faces without hands, and where every clock hangs and what time it shows (`clocks.json`, the list `CLOCKS` in `js/room.js`) |
| `blank.py`, then `python faces.py` | develops that render and keeps only the faces (`tuner-faces.webp`) |
| `python leds.py` | finds the lamps on Synth Lab's wall (`leds.json`, the list `LEDS` in `js/room.js`; look at `leds.png` and drop what is no lamp) |
| `walkpack.py -- <shop>` | develops them, cuts `walk-<shop>.mp4` and takes the last frame as the room (`in-<shop>.png`) |
| `aim.py -- street.json` | where the door is in every walk, for narrow windows |
| `train.py -- 128`, `glow.py -- 256` (on `street.blend`), `trainpack.py -- train`, `trainpack.py -- glow`, `python pack2.py <repo>` | the train in layers that slide past each other (outside, its own lamps, who sits by the windows, what is behind them) and what it lights up as it passes |
| `crow.py -- 40`, `trainpack.py -- crow`, `python pack2.py <repo>` | the crow, posed by numbers: landing (its feet touch at frame 27), taking off, one beat of the wing, looking about, cawing |
| `shelf.py -- 64 2 bay`, `aisle.py -- plate|white|black 96 2.2` and `aisle.py -- film 0:48:1 40` (both on `walk.blend`), `shelfpack.py -- <repo> [stills] [film]` | Collection's own shelf in the shop: the bay, the blank sleeves in it and the camera's turn to it (`images/shelf/`, `turn` there and `back` for when you leave), about 6 minutes for the stills and 8 for the film. `shelf.py -- 128 2.2` first once, for `front.png` and `shelf.json`. Frame 0 has to be the walk's last frame |
| `aisle.py -- wplate\|wwhite\|wblack 64 2.2`, `wfilm 0:36:1 36`, `wroom 0:37:1 36`, `shelfpack.py -- <repo> wish`, `onepack.py -- <repo> wish w,r` | Collection's second left-wall spine bay for the wishlist (`images/shelf/wish-plate.webp`, `wish-white.webp`, `wish-black.webp`, `wish*.mp4`, `wish-back*.mp4`, `back-wish*.mp4`), reusing `bay.blend` translated down the aisle with the shop's own records on both sides. |
| `stage.py -- <shop> film 0:48:1 40`, `look`, `side`, `plate[-<name>] 96 <pixels per mm>` (on `walk.blend`), `stagepack.py -- <repo> <shop> .62 stills film [look=<place>] [side=<place>]` | the thing in the shop that is the tool, and the camera's way to it (`images/stage/<shop>/`). `stage_<shop>.py` holds the scene: K0 the camera you come in with, K1 the one at the tool (D metres from a plane W wide), P2 a second place. `film` is room to K1, `look` K1 to P2, `side` room to P2. A name with a dash uses the part before it (`lab-fm2` is `stage_lab.py`). The same numbers are in the page's `createStage()`, in millimetres. About 6 minutes a film, 1 to 2 a still. First `film 0:1:1 24` and `diff0.py -- <shop>`: the first frame must be the room's picture. `axesave.py` puts the Thinline in a file for `stage_fretboard.py` |
| `onbench.py -- 128 [names]`, `python benchpack.py <repo> [names]` | the things on the tool pages (`images/things/`): benches, knobs, keys, frets, the meter, pedals, sleeves. `gear-vox` and `gear-gp200` go to `images/gear/` by hand (1200 px). The last part is Concerts: blank bills, tape, a setlist, the boards and the stage floor |
| `gig.py -- 320 all`, `python benchpack.py <repo> gig-mic,gig-crowd,...` | the photographs on the bills in Concerts, about 4 minutes; `-- 24 mic 40` for a rough look |
| `pack1.py -- lights check depth` | PNGs in `work/out/png` |
| `play.py -- -` (on `street.blend`) | `work/play.blend`: everybody, 576 frames that come round; or only the names you give, in `play_test.blend` |
| `roll.py -- set` (on `play.blend`), then `-- film 0 576 48` | the empty street and the film, as EXR; about 11 s a frame, goes on where it stopped |
| `reel.py -- pack 0 576`, then `-- cut cast.mp4 1600 HIGH 0 576` | the frames matched to the light images, with who is where under them, and the video (`cast-s.mp4` at 1200) |
| `states.py -- snow\|shut\|morning 256 100`, then `statepack.py` | the street under snow, with its shutters down and in the morning (`lying`, `shut`, `dawn` through `publish.py <repo> states`); with `SAVE=x.blend` it saves the scene instead |
| `roll.py -- set 0 1 256 100 1 m`, `film 0 576 40 100 1 m` (on the morning's `play.blend`) | the morning's film (tag `m`, `cast-dawn.mp4`); the tag `r` is the one with umbrellas (`play.py` with its rain, `cast-rain.mp4`). `reel.py` takes the same tag last. The `set` has to keep the sun, or a line shows across the street |
| `seam.py -- work/out/roll/a.exr work/out/roll/b.exr` | do two films show the same people in that frame |
| `TO=walkm walk.py -- <shop> 0:54:1 32 100` (on the morning's `walk.blend`), `lifepack.py -- dawn <shops>` | the morning's walks in and out |
| `rooms.py -- <shop> 48 50 0:120:1`, `lifepack.py -- rooms <shops>` | five seconds of a room; `TO=` another folder, `R=` the number after `room` to pack from |
| `door.py -- <a>-<b> 0:48:1 32`, `lifepack.py -- doors <a>-<b>` | out of one shop and into the next, both ways |
| **In one movement** (Dec 28 2026) | `through.py` holds how fast the camera goes through the spot just inside the door where the walk hands over to the turn (`js/through.js` has the same numbers), so neither film stops there |
| `walk.py -- <shop> 0:46:1 32` | the walk, 1.5 s, to `out/one/`; the morning with `TO=onedawn` on the morning's `walk.blend` |
| `stage.py -- <shop> film\|side 0:37:1 40`, `aisle.py -- film 0:37:1 40` | on to the tool, 1.2 s (`f2-`, `s2-`) |
| `door.py -- <a>-<b> 0:48:1 32` | next door, to `out/onedoor/` |
| `blender -b -P onepack.py -- <repo> walk\|dawn\|turn\|door <name>[,..]` | packs them, both ways, with `-s`; then put the shop in `DONE` (or `DAWN`) in `js/through.js` and `js/site.js` |
| `aim.py -- street.json` | again after the path has changed |
| `roof.py -- up 0:84:1 48 100`, `stay 0:192:1 40 100`, `lifepack.py -- roof up\|stay` | the climb to the roofs and what goes on up there |
| `record.py -- 0:130:1 96 100` (on `walk.blend`), `lifepack.py -- record -` | the shopkeeper who puts a record on, and where the sleeve's corners are (`corners.json`) |
| `cast.py -- cat 0 41 400`, `catpack.py` | the cat, 41 frames in a row |
| `node axe_out.mjs <repo>/js/gear-art.js axe.json`, `pano.py`, then `STEP=2.5 axe.py -- natural turn:0:144:1 56 1600` | the Telecaster Thinline: its outlines out of `js/gear-art.js`, the record shop all round it as its light, and 144 pictures of a turn (4 to 8 s each). `natural` can be sunburst, blue, red or white; `ANG=8,24` gives single angles, and `close,back,head` other views |
| `lp.py -- ebony turn:0:144:1 72 1600` (`STEP=2.5`), `python axepack.py ebony lespaul <repo>` | the black Les Paul with its Bigsby, on `axe.py`'s bench: the top's carve comes from how far a spot is from the rim. Frame 000 turned a quarter is `lying.webp`, the picture in the list |
| `python axepack.py natural thinline <repo>` | the turn for the site, `images/gear/thinline/`, and `s/` with every other one, smaller, for phones |
| `apart.py -- natural\|ebony all 48 1280`, `python apartpack.py natural thinline\|ebony lespaul <repo>` | a guitar coming apart from the picture it rests at, then apart all round; its real cavities, pots and pickups are in there. `<finish>.json` holds the names' places, which go into `parts` in `js/gear-turn.js` |
| `look.py -- out.png 1.2 a.exr b.exr` | develops a few frames to look at |

`street.blend` has to be the same for the light images and the film, and `v0.exr` (the empty
street) is what the film is matched with: delete `out/match.npz` after a new one.

Then, with ordinary Python and Pillow: `python work/publish.py <repo>`. Bump the images' `?v=`
afterwards (`js/street.js`, `index.html`, `css/site.css`).

Once a film is live, delete its loose frames (the numbered `.exr` and `.png` series in the folders of
`work/out`) and the `.blend1` back-ups: they had grown to 42 GB. Keep the `.blend` scenes, what lies
directly in `work/out`, and the stills (`plate*`, `white`, `black`). The frames of every film up to
Jan 2 2027 are gone, so packing one of those again means rendering it again.

Units are metres: x to the right, y up, z away from you, the row of shops at z = 14.

## What it's made with

- Models and materials: Poly Haven and ambientCG, both CC0.
- People: MakeHuman / MPFB, whose bodies, clothes, hair and skins are CC0.
- Walks: the data used in this project was obtained from mocap.cs.cmu.edu. The database was created
  with funding from NSF EIA-0196217.
