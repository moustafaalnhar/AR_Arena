# Drives the whole free-to-play loop in Chrome: earn, level up, buy, be refused, upgrade, wear a skin, play with the bigger magazine, get paid.
# Usage: python3 test/shop.py [L|P] [en|ar] ...   Pictures go to /tmp/fe. Default: P en, then L ar.
import asyncio,subprocess,sys,os,shutil,tempfile
from playwright.async_api import async_playwright
OUT='/tmp/fe'; os.makedirs(OUT,exist_ok=True); PORT=8201
FLAGS=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream']
# Text that is cut off, runs outside its screen, is too small to read, or buttons too small to tap
AUDIT="""()=>{const out=[],W=innerWidth,H=innerHeight,vis=e=>{const r=e.getBoundingClientRect();return r.width&&r.height&&getComputedStyle(e).visibility!='hidden'};
for(const e of document.querySelectorAll('body *')){if(!vis(e)||e.closest('svg')||e.closest('#toast'))continue;const s=getComputedStyle(e),r=e.getBoundingClientRect(),own=[...e.childNodes].some(n=>n.nodeType==3&&n.data.trim()),id=(e.id||e.className||e.tagName)+':'+e.textContent.slice(0,24);
if(own){if(parseFloat(s.fontSize)<13)out.push('small '+s.fontSize+' '+id);if(!e.matches('.nm')&&e.scrollWidth>e.clientWidth+1&&s.display!='inline')out.push('cut '+id);const scroll=e.closest('.strip,.track');if(!scroll&&(r.left<-1||r.right>W+1))out.push('outside '+id)}
if(e.tagName=='BUTTON'&&(r.height<43.5||r.width<43.5)&&r.top<H)out.push(`tap ${r.width|0}x${r.height|0} ${id}`)}return [...new Set(out)]}"""
bad=[]
def check(ok,what): print(('ok   ' if ok else 'FAIL ')+what); ok or bad.append(what)
async def run(p,o,lang):
  vp={'width':844,'height':390} if o=='L' else {'width':390,'height':800}; tag=f'{o}_{lang}'; print('==',tag)
  b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=FLAGS+[f'--use-file-for-fake-video-capture=/tmp/cam{o}.mjpeg'])
  c=await b.new_context(viewport=vp,locale='ar-IQ' if lang=='ar' else 'en-US',permissions=['camera'],device_scale_factor=2,has_touch=True); await c.add_init_script("if(!localStorage.shuaa)localStorage.shuaa=JSON.stringify({trained:true,met:true})"); g=await c.new_page(); errs=[]; g.on('pageerror',lambda e:errs.append(str(e))); g.set_default_timeout(60000)
  prof=lambda k:g.evaluate(f"()=>{{const p=__shuaa.acct.profile;return {k}}}")
  async def shot(n,ms=900):
    await g.wait_for_timeout(ms); await g.screenshot(path=f'{OUT}/{tag}_{n}.png'); a=await g.evaluate(AUDIT); check(not a,f'{n} layout {a}' if a else f'{n} layout')
  await g.goto(f'http://127.0.0.1:{PORT}/'); await g.wait_for_function('()=>window.__shuaa'); await g.evaluate('()=>__shuaa.ready'); await shot('home',2500)
  check(await prof("p.weapons.join()")=='pistol','starts with the pistol alone')
  buy=lambda k:g.click(f'#gearBody [data-k="{k}"]')
  # refused: level first, then funds
  await g.click('#bGear'); await g.click('#weapons [data-k=sniper]'); await shot('locked',1500); await g.click('#gearAct button'); check(await g.is_visible('#toast.on.bad') and await g.is_hidden('#dlg'),'sniper refused for level'); check(await g.evaluate("async()=>(await __shuaa.acct.buy('weapon','sniper')).code")=='level','account also says level')
  await g.click('#weapons [data-k=pistol]'); await g.click('#gearTabs [data-k=upgrades]'); await buy('pistol.mag'); check(await prof("p.up.pistol")is None,'upgrade refused without funds'); check(await g.evaluate("async()=>(await __shuaa.acct.buy('upgrade','pistol.mag')).code")=='poor','account also says poor')
  await g.click('#gearDone')
  # earn it in a real run: the wave and score are set, the end is the game's own
  async def play(wave,kills,sec=300,shoot=None):
    await g.click('#bSolo'); await g.wait_for_function("()=>__shuaa.G?.live"); r=await g.evaluate(shoot) if shoot else None
    await g.evaluate("([w,k,s])=>{const a=__shuaa,G=a.G;a.W.clearField();G.queue=[];G.next=1e12;G.rest=1e12;G.wave=w;G.kills=k;G.heads=k>>2;G.bosses=Math.floor(w/5);G.score=k*220;G.used=6;G.t0=a.now-s*1000}",[wave,kills,sec]); return r
  async def die(): await g.evaluate("()=>{const a=__shuaa;a.W.clearField();a.G.hp=1;a.G.queue=[];for(let i=0;i<4;i++)a.W.spawn('gunner',9,(i-1.5)*.2);for(let i=0;i<4000&&!a.G.done;i++)a.tickFrame(.03)}"); await g.wait_for_selector('#over:not([hidden])')
  await play(9,46); await die(); await g.wait_for_function("()=>!document.getElementById('lvUp').hidden",timeout=60000); await shot('rewards_mid',250); await g.wait_for_function("()=>document.querySelector('.got.in')"); await g.dispatch_event('#over','pointerdown'); await shot('rewards'); lv=await g.evaluate("()=>__shuaa.E.levelOf(__shuaa.acct.profile.xp)"); check(lv>1,f'levelled up to {lv}'); check(await prof("p.stats.matches")==1,'match counted once')
  await g.click('#ovC'); await g.wait_for_selector('#gear:not([hidden])'); check(await g.evaluate("()=>!__shuaa.G"),'armory straight from the rewards')
  # more matches through the account until there is something to spend
  await g.evaluate("async()=>{for(let i=0;i<9;i++)await __shuaa.acct.finishMatch({mode:'solo',score:16000,wave:14,kills:90,heads:20,bosses:2,gadgets:9,won:false,seconds:900})}"); print('   balance',await prof("[p.lp,p.xp]"))
  await g.click('#gearTabs [data-k=weapon]')
  if 'smg' in await prof('p.weapons'): w='shotgun'
  else: w='smg'
  if w in await prof('p.weapons'): w='lmg'
  await g.click(f'#weapons [data-k={w}]'); await shot('buyable',1500); lp=await prof('p.lp'); await g.click('#gearAct button'); await shot('confirm',700); await g.click('#dlg [data-k=no]'); check(await prof('p.lp')==lp,'cancel costs nothing'); await g.click('#gearAct button'); await g.click('#dlg [data-k=yes]')
  await g.wait_for_function(f"()=>__shuaa.acct.profile.eq.weapon=='{w}'"); check(await prof('p.lp')==lp-await g.evaluate(f"()=>__shuaa.E.WEAPON_SHOP.{w}.lp"),f'{w} bought and equipped, right price')
  await g.click('#weapons [data-k=pistol]'); await g.click('#gearAct button'); await g.click('#gearTabs [data-k=upgrades]')
  for u in ('pistol.mag','pistol.mag','pistol.steady'): await buy(u); await g.click('#dlg [data-k=yes]'); await g.wait_for_selector('#dlg',state='hidden'); await g.wait_for_timeout(250)
  check(await prof("p.up.pistol.mag")==2,'magazine upgraded twice'); await shot('upgrades',2900); await g.click('#gearTabs [data-k=weapon]'); await shot('stats')
  await g.click('#gearTabs [data-k=skins]'); await buy('carbon'); check(await prof("p.eq.skins.pistol||'black'")=='black','trying a skin on does not buy it'); await shot('skins',4500); await g.click('#gearAct button'); await g.click('#dlg [data-k=yes]'); await g.wait_for_function("()=>__shuaa.acct.profile.eq.skins.pistol=='carbon'"); check(True,'skin bought and worn'); await buy('gold'); await shot('skin_locked',2900)
  await g.click('#gearTabs [data-k=tacticals]'); await shot('tacticals'); await buy('medkit'); check('medkit' in await g.evaluate('()=>__shuaa.S.gads'),'tactical picked')
  await g.click('#barLp'); await shot('store',2500); check(await g.is_visible('.why') and not await g.query_selector('.set .btn,.pack .btn'),'closed store: a reason, no price, no buy button'); await g.evaluate("()=>document.getElementById('store').scrollTo(0,9e3)"); await shot('store2',1500); await g.click('#gearDone'); check(await g.is_visible('#gear'),'back from the store returns to the armory'); await g.click('#gearDone')
  await g.click('#bCareer'); await shot('career',2000); await g.evaluate("()=>document.getElementById('career').scrollTo(0,560)"); await shot('career2'); await g.click('[data-k=first_blood]'); await shot('medal',500); await g.click('#dlg [data-k=yes]'); await g.wait_for_function("()=>__shuaa.acct.profile.eq.medal=='first_blood'"); await g.click('#gearDone'); await shot('home2',1500)
  # the bigger magazine in a match
  want=await g.evaluate("()=>__shuaa.E.tuned(__shuaa.acct.profile,'pistol')"); mag=await play(3,5,60,"()=>[__shuaa.G.mag.pistol,document.getElementById('ammo').textContent,__shuaa.W.vmRef().recoil]"); check(mag[0]==want['mag']==14 and mag[2]==want['recoil'],f'match starts with {mag[0]} rounds and recoil x{mag[2]}'); await shot('play',1200)
  await g.evaluate("()=>{const a=__shuaa;a.G.mag.pistol=1;a.trigger();for(let i=0;i<99;i++)a.tickFrame(.03);a.reload();for(let i=0;i<99;i++)a.tickFrame(.03)}"); check(await g.evaluate("()=>__shuaa.G.mag.pistol")==14,'reload fills the bigger magazine')
  n=await prof('p.stats.matches'); await g.click('#pause'); await shot('paused',400); await g.click('#ovB'); await g.wait_for_selector('#ovC:not([hidden])'); await g.wait_for_timeout(500); check(await prof('p.stats.matches')==n+1,'a run ended early still counts, once'); await g.dispatch_event('#over','pointerdown'); await shot('ended'); await g.click('#ovB')
  check(await g.is_visible('#home'),'home again'); await g.reload(); await g.wait_for_function('()=>window.__shuaa'); await g.evaluate('()=>__shuaa.ready'); check(await prof("p.eq.skins.pistol")=='carbon','everything is still there after a restart')
  check(not errs,f'no page errors {set(errs)}'); await b.close()
# A pretend store, so every answer it can give is tried. Prices here are the fake store's own text.
async def shopfront(p,lang='en'):
  print('== store answers',lang); b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=FLAGS); g=await (await b.new_context(viewport={'width':390,'height':800},locale='ar-IQ' if lang=='ar' else 'en-US',device_scale_factor=2)).new_page(); errs=[]; g.on('pageerror',lambda e:errs.append(str(e)))
  await g.add_init_script("localStorage.shuaa??=JSON.stringify({trained:true,met:true,nagN:9})"); await g.goto(f'http://127.0.0.1:{PORT}/'); await g.wait_for_function('()=>window.__shuaa'); await g.evaluate("""async()=>{await __shuaa.ready;const s=__shuaa.acct.store,E=__shuaa.E,put=(k,v)=>Object.defineProperty(s,k,{value:v,configurable:true});window.ans={ok:true,got:{}};put('available',true);put('products',async()=>Object.keys(E.PRODUCTS).filter(i=>i!='lp_16000').map(id=>({id,price:'TEST '+id.length})));put('purchase',async id=>{window.asked=id;await new Promise(r=>setTimeout(r,1200));return ans});put('restore',async()=>({ok:true,count:2}))}""")
  await g.click('#bStore'); await g.wait_for_selector('.pack .btn'); await g.wait_for_timeout(2500); await g.screenshot(path=f'{OUT}/P_{lang}_store_open.png'); a=await g.evaluate(AUDIT); check(not a,f'open store layout {a}')
  check(len(await g.query_selector_all('.pack .btn'))==4,'a product the store did not return has no buy button')
  for code in ('cancelled','pending','failed'):
    await g.evaluate("c=>ans={ok:false,code:c}",code); await g.click('[data-k=lp_1800]'); check(await g.is_disabled('[data-k=lp_3300]'),'one purchase at a time'); await g.wait_for_timeout(1900); await g.screenshot(path=f'{OUT}/P_{lang}_pay_{code}.png'); check(await g.is_visible('#dlg') if code=='pending' else await g.is_visible('#toast.on'),f'{code} is explained')
    if code=='pending': await g.click('#dlg [data-k=no]')
  await g.evaluate("()=>ans={ok:true,got:{lp:500}}"); await g.click('[data-k=bundle_smg]'); await g.wait_for_selector('#dlg:not([hidden])'); await g.wait_for_timeout(300); await g.screenshot(path=f'{OUT}/P_{lang}_pay_ok.png'); await g.click('#dlg [data-k=no]'); await g.click('[data-k=restore]'); await g.wait_for_timeout(300); check('2' in await g.inner_text('#toast'),'restore reports the count'); check(not errs,f'no page errors {errs}'); await b.close()
async def main():
  d=tempfile.mkdtemp(); shutil.copytree('www',d+'/www')   # a frozen copy, so nobody's edits change the game mid-run
  srv=subprocess.Popen(['python3','-m','http.server',str(PORT),'-d',d+'/www'],stdout=-3,stderr=-3); await asyncio.sleep(1); a=sys.argv[1:] or ['P','en','L','ar']
  try:
    async with async_playwright() as p:
      for i in range(0,len(a),2): await (shopfront(p,a[i+1]) if a[i]=='S' else run(p,a[i],a[i+1]))
      if not sys.argv[1:]: await shopfront(p)
  finally: srv.kill(); shutil.rmtree(d,True)
  print('failed:' if bad else 'all passed',*bad,sep='\n  ' if bad else ' '); sys.exit(bool(bad))
if __name__=='__main__': asyncio.run(main())
