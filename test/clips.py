# Match clips in a real browser: is there a film, does it hold the camera, the 3D layer and the score line, how long is it, what does it cost, and is the microphone kept out?
import asyncio,subprocess,base64,json
from playwright.async_api import async_playwright
async def main():
  s=[subprocess.Popen(['python3','-m','http.server','8131','-d','www'],stdout=-3,stderr=-3)]; await asyncio.sleep(1)
  try:
   async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-proxy-server','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream','--autoplay-policy=no-user-gesture-required']); g=await (await b.new_context(service_workers='block',viewport={'width':390,'height':800},permissions=['camera','microphone'])).new_page(); g.on('pageerror',lambda e:print('PAGEERR',e)); await g.route('**/js/main.js',lambda r:r.fulfill(body='',content_type='text/javascript')); await g.goto('http://127.0.0.1:8131/')
    r=await g.evaluate("""async()=>{const {clips}=await import('./js/clips.js'),w=ms=>new Promise(r=>setTimeout(r,ms)),cam=document.getElementById('cam'),gl=document.getElementById('gl');cam.hidden=false;cam.srcObject=await navigator.mediaDevices.getUserMedia({video:true});await cam.play();gl.width=418;gl.height=828;const G=gl.getContext('webgl',{alpha:true});
      const draw=()=>{G.clearColor(0,0,0,0);G.disable(G.SCISSOR_TEST);G.clear(G.COLOR_BUFFER_BIT);G.enable(G.SCISSOR_TEST);G.scissor(150,400,120,120);G.clearColor(1,0,1,1);G.clear(G.COLOR_BUFFER_BIT);requestAnimationFrame(draw)};draw();
      const ac=new AudioContext(),mix=ac.createMediaStreamDestination(),o=ac.createOscillator();o.connect(mix);o.start();const mic=await navigator.mediaDevices.getUserMedia({audio:true});
      const log={available:clips.available,weak:clips.weak};const spy=[];const MR=MediaRecorder;window.MediaRecorder=class extends MR{constructor(s,o){super(s,o);spy.push(s)}};
      clips.setup({line:()=>'RED 3 : 2 BLUE',audio:()=>mic});clips.start();await w(300);log.withMic=spy[0].getAudioTracks().length;clips.stop();spy.length=0;
      clips.setup({slow:200,audio:()=>mix.stream});clips.start();await w(300);log.withMixer=spy[0].getAudioTracks().length;log.early=await clips.save();await w(19000);const c=await clips.save();log.first={s:c.seconds,kb:c.blob.size>>10,type:c.type};await w(2000);log.again=(await clips.save()).seconds;log.running=clips.running;log.reason=clips.reason;log.cost=clips.cost;clips.stop();log.after=[clips.running,await clips.save()];
      const v=document.createElement('video');v.muted=true;v.src=URL.createObjectURL(c.blob);await new Promise((r,n)=>{v.onloadeddata=r;v.onerror=()=>n(Error('cannot play'))});await v.play();await w(1500);log.film=[v.videoWidth,v.videoHeight];const t=document.createElement('canvas');t.width=v.videoWidth;t.height=v.videoHeight;const x=t.getContext('2d');x.drawImage(v,0,0);log.layer=[...x.getImageData(t.width/2,t.height/2-60*0,1,1).data].slice(0,3);log.png=t.toDataURL();return log}""")
    open('/tmp/clip.png','wb').write(base64.b64decode(r.pop('png').split(',')[1])); print(json.dumps(r)); await b.close()
  finally: [x.kill() for x in s]
asyncio.run(main())
