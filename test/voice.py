# Real voice between real browsers with a beeping fake microphone. What arrives is read from WebRTC's own statistics.
import asyncio,subprocess
from playwright.async_api import async_playwright
INIT="window.SHUAA_PEER={admit:true,host:'127.0.0.1',port:9000,path:'/',config:{iceServers:[]}}"
async def main():
  s=[subprocess.Popen(['python3','-m','http.server','8127','-d','www'],stdout=-3,stderr=-3),subprocess.Popen(['node','test/peer-server.js'],stdout=-3,stderr=-3)]; await asyncio.sleep(2)
  try:
   async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-proxy-server','--disable-gpu','--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream','--disable-features=WebRtcHideLocalIpsWithMdns'])
    async def page(mic=True):
      c=await b.new_context(service_workers='block',permissions=['microphone'] if mic else []); g=await c.new_page(); g.on('pageerror',lambda e:print('PAGEERR',e)); await g.route('**/js/main.js',lambda r:r.fulfill(body='',content_type='text/javascript')); await g.goto('http://127.0.0.1:8127/'); await g.evaluate(INIT); await g.evaluate("async()=>{window.N=await import('./js/net.js');window.V=await import('./js/voice.js');window.P=[]}"); return g
    H=await page(); G=await page()
    code=await H.evaluate("async()=>{const o={};o.r=await N.host({name:'H',mode:'tdm',settings:{},onState:s=>o.s=s,onEvent(e){(o.ev||=[]).push(e.t)},onError:e=>console.log(e)});P.push(o);return o.r.code}")
    add="async([code,n])=>{for(let i=0;i<n;i++){const o={};o.r=await N.join({code,name:'G'+P.length,onState:s=>o.s=s,onEvent(e){(o.ev||=[]).push(e.t)},onError(){}});P.push(o)}}"
    await G.evaluate(add,[code,3]); await H.wait_for_timeout(500)
    on="async([m,ch])=>{for(const o of P){o.v||=await V.openVoice(o.r);o.v.setChannel(ch);o.ok=await o.v.setMode(m);o.v.onChange(x=>o.p=x)}return P.map(o=>[o.ok,o.v.available])}"
    # energy received per link over a while, and how many links attach the microphone
    meas="""async ms=>{const get=async()=>{const r=[];for(const o of P){const me=o.r.state.players.find(p=>p.id==o.r.state.me);for(const [k,l] of o.v._links){let e=0;(await l.call.peerConnection.getStats()).forEach(s=>{if(s.type=='inbound-rtp'&&s.kind=='audio')e+=s.totalAudioEnergy||0});r.push([me.name+' '+k.split(':')[0]+' '+o.r.state.players.find(p=>p.id==l.id)?.name,e,l.call.peerConnection.getSenders().filter(s=>s.track).length,!!o.p?.[l.id]?.talking])}}return r};const a=await get();await new Promise(r=>setTimeout(r,ms));const b=await get();return Object.fromEntries(b.map((x,i)=>[x[0],{heard:+(x[1]-(a.find(y=>y[0]==x[0])?.[1]||0)).toExponential(1),mic:x[2],talking:x[3]}]))}"""
    async def m(t):
      r={**await H.evaluate(meas,2500),**await G.evaluate(meas,2500)}; print('\n'+t); [print('  ',k,v) for k,v in sorted(r.items())]; return r
    print('teams',await H.evaluate("P[0].s.players.map(p=>p.name+':'+p.team)")); print('mic',await H.evaluate(on,['ptt','team']),await G.evaluate(on,['ptt','team'])); await H.wait_for_timeout(2500)
    foe=lambda k:(k[0]=='H' or k.startswith('G1')) != (k.endswith('H') or k.endswith('G1'))        # H and G1 are team 0
    r=await m('team channel, nobody presses'); assert len(r)==4 and not any(foe(k) for k in r) and all(v['heard']<1e-4 for v in r.values()),r
    await H.evaluate("P[0].v.talk(true)"); await H.wait_for_timeout(300); r=await m('H presses to talk'); assert r['G1 both H']['heard']>1e-3 and r['G1 both H']['talking'] and r['H both G1']['heard']<1e-4,r; await H.evaluate("P[0].v.talk(false)")
    await H.evaluate("P[0].v.setChannel('all');P[0].v.talk(true)"); await H.wait_for_timeout(2500); r=await m('H on all, others on team'); assert all(r[f'{g} {k} H']['heard']>1e-3 for g,k in (('G0','recv'),('G1','both'),('G2','recv'))),r; assert r['G0 recv H']['mic']==0 and r['G2 recv H']['mic']==0,r
    t=await H.evaluate("()=>{P[0].v.setChannel('team');return [...P[0].v._links.keys()].length}"); print('\nlinks of H the instant it returns to team:',t); assert t==1
    await G.evaluate("P[1].v.mute('host',true)"); print('muted:',await G.evaluate("[P[1].p.host,P[1].v._links.values().next().value.audio.muted]")); await G.evaluate("P[1].v.mute('host',false)")
    await H.evaluate("P[0].v.talk(false);P[0].r.moveTeam(P[0].s.players[2].id,1);P[0].r.moveTeam(P[0].s.players[1].id,0)"); await H.wait_for_timeout(2500); await H.evaluate("P[0].v.talk(true)"); await H.wait_for_timeout(300); r=await m('host swaps G1 and G0'); assert r['G0 both H']['heard']>1e-3 and not any('G1' in k and 'H' in k for k in r),r; await H.evaluate("P[0].v.talk(false)")
    # an outsider who knows the address calls everyone
    X=await page(); print('\noutsider:',await X.evaluate("""async ids=>{await new Promise(r=>{const e=document.createElement("script");e.src="lib/peerjs.min.js";e.onload=r;document.head.append(e)});const p=new Peer(SHUAA_PEER);await new Promise(r=>p.on('open',r));const s=await navigator.mediaDevices.getUserMedia({audio:true});const l=[];for(const id of ids){const c=p.call(id,s,{metadata:{v:'both'}});const o={got:false};c.on('stream',()=>o.got=true);l.push(o)}await new Promise(r=>setTimeout(r,4000));return l}""",[f'ar-arena-1-{code}',*await G.evaluate("P.map(o=>o.s.me)")]))
    # someone in the room, but on the other side, tries to pull a team conversation
    print('enemy calls:',await G.evaluate("""async h=>{const o=P[1];let got=0;for(const k of ['both','send']){const c=o.r.peer.call(h,await navigator.mediaDevices.getUserMedia({audio:true}),{metadata:{v:k}});c.on('stream',()=>got++)}await new Promise(r=>setTimeout(r,4500));return got}""",f'ar-arena-1-{code}'),'streams obtained; links of H:',await H.evaluate("[...P[0].v._links.values()].map(l=>l.id).length"))
    # large room
    await G.evaluate(add,[code,11]); await G.evaluate(on,['ptt','all']); await H.evaluate(on,['ptt','all']); await H.wait_for_timeout(1500); print('\n15 on voice, nobody speaks, links:',await G.evaluate("P.reduce((n,o)=>n+o.v._links.size,0)"))
    t=await H.evaluate("async()=>{const t=performance.now();P[0].v.talk(true);while([...P[0].v._links.values()].filter(l=>l.up).length<14){if(performance.now()-t>15000)return 'late '+P[0].v._links.size;await new Promise(r=>setTimeout(r,20))}return Math.round(performance.now()-t)}"); print('all 14 listeners linked after ms:',t)
    await G.evaluate("[1,2,3,4].forEach(i=>P[i].v.talk(true))"); await H.wait_for_timeout(3500); print('five press at once, on the floor:',await H.evaluate("P[0].s.players.filter(p=>p.floor).map(p=>p.name)"),'told to wait:',await G.evaluate("P.filter(o=>o.ev?.includes('busy')).length")); r=await G.evaluate(meas,2000); h=[v['heard']>1e-3 for k,v in r.items() if k.endswith('recv H')]; print('hear H:',sum(h),'of',len(h)); assert sum(h)==14,r
    await H.evaluate("P[0].v.close()"); await H.wait_for_timeout(1500); print('after H closes, links left to H:',await G.evaluate("P.reduce((n,o)=>n+[...o.v._links.values()].filter(l=>l.id=='host').length,0)"),'H mic still open:',await H.evaluate("P[0].v.mode"))
    D=await page(False); await D.context.clear_permissions(); print('room still fine:',await H.evaluate("P[0].s.players.length")); await b.close()
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-proxy-server','--disable-gpu','--deny-permission-prompts','--use-fake-device-for-media-stream']); D=await page(False); print('refused microphone:',await D.evaluate("async()=>{const r={state:null,peer:{on(){},off(){}},watch:()=>()=>{},send(){}},v=await V.openVoice(r);return [v.available,await v.setMode('ptt'),v.available,v.reason,v.mode]}")); await b.close()
  finally: [x.kill() for x in s]
asyncio.run(main())
