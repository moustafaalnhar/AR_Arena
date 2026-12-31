# The tour for new players in every language and both orientations, then a team battle of three in which the host still has to be scanned. python3 test/tour.py
import asyncio,subprocess,atexit,sys
from playwright.async_api import async_playwright
F=lambda f:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream',f'--use-file-for-fake-video-capture={f}','--disable-features=WebRtcHideLocalIpsWithMdns']
FIT="""()=>{const r=q=>document.querySelector(q).getBoundingClientRect(),c=r('#tourC'),l=r('#tourL'),bad=[];if(c.left<0||c.top<0||c.right>innerWidth+1||c.bottom>innerHeight+1)bad.push('box off screen');if(l.width<20||l.height<16)bad.push('no light');const w=Math.min(c.right,l.right)-Math.max(c.left,l.left),h=Math.min(c.bottom,l.bottom)-Math.max(c.top,l.top);if(w>4&&h>4&&w*h>.35*l.width*l.height)bad.push('covers what it shows');for(const b of document.querySelectorAll('#tourC .btn'))if(b.scrollWidth>b.clientWidth+1||b.getBoundingClientRect().height<44)bad.push('button '+b.textContent);return bad}"""
bad=[]
def check(ok,what): print('ok  ' if ok else 'FAIL',what); ok or bad.append(what)
async def main():
  s1=subprocess.Popen(['python3','-m','http.server','8125','-d','www'],stdout=-3,stderr=-3); s2=subprocess.Popen(['node','test/peer-server.js'],stdout=-3,stderr=-3); atexit.register(s1.kill); atexit.register(s2.kill); await asyncio.sleep(3)
  async with async_playwright() as p:
    async def phone(vp,store,cam='/tmp/camA.mjpeg',tour=True):
      b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=F(cam)); c=await b.new_context(viewport=vp,locale='en-US',permissions=['camera'],service_workers='block')
      await c.add_init_script(("window.SHUAA_TOUR=1;" if tour else "")+"window.SHUAA_PEER={admit:true,host:'127.0.0.1',port:9000,path:'/',config:{iceServers:[]}};if(!localStorage.shuaa)localStorage.shuaa=JSON.stringify("+store+")")
      g=await c.new_page(); g.errs=[]; g.on('pageerror',lambda e:g.errs.append(str(e))); await g.route('https://ararena.duckdns.org:8500/**',lambda r:r.abort()); await g.goto('http://127.0.0.1:8125/'); g.b=b; return g
    if 'room' not in sys.argv:
     for o,vp in (('P',{'width':390,'height':800}),('L',{'width':844,'height':390})):
      g=await phone(vp,"{lang:'en',snd:false,met:true}"); await g.wait_for_selector('#tour:not([hidden])',timeout=60000); check(True,o+' opens by itself for somebody new')
      for l in await g.evaluate("async()=>(await import('./js/i18n.js')).LANGS.map(l=>l.id)"):
        await g.evaluate("async l=>{__shuaa.Tour.stop();await __shuaa.setLang(l);__shuaa.tourHome(true)}",l); n=0; fails=[]
        while True:
          await g.wait_for_timeout(260); fails+=[f'{n+1}: {x}' for x in await g.evaluate(FIT)]
          if l in ('en','ar') and n in (0,2,5): await g.screenshot(path=f'/tmp/fe/tour_{l}_{o}_{n+1}.png')
          n+=1
          if n==7: break
          await g.click('#tourC [data-k=tourGo]')
        check(not fails,f'{o} {l} {fails}')
      await g.click('#tourC [data-k=tourNo]'); check(await g.is_hidden('#tour'),'closes'); await g.reload(); await g.wait_for_timeout(5000); check(await g.is_hidden('#tour'),'does not come back'); check(not g.errs,f'no errors {g.errs}'); await g.b.close()
    S="{lang:'en',snd:false,met:true,trained:true}"; A=await phone({'width':390,'height':800},S); B=await phone({'width':390,'height':800},S,'/tmp/camB.mjpeg',False); C=await phone({'width':390,'height':800},S,'/tmp/camB.mjpeg',False)
    for g in (A,B,C): await g.click('#bTeams')
    await A.click('#modes [data-k=tdm]'); await A.fill('#pname','Ali'); await A.click('#bHost'); await A.wait_for_selector('#lobby:not([hidden])',timeout=60000); code=await A.inner_text('#bigCode')
    await A.wait_for_selector('#tour:not([hidden])'); await A.wait_for_timeout(400); t=[]
    for i in range(4): t.append(await A.inner_text('#tourC p')); check(not await A.evaluate(FIT),f'room {i+1} {await A.evaluate(FIT)}'); await A.screenshot(path=f'/tmp/fe/tour_room_{i+1}.png'); await A.click('#tourC [data-k=tourGo]'); await A.wait_for_timeout(300)
    print(t); check(await A.is_hidden('#tour'),'room tour ends')
    for g,n in ((B,'Omar'),(C,'Sara')): await g.fill('#pname',n); await g.fill('#code',code); await g.click('#bJoin'); await g.wait_for_selector('#lobby:not([hidden])',timeout=60000)
    await A.wait_for_function("()=>__shuaa.st.players.length==3"); sig="n=>{const g=Array(32).fill(0);g[n.i]=1;g[n.i+16]=1;__shuaa.room.send({t:'sig',of:__shuaa.st.players.find(p=>p.name==n.n).id,sig:g})}"
    await A.evaluate(sig,{'n':'Omar','i':0}); await A.evaluate(sig,{'n':'Sara','i':4}); await A.wait_for_timeout(700); print('host reads:',await A.inner_text('#lobNote'),'|',await A.inner_text('.ppr:has(.me)')); print('Omar reads:',await B.inner_text('#lobNote'))
    await A.screenshot(path='/tmp/fe/tdm3_lobby.png'); check(await A.is_enabled('#bStart'),'Start can be tapped'); await A.click('#bStart'); await A.wait_for_timeout(300); await A.screenshot(path='/tmp/fe/tdm3_ask.png'); print(await A.inner_text('#dlg')); await A.click('#dlg [data-k=no]'); check(await A.evaluate("()=>__shuaa.st.phase")=='lobby','still in the lobby')
    await B.evaluate(sig,{'n':'Ali','i':8}); await A.wait_for_function("()=>!document.getElementById('bStart').hasAttribute('data-wait')"); await A.click('#bStart'); await A.wait_for_function("()=>__shuaa.st.phase=='play'",timeout=60000); check(await C.evaluate("()=>__shuaa.st.players.filter(p=>!p.waiting).length")==3,'three play a team battle after Omar scanned Ali')
    check(not(A.errs or B.errs or C.errs),f'no errors {A.errs+B.errs+C.errs}')
    for g in (A,B,C): await g.b.close()
  print('failed:',bad); sys.exit(bool(bad))
asyncio.run(main())
