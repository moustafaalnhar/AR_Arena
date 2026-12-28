# Who is who in the clip: joins the found people into one track per player. python3 cast.py <out.json> <full1.json> <full2.json> <crop.json>
import json,sys
R=24; N=721; out,f1,f2,c=sys.argv[1:5]
full={**json.load(open(f1)),**json.load(open(f2))}; crop=json.load(open(c)); CX,CY,CW,CH=256/1280,180/720,768/1280,432/720
def info(p):
    k=p['k']; g=lambda i,j:sum(k[q][j] for q in i)/len(i); s=p.get('sig') or [0]*16
    return dict(k=k,x=g((5,6,11,12),0),y=g((5,6,11,12),1),h=abs(g((11,12),1)-g((5,6),1)),red=s[0]+s[11]+s[1],blue=s[7]+s[8]+s[9]*.5,q=sum(a[2] for a in k)/17)
tr={}
def put(n,i,p,w=0):
    o=tr.setdefault(n,{}).get(i)
    if o is None or w: tr[n][i]=p['k']
for name,v in full.items():
    i=int(name[:4])-1; t=i/R; P=[info(p) for p in v]
    red=sorted([p for p in P if p['red']>.35 and p['red']>p['blue']],key=lambda p:p['h']); blue=sorted([p for p in P if p['blue']>.3 and p['blue']>p['red']],key=lambda p:p['x'])
    if t<14.2:
        if red: put('foe1',i,red[-1])
        if blue and blue[0]['x']<.3: put('mate1',i,blue[0])
    else:
        if t<25:
            if len(red)>=2: a,b=red[-2:]; put('foe1',i,a if a['x']<b['x'] else b); put('foe2',i,b if a['x']<b['x'] else a)
            elif red: put('foe2' if red[0]['x']>.47 else 'foe1',i,red[0])
        if t>23.2 and blue:
            big=[p for p in blue if p['h']>.05]
            if len(big)>=2: put('mate1',i,big[0]); put('mate2',i,big[-1])
            elif big: put('mate1' if big[0]['x']<.42 else 'mate2',i,big[0])
for name,v in crop.items():
    i=int(name[:4])-1; t=i/R
    if t>14.2: continue
    P=[info(p) for p in v]; red=sorted([p for p in P if p['red']>.35 and p['red']>p['blue']],key=lambda p:p['h'])
    if red: k=[[CX+a*CW,CY+b*CH,s] for a,b,s in red[-1]['k']]; put('foe1',i,{'k':k},1)
frames=[{} for _ in range(N)]
for n,d in tr.items():
    ks=sorted(d)
    mid=lambda k:sum(k[q][0] for q in (5,6,11,12))/4
    for a,b in zip(ks,ks[1:]):
        if b-a>18 or abs(mid(d[a])-mid(d[b]))>.12+.01*(b-a): frames[a][n]=d[a]; continue
        for j in range(a,b+1):
            u=(j-a)/(b-a); frames[j][n]=[[p[0]+(q[0]-p[0])*u,p[1]+(q[1]-p[1])*u,min(p[2],q[2])] for p,q in zip(d[a],d[b])]
sm=[]
for i,f in enumerate(frames):
    g={}
    for n,k in f.items():
        L=[frames[j][n] for j in range(max(0,i-2),min(N,i+3)) if n in frames[j]]; g[n]=[[round(sum(l[q][0] for l in L)/len(L),4),round(sum(l[q][1] for l in L)/len(L),4),round(k[q][2],2)] for q in range(17)]
    sm.append(g)
json.dump({'rate':R,'frames':sm},open(out,'w'))
for n in sorted(tr):
    on=[i for i in range(N) if n in sm[i]]; runs=[]
    for i in on:
        if runs and i==runs[-1][1]+1: runs[-1][1]=i
        else: runs.append([i,i])
    print(n,len(tr[n]),' '.join(f'{a/R:.1f}-{b/R:.1f}' for a,b in runs))
