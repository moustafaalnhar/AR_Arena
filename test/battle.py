# Team battles through the real screens. The host is a real page with a fake camera; the other players are real network guests inside the same page.
# Usage: python3 test/battle.py [tdm|siege|crowd] [P|L] [language] ...   Pictures go to /tmp/fe. Siege needs the marker films from test/marker_cam.py, crowd the one from test/crowd_cam.py
import asyncio,subprocess,sys,os,shutil,tempfile
from playwright.async_api import async_playwright
from shop import AUDIT,FLAGS,OUT
PORT,PEER=8204,8214; bad=[]
def check(ok,what): print(('ok   ' if ok else 'FAIL ')+what); ok or bad.append(what)
BOTS="""async names=>{const N=await import('./js/net.js');window.bots=[];for(const n of names){const b={ev:[]};b.r=await N.join({code:__shuaa.st.code,name:n,weapon:'sniper',medal:'lion',onState:s=>b.s=s,onEvent:e=>b.ev.push(e),onError:e=>b.err=String(e)});b.team=()=>b.s.players.find(p=>p.id==b.s.me).team;bots.push(b);await new Promise(r=>setTimeout(r,250))}window.me=()=>__shuaa.st.players.find(p=>p.id==__shuaa.st.me)}"""
TIPS=['colors_ffa','ammo','empty','loot','loot_aim','down','colors','marker','plant','defuse','repair','ptt','scan']
# Three people in view at once: a teammate, an enemy and an enemy who is out. Nobody is at the crosshair by plan; everyone must be marked.
CROWD="""async()=>{const a=__shuaa,v=a.Vis;await v.loadCrowd();v._test.hurry(1);let l=[];for(let i=0;i<200&&l.length<3;i++){l=await v.everyone(document.getElementById('cam'));await new Promise(r=>setTimeout(r,150))}l=[...l].sort((x,y)=>x.box.x-y.box.x);
  const mate=a.st.players.find(p=>p.id!=a.st.me&&p.team==me().team),foes=a.st.players.filter(p=>p.team!=me().team);window.cast=[mate.id,foes[0].id,foes[1].id];cast.forEach((id,i)=>a.room.send({t:'sig',of:id,sig:l[i].sig}));return l.length}"""
async def crowd(g,ev,wait,shot,lang):
  n=await ev(CROWD); check(n==3,f'{n} people found at once'); await wait("()=>!document.getElementById('bStart').disabled&&!document.getElementById('bStart').hasAttribute('data-wait')"); await g.click('#bStart'); await wait("()=>__shuaa.st.phase=='play'")
  # This machine has no graphics chip and needs seconds per look. The film stands still, so its people are kept as fresh as a phone would have them.
  await ev("()=>{__shuaa.S.tips=[];setInterval(()=>__shuaa.Vis.vision.people.forEach(p=>p.t=performance.now()),100);window.rush=setInterval(()=>__shuaa.Vis._test.hurry(1),250)}"); await wait("()=>__shuaa.Battle.known().length==3",90000)
  got=await ev("()=>{const l=[...__shuaa.Vis.vision.people].sort((x,y)=>x.box.x-y.box.x),k=new Map(__shuaa.Battle.known());return l.map(p=>cast.indexOf(k.get(p.id)))}"); check(got==[0,1,2],f'everyone in view has the right name {got}')
  await ev('()=>{clearInterval(rush);__shuaa.Tips.clear();__shuaa.S.tips.push("ammo","colors")}'); await ev("async()=>{const b=bots.find(b=>b.team()==me().team);for(let i=0;i<9&&__shuaa.st.players.find(p=>p.id==cast[2]).alive;i++){b.r.send({t:'hit',to:cast[2],zone:'torso'});await new Promise(r=>setTimeout(r,850))}}"); check(await ev("()=>!__shuaa.st.players.find(p=>p.id==cast[2]).alive"),'one enemy is out'); await ev('()=>{window.rush=setInterval(()=>__shuaa.Vis._test.hurry(1),250)}'); await ev('()=>__shuaa.Battle.slowTest(9000)'); D="()=>{const d=__shuaa.Battle.drawnNow();return d.length==3&&d.filter(b=>b.out).length==1&&d.filter(b=>b.label).length==2}"; held=False   # what is really drawn, not only what is known
  for _ in range(14):
    try: await wait(D,25000)
    except Exception: break
    await g.wait_for_timeout(450); a=await ev(D); await shot('people',0); held=a and await ev(D)
    if held: break
  print('     drawn',await ev('()=>__shuaa.Battle.drawnNow()'))
  check(held,'all three marked in the picture, one of them out')
async def run(p,mode,o,lang):
  tag=f'{mode}_{o}_{lang}'; print('==',tag); many=mode=='crowd'; mode='tdm' if many else mode; cam='/tmp/camCrowd.mjpeg' if many else '/tmp/camA.mjpeg' if mode=='tdm' else f'/tmp/cam_tower_near_{o}.mjpeg'
  b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=FLAGS+[f'--use-file-for-fake-video-capture={cam}','--disable-features=WebRtcHideLocalIpsWithMdns'])
  c=await b.new_context(viewport={'width':844,'height':390} if o=='L' else {'width':390,'height':800},locale='en-US',permissions=['camera','microphone'],device_scale_factor=2)
  await c.add_init_script("window.SHUAA_PEER={admit:true,host:'127.0.0.1',port:%d,path:'/',config:{iceServers:[]}};if(!localStorage['ararena.profile'])localStorage['ararena.profile']=JSON.stringify({v:2,xp:8000,weapons:['pistol','rifle'],eq:{weapon:'rifle',skins:{},medal:null}});if(!localStorage.shuaa)localStorage.shuaa=JSON.stringify({lang:'%s',name:'Ali',snd:false,met:true})"%(PEER,lang))
  g=await c.new_page(); errs=[]; g.on('pageerror',lambda e:errs.append((e.stack or str(e))[:300])); g.set_default_timeout(60000); ev=g.evaluate; wait=lambda f,t=60000:g.wait_for_function(f,timeout=t); down=lambda s:g.dispatch_event(s,'pointerdown'); up=lambda s:g.dispatch_event(s,'pointerup')
  async def shot(n,ms=500):
    await g.wait_for_timeout(ms); await g.screenshot(path=f'{OUT}/{tag}_{n}.png'); a=await ev(AUDIT); check(not a,f'{n} layout {a or ""}')
  async def tip(k): await ev("k=>{const s=__shuaa;s.S.tips=s.S.tips.filter(x=>x!=k);s.Tips.clear();s.Tips.tip(k)}",k)          # show one tip on purpose
  quiet=lambda:ev("t=>{__shuaa.S.tips=[...t];__shuaa.Tips.clear()}",TIPS)
  await g.goto(f'http://127.0.0.1:{PORT}/'); await wait('()=>window.__shuaa'); await ev('()=>__shuaa.ready'); await g.wait_for_timeout(700)
  await g.click('#bTeams'); await g.click(f'#modes [data-k={mode}]'); await shot('choose',900)
  if mode=='siege':
    await g.click('#bMarker'); await shot('marker'); await g.click('#markIn [data-k=show]'); await g.wait_for_selector('#bigMark:not([hidden]) svg'); await shot('bigmark'); await g.click('#bigMark'); await g.click('#gearDone'); check(await g.is_visible('#friends'),'back from the marker page')
  await g.click('#bHost'); await g.wait_for_selector('#lobby:not([hidden])'); await ev(BOTS,['Omar','Sara','Maximiliano88','Lina']); await wait('()=>__shuaa.st.players.length==5'); await shot('lobby')
  check([len(await g.query_selector_all(f'.camp.t{i} .pp')) for i in (0,1)]==[3,2],'two sides, filled evenly')
  for _ in range(2): await g.click('[data-k=team_size1]'); await g.wait_for_timeout(200)
  await wait('()=>__shuaa.st.options.teamSize==2'); await wait('()=>__shuaa.st.players.filter(p=>p.waiting).length==1'); check(True,'team size 2: the fifth player watches')
  await g.click('#vox [data-k=vptt]'); await wait("()=>__shuaa.Voice.on()"); await shot('lobby_full'); await g.click('[data-k=team_size1]'); await wait('()=>__shuaa.st.options.teamSize==3&&!__shuaa.st.players.some(p=>p.waiting)')
  was=await ev("()=>__shuaa.st.players.find(p=>p.name=='Omar').team"); await g.click('.camp.t1 .pp:has-text("Omar")'); await shot('player',300); await g.click('#dlg [data-k=no]'); check(await g.is_hidden('#dlg'),'player card closes'); check(await ev("()=>document.getElementById('bStart').hasAttribute('data-wait')"),'clothes must be scanned first')
  await ev("()=>{let i=0;for(const p of __shuaa.st.players){const s=Array(32).fill(0);s[i++*2]=1;__shuaa.room.send({t:'sig',of:p.id,sig:s})}}")
  if many: await crowd(g,ev,wait,shot,lang); check(not errs,f'no page errors {errs}'); await b.close(); return
  if mode=='tdm': await ev("async()=>{const a=__shuaa;await a.Vis.load();for(let i=0;i<80&&!a.Vis.vision.last?.sig;i++)await new Promise(r=>setTimeout(r,250));window.foe=a.st.players.find(p=>p.name=='Omar').id;a.room.send({t:'sig',of:foe,sig:a.Vis.vision.last.sig})}")
  await wait("()=>!document.getElementById('bStart').disabled&&!document.getElementById('bStart').hasAttribute('data-wait')"); await g.click('#bStart'); await wait("()=>__shuaa.G?.kind=='tag'"); await quiet(); await wait("()=>__shuaa.st.phase=='play'"); await g.wait_for_timeout(1300)
  res=lambda:ev("()=>[__shuaa.G.mag.rifle,__shuaa.G.res.rifle,__shuaa.G.res.pistol]")
  if mode=='tdm':
    check(await res()==[30,60,24],'a full magazine and two spare ones'); await wait('()=>__shuaa.Vis.vision.last?.zone'); await tip('colors'); await wait("()=>!document.getElementById('msg').textContent"); await shot('hud',300); await quiet()
    await ev("()=>{const G=__shuaa.G;G.mag.rifle=10;__shuaa.reload();for(let i=0;i<99;i++)__shuaa.tickFrame(.03)}"); check((await res())[:2]==[30,40],'a reload takes only what is missing')
    for _ in range(80):
      if await ev("()=>!__shuaa.st.players.find(p=>p.id==foe).alive"): break
      await ev("()=>__shuaa.trigger()"); await g.wait_for_timeout(150)
    await g.wait_for_selector('#act:not([hidden])',timeout=20000); had=(await res())[1]; await g.screenshot(path=f'{OUT}/{tag}_take.png'); await down('#act'); await wait(f"()=>__shuaa.G.res.rifle>{had}",8000); got=(await res())[1]; check(got==min(120,had+60),f'the enemy went down, took his ammo: {had} to {got}'); await shot('took',250); check(await ev("()=>bots.some(b=>b.ev.some(e=>e.t=='looted'))"),'the victim is told')
    await tip('loot'); await shot('tip_loot',1500); await quiet(); await ev("()=>{const a=__shuaa,G=a.G;G.res.rifle=0;G.mag.rifle=0;a.tickFrame(1);a.trigger()}"); await shot('empty',250); await down('#mic'); await shot('talk',400); check(await ev("()=>__shuaa.Voice.state('host').talking===true"),'holding the mic button talks'); await up('#mic'); check(await ev("()=>!__shuaa.Voice.state('host').talking"),'letting go stops it')
  else:
    hits="async n=>{const a=__shuaa;for(let i=0;i<n[1]&&a.st.siege.round==n[0]&&a.st.siege.tower.hp>a.st.siege.tower.max*n[2];i++){for(const b of bots)if(b.team()==a.st.siege.attackers)b.r.send({t:'towerhit',side:false});await new Promise(r=>setTimeout(r,900))}}"
    check(await ev("()=>__shuaa.st.siege.attackers==me().team"),'round 1: the first team attacks'); await wait("()=>!document.getElementById('act').hidden"); await tip('plant'); await wait("()=>!document.getElementById('msg').textContent"); await shot('plant',300); await quiet()
    hp=await ev("()=>__shuaa.st.siege.tower.hp"); aim=await ev("()=>__shuaa.W.towerAim()")
    for _ in range(6): await ev("()=>__shuaa.trigger()"); await g.wait_for_timeout(200)
    check(aim and await ev("()=>__shuaa.st.siege.tower.hp")<hp,f'shots hurt the tower (crosshair on it: {aim})'); await wait("()=>!document.getElementById('act').hidden"); await down('#act'); await shot('planting',1600); await wait("()=>__shuaa.st.siege.charge",15000); check(True,'held for 4 s: charge planted'); await up('#act'); await shot('charge',2600); check(await ev("()=>document.getElementById('act').dataset.kind")=='fuse','while a charge burns the button shows its fuse')
    await wait("()=>__shuaa.st.siege.tower.hp<__shuaa.st.siege.tower.max*.56",40000); await shot('blast',300); await ev(hits,[1,400,0]); await shot('round_end',500); await g.wait_for_timeout(3300); await shot('swap',200); check(await ev("()=>__shuaa.st.siege.attackers!=me().team"),'round 2: sides swapped'); check((await res())[:2]==[30,60],'fresh ammo for the new round')
    await wait("()=>__shuaa.st.phase=='play'"); await ev("()=>{window.planter=bots.find(b=>b.team()==__shuaa.st.siege.attackers);planter.r.send({t:'hold',action:'plant',on:true})}"); await wait("()=>__shuaa.st.siege.charge",15000); await ev("()=>planter.r.send({t:'hold',action:'plant',on:false})"); await g.wait_for_timeout(2700); await tip('defuse'); await shot('defuse'); await quiet(); await wait("()=>!document.getElementById('act').hidden")
    await down('#act'); await wait("()=>!__shuaa.st.siege.charge",15000); check(await ev("()=>__shuaa.st.siege.tower.hp==__shuaa.st.siege.tower.max"),'held for 5 s: charge defused, tower unhurt'); await up('#act')
    await ev(hits,[2,60,.4]); hp=await ev("()=>__shuaa.st.siege.tower.hp"); await wait("()=>document.getElementById('act').dataset.kind=='repair'&&!document.getElementById('act').hidden"); await down('#act'); await shot('repair',2500); check(await ev("()=>__shuaa.st.siege.tower.hp")>hp+12,'repairing works'); await up('#act')
  await ev("()=>__shuaa.S.tips=__shuaa.S.tips.filter(x=>x!='down')")
  for _ in range(9):
    if await ev("()=>!me().alive"): break
    await ev("()=>{for(const b of bots)if(b.team()!=me().team)b.r.send({t:'hit',to:'host',zone:'torso'})}"); await g.wait_for_timeout(900)
  await g.wait_for_selector('#down:not([hidden])'); await shot('down',900); check(await ev("()=>getComputedStyle(document.getElementById('cam')).filter.includes('grayscale')&&!document.getElementById('cam').hidden"),'the camera stays on, in grey'); n=int(''.join(ch for ch in await g.inner_text('#downN') if ch.isdigit())); check((3<=n<=10) if mode=='tdm' else 20<=n<=30,f'down with {n} s left')
  await g.wait_for_timeout(700); await ev("()=>{for(const b of bots)b.r.send({t:'loot',of:'host',aim:true})}"); await shot('looted',500); check(bool(await g.inner_text('#downL')),'told who took the ammo')
  await g.wait_for_selector('#down',state='hidden',timeout=45000); check(await ev("()=>me().alive") and (await res())[:2]==[30,60],'back in time with new ammo'); await shot('back',300); check(not errs,f'no page errors {errs}'); await b.close()
async def main():
  d=tempfile.mkdtemp(); shutil.copytree('www',d+'/www'); srv=subprocess.Popen(['python3','-m','http.server',str(PORT),'-d',d+'/www'],stdout=-3,stderr=-3); ps=subprocess.Popen(['node','-e',f"import('peer').then(({{PeerServer}})=>PeerServer({{port:{PEER},host:'127.0.0.1',path:'/'}}))"],stdout=-3,stderr=-3); await asyncio.sleep(3); a=sys.argv[1:] or ['tdm','P','en','siege','L','ar']
  try:
    async with async_playwright() as p:
      for i in range(0,len(a),3): await run(p,*a[i:i+3])
  finally: srv.kill(); ps.kill(); shutil.rmtree(d,True)
  print('failed:' if bad else 'all passed',*bad,sep='\n  ' if bad else ' '); sys.exit(bool(bad))
if __name__=='__main__': asyncio.run(main())
