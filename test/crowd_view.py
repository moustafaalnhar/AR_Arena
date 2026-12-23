# The crowd detector next to the crosshair detector: what it costs, whether the crosshair keeps its speed, whether memory is given back, and armbands painted on a real photo.
# Usage: test/crowd_view.py photo-with-people [folder with tf-backend-wasm, faster than software WebGL on a machine without graphics chip]
import asyncio,subprocess,json,sys,os
from playwright.async_api import async_playwright
PH=sys.argv[1]; WA=sys.argv[2] if len(sys.argv)>2 else None; W='www/'
async def main():
  s=[subprocess.Popen(['python3','-m','http.server','8132','-d','www'],stdout=-3,stderr=-3)]; await asyncio.sleep(1)
  try:
   async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-proxy-server','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']); g=await (await b.new_context(service_workers='block')).new_page(); g.on('pageerror',lambda e:print('PAGEERR',e)); await g.route('**/js/main.js',lambda r:r.fulfill(body='',content_type='text/javascript')); await g.route('**/photo',lambda r:r.fulfill(path=PH))
    if WA:
      js=open(W+'lib/tf.min.js').read()+'\n'+open(WA+'/tf-backend-wasm.min.js').read()+"\ntf.wasm.setWasmPaths('/wasm/');tf.setBackend('wasm');"; await g.route('**/lib/tf.min.js',lambda r:r.fulfill(body=js,content_type='text/javascript')); await g.route('**/wasm/*',lambda r:r.fulfill(path=WA+'/'+r.request.url.split('/')[-1]))
    await g.goto('http://127.0.0.1:8132/')
    print(json.dumps(await g.evaluate("""async()=>{const V=await import('./js/vision.js'),w=ms=>new Promise(r=>setTimeout(r,ms)),load=u=>new Promise(r=>{const i=new Image();i.onload=()=>r(i);i.src=u}),im=await load('photo'),o={};await V.load();o.backend=tf.getBackend();for(let i=0;i<5;i++)await V.look(im);const t0=V._test.tensors();
      const rate=async(crowd,ms)=>{let n=0,c=0,end=performance.now()+ms,wait=0,seen=null;while(performance.now()<end){const t=performance.now();await V.look(im);wait=Math.max(wait,performance.now()-t);n++;if(crowd){V.everyone(im).then(l=>{if(l!==seen){seen=l;c++}});}await w(25)}return {looks_per_s:+(n/ms*1000).toFixed(1),longest_look_ms:Math.round(wait),crowd_per_s:+(c/ms*1000).toFixed(1)}};
      o.alone=await rate(false,4000);const t=performance.now();await V.loadCrowd();o.load_ms=Math.round(performance.now()-t);const t1=V._test.tensors();o.together=await rate(true,8000);o.crowd=V.vision.crowd;o.crowd_ms=Math.round(V.vision.crowdMs);o.single_ms=Math.round(V.vision.ms);o.people=V.vision.people.length;o.leak=V._test.tensors()-t1;await V.unloadCrowd();await w(100);o.given_back=V._test.tensors()===t0;o.after=(await V.everyone(im)).length;
      await V.loadCrowd();V._test.hurry(2);let l=await V.everyone(im);const c=document.createElement('canvas');c.width=im.width*2;c.height=im.height*2;const x=c.getContext('2d');const C={red:'#d8202a',blue:'#1c5fe0',green:'#1f9e3c',yellow:'#f2d416',orange:'#ff7a00',purple:'#7a2bd6'};o.bands={};
      for(const n of ['none',...Object.keys(C)]){x.drawImage(im,0,0,c.width,c.height);if(n!=='none')for(const q of l)for(const [s,e] of [[5,7],[6,8]]){const a=q.k[s],b=q.k[e];if(a.s<.35||b.s<.35)continue;const X=(a.x+(b.x-a.x)*.5)*c.width,Y=(a.y+(b.y-a.y)*.5)*c.height,L=Math.hypot((b.x-a.x)*c.width,(b.y-a.y)*c.height);x.save();x.translate(X,Y);x.rotate(Math.atan2((b.y-a.y)*c.height,(b.x-a.x)*c.width));x.fillStyle=C[n];x.globalAlpha=.9;x.fillRect(-L*.17,-L*.3,L*.34,L*.6);x.restore()}const r={};let m;for(let i=0;i<18;i++){V._test.hurry(2);m=await V.everyone(c)}for(const q of m)r[q.band]=(r[q.band]||0)+1;o.bands[n]=r}return o}"""))); await b.close()
  finally: [x.kill() for x in s]
asyncio.run(main())
