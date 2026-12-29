# Real two- and three-phone matches: separate browsers, each with its own fake camera, talking over WebRTC.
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
    A=await phone('/tmp/camA.mjpeg','sniper'); B=await phone('/tmp/camB.mjpeg','rifle')
    code=await host(A,'Ali',1); await join(B,'Omar',code); await A.wait_for_function("()=>__shuaa.st.players.length==2"); print('duel lobby',code,await st(B)); await A.screenshot(path='/tmp/m1.png')
    print('a duel is blocked until scanned:',await A.is_disabled('#bStart'))
    async def scan(g,who): await g.click(f'.pl:has-text("{who}") .chip'); await g.wait_for_selector('#lobby:not([hidden])',timeout=60000)
    await scan(A,'Omar'); await scan(B,'Ali')
    await A.click('#bStart'); await live(A); await live(B)
    await A.evaluate("()=>__shuaa.trigger()"); await A.wait_for_timeout(700); print('after Ali fires once',await st(B)); await B.evaluate("()=>document.getElementById('g_shield').dispatchEvent(new PointerEvent('pointerdown'))"); await A.wait_for_timeout(900); await A.evaluate("()=>__shuaa.trigger()"); await A.wait_for_timeout(600); print('Omar shielded',await st(A)); await B.evaluate("()=>__shuaa.trigger()"); await B.wait_for_timeout(600); print('Omar fires back',await st(A)); await A.screenshot(path='/tmp/m2.png')
    for _ in range(12):
      if (await st(A))['ph']!='play': break
      await A.evaluate("()=>__shuaa.trigger()"); await A.wait_for_timeout(900)
    await A.wait_for_timeout(2500); print('end',await st(B)); await A.screenshot(path='/tmp/m3.png'); await B.screenshot(path='/tmp/m4.png')
    # three players: identity by clothes
    C=await phone('/tmp/camC.mjpeg','rifle'); await A.click('#ovA'); await B.wait_for_selector('#lobby:not([hidden])'); await join(C,'Sara',code); await A.wait_for_function("()=>__shuaa.st.players.length==3"); print('start blocked until scanned:',await A.is_disabled('#bStart'))
    await scan(A,'Sara'); await scan(B,'Omar') if False else None
    # B's camera sees the dark-jacket person -> that is Ali; A's camera sees the football shirt -> that is Sara; C's camera also sees the shirt, reused for a dummy Omar in green
    await scan(B,'Ali'); await A.evaluate("()=>{const g=Array(32).fill(0);g[4]=1;__shuaa.room.send({t:'sig',of:__shuaa.st.players.find(p=>p.name=='Omar').id,sig:g})}"); await A.wait_for_timeout(500); await A.screenshot(path='/tmp/m5.png')
    await A.click('#bStart'); await live(A); await live(B)
    for _ in range(3): await A.evaluate("()=>__shuaa.trigger()"); await B.evaluate("()=>__shuaa.trigger()"); await A.wait_for_timeout(1700)
    print('3 players: Ali shot the shirt (Sara), Omar shot the jacket (Ali):',await st(C))
    await bs[0].close(); await C.wait_for_timeout(10500); print('host left, others told:',await C.inner_text('#netMsg')); print('bad code:',end=' '); await C.fill('#code','ZZZZ'); await C.click('#bJoin'); await C.wait_for_function("()=>!['Connecting…',''].includes(document.getElementById('netMsg').textContent)&&!document.getElementById('bJoin').disabled",timeout=30000); print(await C.inner_text('#netMsg'))
    print('errors',[g.errs for g in ps]); [await b.close() for b in bs[1:]]
  s1.kill(); s2.kill()
asyncio.run(main())
