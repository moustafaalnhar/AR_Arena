# How far the border is from a person while the phone turns or the person walks and the detector answers late. Numbers are in torso lengths; no detector and no camera are needed.
import asyncio,subprocess,sys,json
from playwright.async_api import async_playwright
ROOT=sys.argv[1] if len(sys.argv)>1 else 'www'
JS="""async()=>{const W=await import('./js/world.js'),T=await import('./lib/three.module.min.js');W.camera.aspect=(innerWidth+28)/(innerHeight+28);W.camera.updateProjectionMatrix();
 const D=Math.PI/180,cam=W.camera,out={};
 // a person as directions in the world: torso 10 degrees tall
 const body=(yaw)=>Array.from({length:17},(_,i)=>{const L=i<5?[0,13]:{5:[-3,8],6:[3,8],7:[-4,4],8:[4,4],9:[-4,0],10:[4,0],11:[-2,-2],12:[2,-2],13:[-2,-9],14:[2,-9],15:[-2,-16],16:[2,-16]}[i];return new T.Vector3(0,0,-1).applyEuler(new T.Euler(L[1]*D,-(L[0]+yaw)*D,0,'YXZ'))});
 const face=y=>new T.Quaternion().setFromEuler(new T.Euler(0,-y*D,0,'YXZ')),put=(v,q)=>{const c=v.clone().applyQuaternion(q.clone().invert()),t=Math.tan(cam.fov*D/2);return {x:(c.x/-c.z/t/cam.aspect+1)/2*(innerWidth+28)-14,y:(1-c.y/-c.z/t)/2*(innerHeight+28)-14,s:.9}};
 W.look.sensor=true; let clock=performance.now();const real=performance.now.bind(performance);performance.now=()=>clock;
 for(const [name,turn,walk,lateMs,every,noise=0] of [['phone turns',60,0,150,200],['person walks',0,15,150,200],['both',60,15,150,200],['slow phone, both',40,10,300,450],['still, noisy detector',0,0,150,200,.06]]){
  let e=0,n=0,worst=0,next=0;const queue=[];W.showBodies([]);
  for(let f=0;f<240;f++){const t=f/60,yaw=Math.sin(t*1.2)*turn/1.2,at=Math.sin(t*.9)*walk/.9;clock+=1000/60;cam.quaternion.copy(face(yaw));cam.updateMatrixWorld();
   if(t*1000>=next){next=t*1000+every;const q=cam.quaternion.clone();queue.push({due:t*1000+lateMs,d:{id:1,team:0,points:body(at).map(v=>{const p=put(v,q);p.x+=(Math.random()-.5)*noise*2*90;p.y+=(Math.random()-.5)*noise*2*90;return p}),q,t:clock}})}
   while(queue[0]&&queue[0].due<=t*1000)W.showBodies([queue.shift().d]);
   W.stepBodies(1/60);const h=W.bodies()?.all.find(h=>h.data);if(t<1||!h||h.vis<=0)continue;const truth=body(at).map(v=>put(v,cam.quaternion)),L=Math.hypot(truth[5].x-truth[11].x,truth[5].y-truth[11].y);let s=0;for(const i of [5,6,11,12])s+=Math.hypot(h.xy[i].x-14-truth[i].x,h.xy[i].y-14-truth[i].y)/L/4;e+=s;n++;worst=Math.max(worst,s)}
  out[name]={mean:+(e/n).toFixed(2),worst:+worst.toFixed(2),frames:n};W.showBodies([]);for(let i=0;i<60;i++)W.stepBodies(1/60)}
 return out}"""
async def main():
  s=subprocess.Popen(['python3','-m','http.server','8146','-d',ROOT],stdout=-3,stderr=-3); await asyncio.sleep(1)
  try:
    async with async_playwright() as p:
      b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']); g=await (await b.new_context(viewport={'width':390,'height':800},service_workers='block')).new_page(); g.on('pageerror',lambda e:print('PAGEERR',e)); await g.route('**/js/main.js',lambda r:r.fulfill(body='',content_type='text/javascript')); await g.route('**/js/world.js',lambda r:r.fulfill(body=open(ROOT+'/js/world.js').read()+'\nexport const bodies=()=>bodyFx, stepBodies=dt=>teamStep(dt);',content_type='text/javascript'))
      await g.goto('http://127.0.0.1:8146/'); r=await g.evaluate(JS); [print(k,v) for k,v in r.items()]
      if ROOT=='www': print('all passed' if all(v['mean']<.32 for v in r.values()) else 'FAIL border too far from the person')
  finally: s.kill()
asyncio.run(main())
