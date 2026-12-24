# The logo, app icon and loading pictures, all from one drawing: python3 tools/logo.py (needs rsvg-convert and Pillow)
# AR ARENAS as trooper armour: chamfered plates, visor strips, cyan edge light. Cap height 100.
import io, os, subprocess
from PIL import Image, ImageDraw
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
A=('M0 100 L27 10 L37 0 H57 L67 10 L94 100 H67 L47 31 L27 100z','M38 66 H56 L62 86 H32z',94)
R=('M0 0 H68 L82 14 V45 L70 57 L86 100 H58 L44 62 H26 V100 H0z M26 21 H50 L56 27 V36 L50 42 H26z','',86)
E=('M10 0 H74 L67 22 H26 V39 H60 L54 61 H26 V78 H74 L67 100 H10 L0 90 V10z','M7 44 H19 V56 H7z',74)
N=('M0 0 H24 L56 50 V0 H82 V100 H58 L26 50 V100 H0z','M6 80 H20 V92 H6z',82)
S=('M12 0 H78 L71 22 H28 V39 H66 L78 50 V86 L66 100 H0 L7 78 H52 V61 H12 L0 50 V12z','M22 44 H56 V56 H22z',78)
def word(ls,x,cls,gap=11):
    o=[];
    for l in ls: o.append((l,x,cls)); x+=l[2]+gap-(8 if l is A else 0)
    return o,x-gap
def draw(parts,skew=-9,edge='#2fe3f5',rim=19):
    P=''.join(f'<path transform="translate({x})" d="{l[0]}"/>' for l,x,c in parts)
    top=''.join(f'<path transform="translate({x})" d="{l[0]}" fill="url(#{c})" fill-rule="evenodd"/><path transform="translate({x})" d="{l[0]}" fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="1.6"/>' for l,x,c in parts)
    vis=''.join(f'<path transform="translate({x})" d="{l[1]}" fill="{"#ffd27a" if c=="or" else "#39ecff"}" stroke="#04141c" stroke-width="2.500"/>' for l,x,c in parts if l[1])
    return f'<g transform="skewX({skew})"><g stroke-linejoin="miter" stroke-miterlimit="3"><g fill="{edge}" stroke="{edge}" stroke-width="{rim}">{P}</g><g fill="#07131b" stroke="#07131b" stroke-width="13">{P}</g></g>{top}{vis}</g>'
DEF='''<defs><linearGradient id="st" x2=".35" y2="1"><stop stop-color="#f4fbff"/><stop offset=".46" stop-color="#b9cad6"/><stop offset=".47" stop-color="#6f8796"/><stop offset=".8" stop-color="#8fa7b5"/><stop offset="1" stop-color="#d5e6ef"/></linearGradient><linearGradient id="or" x2=".35" y2="1"><stop stop-color="#ffc268"/><stop offset=".46" stop-color="#ff8a1f"/><stop offset=".47" stop-color="#d9500c"/><stop offset=".8" stop-color="#f06a14"/><stop offset="1" stop-color="#ffa23e"/></linearGradient><linearGradient id="gm" x2="0" y2="1"><stop stop-color="#3d5563"/><stop offset=".5" stop-color="#1b2c37"/><stop offset="1" stop-color="#0d1a22"/></linearGradient></defs>'''
def doc(vb,body): return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{vb}">{DEF}{body}</svg>'
def plate(d,w=5,extra=''): return f'<path d="{d}" fill="url(#gm)" stroke="#2fe3f5" stroke-width="{w}" stroke-linejoin="miter" {extra}/>'
# armour letters over a sleek carbine
LEFT,x=word([A,R],0,'or'); RIGHT,W=word([A,R,E,N,A,S],x+34,'st')
GUN='M6 128 L74 122 L86 130 H128 L136 122 H300 L308 128 H470 L476 123 H560 V128 H640 V124 H676 V142 H640 V138 H476 L470 146 H318 L300 152 H284 L298 186 H262 L246 152 H214 L206 164 H184 L176 190 H146 L156 152 H110 L88 146 L30 164 L6 160z'
def one(): return doc('-34 -16 %d 218'%(W+58),f'<g transform="translate(16 0) scale({(W-20)/690:.3f} 1)">{plate(GUN)}<path d="M330 134h120v4H330zM150 134h110v4H150z" fill="#39ecff"/><path d="M682 128l34 5-34 5z" fill="#ff8a1f"/></g>{draw(LEFT+RIGHT)}')

def inner(d): return d[d.index('</defs>') + 7:-6]
def icon(k=1):
    """k: size of the drawing. Android cuts its own shape out of the picture, so there it is smaller."""
    ar = word([A, R], 0, 'or')[0]; hexa = 'M256 26 L455 141 V371 L256 486 L57 371 V141z'
    ticks = ''.join(f'<path d="M249 10h14v58h-14z" transform="rotate({r} 256 256)" fill="#ff8a1f"/>' for r in (0, 180))
    art = f'<path d="{hexa}" fill="url(#gm)" stroke="#2fe3f5" stroke-width="13"/><circle cx="256" cy="256" r="172" fill="none" stroke="#2fe3f5" stroke-opacity=".55" stroke-width="5" stroke-dasharray="70 20"/>{ticks}<g transform="translate(88 130) scale(1.93)">{draw(ar, -7, '#2fe3f5', 17)}</g><g transform="translate(92 238) scale(.5 .86)">{plate(GUN, 9)}<path d="M330 134h120v5H330zM150 134h110v5H150z" fill="#39ecff"/><path d="M682 124l40 9-40 9z" fill="#ff8a1f"/></g>'
    return doc('0 0 512 512', f'<defs><radialGradient id="bg" r=".72"><stop stop-color="#1f6474"/><stop offset=".6" stop-color="#0c2833"/><stop offset="1" stop-color="#050d12"/></radialGradient></defs><rect width="512" height="512" fill="url(#bg)"/><g transform="translate({256*(1-k):.1f} {256*(1-k):.1f}) scale({k})">{art}</g>')
def png(svg, w, h=None):
    r = subprocess.run(['rsvg-convert', '-w', str(w)] + (['-h', str(h)] if h else []), input=svg.encode(), capture_output=True, check=True); return Image.open(io.BytesIO(r.stdout))
def splash(w, h):
    # phones cut the sides or the top off this picture, so the logo stays well inside
    lw = min(w * .62, h * .62 * (1 if w > h else 9)) if w != h else w * .38; W0, H0 = [float(x) for x in one().split('viewBox="')[1].split('"')[0].split()[2:]]; k = lw / W0
    return png(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}">{DEF}<defs><radialGradient id="bg" r=".7"><stop stop-color="#143642"/><stop offset="1" stop-color="#050d12"/></radialGradient></defs><rect width="{w}" height="{h}" fill="url(#bg)"/><g transform="translate({(w-lw)/2+34*k} {(h-H0*k)/2+16*k}) scale({k})">{inner(one())}</g></svg>', w, h).convert('RGB')
if __name__ == '__main__':
    os.chdir(ROOT); open('www/logo.svg', 'w').write(one()); full, small = icon(), icon(.62)
    big = png(full, 1024).convert('RGB'); big.save('ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png'); big.save('test/icon1024.png')
    for f in ('www/icon.png', 'site/img/icon.png'): png(full, 512).convert('RGB').save(f)
    for d, n in (('mdpi', 48), ('hdpi', 72), ('xhdpi', 96), ('xxhdpi', 144), ('xxxhdpi', 192)):
        m = f'android/app/src/main/res/mipmap-{d}/ic_launcher'; png(full, n).convert('RGB').save(m + '.png'); png(small, n * 9 // 4).convert('RGB').save(m + '_foreground.png')
        o = png(icon(.86), n).convert('RGBA'); a = Image.new('L', (n * 4, n * 4)); ImageDraw.Draw(a).ellipse((0, 0, n * 4 - 1, n * 4 - 1), fill=255); o.putalpha(a.resize((n, n), Image.LANCZOS)); o.save(m + '_round.png')
    for d, w, h in (('mdpi', 480, 320), ('hdpi', 800, 480), ('xhdpi', 1280, 720), ('xxhdpi', 1600, 960), ('xxxhdpi', 1920, 1280)):
        for o, x, y in (('land', w, h), ('port', h, w)): splash(x, y).save(f'android/app/src/main/res/drawable-{o}-{d}/splash.png')
    splash(480, 320).save('android/app/src/main/res/drawable/splash.png'); s = splash(2732, 2732)
    for x in ('', '-1', '-2'): s.save(f'ios/App/App/Assets.xcassets/Splash.imageset/splash-2732x2732{x}.png')
