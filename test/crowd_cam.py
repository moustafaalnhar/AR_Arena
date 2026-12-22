# Makes /tmp/camCrowd.mjpeg for test/battle.py crowd: three people in clearly different clothes, side by side, from the picture in /tmp/camC.mjpeg.
import io
from PIL import Image
d=open('/tmp/camC.mjpeg','rb').read(); j=d.find(b'\xff\xd8',2)
while j>0 and d[j-2:j]!=b'\xff\xd9': j=d.find(b'\xff\xd8',j+2)
im=Image.open(io.BytesIO(d[:j if j>0 else None])).convert('RGB'); o=Image.new('RGB',(1280,720)); p=im.crop((70,440,650,960)).resize((427,383)); bg=im.crop((70,440,650,960)).resize((1280,720)).crop((0,0,1280,120))
for i,h in enumerate((0,95,165)):
  a,s,v=p.convert('HSV').split(); q=Image.merge('HSV',(a.point(lambda x:(x+h)%256),s,v)).convert('RGB'); o.paste(q.resize((427,170)).crop((0,0,427,170)),(i*427,0)); o.paste(q,(i*427,170)); o.paste(q.crop((0,360,427,383)).resize((427,167)),(i*427,553))
b=io.BytesIO(); o.save(b,'JPEG',quality=93); open('/tmp/camCrowd.mjpeg','wb').write(b.getvalue()*40); o.save('/tmp/fe/crowd.png')
