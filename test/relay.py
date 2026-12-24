# Two phones that cannot reach each other directly, as on two mobile networks: without a relay they are told what to do, with the relay of server/relay-setup.sh they play.
# python3 test/relay.py HOST WORD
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
      for how,ice in (('no relay',[]),*((k,[{'urls':[f'turn:{HOST}:3478?transport={k}'],'username':'ararena','credential':WORD}]) for k in ('udp','tcp'))):
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=F); P=[]
        for n in ('Ali','Omar'):
          c=await b.new_context(viewport={'width':390,'height':800},locale='en-US',permissions=['camera']); await c.add_init_script("window.SHUAA_PEER={admit:true,net:null,host:'127.0.0.1',port:9000,path:'/',config:%s};window.requestAnimationFrame=f=>setTimeout(()=>f(performance.now()),500);window.PCS=[];const R=RTCPeerConnection;window.RTCPeerConnection=class extends R{constructor(...a){super(...a);PCS.push(this)}};localStorage.shuaa=JSON.stringify({lang:'en',snd:false,met:true,trained:true,near:false})"%json.dumps({'iceServers':ice,'iceTransportPolicy':'relay'})); g=await c.new_page(); g.set_default_timeout(60000); await g.goto('http://127.0.0.1:8171/'); await tap(g,'#bTeams'); await g.fill('#pname',n); P.append(g)
        A,B=P; await tap(A,'#bHost'); await A.wait_for_selector('#lobby:not([hidden])'); await B.fill('#code',await A.inner_text('#bigCode')); await tap(B,'#bJoin')
        if not ice: await B.wait_for_function("()=>/hotspot/.test(document.getElementById('netMsg').textContent)"); check(True,'no relay: the player is told to use a hotspot')
        else:
          await B.wait_for_selector('#lobby:not([hidden])'); await A.wait_for_function("()=>__shuaa.st.players.length==2"); r=await B.evaluate("async()=>{for(const c of PCS){const s=[...(await c.getStats()).values()],p=s.find(x=>x.type=='candidate-pair'&&x.state=='succeeded'),l=p&&s.find(x=>x.id==p.localCandidateId);if(l)return l.candidateType+' '+l.relayProtocol}}"); check(r==f'relay {how}',f'{how}: joined through the relay ({r})'); await tap(A,'#bStart'); await B.wait_for_function("()=>__shuaa.st.phase=='play'"); check(True,f'{how}: the match starts on both')
        await b.close()
  finally: s1.kill(); s2.kill()
  print('failed: '+', '.join(bad) if bad else 'all passed'); raise SystemExit(bool(bad))
asyncio.run(main())
