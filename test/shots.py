import asyncio,subprocess
from playwright.async_api import async_playwright
JS="""([kinds,frames,ads,w])=>{const a=__shuaa;a.W.clearField();a.G.queue=[];a.G.wave=5;a.G.next=1e12;a.setZoom(false);for(const [k,y,p,d] of kinds){const o=a.W.spawn(k,5,y);o.pitch=p;o.dist=o.near=d;o.next=99}for(let i=0;i<frames;i++)a.tickFrame(.03);if(ads){a.setZoom(true);for(let i=0;i<20;i++)a.tickFrame(.03)}a.W.camera.updateMatrixWorld(true);a.trigger();a.tickFrame(.012);a.W.render()}"""
async def main():
  srv=subprocess.Popen(['python3','-m','http.server','8123','-d','www'],stdout=-3,stderr=-3); await asyncio.sleep(1)
  async with async_playwright() as p:
    for tag,vp in (('L',{'width':844,'height':390}),('P',{'width':390,'height':800})):
      b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream',f'--use-file-for-fake-video-capture=/tmp/cam{tag}.mjpeg'])
      c=await b.new_context(viewport=vp,locale='en-US',permissions=['camera'],device_scale_factor=2); pg=await c.new_page(); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
      await pg.goto('http://127.0.0.1:8123/'); await pg.wait_for_timeout(2500); S=lambda n:pg.screenshot(path=f'/tmp/{tag}_{n}.png'); await S('home')
      await pg.click('#bGear'); await pg.wait_for_timeout(900); await S('gear'); await pg.click('#gearDone'); await pg.evaluate("()=>__shuaa.setLang('ar')"); await pg.wait_for_timeout(500); await S('ar'); await pg.evaluate("()=>__shuaa.setLang('en')")
      await pg.click('#bSolo'); await pg.wait_for_timeout(2500)
      if tag=='L':
        r=await pg.evaluate("""()=>{const a=__shuaa,L=a.W.look;for(let i=0;i<14000&&!a.G.done;i++){const d=a.W.drones[0];if(d){const p=(d.orbs[0]&&d.orbs[0].o.getWorldPosition(d.o.position.clone()))||d.o.position;L.yaw+=(Math.atan2(-p.x,-p.z)-L.yaw)*.15;L.pitch+=(Math.asin(p.y/p.length())-L.pitch)*.15;a.W.applyDrag();a.W.camera.updateMatrixWorld();if(i%5==0)a.trigger()}a.tickFrame(.025)}return {wave:a.G.wave,score:a.G.score,done:a.G.done,acc:a.G.hits/a.G.shots,sec:a.now/1000}}"""); print('bot',r)
        await pg.wait_for_timeout(1600); await S('over'); await pg.click('#ovA'); await pg.wait_for_timeout(800); await pg.evaluate("()=>{__shuaa.W.look.yaw=0;__shuaa.W.look.pitch=.03;__shuaa.W.applyDrag()}")
      await pg.evaluate(JS,[[['gunner',-.12,.16,6.5],['scout',.16,.24,5.5],['scout',-.42,.2,8]],50,False,'']); await S('play')
      await pg.evaluate(JS,[[['stomper',.0,.1,9],['scout',.3,.25,8]],40,True,'']); await S('ads')
      await pg.evaluate(JS,[[['boss',.02,.17,9.5]],40,False,'']); await S('boss')
      for w in ('sniper','shotgun','lmg','smg'):
        await pg.evaluate("w=>{__shuaa.setZoom(false);__shuaa.W.equip(w,{sniper:2,shotgun:0,lmg:1,smg:3}[w],true);__shuaa.G.cur=w;__shuaa.G.mag[w]=30}",w); await pg.evaluate(JS,[[['gunner',-.1,.14,7]],30,w=='sniper',w]); await S(w)
      print(tag,'errors',set(errs)); await b.close()
  srv.kill()
asyncio.run(main())
