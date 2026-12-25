# Every menu screen in all fifteen languages and both orientations: nothing cut off, off screen, too small to read or too small to tap.
# Usage: python3 test/langs.py [language ...]   Pictures go to /tmp/fe/lang_*.png
import asyncio,subprocess,sys,shutil,tempfile
from playwright.async_api import async_playwright
from shop import AUDIT,FLAGS,OUT
PORT=8206; bad=[]
async def main():
  d=tempfile.mkdtemp(); shutil.copytree('www',d+'/www'); srv=subprocess.Popen(['python3','-m','http.server',str(PORT),'-d',d+'/www'],stdout=-3,stderr=-3); await asyncio.sleep(1)
  try:
    async with async_playwright() as p:
      for o,vp in (('P',{'width':390,'height':800}),('L',{'width':844,'height':390})):
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=FLAGS); g=await (await b.new_context(viewport=vp,locale='en-US',service_workers='block')).new_page(); errs=[]; g.on('pageerror',lambda e:errs.append(str(e))); await g.route('https://ararena.duckdns.org:8500/**',lambda r:r.abort()); await g.add_init_script("if(!localStorage.shuaa)localStorage.shuaa=JSON.stringify({lang:'en',snd:false,met:true,trained:true,near:false,nagN:9});localStorage['ararena.profile']??=JSON.stringify({v:2,xp:60000,lp:900,weapons:['pistol','smg','rifle','blaster'],skins:['black'],season:{n:1,xp:9000}})"); await g.goto(f'http://127.0.0.1:{PORT}/'); await g.wait_for_function('()=>window.__shuaa'); await g.evaluate("async()=>{await __shuaa.ready;for(let i=0;i<9;i++)await __shuaa.acct.finishMatch({mode:'solo',score:16000,wave:14,kills:90,heads:20,bosses:2,gadgets:9,won:false,seconds:900})}")
        for l in sys.argv[1:] or await g.evaluate("async()=>(await import('./js/i18n.js')).LANGS.map(l=>l.id)"):
          await g.evaluate("async l=>{__shuaa.show('home');await __shuaa.setLang(l)}",l); assert await g.evaluate("()=>document.documentElement.dataset.l")==l
          async def look(n,ms=120):
            await g.wait_for_timeout(ms); a=await g.evaluate(AUDIT); await g.screenshot(path=f'{OUT}/lang_{l}_{o}_{n}.png')
            if a: bad.append(f'{l} {o} {n}: {a}'); print('FAIL',bad[-1])
          await look('home',400); await g.click('#lang'); await look('languages'); await g.click('#dlg [data-k=no]'); await g.click('#mute'); await look('settings'); await g.click('#dlg [data-k=no]')
          await g.click('#bGear'); await g.click('#weapons [data-k=lmg]'); await g.click('#gearTabs [data-k=weapon]'); await look('weapon'); await g.click('#weapons [data-k=rifle]')
          for t in ('upgrades','skins','tacticals','mate'): await g.click(f'#gearTabs [data-k={t}]'); await look(t)
          await g.click('#gearTabs [data-k=upgrades]'); await g.click('#gearBody [data-k="rifle.steady"]'); await look('confirm'); await g.click('#dlg [data-k=no]'); await g.click('#gearDone')
          await g.click('#bStore'); await look('store'); await g.click('#gearDone'); await g.click('#bCareer'); await look('career'); await g.evaluate("()=>document.getElementById('career').scrollTo(0,520)"); await look('career2'); await g.click('#gearDone')
          await g.click('#bFfa'); await look('ffa'); await g.click('#frBack'); await g.click('#bTeams'); await g.click('#modes [data-k=siege]'); await look('teams'); await g.click('#bMarker'); await look('marker'); await g.click('#gearDone'); await g.click('#frBack')
          # screens that need a server or a room, with made-up answers
          await g.evaluate("""()=>{const a=__shuaa.acct,P=(id,name,level,medal)=>({id,name,level,medal,tag:'DUNE'}),put=(k,v)=>Object.defineProperty(a,k,{value:v,configurable:true});window.kept??=a.link;put('link',{available:true,methods:['google','apple'],linked:['apple'],hasCode:true,createCode:async()=>({ok:true,code:'ABCD-EFGH-JKLM-NPQR-STUV-WXYZ'})});
            put('social',{available:true,me:{id:'a',name:'Falcon',code:'TCFG-SG9F'},friends:async()=>({ok:true,friends:[P('b','Brave Lion 788',12,'lion')],requests:[P('c','Maximilian',7,null)]}),clan:async()=>({ok:true,clan:null}),board:async()=>({ok:true,rows:[1,2,3].map(rank=>({rank,...P('r'+rank,'Player '+rank),value:90000/rank})),me:{rank:1204,value:812},more:true})})}"""); await g.evaluate("()=>__shuaa.show('home')"); await look('home4')
          await g.click('#mute'); await g.click('#dlg [data-k=account]'); await look('account'); await g.click('#accIn [data-k=newcode]'); await g.click('#dlg [data-k=yes]'); await g.wait_for_selector('.codebox'); await look('code'); await g.click('#dlg [data-k=no]'); await g.evaluate("()=>{const a=__shuaa.acct;Object.defineProperty(a,'link',{value:kept,configurable:true});__shuaa.show('account')}"); await look('account_local'); await g.click('#gearDone')
          await g.click('#bSocial'); await g.wait_for_selector('.req'); await look('friends'); await g.click('#socIn [data-k=tclan]'); await g.wait_for_selector('#socName'); await look('clan'); await g.click('#socIn [data-k=tboard]'); await g.wait_for_selector('.brow'); await look('board'); await g.evaluate("()=>{Object.defineProperty(__shuaa.acct,'social',{value:undefined,configurable:true});__shuaa.show('home')}")
          await g.evaluate("""async()=>{const R=await import('./js/ui-room.js'),st={me:'a',mode:'tdm',code:'ABCD',goal:20,options:{teamSize:5,goal:0,minutes:10,marker:'a4',bands:'on'},players:[{id:'a',name:'Ali',team:0,band:'red'},{id:'b',name:'Maximilian',team:1,band:'blue'}]};__shuaa.show('lobby');const X={st,room:{isHost:true,setOptions(){},send(){}},hue:()=>'red',scan(){},unscanned:p=>p.id=='b'};document.getElementById('lobOpts').replaceChildren(R.options(X));document.getElementById('plist').replaceChildren(...R.sides(X).filter(Boolean))}"""); await look('bands'); await g.evaluate("()=>__shuaa.show('home')")
          # every tip and every message in the match, on the real HUD
          await g.evaluate("()=>{const s=__shuaa.S;s.tips=[];document.getElementById('home').hidden=true;document.getElementById('hud').hidden=false;for(const i of ['title','me','gunTag'])document.getElementById(i).hidden=true}")
          await g.evaluate("async()=>{const {t}=await import('./js/i18n.js'),$=i=>document.getElementById(i);$('train').hidden=false;$('trD').textContent='5/6';$('trX').textContent=t('skip')}")
          for k in ('look','aim','dodge'): await g.evaluate("async k=>{const {t}=await import('./js/i18n.js');document.getElementById('trT').textContent=t('tr_'+k)}",k); await look('train_'+k,40)
          await g.evaluate("()=>{document.getElementById('train').hidden=true}")
          for k in (['dmg','luck','ricochet'],['cool','bond','leech'],['calm','plate','boom']): await g.evaluate("async k=>{const {t}=await import('./js/i18n.js'),$=i=>document.getElementById(i);$('cards').hidden=false;$('cardsT').textContent=t('pick');$('cardsL').innerHTML=k.map(x=>'<button><svg viewBox=\"0 0 32 32\"></svg><span>'+t('pk_'+x)+'</span><i>+20%</i></button>').join('')}",k); await look('cards_'+k[0],40)
          await g.evaluate("()=>{document.getElementById('cards').hidden=true}")
          for k in ('loot_aim','colors','colors_ffa','plant'): await g.evaluate("k=>{__shuaa.Tips.clear();__shuaa.Tips.tip(k)}",k); await look('tip_'+k,60)
          await g.evaluate("async()=>{const {t}=await import('./js/i18n.js'),$=i=>document.getElementById(i);__shuaa.Tips.clear();$('down').hidden=false;$('hud').classList.add('downed');$('downT').textContent=t('down');$('downN').textContent='28';$('downBy').textContent=t('down_by','Maximilian');$('downL').textContent=t('looted_by','Maximilian');$('downTip').textContent=t('tip_down')}"); await look('down',60)
          await g.evaluate("async()=>{const {t}=await import('./js/i18n.js'),$=i=>document.getElementById(i);$('down').hidden=true;$('hud').classList.remove('downed');$('siege').hidden=$('act').hidden=false;$('sgNote').hidden=false;$('sgRole').textContent=t('defend');$('sgHp').textContent='100%';$('sgNote').textContent=t('find_tower');$('actT').textContent=t('take_ammo');$('actN').textContent='Maximilian';$('msg').textContent=t('planted_def')}"); await look('siege',60)
          await g.evaluate("()=>{for(const i of ['siege','act'])document.getElementById(i).hidden=true;document.getElementById('msg').textContent='';__shuaa.show('home')}")
        print(o,'done, page errors:',set(errs)); errs and bad.append(str(errs)); await b.close()
  finally: srv.kill(); shutil.rmtree(d,True)
  print('all fit' if not bad else f'{len(bad)} problems'); sys.exit(bool(bad))
asyncio.run(main())
