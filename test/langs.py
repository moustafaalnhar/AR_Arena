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
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=FLAGS); g=await (await b.new_context(viewport=vp,locale='en-US',service_workers='block')).new_page(); errs=[]; g.on('pageerror',lambda e:errs.append(str(e))); await g.goto(f'http://127.0.0.1:{PORT}/'); await g.wait_for_function('()=>window.__shuaa'); await g.evaluate("async()=>{await __shuaa.ready;for(let i=0;i<9;i++)await __shuaa.acct.finishMatch({mode:'solo',score:16000,wave:14,kills:90,heads:20,bosses:2,gadgets:9,won:false,seconds:900})}")
        for l in sys.argv[1:] or await g.evaluate("async()=>(await import('./js/i18n.js')).LANGS.map(l=>l.id)"):
          await g.evaluate("async l=>{__shuaa.show('home');await __shuaa.setLang(l)}",l); assert await g.evaluate("()=>document.documentElement.dataset.l")==l
          async def look(n,ms=120):
            await g.wait_for_timeout(ms); a=await g.evaluate(AUDIT); await g.screenshot(path=f'{OUT}/lang_{l}_{o}_{n}.png')
            if a: bad.append(f'{l} {o} {n}: {a}'); print('FAIL',bad[-1])
          await look('home',400); await g.click('#lang'); await look('languages'); await g.click('#dlg [data-k=no]'); await g.click('#mute'); await look('settings'); await g.click('#dlg [data-k=no]')
          await g.click('#bGear'); await g.click('#weapons [data-k=lmg]'); await g.click('#gearTabs [data-k=weapon]'); await look('weapon'); await g.click('#weapons [data-k=rifle]')
          for t in ('upgrades','skins','tacticals'): await g.click(f'#gearTabs [data-k={t}]'); await look(t)
          await g.click('#gearTabs [data-k=upgrades]'); await g.click('#gearBody [data-k="rifle.steady"]'); await look('confirm'); await g.click('#dlg [data-k=no]'); await g.click('#gearDone')
          await g.click('#bStore'); await look('store'); await g.click('#gearDone'); await g.click('#bCareer'); await look('career'); await g.evaluate("()=>document.getElementById('career').scrollTo(0,520)"); await look('career2'); await g.click('#gearDone')
          await g.click('#bFfa'); await look('ffa'); await g.click('#frBack'); await g.click('#bTeams'); await g.click('#modes [data-k=siege]'); await look('teams'); await g.click('#bMarker'); await look('marker'); await g.click('#gearDone'); await g.click('#frBack')
          # every tip and every message in the match, on the real HUD
          await g.evaluate("()=>{const s=__shuaa.S;s.tips=[];document.getElementById('home').hidden=true;document.getElementById('hud').hidden=false;for(const i of ['title','me','gunTag'])document.getElementById(i).hidden=true}")
          for k in ('loot_aim','colors','plant'): await g.evaluate("k=>{__shuaa.Tips.clear();__shuaa.Tips.tip(k)}",k); await look('tip_'+k,60)
          await g.evaluate("async()=>{const {t}=await import('./js/i18n.js'),$=i=>document.getElementById(i);__shuaa.Tips.clear();$('down').hidden=false;$('downT').textContent=t('down');$('downT').style.setProperty('--n',[...t('down')].reduce((n,c)=>n+(c>'\\u2e80'?1.45:1),0));$('downN').textContent='28';$('downBy').textContent=t('down_by','Maximilian');$('downL').textContent=t('looted_by','Maximilian');$('downWhy').textContent=t('down_show');$('downTip').textContent=t('tip_down')}"); await look('down',60)
          await g.evaluate("async()=>{const {t}=await import('./js/i18n.js'),$=i=>document.getElementById(i);$('down').hidden=true;$('siege').hidden=$('act').hidden=false;$('sgNote').hidden=false;$('sgRole').textContent=t('defend');$('sgHp').textContent='100%';$('sgNote').textContent=t('find_tower');$('actT').textContent=t('take_ammo');$('actN').textContent='Maximilian';$('msg').textContent=t('planted_def')}"); await look('siege',60)
          await g.evaluate("()=>{for(const i of ['siege','act'])document.getElementById(i).hidden=true;document.getElementById('msg').textContent='';__shuaa.show('home')}")
        print(o,'done, page errors:',set(errs)); errs and bad.append(str(errs)); await b.close()
  finally: srv.kill(); shutil.rmtree(d,True)
  print('all fit' if not bad else f'{len(bad)} problems'); sys.exit(bool(bad))
asyncio.run(main())
