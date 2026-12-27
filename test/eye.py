# Does the player detector find somebody on phones with a good, a missing, a failing or a dying graphics chip? python3 test/eye.py   needs /tmp/camA.mjpeg, a film of a person
import asyncio, subprocess, os
from playwright.async_api import async_playwright
WWW = os.path.join(os.path.dirname(__file__), '..', 'www')
CASES = {
  'good chip': ("localStorage.arenaEye2='chip'", ''),
  'no chip': ("const o=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(k,...a){return /webgl/.test(k)&&this.id!=='gl'?null:o.call(this,k,...a)};if(self.OffscreenCanvas){const p=OffscreenCanvas.prototype.getContext;OffscreenCanvas.prototype.getContext=function(k,...a){return /webgl/.test(k)?null:p.call(this,k,...a)}}", ''),
  'failing chip': ("let q;Object.defineProperty(window,'tf',{configurable:true,get:()=>q,set(v){q=v;const l=v.loadGraphModel;Object.defineProperty(v,'loadGraphModel',{value:async(...a)=>{const m=await l(...a),e=m.execute.bind(m);m.execute=x=>v.mul(e(x),.13);return m}})}})", ''),
  'chip lost in a match': ("localStorage.arenaEye2='chip'", "()=>__shuaa.Vis._test.rescue('test')"),
}
async def main():
    srv = subprocess.Popen(['python3', '-m', 'http.server', '8180', '-d', WWW], stdout=-3, stderr=-3); await asyncio.sleep(1); bad = 0
    try:
        async with async_playwright() as p:
            for name, (init, late) in CASES.items():
                b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--use-file-for-fake-video-capture=/tmp/camA.mjpeg'])
                c = await b.new_context(viewport={'width': 360, 'height': 640}, service_workers='block', permissions=['camera']); g = await c.new_page(); g.set_default_timeout(90000); g.on('pageerror', lambda e: print('ERR', e))
                await g.route('https://ararena.duckdns.org:8500/**', lambda r: r.abort()); await g.add_init_script("localStorage.shuaa=JSON.stringify({lang:'en',snd:false,met:true,trained:true,near:false,nagN:9});" + init)
                await g.goto('http://127.0.0.1:8180/'); await g.wait_for_function('()=>window.__shuaa'); await g.evaluate('()=>__shuaa.ready')
                look = """async()=>{window.requestAnimationFrame=()=>0;const V=__shuaa.Vis,v=document.getElementById('cam');if(!v.srcObject){v.srcObject=await navigator.mediaDevices.getUserMedia({video:true});v.hidden=false;await v.play()}const t=performance.now();await V.load();const up=performance.now()-t;let n=0;const m=performance.now();for(let i=0;i<10;i++)n+=!!(await V.look(v));return {by:V.vision.by,load:Math.round(up),seen:n,ms:Math.round((performance.now()-m)/10)}}"""
                r = await g.evaluate(look)
                if late: await g.evaluate(late); await g.wait_for_function("()=>__shuaa.Vis.vision.by==='thread'"); r = await g.evaluate(look)
                ok = r['seen'] >= 5 and r['by'] == ('chip' if name == 'good chip' else 'thread'); bad += not ok; print('ok  ' if ok else 'FAIL', name, r); await b.close()
    finally: srv.kill()
    raise SystemExit(bad)
asyncio.run(main())
