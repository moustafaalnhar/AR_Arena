# A changed app claims a weapon and a medal it does not own; the phone that hosts the room asks the real server. Needs /tmp/camA.mjpeg.
import asyncio,atexit,os,re,shutil,subprocess,sys,tempfile
from playwright.async_api import async_playwright
bad=0
def check(ok,t):
  global bad; print('ok  ' if ok else 'FAIL',t); bad+=not ok
async def main():
  d=tempfile.mkdtemp(); shutil.copytree('www',d+'/www'); W='http://127.0.0.1:8127'; S='http://127.0.0.1:8183'
  f=d+'/www/js/config.js'; c=open(f).read(); open(f,'w').write(re.sub(r"SERVER = '[^']*'",f"SERVER = '{S}'",c))
  n=d+'/www/js/net.js'; c=open(n).read(); assert 'const conns = new Map(), able' in c; open(n,'w').write(c.replace('const conns = new Map(), able','window.__m = m; const conns = new Map(), able'))   # weapons are the host's secret, so the test looks inside
  run=lambda a,**k:subprocess.Popen(a,stdout=-3,stderr=-3,**k); ps=[run(['python3','-m','http.server','8127','-d',d+'/www']),run(['node','test/peer-server.js']),run(['node','server/index.mjs'],env={**os.environ,'TICKET_SECRET':'x'*40,'DB_FILE':d+'/a.db','PORT':'8183','ALLOWED_ORIGINS':W})]
  for p in ps: atexit.register(p.kill)
  await asyncio.sleep(3)
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream','--use-file-for-fake-video-capture=/tmp/camA.mjpeg','--disable-features=WebRtcHideLocalIpsWithMdns'])
    async def phone(name):
      c=await b.new_context(viewport={'width':390,'height':800},locale='en-US',permissions=['camera'],service_workers='block'); await c.add_init_script("window.SHUAA_PEER={admit:true,host:'127.0.0.1',port:9000,path:'/',config:{iceServers:[]}};if(!localStorage.shuaa)localStorage.shuaa=JSON.stringify({lang:'en',snd:false,met:true,trained:true,near:false})")
      g=await c.new_page(); g.set_default_timeout(60000); g.on('pageerror',lambda e:check(False,str(e))); await g.goto(W+'/'); await g.wait_for_function("()=>window.__shuaa?.acct?.online",timeout=60000); await g.wait_for_timeout(1200); await g.click('#bFfa'); await g.fill('#pname',name); return g
    async def join(g,code):
      await g.fill('#code',code); await g.click('#bJoin')
      try: await g.wait_for_selector('#lobby:not([hidden])',timeout=60000)
      except Exception: check(False,'could not join: '+await g.inner_text('#netMsg')); raise
    A=await phone('Host'); await A.click('#modes button:nth-child(1)'); await A.click('#bHost'); await A.wait_for_selector('#lobby:not([hidden])',timeout=60000); code=await A.inner_text('#bigCode')
    seen=lambda n:A.evaluate("n=>{const p=Object.values(__m.players).find(p=>p.name==n);return p&&[p.weapon,p.medal]}",n)
    B=await phone('Cheat'); fake="()=>{const p=__shuaa.acct.profile;p.weapons.push('minigun');p.medals.push('crown');p.eq.weapon='minigun';p.eq.medal='crown'}"
    await B.evaluate(fake); await join(B,code); await A.wait_for_function("()=>Object.keys(__m.players).length==2"); r=await seen('Cheat'); check(r==['pistol',None],f'claims a minigun and a crown, gets {r}')
    # without a word at all, as an app would do that hides from the check
    C=await phone('Silent'); await C.evaluate(fake); await C.route('**/v1/proof',lambda r:r.abort()); await join(C,code); await A.wait_for_function("()=>Object.keys(__m.players).length==3"); r=await seen('Silent'); check(r==['pistol',None],f'sends no proof, gets {r}')
    await B.click('#bLeave'); await C.click('#bLeave'); await B.wait_for_timeout(1500); await B.context.close(); await C.context.close(); await A.wait_for_function("()=>Object.keys(__m.players).length==1",timeout=90000)
    # an honest player who owns it
    subprocess.run(['node','-e',"const {DatabaseSync:D}=require('node:sqlite');const d=new D(process.argv[1]),i=process.argv[2],p=JSON.parse(d.prepare('SELECT profile FROM accounts WHERE id=?').get(i).profile);p.weapons.push('sniper');p.eq.weapon='sniper';d.prepare('UPDATE accounts SET profile=?,version=version+1 WHERE id=?').run(JSON.stringify(p),i)",d+'/a.db',await (E:=await phone('Honest')).evaluate("()=>JSON.parse(localStorage['ararena.account']).id")],check=True)
    await E.reload(); await E.wait_for_function("()=>window.__shuaa?.acct?.online"); await E.wait_for_timeout(4000); w=await E.evaluate('()=>[__shuaa.acct.profile.eq.weapon,__shuaa.acct.profile.weapons]'); check(w[0]=='sniper',f'the server gave the sniper {w}'); await E.click('#bFfa'); await E.fill('#pname','Honest'); await join(E,code); await A.wait_for_function("()=>Object.keys(__m.players).length==2"); r=await seen('Honest'); check(r and r[0]=='sniper',f'owns a sniper, gets {r}')
    await b.close()
  shutil.rmtree(d,True); sys.exit(bool(bad))
asyncio.run(main())
