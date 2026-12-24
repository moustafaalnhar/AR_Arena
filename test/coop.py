# python3 test/coop.py [waves, 2 unless given; 5 also meets the bosses and the cards]
# Teams vs drones on two phones: one wave for both, down and back, a boss each, the end and the rewards.
import asyncio,subprocess,sys
N=int(sys.argv[1]) if len(sys.argv)>1 else 2
from playwright.async_api import async_playwright
bad=[]
def check(ok,what): print('ok  ' if ok else 'FAIL',what,flush=True); None if ok else bad.append(what)
F=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream','--use-file-for-fake-video-capture=/tmp/camA.mjpeg']
SHOOT="n=>{const s=__shuaa;let k=0;for(const d of [...s.W.drones]){if(k>=n||d.power||d.dead)continue;d.dead=true;d.o.visible=false;s.W.drones.splice(s.W.drones.indexOf(d),1);s.downed(d,false);k++}return k}"
async def tap(g,q): await g.wait_for_selector(q,state='attached'); await g.evaluate('q=>document.querySelector(q).click()',q)
async def main():
  s1=subprocess.Popen(['python3','-m','http.server','8151','-d','www'],stdout=-3,stderr=-3); s2=subprocess.Popen(['node','test/peer-server.js'],stdout=-3,stderr=-3); await asyncio.sleep(3)
  try:
    async with async_playwright() as p:
      b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=F); P=[]
      for n,(w,h) in (('Ali',(390,800)),('Omar',(844,390))):
        c=await b.new_context(viewport={'width':w,'height':h},locale='en-US',permissions=['camera']); await c.add_init_script("window.SHUAA_PEER={admit:true,net:null,host:'127.0.0.1',port:9000,path:'/',config:{iceServers:[]}};window.requestAnimationFrame=f=>setTimeout(()=>f(performance.now()),120);if(!localStorage.shuaa)localStorage.shuaa=JSON.stringify({lang:'en',snd:false,met:true,trained:true,hints:false,near:false,battle:'last',mode:'last'})"); g=await c.new_page(); g.set_default_timeout(60000); g.errs=[]; g.on('pageerror',lambda e,g=g:g.errs.append(str(e))); await g.goto('http://127.0.0.1:8151/'); await tap(g,'#bTeams'); await g.fill('#pname',n); P.append(g)
      A,B=P; check(await A.evaluate("()=>[...document.querySelectorAll('#modes .opt')].map(x=>x.dataset.k+x.ariaPressed).join()")=='cooptrue,tdmfalse,siegefalse','it is the first team mode'); await A.screenshot(path='/tmp/fe/coop_menu.png')
      await A.evaluate("async()=>{(await import('./js/rules.js')).MODES.coop.goal=%d}"%N); await tap(A,'#bHost'); await A.wait_for_selector('#lobby:not([hidden])'); await B.fill('#code',await A.inner_text('#bigCode')); await tap(B,'#bJoin'); await B.wait_for_selector('#lobby:not([hidden])'); await A.wait_for_function("()=>__shuaa.st.players.length==2"); await A.screenshot(path='/tmp/fe/coop_lobby.png'); await tap(A,'#bStart')
      for g in P: await g.wait_for_function("()=>__shuaa.G?.coop&&__shuaa.G.wave==1&&__shuaa.W.drones.length>1")
      check(True,'both phones have drones of wave 1'); left=await A.evaluate("()=>__shuaa.st.coop.left"); check(left==20,f'wave 1 for two: {left}')
      k=await A.evaluate(SHOOT,1); await B.wait_for_function("()=>__shuaa.st.coop.left==19"); check(True,'a kill on one phone counts on the other'); await A.wait_for_timeout(2500); await A.screenshot(path='/tmp/fe/coop_hud.png'); await B.screenshot(path='/tmp/fe/coop_hudL.png')
      await B.evaluate("()=>{__shuaa.G.hp=1;__shuaa.fall()}"); await A.wait_for_function("()=>!__shuaa.st.players.find(p=>p.name=='Omar').alive"); await B.wait_for_selector('#down:not([hidden])'); await B.wait_for_timeout(700); await B.screenshot(path='/tmp/fe/coop_down.png'); check(True,'a fallen player is seen as down')
      await B.wait_for_function("()=>!__shuaa.G.down&&__shuaa.G.hp==100",timeout=25000); check(await B.evaluate("()=>document.getElementById('down').hidden"),'back after ten seconds')
      async def clear(w):
        for i in range(400):
          c=await A.evaluate("()=>[__shuaa.st.phase,__shuaa.st.coop?.wave,__shuaa.st.coop?.next]")
          if c[0]=='over' or c[1]!=w or c[2]: return
          for g in P: await g.evaluate(SHOOT,3)
          await A.wait_for_timeout(250)
        check(False,f'wave {w} does not end '+str(await A.evaluate("()=>JSON.stringify([__shuaa.st.coop,__shuaa.G.queue,__shuaa.W.drones.map(d=>d.kind)])")))
      for w in range(1,N+1):
        await clear(w)
        if w==3 and w<N: await A.wait_for_selector('#cards:not([hidden])'); await A.screenshot(path='/tmp/fe/coop_cards.png'); check(True,'boost cards after wave 3'); await tap(A,'#cardsL button')
        if w<N: await A.wait_for_function(f"()=>__shuaa.st.coop.wave=={w+1}&&!__shuaa.st.coop.next",timeout=40000)
        if w==4 and w<N: await A.wait_for_function("()=>__shuaa.W.drones.some(d=>__shuaa.W.KINDS[d.kind].boss)"); await B.wait_for_function("()=>__shuaa.W.drones.some(d=>__shuaa.W.KINDS[d.kind].boss)"); check(True,'a boss on each phone in wave 5')
      for g in P: await g.wait_for_selector('#over:not([hidden])'); check('team wins' in await g.inner_text('#ovT'),'the team wins after the last wave')
      await A.wait_for_timeout(1500); await A.screenshot(path='/tmp/fe/coop_over.png'); await tap(A,'#ovA'); await B.wait_for_selector('#lobby:not([hidden])'); check(True,'back in the lobby'); await tap(A,'#bStart')
      for g in P: await g.wait_for_function("()=>__shuaa.G?.coop&&__shuaa.G.wave==1&&__shuaa.G.live")
      for g in P: await g.evaluate("()=>__shuaa.fall()")
      for g in P: await g.wait_for_selector('#over:not([hidden])'); check('drones win' in await g.inner_text('#ovT'),'all down together: the drones win')
      check(not any(g.errs for g in P),f'no page errors {[g.errs for g in P]}'); await b.close()
  finally: s1.kill(); s2.kill()
  print('failed: '+', '.join(bad) if bad else 'all passed'); raise SystemExit(bool(bad))
asyncio.run(main())
