# Draws two invented players over the real game screen: the border has to be there, in the team's colour, and no graphics program may fail. Usage: test/outline.py picture.png
import asyncio,subprocess,sys,io
from PIL import Image
from playwright.async_api import async_playwright
async def main():
  s=subprocess.Popen(['python3','-m','http.server','8133','-d','www'],stdout=-3,stderr=-3); await asyncio.sleep(1)
  try:
   async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream']); g=await (await b.new_context(viewport={'width':420,'height':800},service_workers='block',permissions=['camera'])).new_page(); bad=[]; g.set_default_timeout(90000)
    g.on('console',lambda m:bad.append(m.text[:300]) if 'Shader Error' in m.text else None); g.on('pageerror',lambda e:bad.append(str(e))); await g.route('https://ararena.duckdns.org:8500/**',lambda r:r.abort()); await g.add_init_script("localStorage.shuaa=JSON.stringify({lang:'en',snd:false,met:true,trained:true,near:false,nagN:9})")
    await g.goto('http://127.0.0.1:8133/'); await g.wait_for_function('()=>window.__shuaa'); await g.evaluate('()=>__shuaa.ready'); await g.evaluate("()=>__shuaa.solo?__shuaa.solo():document.getElementById('bSolo').click()"); await g.wait_for_function("()=>__shuaa.screen=='hud'")
    shot=lambda n:g.evaluate("""([on])=>{const J=[[0,-90],[-5,-95],[5,-95],[-10,-92],[10,-92],[-28,-60],[28,-60],[-36,-25],[36,-25],[-38,8],[38,8],[-17,15],[17,15],[-19,70],[19,70],[-20,125],[20,125]],W=__shuaa.W;clearInterval(window.tt);const f=()=>{const L=on?[0,1].map(i=>({id:'t'+i,team:i,out:false,label:'P'+i,distance:4,points:J.map(([a,b])=>({x:110+i*180+a,y:300+b,s:.9}))})):[];W.showBodies(L);};f();window.tt=setInterval(f,60)}""",[n])
    await shot(1); await g.wait_for_timeout(5000); await g.evaluate("()=>{for(const e of document.querySelectorAll('#hud,.sheet'))e.style.opacity=0}"); im=Image.open(io.BytesIO(await g.screenshot())).convert('RGB'); im.save(sys.argv[1] if len(sys.argv)>1 else '/dev/null','PNG'); P=im.crop((40,170,380,470)).getdata(); red=sum(r>200 and g<110 and b<110 for r,g,b in P); blue=sum(b>200 and r<110 and g<190 for r,g,b in P); print('red',red,'blue',blue,bad); ok=red>150 and blue>150 and not bad; print('ok   both borders are drawn' if ok else 'FAIL no border'); sys.exit(not ok)
  finally: s.kill()
asyncio.run(main())
