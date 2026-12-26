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
| `cast.py -- crow 0 - 48`, `train 0 - 160` | the birds, the train (its walkers, bicycle and taxi aren't used any more) |
| `pack1.py -- lights check depth crow train` | PNGs and sheets in `work/out/png` |
| `play.py -- -` (on `street.blend`) | `work/play.blend`: everybody, 576 frames that come round; or only the names you give, in `play_test.blend` |
| `roll.py -- set` (on `play.blend`), then `-- film 0 576 48` | the empty street and the film, as EXR; about 11 s a frame, goes on where it stopped |
| `reel.py -- pack 0 576`, then `-- cut cast.mp4 1600 HIGH 0 576` | the frames matched to the light images, with who is where under them, and the video (`cast-s.mp4` at 1200) |
| `look.py -- out.png 1.2 a.exr b.exr` | develops a few frames to look at |

`street.blend` has to be the same for the light images and the film, and `v0.exr` (the empty
street) is what the film is matched with: delete `out/match.npz` after a new one.

Then, with ordinary Python and Pillow: `python work/publish.py <repo>`. Bump the images' `?v=`
afterwards (`js/street.js`, `index.html`, `css/site.css`).

Units are metres: x to the right, y up, z away from you, the row of shops at z = 14.

## What it's made with

- Models and materials: Poly Haven and ambientCG, both CC0.
- People: MakeHuman / MPFB, whose bodies, clothes, hair and skins are CC0.
- Walks: the data used in this project was obtained from mocap.cs.cmu.edu. The database was created
  with funding from NSF EIA-0196217.
