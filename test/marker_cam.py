# Makes the fake camera films for test/battle.py: the siege marker standing in the pictures of /tmp/camL.mjpeg and /tmp/camP.mjpeg, close enough to plant a charge and from a few metres away.
import io,re
from PIL import Image,ImageDraw
CODE=[re.sub('[^.#]','',l) for l in re.search(r"const CODE = \[(.*?)\]",open('www/js/marker.js').read()).group(1).split(',')]
def first(p):
  d=open(p,'rb').read(); j=d.find(b'\xff\xd8',2)
  while j>0 and d[j-2:j]!=b'\xff\xd9': j=d.find(b'\xff\xd8',j+2)
  return Image.open(io.BytesIO(d[:j if j>0 else None])).convert('RGB')
m=Image.new('RGBA',(850,850),'white'); d=ImageDraw.Draw(m); d.rectangle([75,75,774,774],fill='black')
for y,l in enumerate(CODE):
  for x,c in enumerate(l):
    if c=='#': d.rectangle([175+x*100,175+y*100,274+x*100,274+y*100],fill='white')
for tag in 'LP':
  im=first(f'/tmp/cam{tag}.mjpeg'); W,H=im.size
  for name,k,cy in (('near',.3,.56),('far',.05,.6)):          # k: side of the black square as a share of the short side
    s=round(k*min(W,H)*8.5/7); o=im.copy(); t=m.resize((s,s),Image.LANCZOS).rotate(1.5,Image.BICUBIC,expand=True); o.paste(t,(W//2-t.width//2,round(H*cy)-t.height//2),t); b=io.BytesIO(); o.save(b,'JPEG',quality=92); open(f'/tmp/cam_tower_{name}_{tag}.mjpeg','wb').write(b.getvalue()*40)
