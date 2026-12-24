# The delay display: direct and through the relay, in the lobby and in a match.
# python3 test/ping.py HOST WORD
import asyncio,subprocess,sys,json
from playwright.async_api import async_playwright
bad=[]; HOST,WORD=sys.argv[1:3]
def check(ok,what): print('ok  ' if ok else 'FAIL',what,flush=True); None if ok else bad.append(what)
F=['--no-proxy-server','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream']
async def tap(g,q): await g.wait_for_selector(q,state='attached'); await g.evaluate('q=>document.querySelector(q).click()',q)
async def main():
  s1=subprocess.Popen(['python3','-m','http.server','8171','-d','www'],stdout=-3,stderr=-3); s2=subprocess.Popen(['node','test/peer-server.js'],stdout=-3,stderr=-3); await asyncio.sleep(3)
  try:
    async with async_playwright() as p:
      for how,ice in (('direct',[]),*((k,[{'urls':[f'turn:{HOST}:3478?transport={k}'],'username':'ararena','credential':WORD}]) for k in ('udp',))):
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=F); P=[]
        for n in ('Ali','Omar'):
          c=await b.new_context(viewport={'width':390,'height':800},locale='en-US',permissions=['camera']); await c.add_init_script("window.SHUAA_PEER={admit:true,net:null,host:'127.0.0.1',port:9000,path:'/',config:%s};window.requestAnimationFrame=f=>setTimeout(()=>f(performance.now()),500);window.PCS=[];const R=RTCPeerConnection;window.RTCPeerConnection=class extends R{constructor(...a){super(...a);PCS.push(this)}};localStorage.shuaa=JSON.stringify({lang:'en',snd:false,met:true,trained:true,near:false})"%json.dumps({'iceServers':ice,'iceTransportPolicy':'relay' if ice else 'all'})); g=await c.new_page(); g.set_default_timeout(60000); await g.goto('http://127.0.0.1:8171/'); await tap(g,'#bTeams'); await g.fill('#pname',n); P.append(g)
        A,B=P; await tap(A,'#bHost'); await A.wait_for_selector('#lobby:not([hidden])'); await B.fill('#code',await A.inner_text('#bigCode')); await tap(B,'#bJoin'); await B.wait_for_selector('#lobby:not([hidden])')
        word='Via server' if ice else 'Direct'
        for g,who in ((A,'host'),(B,'guest')):
          await g.wait_for_selector('.png:not([hidden])',timeout=20000); x=await g.evaluate("()=>[...document.querySelectorAll('.png:not([hidden])')].map(e=>e.textContent)"); check(len(x)==1 and ' ms' in x[0] and word in x[0],f'{how}, lobby of the {who}: {x}')
        await A.screenshot(path=f'/tmp/fe/ping_{"relay" if ice else "direct"}_lobby.png'); await tap(A,'#bStart')
        for g,who in ((A,'host'),(B,'guest')): await g.wait_for_selector('#hud:not([hidden])'); await g.wait_for_selector('#net:not([hidden])'); x=await g.evaluate("()=>[document.getElementById('net').textContent,document.getElementById('net').title]"); check(x[0].endswith(' ms') and x[1]==word,f'{how}, match of the {who}: {x}')
        await B.wait_for_timeout(2500); await B.screenshot(path=f'/tmp/fe/ping_{"relay" if ice else "direct"}_hud.png'); await B.set_viewport_size({'width':844,'height':390}); await B.wait_for_timeout(1500); await B.screenshot(path=f'/tmp/fe/ping_{"relay" if ice else "direct"}_hudL.png')
        await B.evaluate("()=>__shuaa.room.leave&&0"); check(not any(g.errs for g in P if hasattr(g,'errs')),'no page errors')
        await b.close()
  finally: s1.kill(); s2.kill()
  print('failed: '+', '.join(bad) if bad else 'all passed'); raise SystemExit(bool(bad))
asyncio.run(main())
