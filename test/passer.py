# A stranger in the picture: shots at someone in other clothes count for nobody, and a look-alike can be left out with the button. python3 test/passer.py
import atexit
import asyncio,subprocess
from playwright.async_api import async_playwright
F=lambda f:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream',f'--use-file-for-fake-video-capture={f}','--disable-features=WebRtcHideLocalIpsWithMdns']
async def main():
  s1=subprocess.Popen(['python3','-m','http.server','8125','-d','www'],stdout=-3,stderr=-3); s2=subprocess.Popen(['node','test/peer-server.js'],stdout=-3,stderr=-3); atexit.register(s1.kill); atexit.register(s2.kill); await asyncio.sleep(3)
  async with async_playwright() as p:
    bs=[];ps=[]
    async def phone(cam,weapon):
      b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=F(cam)); bs.append(b); c=await b.new_context(viewport={'width':390,'height':800},locale='en-US',permissions=['camera'])
      await c.add_init_script("window.SHUAA_PEER={admit:true,host:'127.0.0.1',port:9000,path:'/',config:{iceServers:[]}};if(!localStorage.shuaa)localStorage.shuaa=JSON.stringify({lang:'en',snd:false,met:true,gads:['shield','flash']});if(!localStorage['ararena.profile'])localStorage['ararena.profile']=JSON.stringify({weapons:['%s'],medals:['falcon'],eq:{weapon:'%s',skins:{},medal:'falcon'}})"%(weapon,weapon))
      g=await c.new_page(); g.errs=[]; g.on('pageerror',lambda e:g.errs.append(str(e))); await g.goto('http://127.0.0.1:8125/'); await g.click('#bFfa'); ps.append(g); return g
    async def host(g,n,mode): await g.fill('#pname',n); await g.click(f'#modes button:nth-child({mode})'); await g.click('#bHost'); await g.wait_for_selector('#lobby:not([hidden])',timeout=60000); return await g.inner_text('#bigCode')
    async def join(g,n,code): await g.fill('#pname',n); await g.fill('#code',code); await g.click('#bJoin'); await g.wait_for_selector('#lobby:not([hidden])',timeout=60000)
    st=lambda g:g.evaluate("()=>({ph:__shuaa.st?.phase,win:__shuaa.st?.winner,p:__shuaa.st?.players.map(p=>[p.name,p.hp,p.alive,p.score,!!p.sig])})")
    async def live(g): await g.wait_for_function("()=>__shuaa.st?.phase=='play'&&__shuaa.Vis.vision.last?.zone",timeout=120000)
    async def scan(g,who): await g.click(f'.pl:has-text("{who}") .chip'); await g.wait_for_selector('#lobby:not([hidden])',timeout=60000)
    async def duel(mode,real):
      A=await phone('/tmp/camA.mjpeg','rifle'); B=await phone('/tmp/camB.mjpeg','rifle'); code=await host(A,'Ali',mode); await join(B,'Omar',code); await A.wait_for_function("()=>__shuaa.st.players.length==2"); green="const g=Array(32).fill(0);g[4]=1;g[20]=1;"
      if mode==1 and real: await scan(A,'Omar')
      elif real: await A.click('.ppr:has-text("Omar") .chip'); await A.wait_for_selector('#lobby:not([hidden])',timeout=60000)
      else: await A.evaluate("()=>{"+green+"__shuaa.room.send({t:'sig',of:__shuaa.st.players.find(p=>p.name=='Omar').id,sig:g})}")
      await A.evaluate("()=>{"+green+"__shuaa.room.send({t:'sig',of:__shuaa.st.me,sig:g})}"); await A.wait_for_function("()=>!document.getElementById('bStart').disabled&&!document.getElementById('bStart').hasAttribute('data-wait')"); await A.click('#bStart'); await live(A); return A,B
    hp="()=>__shuaa.st.players.find(p=>p.name=='Omar').hp"
    async def fire(g,n=4):
      for _ in range(n): await g.evaluate("()=>__shuaa.trigger()"); await g.wait_for_timeout(500)
      return await g.evaluate(hp)
    A,B=await duel(1,False); await A.wait_for_timeout(2500); print('other clothes, Omar keeps',await fire(A),'marked',await A.evaluate("()=>__shuaa.Battle?.drawnNow?.().length"),A.errs)
    for g in ps: await g.close()
    A,B=await duel(1,True); await A.wait_for_timeout(2500); print('button',await A.is_visible('#act'),await A.inner_text('#act')); await A.screenshot(path='/tmp/fe/passer.png')
    b=await A.locator('#act').bounding_box(); await A.mouse.move(b['x']+40,b['y']+30); await A.mouse.down(); await A.wait_for_timeout(2200); await A.mouse.up(); await A.wait_for_timeout(300); await A.screenshot(path='/tmp/fe/passer2.png'); print('left out, Omar keeps',await fire(A)); await A.wait_for_selector('#act:not([hidden])',timeout=40000); print('button now',await A.inner_text('#act'))
    b=await A.locator('#act').bounding_box(); await A.mouse.move(b['x']+40,b['y']+30); await A.mouse.down(); await A.wait_for_timeout(2200); await A.mouse.up(); print('back in, Omar has',await fire(A),A.errs)
    for b in bs: await b.close()
asyncio.run(main())
