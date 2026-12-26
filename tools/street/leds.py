# lamps on the modular wall: small, bright, saturated blobs
from PIL import Image, ImageDraw
import json
a=Image.open('out/png/in-lab.png').convert('RGB'); W,H=a.size; p=a.load()
def kind(c):
    r,g,b=c; m=max(c); n=min(c)
    if m<150 or m-n<90: return 0
    if r==m: return 2 if g>.62*r else 1
    return 3 if g==m else 0
S={}
for y in range(85,445):
    for x in range(225,1600):
        k=kind(p[x,y])
        if k: S[x,y]=k
out=[]
while S:
    s,k=S.popitem(); st=[s]; b=[s]
    while st:
        x,y=st.pop()
        for dx in(-1,0,1):
            for dy in(-1,0,1):
                q=(x+dx,y+dy)
                if q in S and S[q]==k: del S[q]; st.append(q); b.append(q)
    xs=[q[0] for q in b]; ys=[q[1] for q in b]; w=max(xs)-min(xs)+1; h=max(ys)-min(ys)+1
    if 5<=len(b)<=60 and 3<=w<=9 and 3<=h<=9 and len(b)>.55*w*h: out.append((sum(xs)//len(xs),sum(ys)//len(ys),k))
out.sort(); print(len(out)); json.dump(out,open('out/leds.json','w'),separators=(',',':'))
d=ImageDraw.Draw(a)
for x,y,k in out: d.ellipse((x-9,y-9,x+9,y+9),outline=('','#f0f','#ff0','#0ff')[k] or '#fff',width=2)
a.crop((200,80,1600,460)).save('out/leds.png')
