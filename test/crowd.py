# How many phones can one host carry? N real WebRTC guests join one host and all shoot at once.
import asyncio,subprocess,sys
from playwright.async_api import async_playwright
N=int(sys.argv[1])
async def main():
  s=[subprocess.Popen(['python3','-m','http.server','8126','-d','www'],stdout=-3,stderr=-3),subprocess.Popen(['node','test/peer-server.js'],stdout=-3,stderr=-3)]; await asyncio.sleep(2)
  async with async_playwright() as p:
    pg=[]
    for i in range(2):
      b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--disable-gpu','--disable-features=WebRtcHideLocalIpsWithMdns']); g=await b.new_page(); await g.route('**/js/main.js',lambda r:r.fulfill(body='',content_type='text/javascript')); await g.goto('http://127.0.0.1:8126/'); await g.evaluate("window.SHUAA_PEER={admit:true,host:'127.0.0.1',port:9000,path:'/',config:{iceServers:[]}}"); pg.append(g)
    H,C=pg
    code=await H.evaluate("async()=>{const N=await import('./js/net.js');window.st=null;window.room=await N.host({name:'Host',weapon:'rifle',mode:'tdm',settings:{minutes:15},onState:s=>st=s,onEvent(){},onError:e=>console.log(e)});return room.code}")
    print(N,'guests joined in s:',await C.evaluate("""async([code,n])=>{const N=await import('./js/net.js'),t=performance.now();window.g=[];window.lost=0;for(let i=0;i<n;i+=5)await Promise.all(Array.from({length:Math.min(5,n-i)},async()=>{const o={ev:0,n:0,s:null};o.r=await N.join({code,name:'G'+g.length,weapon:'rifle',onState:s=>{o.s=s;o.n++},onEvent:e=>{o.ev++;if(o.t){(window.lat||=[]).push(performance.now()-o.t);o.t=0}},onError:()=>lost++});g.push(o)}));return ((performance.now()-t)/1000).toFixed(1)}""",[code,N]))
    await H.evaluate("room.start()"); await H.wait_for_function("st.phase=='play'",timeout=20000)
    r=await C.evaluate("""async()=>{g.forEach(o=>o.n=0);const end=performance.now()+8000;while(performance.now()<end&&g[0].s.phase=='play'){for(const o of g){const me=o.s.players.find(p=>p.id==o.s.me),f=o.s.players.filter(p=>p.team!=me.team&&p.alive);if(me.alive&&f.length){o.t=performance.now();o.r.send({t:'hit',to:f[Math.random()*f.length|0].id,zone:'limb'})}}await new Promise(r=>setTimeout(r,200))}await new Promise(r=>setTimeout(r,600));lat.sort((a,b)=>a-b);return {events:lat.length,median_ms:Math.round(lat[lat.length>>1]),p95_ms:Math.round(lat[lat.length*.95|0]),updates_per_s:+(g[0].n/8.6).toFixed(1),lost}}""")
    h=await H.evaluate("({n:st.players.length,score:st.teamScore,hp:st.players.map(p=>p.id+p.hp).slice(1).sort()})"); c=await C.evaluate("g.map(o=>({n:o.s.players.length,score:o.s.teamScore,hp:o.s.players.map(p=>p.id+p.hp).filter(x=>!x.startsWith('host')).sort()}))")
    print(r,'| everyone agrees with host:',all(x['n']==h['n'] and x['score']==h['score'] for x in c), h['n'],h['score'])
  [x.kill() for x in s]
asyncio.run(main())
