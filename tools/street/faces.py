# the Tuner room without hands, only the clock faces kept: work/out/tuner-blank.png + clocks.json -> tuner-faces.webp (python faces.py, from work/)
import json
from PIL import Image, ImageDraw
W='out/'
cl=[c for c in json.load(open(W+'clocks.json')) if tuple(round(v) for v in c[:2]) not in ((309,189),(661,185))]
src=Image.open(W+'tuner-blank.png').convert('RGB'); m=Image.new('L',src.size,0); d=ImageDraw.Draw(m)
import math
for c in cl:
    x,y,rx,ry,ux,uy=c[:6]; d.polygon([(x+(rx*math.cos(a)+ux*math.sin(a))*192,y+(ry*math.cos(a)+uy*math.sin(a))*192) for a in [k*math.pi/30 for k in range(60)]],fill=255)
out=Image.new('RGB',src.size,(200,180,130)); out.paste(src,mask=m); out.save(W+'tuner-faces.webp',quality=86,method=6)
