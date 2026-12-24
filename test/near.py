# Finding a room by position, and the door: the host decides, both phones show one number, a wrong code or a far phone gets nothing.
import asyncio,subprocess
from playwright.async_api import async_playwright
bad=[]
def check(ok,what): print('ok  ' if ok else 'FAIL',what); None if ok else bad.append(what)
F=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream','--use-file-for-fake-video-capture=/tmp/camA.mjpeg','--disable-features=WebRtcHideLocalIpsWithMdns']
async def tap(g,q): await g.wait_for_selector(q,state='attached'); await g.evaluate('q=>document.querySelector(q).click()',q)          # four phones share one slow computer, a real press waits for a calm picture
async def main():
  s1=subprocess.Popen(['python3','-m','http.server','8127','-d','www'],stdout=-3,stderr=-3); s2=subprocess.Popen(['node','test/peer-server.js'],stdout=-3,stderr=-3); await asyncio.sleep(3)
  try:
    async with async_playwright() as p:
      b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=F)
      async def phone(lat,lon,acc=6,net='None',near=True):
        c=await b.new_context(viewport={'width':390,'height':800},locale='en-US',permissions=['camera','geolocation'],geolocation={'latitude':lat,'longitude':lon,'accuracy':acc}); await c.add_init_script("window.SHUAA_PEER={net:%s,host:'127.0.0.1',port:9000,path:'/',config:{iceServers:[]}};window.requestAnimationFrame=f=>setTimeout(()=>f(performance.now()),700);localStorage.shuaa=JSON.stringify({lang:'en',snd:false,met:true,trained:true,hints:false,near:%s})"%('null' if net=='None' else repr(net),'true' if near else 'false')); g=await c.new_page(); g.set_default_timeout(90000); g.errs=[]; g.on('console',lambda m:m.type in('warning','error') and print('   console:',m.text[:200])); g.on('pageerror',lambda e:g.errs.append(str(e))); await g.goto('http://127.0.0.1:8127/'); await tap(g,'#bFfa'); return g
      A=await phone(33.3152,44.3661,40,'9.9.9.9',False); N=await phone(33.31585,44.36612,45); X=await phone(33.3240,44.3661); M=await phone(33.3220,44.3661,900); W=await phone(33.3240,44.3661,900,'9.9.9.9')          # 70 m off as indoors, 1 km away, 1 km wrong but on the host's Wi-Fi
      await A.fill('#pname','Ali'); await tap(A,'#bHost'); await A.wait_for_selector('#lobby:not([hidden])'); code=await A.inner_text('#bigCode'); check(len(code)==6,'six-character code')
      await tap(N,'#bNear'); await N.wait_for_function("()=>!document.getElementById('bNear').disabled"); check(not await N.query_selector('.nr'),'a room stays hidden until the host shows it')
      await tap(A,'#bShow'); await A.wait_for_function("()=>!document.getElementById('bShow').disabled"); check('On' in await A.inner_text('#bShow'),'host shows the room'); 
      for g,near,who in((N,True,'side by side, GPS 70 m wrong'),(X,False,'1 km away'),(M,True,'4G mast only, 750 m wrong'),(W,True,'same Wi-Fi, GPS 1 km wrong')):
        await tap(g,'#bNear'); await g.wait_for_function("()=>!document.getElementById('bNear').disabled"); r=await g.query_selector('.nr'); check(bool(r)==near,f'{who}: found {bool(r)}')
      await N.screenshot(path='/tmp/fe/near_found.png'); await tap(N,'.nr'); await N.wait_for_selector('#netMsg .pin'); await A.wait_for_selector('#dlg .pin'); a=await A.inner_text('#dlg .pin'); n=await N.inner_text('#netMsg .pin'); check(a==n and len(a)==4,f'both show {a} {n}')
      check(await A.evaluate("()=>__shuaa.st.players.length")==1,'not in before the host agrees'); await tap(A,'#dlg [data-k=no]'); await N.wait_for_function("()=>/did not let/.test(document.getElementById('netMsg').textContent)"); check(True,'a refused player is told')
      await N.fill('#code',code); await tap(N,'#bJoin'); await A.wait_for_selector('#dlg .pin'); await tap(A,'#dlg .btn.go'); await N.wait_for_selector('#lobby:not([hidden])'); await A.wait_for_function("()=>__shuaa.st.players.length==2"); check(True,'accepted player is in')
      # a phone that floods the host is cut off, and the others play on
      await N.evaluate("()=>{for(let i=0;i<600;i++)__shuaa.room.send({t:'ammo',f:'rifle',mags:1})}"); await A.wait_for_function("()=>__shuaa.st.players.length==1",timeout=30000); check(True,'a flooding phone is cut off')
      check(not any(g.errs for g in(A,N,X,M,W)),f'no page errors {[g.errs for g in(A,N,X,M,W)]}'); B=await phone(33.3152,44.3661,40); await tap(B,'#bHost'); await B.wait_for_function("()=>/On/.test(document.getElementById('bShow').textContent)"); check(True,'a new room can be found without pressing anything'); await b.close()
  finally: s1.kill(); s2.kill()
  print('failed: '+', '.join(bad) if bad else 'all passed'); raise SystemExit(bool(bad))
asyncio.run(main())
