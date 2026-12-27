// Fire, smoke, sparks and tracers. Fire is one quad whose shader turns a noise picture into burning gas that cools into smoke,
// so an explosion costs a draw call or two instead of dozens. Everything is pooled: nothing is created or compiled during a fight.
import * as T from '../lib/three.module.min.js';
const V = T.Vector3, rand = (a, b) => a + Math.random() * (b - a);
export const group = new T.Group(); group.name = 'fx';
const noise = (() => {                                                  // smooth noise that repeats at its edges
  const N = 128, f = new Float32Array(N * N); let s = 7; const r = () => (s = s * 16807 % 2147483647) / 2147483647, e = t => t * t * (3 - 2 * t); let lo = 9, hi = -9;
  for (const [g, a] of [[4, .5], [8, .27], [16, .15], [32, .08]]) { const c = Float32Array.from({ length: g * g }, r); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const u = x / N * g, v = y / N * g, i = u | 0, j = v | 0, p = e(u - i), q = e(v - j), at = (a, b) => c[(b % g) * g + a % g]; f[y * N + x] += a * ((at(i, j) * (1 - p) + at(i + 1, j) * p) * (1 - q) + (at(i, j + 1) * (1 - p) + at(i + 1, j + 1) * p) * q); } }
  for (const v of f) { lo = Math.min(lo, v); hi = Math.max(hi, v); } const d = new Uint8Array(N * N * 4); f.forEach((v, i) => d.fill((v - lo) / (hi - lo) * 255, i * 4, i * 4 + 4)); const t = new T.DataTexture(d, N, N); t.wrapS = t.wrapT = T.RepeatWrapping; t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
})();
const over = { transparent: true, depthWrite: false, toneMapped: false, blending: T.CustomBlending, blendEquation: T.AddEquation, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor };   // colour adds light, alpha hides what is behind: fire and smoke in one pass
/* Fire: uA is its age 0..1, uK how much of it turns to smoke, uM 1 draws the pressure ring, 2 a soft glow */
const VS = `uniform float uS,uP; varying vec2 vP; void main(){ vP=position.xy*2.; vec4 m=modelViewMatrix*vec4(0.,0.,0.,1.); m.xyz*=1.-min(.4,uP/max(.01,-m.z)); m.xy+=position.xy*min(uS,-m.z*.62); gl_Position=projectionMatrix*m; }`;
const FS = `precision highp float; uniform sampler2D uN; uniform float uA,uR,uK,uM; varying vec2 vP;
void main(){ float r=length(vP), a=uA; if(r>1.) discard;
 if(uM>1.5){ float g=pow(1.-r,2.4)*pow(1.-a,1.6); gl_FragColor=vec4(vec3(1.,.52,.18)*g*.5,0.); return; }
 if(uM>.5){ float R=.96*(1.-pow(1.-a,2.6)), w=.02+.07*a, e=(r-R)/w, g=exp(-e*e)*pow(1.-a,2.)*(1.-smoothstep(.85,1.,r)); gl_FragColor=vec4(vec3(1.,.9,.78)*g*.42,g*.08); return; }
 float c=cos(uR*6.283), s=sin(uR*6.283); vec2 p=mat2(c,-s,s,c)*vP, q=p*.3+vec2(uR*3.1,uR*7.7);
 vec2 w=vec2(texture2D(uN,q*1.2+a*.05).r,texture2D(uN,q*1.2+.37-a*.05).r)-.5;
 float n=texture2D(uN,q*(1.5-a*.45)+w*.34).r*.62+texture2D(uN,q*3.7+w*.5+a*.09).r*.38;
 float R=.42+.52*(1.-exp(-a*8.)), body=clamp(1.-(r+(.5-n)*.95)/R,0.,1.);
 float al=smoothstep(.02+a*.1,.2+a*.35,body)*(1.-smoothstep(.72,1.,r));
 float cool=a*(2.1+uK*.6), h=clamp(body*1.5+(n-.5)*1.5+.72-cool*1.5,0.,1.)*step(a,.98);
 h*=1.-smoothstep(.35,.62,a);
 vec3 fire=vec3(1.,.27,.035)*smoothstep(0.,.42,h)+vec3(.1,.42,.07)*smoothstep(.3,.72,h)+vec3(.0,.3,.62)*smoothstep(.66,1.,h);
 float lit=.10+.30*n+.10*vP.y; vec3 soot=vec3(1.,.95,.89)*max(.04,lit)*(.55+a*.75);
 float cover=al*(1.-smoothstep(.55,1.,a))*mix(.8,.84,smoothstep(.0,.3,a))*mix(uK,1.,h*.6);
 gl_FragColor=vec4(fire*al*(1.-smoothstep(.5,.7,a))+soot*cover*(1.-h),cover);
}`;
const quad = new T.PlaneGeometry(1, 1), pool = [];
for (let i = 0; i < 26; i++) { const o = new T.Mesh(quad, new T.ShaderMaterial({ ...over, vertexShader: VS, fragmentShader: FS, uniforms: { uN: { value: noise }, uS: { value: 1 }, uA: { value: 0 }, uR: { value: 0 }, uK: { value: 1 }, uM: { value: 0 }, uP: { value: 0 } } })); o.visible = false; o.frustumCulled = false; o.renderOrder = 6; group.add(o); pool.push({ o, u: o.material.uniforms, t: 0, life: 0, wait: 0, v: new V() }); }
function gas(p, size, life, { smoke = 1, mode = 0, wait = 0, v = null, near = 0 } = {}) {
  let f = pool.find(x => x.life <= 0); if (!f) { f = pool.reduce((m, x) => x.t / x.life > m.t / m.life ? x : m); } f.o.position.copy(p); f.t = 0; f.life = life; f.wait = wait; v ? f.v.copy(v) : f.v.set(0, 0, 0); f.u.uS.value = size; f.u.uR.value = Math.random(); f.u.uK.value = smoke; f.u.uM.value = mode; f.u.uP.value = near; f.u.uA.value = 0; f.o.visible = !wait; return f;
}
/* Sparks and bullets: streaks stretched along their flight, all in one draw call */
const N = 460, P = new Float32Array(N * 3), D = new Float32Array(N * 3), C = new Float32Array(N * 4), live = []; let next = 0;
const geo = new T.InstancedBufferGeometry(); geo.index = quad.index; geo.setAttribute('position', quad.attributes.position); const at = (n, a, s) => { const b = new T.InstancedBufferAttribute(a, s); b.setUsage(T.DynamicDrawUsage); geo.setAttribute(n, b); return b; }, bP = at('aP', P, 3), bD = at('aD', D, 3), bC = at('aC', C, 4); geo.instanceCount = 0;
const streaks = new T.Mesh(geo, new T.ShaderMaterial({ ...over, vertexShader: `attribute vec3 aP,aD; attribute vec4 aC; varying vec2 vP; varying vec3 vC; void main(){ vP=position.xy*2.; vC=aC.rgb; vec3 a=(viewMatrix*vec4(aP,1.)).xyz, b=(viewMatrix*vec4(aP-aD,1.)).xyz; vec3 m=mix(b,a,position.x+.5), s=cross(a-b,m); float l=length(s); s=l>1e-5?s/l:vec3(0.,1.,0.); float w=max(aC.a,-m.z*.0022); m+=s*position.y*w*2.+normalize(a-b+1e-6)*position.x*w; gl_Position=projectionMatrix*vec4(m,1.); }`, fragmentShader: `precision mediump float; varying vec2 vP; varying vec3 vC; void main(){ float x=vP.x*.5+.5, e=1.-abs(vP.y), g=e*e*smoothstep(0.,.75,x)*(1.-smoothstep(.93,1.,x)); gl_FragColor=vec4(vC*g*1.5+vec3(1.,.9,.7)*pow(g,4.)*vC.r,0.); }`, side: T.DoubleSide })); streaks.frustumCulled = false; streaks.renderOrder = 7; group.add(streaks);
const COL = new T.Color(), put = s => { if (live.length >= N) live.splice(next++ % N, 1); live.push(s); };
/** n sparks from p. o: speed, life, gravity, width, stretch, colour (none = hot metal that cools), dir + cone to aim them */
export function sparks(p, n, { v = 6, life = .4, g = 9, w = .007, len = .03, col = null, dir = null, cone = .5 } = {}) {
  if (col) COL.set(col); for (let i = 0; i < n; i++) { const d = new V(rand(-1, 1), rand(-.7, 1), rand(-1, 1)).normalize(); if (dir) d.multiplyScalar(cone).add(dir).normalize(); const t = rand(.35, 1) * life; put({ p: p.clone(), v: d.multiplyScalar(rand(.25, 1) * v), t, life: t, g, w: w * rand(.7, 1.4), len, c: col ? [COL.r, COL.g, COL.b] : null, drag: 1.6 }); }
}
/** A round on its way: a short bright streak that really travels */
export function bullet(a, b, col = '#ffc27a', w = .012, speed = 150) { const d = b.clone().sub(a), l = d.length(); if (l < .3) return; COL.set(col); const far = Math.min(2, l * .3); put({ p: a.clone().addScaledVector(d, far / l), v: d.multiplyScalar(speed / l), t: (l - far) / speed, life: l / speed, g: 0, w, len: 0, fix: Math.min(1.3, l * .25), c: [COL.r, COL.g, COL.b], keep: true, drag: 0 }); }
/** Lightning from a to b: jagged, gone in a blink */
export function arc(a, b) { const d = b.clone().sub(a), l = d.length(), n = Math.max(4, Math.min(11, Math.round(l * 1.3))), e = d.clone().normalize(); for (let w = 0; w < 2; w++) { let q = a.clone(); for (let i = 1; i <= n; i++) { const j = Math.min(.32, l * .035) * (i < n ? 1 : .15), p = a.clone().addScaledVector(d, i / n).add(new V(rand(-j, j), rand(-j, j), rand(-j, j))), s = p.clone().sub(q), k = s.length(); put({ p: p.clone(), v: s.multiplyScalar(.001 / Math.max(1e-4, k)), t: .1 - w * .03, life: .1, g: 0, w: w ? .006 : .013, len: 0, fix: k * 1.12, c: w ? [.75, .85, 1] : [.3, .62, 1], drag: 0 }); q = p; } } }
let lightAt = new V(), lightT = 0, lightL = 1, lightK = 0;
/** What the scene light should do now: { p, i } or null */
export const light = () => lightT > 0 ? { p: lightAt, i: lightK * (lightT / lightL) ** 2 } : null;
let lite2 = false; export const lite = v => { lite2 = v; };
/** An explosion. k: radius of what blew up, in metres. big: a chain of blasts */
export function boom(p, k, big = false) {
  const lots = pool.filter(f => f.life > 0).length, light2 = lite2 || lots > 9; big = big && lots < 14;                 // many at once cover the whole screen several times over: then each gets by with less
  const j = s => new V(rand(-s, s), rand(-s, s), rand(-s, s)); gas(p, k * 5.5 + .8, .2, { mode: 2, near: k }); gas(p, k * 2.8 + .3, rand(1, 1.25), { near: k * 1.2, v: new V(0, .35, 0) }); if (!light2) gas(p.clone().add(j(k * .8)), k * 2.1 + .2, rand(.75, 1), { near: k * 1.4, wait: .05, v: j(.4).add(new V(0, .5, 0)) }); if (!light2) gas(p, k * 4.6 + .8, .4, { mode: 1, near: k });
  sparks(p, Math.round((16 + k * 34) * (light2 ? .5 : 1)), { v: 7 + k * 7, life: .75, w: .008 + k * .005, len: .035 }); sparks(p, 10, { v: 3 + k * 3, life: 1.1, g: 5, w: .012, len: .016 });
  if (big) for (let i = 1; i < (light2 ? 3 : 6); i++) { gas(p.clone().add(j(k * 1.1)), k * rand(1.9, 3), rand(.8, 1.2), { near: k * 1.5, wait: i * .13 + rand(0, .05), v: j(.5).add(new V(0, .5, 0)) }); }
  lightAt.copy(p); lightK = 14 + k * 16; lightT = lightL = big ? .7 : .32;
}
/** A round striking metal. dir: back toward the shooter */
export function hit(p, dir, n = 9, hard = false) { gas(p, .42, .2, { smoke: .3, near: .7 }); gas(p, .7, .1, { mode: 2, near: .7 }); sparks(p, n, { v: hard ? 9 : 6.500, life: hard ? .5 : .36, dir, cone: 1.1, len: .032 }); if (hard) sparks(p, 6, { v: 7, life: .3, col: '#a8dcff', dir, cone: 1 }); }
/** Gas and unburnt powder out of a barrel. dir: where it points. The gas starts half burnt out, so only a wisp is seen */
export function muzzle(p, dir, k) { const f = gas(p.clone().addScaledVector(dir, .12 * k), .17 * k, .9, { smoke: .3, v: dir.clone().multiplyScalar(.7).add(new V(0, .2, 0)) }); f.t = f.u.uA.value = .5; sparks(p, Math.round(2 + k * 3), { v: 9, life: .14, dir, cone: .32, w: .003, len: .018, g: 3 }); }
/** A small burning trail behind a falling part */
export function trail(p, k) { gas(p, k, .7, { smoke: .8, v: new V(0, .5, 0) }); sparks(p, 1, { v: 1.2, life: .5, len: .03 }); }
export function step(dt) {
  for (const f of pool) { if (f.life <= 0) continue; if (f.wait > 0) { f.wait -= dt; if (f.wait > 0) continue; f.o.visible = true; } f.t += dt; if (f.t >= f.life) { f.life = 0; f.o.visible = false; continue; } f.u.uA.value = f.t / f.life; f.o.position.addScaledVector(f.v, dt); }
  lightT -= dt; let n = 0;
  for (let i = live.length - 1; i >= 0; i--) { const s = live[i]; s.t -= dt; if (s.t <= 0) { live.splice(i, 1); continue; } s.v.y -= s.g * dt; if (s.drag) s.v.multiplyScalar(Math.max(0, 1 - s.drag * dt)); s.p.addScaledVector(s.v, dt); if (s.p.y < -1.5 && s.v.y < 0 && !s.keep) { s.v.y *= -.38; s.v.x *= .7; s.v.z *= .7; } }
  for (const s of live) {
    const k = s.t / s.life, sp = s.v.length() || 1, l = (s.fix || Math.max(.012, sp * s.len)) / sp, a = n * 3, b = n * 4; P[a] = s.p.x; P[a + 1] = s.p.y; P[a + 2] = s.p.z; D[a] = s.v.x * l; D[a + 1] = s.v.y * l; D[a + 2] = s.v.z * l;
    if (s.c) { const f = s.keep ? 1 : Math.min(1, k * 1.6); C[b] = s.c[0] * f; C[b + 1] = s.c[1] * f; C[b + 2] = s.c[2] * f; } else { C[b] = Math.min(1, k * 2.4); C[b + 1] = Math.min(.86, k * 1.05); C[b + 2] = k * k * .62; } C[b + 3] = s.w; n++;
  }
  geo.instanceCount = n; streaks.visible = n > 0; if (n) { bP.needsUpdate = bD.needsUpdate = bC.needsUpdate = true; }
}
export function clear() { live.length = 0; lightT = 0; streaks.visible = false; for (const f of pool) { f.life = 0; f.o.visible = false; } }
/** Compile the shaders before the first shot, while a menu is open */
export function warm(renderer, scene, camera) { pool[0].o.visible = streaks.visible = true; renderer.compile(scene, camera); clear(); }
