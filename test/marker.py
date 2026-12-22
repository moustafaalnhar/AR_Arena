# findMarker in a real browser: a 1920x1080 video in which a person-size scene holds the marker at growing distance, with the phone moving. Also vision.box.
import asyncio,subprocess,base64,sys,os
from playwright.async_api import async_playwright
PH=sys.argv[1] if len(sys.argv)>1 else '/tmp/building.jpg'; ME=sys.argv[2] if len(sys.argv)>2 else '/tmp/v0.png'
async def main():
  s=subprocess.Popen(['python3','-m','http.server','8128','-d','www'],stdout=-3,stderr=-3); await asyncio.sleep(1)
  try:
   async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-proxy-server','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']); g=await (await b.new_context(service_workers='block')).new_page(); g.on('pageerror',lambda e:print('PAGEERR',e)); await g.route('**/js/main.js',lambda r:r.fulfill(body='',content_type='text/javascript')); await g.goto('http://127.0.0.1:8128/')
    uri=lambda f:'data:image/*;base64,'+base64.b64encode(open(f,'rb').read()).decode()
    await g.evaluate("""async ph=>{window.M=await import('./js/marker.js');const load=u=>new Promise(r=>{const i=new Image();i.onload=()=>r(i);i.src=u});window.load=load;M.stats.rest=0;const bg=await load(ph),mk=await load('data:image/svg+xml,'+encodeURIComponent(M.markerSvg().replace('<svg ','<svg width="850" height="850" ')));
      const c=document.createElement('canvas');c.width=1920;c.height=1080;const x=c.getContext('2d');window.C=c;
      window.scene=(px,cx,cy,a=0,squeeze=1,blur=0)=>{x.setTransform(1,0,0,1,0,0);x.filter='none';x.drawImage(bg,0,0,1920,1080);x.translate(cx,cy);x.rotate(a);x.scale(squeeze,1);if(blur)x.filter=`blur(${blur}px)`;const s=px*8.5/7;x.imageSmoothingQuality='high';x.drawImage(mk,-s/2,-s/2,s,s)};
      window.err=(r,px,cx,cy)=>{const mx=r.corners.reduce((s,p)=>s+p.x,0)/4*1920,my=r.corners.reduce((s,p)=>s+p.y,0)/4*1080;return Math.hypot(mx-cx,my-cy)}}""",uri(PH))
    # calls needed for a first find, by size, near the middle and off to the side; then tracking while moving
    print('size px (1080p): calls until found in the middle / near the side',await g.evaluate("""()=>{const o={};for(const px of [20,25,30,40,60,90,140,300,700]){const f=(X,Y)=>{M._reset();scene(px,X,Y,.15,.9);for(let i=1;i<=14;i++){const r=M.findMarker(C);if(r)return err(r,px,X,Y)<3?i:'WRONG'}return '-'};o[px]=f(1000,560)+' / '+(px<500?f(1600,300):'')}return o}"""))
    print('with zoom 1.8:',await g.evaluate("()=>{const o={};for(const px of [20,25,30,40]){M._reset();scene(px,1000,560,.15,.9);o[px]='-';for(let i=1;i<=12;i++)if(M.findMarker(C,1.8)){o[px]=i;break}}return o}"))
    for rate in (1,6):
      cdp=await g.context.new_cdp_session(g); await cdp.send('Emulation.setCPUThrottlingRate',{'rate':rate})
      print(f'CPU slowed {rate}x:',await g.evaluate("""async()=>{const v=document.createElement('video');v.muted=true;v.srcObject=C.captureStream(0);const tr=v.srcObject.getVideoTracks()[0];v.play();const see=()=>new Promise(r=>{v.requestVideoFrameCallback(()=>r());tr.requestFrame();setTimeout(r,400)});const med=l=>l.sort((a,b)=>a-b)[l.length>>1]?.toFixed(1),o={};for(const [n,px] of [['far 30 px',30],['60 px',60],['close 500 px',500]]){M._reset();let hit=0,ms=[],e=[];for(let i=0;i<60;i++){const X=960+Math.sin(i*.35)*120,Y=540+Math.cos(i*.27)*60;scene(px,X,Y,.1+Math.sin(i*.2)*.2,.9,px*.004);await see();const r=M.findMarker(v);if(M.stats.tracking)ms.push(M.stats.ms);if(r){hit++;e.push(err(r,px,X,Y))}}o[n]={found:hit+'/60',track_ms:med(ms),centre_error_px:med(e)}}M._reset();scene(1,-99,-99);await see();const w=[];for(let i=0;i<40;i++){if(M.findMarker(v))w.push(-1);w.push(M.stats.ms)}o.search_ms=med(w);o.false=w.filter(x=>x<0).length;return o}"""))
    await cdp.send('Emulation.setCPUThrottlingRate',{'rate':1})
    print('through a <video>:',await g.evaluate("""async()=>{scene(80,700,400,.2,.8);const v=document.createElement('video');v.muted=true;v.srcObject=C.captureStream(15);await v.play();const t=setInterval(()=>scene(80,700,400,.2,.8),60);await new Promise(r=>setTimeout(r,900));M._reset();let r,i=0;while(!r&&i++<8)r=M.findMarker(v);clearInterval(t);const ms=[];for(let k=0;k<20;k++){M.findMarker(v);ms.push(M.stats.ms)}return r&&{calls:i,off:err(r,80,700,400).toFixed(2),size:r.size.toFixed(4),expect:(80*.9/1080).toFixed(4),ms:ms.sort((a,b)=>a-b)[10].toFixed(1)}}"""))
    png=await g.evaluate("""async me=>{const V=await import('./js/vision.js');await V.load();const i=await load(me);let r;for(let k=0;k<9&&!(r&&r.zone!==undefined);k++)r=await V.look(i);const c=document.createElement('canvas');c.width=i.width;c.height=i.height;const x=c.getContext('2d');x.drawImage(i,0,0);if(!r)return null;const B=r.box;x.strokeStyle='#0f0';x.lineWidth=3;x.strokeRect(B.x*i.width,B.y*i.height,B.w*i.width,B.h*i.height);x.fillStyle='#f0f';for(const p of r.k)if(p.s>.3){x.beginPath();x.arc((B.x+p.x*B.w)*i.width,(B.y+p.y*B.h)*i.height,5,0,7);x.fill()}return [JSON.stringify(B),c.toDataURL()]}""",uri(ME))
    print('vision box',png and png[0]); png and open('/tmp/vbox.png','wb').write(base64.b64decode(png[1].split(',')[1])); await b.close()
  finally: s.kill()
asyncio.run(main())
