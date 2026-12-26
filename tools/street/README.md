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
| `street.py -- 1` | `work/street.blend`: everything, people included |
| `shoot.py -- groups 128 160` | one picture per lamp group (0 sky, 1 to 8 the shops, 9 the street) |
| `shoot.py -- depth 1 100`, `-- wet 16 100` | how far away everything is, and what is wet |
| `shoot.py -- rooms 128 100` | the inside of every shop (cameras in `rooms.json`) |
| `cast.py -- walk 0 - 72` (0 to 5) | a walker: 24 frames of one stride |
| `cast.py -- bike 0 - 72`, `crow 0 - 48`, `train 0 - 160`, `taxi 0 - 96` | the rest of the traffic |
| `pack1.py -- lights check depth walk bike crow train taxi rooms` | PNGs and sheets in `work/out/png` |

Then, with ordinary Python and Pillow: `python work/publish.py <repo>`. Bump the images' `?v=`
afterwards (`js/street.js`, `index.html`, `css/site.css`).

`windows.webp`, the shadows behind the curtains upstairs, still comes from the first street's own
tracer (`tools/street/figure.py` in commit 5af1ada).

Units are metres: x to the right, y up, z away from you, the row of shops at z = 14.

## What it's made with

- Models and materials: Poly Haven and ambientCG, both CC0.
- People: MakeHuman / MPFB, whose bodies, clothes, hair and skins are CC0.
- Walks: the data used in this project was obtained from mocap.cs.cmu.edu. The database was created
  with funding from NSF EIA-0196217.
