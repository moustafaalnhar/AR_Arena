# The host disappears in the middle of a team match, in four ways. The others must play on with the same score. Needs /tmp/camA.mjpeg.
import asyncio,atexit,shutil,subprocess,sys,tempfile,time
from playwright.async_api import async_playwright
bad=0
def check(ok,t):
  global bad; print('ok  ' if ok else 'FAIL',t,flush=True); bad+=not ok
PAGE='''<!doctype html><script>window.SHUAA_PEER={admit:true,host:'127.0.0.1',port:9000,path:'/',config:{iceServers:[]}}</script><script type=module>
import * as N from './js/net.js';window.N=N;window.log=[];window.s=null;window.err=null;const cb=n=>({name:n,weapon:'rifle',onState:x=>s=x,onEvent:e=>{if(['moving','moved'].includes(e.t))log.push([e.t,!!e.me,Math.round(performance.now())])},onError:e=>err=e.message||String(e)});
window.make=async(mode)=>{window.r=await N.host({...cb('Host'),mode});return r.code};window.enter=async(n,code)=>{window.r=await N.join({...cb(n),code})}</script>'''
async def main():
  d=tempfile.mkdtemp()+'/www'; shutil.copytree('www',d); open(d+'/t.html','w').write(PAGE)
  for a in (['python3','-m','http.server','8129','-d',d],['node','test/peer-server.js']): p=subprocess.Popen(a,stdout=-3,stderr=open('/tmp/hg_'+a[0]+'.log','w')); atexit.register(p.kill)
  await asyncio.sleep(6)
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--disable-features=WebRtcHideLocalIpsWithMdns'])
    async def phone():
      c=await b.new_context(service_workers='block'); g=await c.new_page(); N0=len(b.contexts); g.on('console',lambda m,N0=N0:print('  ',N0,round(time.time()%1000,1),m.text) if 'DBG' in m.text and '-v' in sys.argv else None); g.on('pageerror',lambda e:check(False,'page: '+str(e)))
      await g.goto('http://127.0.0.1:8129/t.html'); await g.wait_for_function('()=>window.enter'); return g
    async def room(n,mode='tdm'):
      G=[await phone() for _ in range(n)]; code=await G[0].evaluate('m=>make(m)',mode)
      for i,g in enumerate(G[1:],1): await g.evaluate('([n,c])=>enter(n,c)',[f'P{i}',code])
      await G[0].wait_for_function('n=>s.players.length==n',arg=n); return G,code
    async def play(G):
      await G[0].evaluate('()=>r.start()'); await G[1].wait_for_function("()=>s?.phase=='play'",timeout=15000)
      await G[1].evaluate("()=>{const me=s.players.find(p=>p.id==s.me),t=s.players.find(p=>p.id!=me.id&&(s.mode!='tdm'||p.team!=me.team));window.k=setInterval(()=>r.send({t:'hit',to:t.id,zone:'head'}),130)}"); await G[1].wait_for_function('()=>s.players.some(p=>p.deaths)',timeout=12000); await G[1].evaluate('()=>clearInterval(k)'); await G[1].wait_for_timeout(1300); return await G[1].evaluate('()=>s.teamScore')
    look=lambda g:g.evaluate("()=>({n:s.players.map(p=>p.name).sort(),score:s.teamScore,phase:s.phase,host:r.isHost,end:s.endIn,err,log})")
    for how in [a for a in sys.argv[1:] if a!='-v'] or ('leaves','is closed','goes silent'):
      G,code=await room(5); score=await play(G); t=time.time(); end=(await look(G[1]))['end']
      if how=='leaves': await G[0].evaluate('()=>r.leave()')
      elif how=='is closed': await G[0].context.close()
      else: await G[0].evaluate("()=>{const t=performance.now();while(performance.now()-t<34000);}") if False else asyncio.ensure_future(G[0].evaluate("()=>{const t=performance.now();while(performance.now()-t<34000);}"))
      R=G[1:]
      try:
        for g in R: await g.wait_for_function("()=>log.some(x=>x[0]=='moved')||err",timeout=45000)
        dt=time.time()-t; await R[0].wait_for_function('()=>s.players.length==4',timeout=5000); await R[0].wait_for_timeout(900); L=[await look(g) for g in R]
        check([x['host'] for x in L].count(True)==1 and L[0]['host'],f'host {how}: the first deputy takes over, after {dt:.1f} s'); check(all(x['err'] is None and x['n']==['P1','P2','P3','P4'] and x['score']==score and x['phase']=='play' for x in L),f"   all four are there with the score {score}: {[(x['n'],x['score'],x['phase'],x['err']) for x in L] if any(x['score']!=score or x['err'] for x in L) else ''}")
        await R[0].wait_for_timeout(1200); a=await R[1].evaluate("()=>{const me=s.players.find(p=>p.id==s.me),t=s.players.find(p=>p.team!=me.team&&p.alive);window.k=setInterval(()=>r.send({t:'hit',to:t.id,zone:'head'}),130);return s.teamScore[0]+s.teamScore[1]}"); await R[2].wait_for_function('a=>s.teamScore[0]+s.teamScore[1]>a',arg=a,timeout=9000); await R[1].evaluate('()=>clearInterval(k)'); check(True,'   hits count on the new host')
        if how=='leaves':
          await R[0].context.close(); await asyncio.sleep(24); X=[await look(g) for g in R[1:]]; check(sum(x['host'] for x in X)==1 and all(x['n']==['P2','P3','P4'] and not x['err'] and x['phase']=='play' for x in X),f"   the new host closes too: the next one takes over {[(x['n'],x['host'],x['err']) for x in X]}")
          if bad: print([(await look(g)) for g in R[1:]],flush=True)
        if how=='is closed':
          N=await phone(); ok=False
          for _ in range(8):
            try: await N.evaluate("([n,c])=>enter(n,c)",['Late',code]); ok=True; break
            except Exception as e: why=str(e)[:90]; await asyncio.sleep(4) if 'locked' not in why else None; ok='locked' in why
            if ok: break
          check(ok,'   the room code leads to the new host again'); await N.context.close()
        if how=='goes silent':
          await G[0].wait_for_function('()=>err',timeout=45000); check(await G[0].evaluate('()=>err')=='lost','   the old host wakes up and is told that the match moved on')
      except Exception as e: check(False,f'host {how}: '+str(e)[:200]); print([await look(g) for g in R if not g.is_closed()])
      for g in G:
        if not g.is_closed(): await g.context.close()
    if sys.argv[1:]: return
    # two players: the one who stays wins when the host really left
    G,_=await room(2,'dm'); await play(G); await G[0].context.close(); await G[1].wait_for_function("()=>s.phase=='over'||err",timeout=30000); x=await G[1].evaluate('()=>[s.phase,s.won,err]'); check(x==['over',True,None],f'duel, host closes: the other wins {x}'); await G[1].context.close()
    # a guest drops out for a moment and comes back with everything
    G,_=await room(4); score=await play(G); await G[1].evaluate("()=>{const c=Object.values(r.peer.connections).flat()[0];c.close()}"); await G[1].wait_for_function("()=>log.some(x=>x[0]=='moved')||err",timeout=20000); await G[1].wait_for_timeout(700); x=await look(G[1]); h=await look(G[0]); check(not x['err'] and not x['host'] and h['host'] and h['score']==score and len(h['n'])==4,f"a guest loses the line and returns: {x['err']} {h['n']} {h['score']}")
    await G[0].evaluate("()=>r.kick(s.players.find(p=>p.name=='P2').id)"); await G[2].wait_for_function('()=>err',timeout=9000); check(await G[2].evaluate('()=>err')=='refused','a player who was sent away stays away'); await G[0].context.close(); await G[3].wait_for_function("()=>log.some(x=>x[0]=='moved')||err",timeout=30000); await G[3].wait_for_timeout(1500); x=await look(G[3]); check(not x['err'] and 'P2' not in x['n'],f"and the new host knows that too {x['n']}")
    await b.close()
  sys.exit(bool(bad))
asyncio.run(main())
