// Six original weapons, modelled in code. Side profiles are drawn as outlines (forward, up) in metres, then given thickness.
import * as T from '../lib/three.module.min.js';
const G = { box: new T.BoxGeometry(1, 1, 1), cyl: new T.CylinderGeometry(1, 1, 1, 28), cap: new T.CapsuleGeometry(1, 1.6, 6, 14), ball: new T.SphereGeometry(1, 20, 14) };
export const CAMOS = [
  { id: 'black', rank: 1, c: ['#4b5055'] }, { id: 'desert', rank: 2, c: ['#a08a62', '#7d6847', '#c1ab80', '#5e4f38'] }, { id: 'wood', rank: 3, c: ['#4a5236', '#2d3322', '#6b6a45', '#1d1f17'] },
  { id: 'urban', rank: 5, c: ['#7d8387', '#4e5458', '#a9aeb0', '#2b2f32'] }, { id: 'tiger', rank: 7, c: ['#8c1f16', '#17110f', '#b5321f', '#0d0a09'], stripes: true }, { id: 'gold', rank: 10, c: ['#d9a432'], metal: true }];
const cache = {};
function paint(i) {
  if (cache[i]) return cache[i];
  const k = CAMOS[i], o = { roughness: k.metal ? .22 : .58, metalness: k.metal ? 1 : .35, color: k.c[0] };
  if (k.c.length > 1) {
    const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d'); let s = 11 + i * 97; const r = () => (s = s * 16807 % 2147483647) / 2147483647;
    x.fillStyle = k.c[0]; x.fillRect(0, 0, 256, 256);
    for (let n = 0; n < (k.stripes ? 46 : 90); n++) { x.fillStyle = k.c[1 + n % 3]; const cx = r() * 256, cy = r() * 256, a = k.stripes ? 60 : 16 + r() * 26, b = k.stripes ? 5 + r() * 5 : 8 + r() * 14, w = r() * 3; for (const dx of [-256, 0, 256]) for (const dy of [-256, 0, 256]) { x.beginPath(); for (let q = 0; q < 9; q++) { const t = q / 9 * 6.283, m = .7 + .5 * Math.sin(q * 2.3 + w * 5); const px = Math.cos(t) * a * m, py = Math.sin(t) * b * m, th = k.stripes ? 1.2 : w; x.lineTo(cx + dx + px * Math.cos(th) - py * Math.sin(th), cy + dy + px * Math.sin(th) + py * Math.cos(th)); } x.fill(); } }
    const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(4.5, 4.5); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; o.map = t; o.color = '#ffffff';
  }
  return cache[i] = new T.MeshStandardMaterial(o);
}
const M = { steel: new T.MeshStandardMaterial({ color: '#83898e', roughness: .34, metalness: .95 }), dark: new T.MeshStandardMaterial({ color: '#3b3f43', roughness: .46, metalness: .55 }), poly: new T.MeshStandardMaterial({ color: '#34373a', roughness: .7, metalness: .05 }), hole: new T.MeshStandardMaterial({ color: '#050606', roughness: 1 }), brass: new T.MeshStandardMaterial({ color: '#c9973f', roughness: .3, metalness: .95 }),
  glass: new T.MeshPhysicalMaterial({ color: '#5b8f9e', transparent: true, opacity: .16, roughness: .05 }), lens: new T.MeshStandardMaterial({ color: '#23405a', roughness: .06, metalness: .9 }), dot: new T.MeshBasicMaterial({ color: '#ff2a1a' }), glove: new T.MeshStandardMaterial({ color: '#2b2c2a', roughness: .95 }), knuck: new T.MeshStandardMaterial({ color: '#111', roughness: .55 }), sleeve: new T.MeshStandardMaterial({ color: '#59583f', roughness: 1 }), skin: new T.MeshStandardMaterial({ color: '#b98a66', roughness: .8 }) };
function kit(g, camo) {
  const P = paint(camo), k = {
    P, prof(pts, w, m = P, bevel = .003) { const s = new T.Shape(); pts.forEach(([x, y], i) => i ? s.lineTo(x, y) : s.moveTo(x, y)); const e = new T.ExtrudeGeometry(s, { depth: w - bevel * 2, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 2, curveSegments: 6 }); e.translate(0, 0, -(w - bevel * 2) / 2); e.rotateY(Math.PI / 2); const o = new T.Mesh(e, m); g.add(o); return o; },
    box(f, y, l, h, w, m = M.dark, x = 0) { const o = new T.Mesh(G.box, m); o.scale.set(w, h, l); o.position.set(x, y, -f); g.add(o); return o; },
    tube(f0, f1, y, r, m = M.steel, x = 0, r2 = r) { const o = new T.Mesh(r === r2 ? G.cyl : new T.CylinderGeometry(r2 / r, 1, 1, 28), m); o.scale.set(r, Math.abs(f1 - f0), r); o.rotation.x = -Math.PI / 2; o.position.set(x, y, -(f0 + f1) / 2); g.add(o); return o; },
    pin(f, y, w, r = .004, m = M.steel) { const o = new T.Mesh(G.cyl, m); o.scale.set(r, w, r); o.rotation.z = Math.PI / 2; o.position.set(0, y, -f); g.add(o); },
    rail(f0, f1, y, w = .021) { k.box((f0 + f1) / 2, y, f1 - f0, .006, w * .8, M.dark); for (let f = f0 + .005; f < f1; f += .0105) k.box(f, y + .0055, .0058, .006, w, M.dark); },
    slots(f0, f1, y, w, n, h = .012) { for (let i = 0; i < n; i++) { const f = f0 + (i + .5) * (f1 - f0) / n; k.box(f, y, (f1 - f0) / n * .62, h, w + .0012, M.hole); } },
    grip(f, y, m = M.poly) { k.prof([[f - .012, y], [f + .042, y], [f + .032, y - .03], [f + .012, y - .1], [f - .038, y - .105], [f - .03, y - .05]], .03, m, .006); for (let i = 0; i < 6; i++) k.box(f - .003 - i * .0035, y - .035 - i * .01, .03, .0022, .0315, M.dark); },
    guard(f0, f1, y) { const d = .034; k.box((f0 + f1) / 2, y - d, f1 - f0, .005, .013); k.box(f1, y - d / 2, .005, d, .013); const t = k.box((f0 + f1) / 2 - .004, y - .014, .006, .024, .007, M.steel); t.rotation.x = .3; },
    redDot(f, y) { k.box(f + .004, y + .006, .05, .012, .026); const h = .03, w = .04; k.box(f + .012, y + .012 + h, .018, .003, w); for (const s of [-1, 1]) k.box(f + .012, y + .012 + h / 2, .018, h, .003, M.dark, s * (w / 2 - .0015)); k.box(f + .02, y + .012 + h / 2, .001, h, w - .008, M.glass); const o = new T.Mesh(G.ball, M.dot); o.scale.setScalar(.00095); o.position.set(0, y + .012 + h / 2, -(f + .018)); g.add(o); return y + .012 + h / 2; },
    bipod(f, y) { for (const s of [-1, 1]) { const o = k.tube(f - .13, f + .01, y - .02, .005, M.dark, s * .02); o.rotation.x = -Math.PI / 2 - .12; o.rotation.z = -s * .06; k.box(f - .135, y - .036, .02, .009, .012, M.poly, s * .026); } k.box(f, y - .012, .025, .02, .036); } }; return k;
}
const at = (g, name, f, y, x = 0) => { const o = new T.Object3D(); o.position.set(x, y, -f); g.add(o); g.userData[name] = o; };
const BUILD = {
  rifle(g, k) {
    k.prof([[-.105, .0], [-.01, .002], [.02, -.012], [.095, -.012], [.12, .004], [.12, .045], [-.105, .045]], .036, k.P); k.prof([[-.11, .044], [.135, .044], [.135, .083], [.02, .088], [-.095, .088], [-.11, .07]], .038, k.P);
    k.prof([[.135, .036], [.4, .042], [.415, .06], [.4, .086], [.135, .087]], .046, k.P, .006); k.slots(.16, .39, .062, .046, 6); k.slots(.16, .39, .046, .034, 6, .007); k.rail(-.09, .4, .09);
    k.tube(.4, .54, .064, .0088); k.tube(.45, .475, .064, .014, M.dark); k.tube(.53, .585, .064, .0135, M.dark); for (const f of [.545, .56, .575]) k.box(f, .064, .006, .008, .0285, M.hole); k.tube(.584, .587, .064, .006, M.hole);
    k.tube(-.24, -.1, .062, .0135, M.dark); k.prof([[-.155, .082], [-.3, .086], [-.31, .07], [-.305, -.05], [-.285, -.052], [-.262, -.03], [-.2, .028], [-.155, .036]], .034, k.P, .005); k.box(-.309, .017, .012, .13, .036, M.poly); k.box(-.23, .052, .05, .008, .0355, M.hole);
    k.grip(-.05, .0); k.guard(-.006, .032, .0); k.box(.05, .066, .055, .017, .0395, M.steel); k.pin(-.085, .02, .038); k.pin(.105, .015, .038); k.pin(-.035, .018, .04, .006); k.box(-.115, .083, .02, .01, .05, M.dark); k.tube(.2, .23, .02, .013, M.poly); k.prof([[.21, .036], [.25, .036], [.245, -.035], [.225, -.04]], .024, M.poly, .006);
    g.userData.sight = k.redDot(.0, .097); g.userData.mag = k.prof([[.03, .004], [.09, .004], [.096, -.055], [.115, -.12], [.128, -.15], [.072, -.166], [.056, -.12], [.04, -.06]], .024, M.poly, .004); at(g, 'muzzle', .59, .064); at(g, 'port', .05, .07, .02); at(g, 'left', .3, .03);
  },
  smg(g, k) {
    k.prof([[-.1, .012], [.17, .012], [.19, .03], [.19, .08], [-.08, .084], [-.1, .06]], .04, k.P, .005); k.prof([[-.03, .012], [.035, .012], [.03, -.01], [-.03, -.008]], .034, k.P); k.slots(.1, .185, .06, .04, 3, .016); k.rail(-.07, .18, .086);
    k.tube(.19, .23, .056, .011); k.tube(.225, .37, .056, .021, M.dark); for (let i = 0; i < 5; i++) k.tube(.245 + i * .024, .249 + i * .024, .056, .0218, M.steel); k.tube(.369, .372, .056, .007, M.hole);
    k.tube(-.28, -.09, .07, .006, M.steel, .012); k.tube(-.28, -.09, .07, .006, M.steel, -.012); k.prof([[-.29, .084], [-.274, .084], [-.274, -.03], [-.29, -.034]], .036, M.poly); k.grip(-.045, .0); k.guard(-.002, .036, .0); k.box(.02, .064, .05, .016, .0415, M.steel); k.pin(-.07, .03, .042); k.pin(.075, .024, .042); k.prof([[.13, .014], [.165, .014], [.16, -.055], [.136, -.055]], .026, M.poly, .006);
    g.userData.sight = k.redDot(.03, .093); g.userData.mag = k.prof([[.055, .014], [.092, .014], [.102, -.14], [.066, -.146]], .022, M.dark, .003); at(g, 'muzzle', .374, .056); at(g, 'port', .02, .066, .02); at(g, 'left', .145, .0);
  },
  shotgun(g, k) {
    k.prof([[-.1, .004], [.11, .004], [.13, .02], [.13, .075], [-.07, .08], [-.105, .055]], .04, k.P, .005); k.tube(.12, .56, .062, .0125); k.tube(.12, .5, .034, .0125, M.dark); k.tube(.5, .51, .034, .014, M.steel); k.box(.47, .048, .02, .04, .02); k.tube(.558, .562, .062, .009, M.hole); k.tube(.2, .5, .084, .003, M.dark); for (let i = 0; i < 9; i++) k.box(.22 + i * .034, .077, .006, .01, .006);
    const p = k.prof([[.2, .012], [.36, .012], [.37, .03], [.36, .052], [.2, .052], [.19, .03]], .046, k.P, .008); g.userData.pump = p; k.slots(.21, .35, .032, .046, 7, .026);
    k.prof([[-.1, .06], [-.13, .055], [-.34, .045], [-.345, -.07], [-.33, -.075], [-.16, .0], [-.1, .004]], .036, k.P, .007); k.box(-.347, -.012, .014, .118, .037, M.poly); k.grip(-.055, .004); k.guard(-.008, .036, .004); k.box(.03, .05, .065, .02, .0415, M.steel); k.pin(-.06, .03, .042); k.pin(.085, .02, .042);
    for (let i = 0; i < 4; i++) { const s = k.tube(-.028 + i * .021, -.012 + i * .021, .046, .0085, new T.MeshStandardMaterial({ color: '#9c2018', roughness: .5 }), -.03); s.rotation.x = 0; s.scale.y = .042; const b = k.tube(0, 1, .029, .0088, M.brass, -.03); b.rotation.x = 0; b.scale.y = .009; b.position.z = s.position.z; }
    k.rail(-.06, .1, .083); g.userData.sight = k.redDot(.0, .09); at(g, 'muzzle', .565, .062); at(g, 'port', .03, .052, .02); at(g, 'left', .28, .016);
  },
  sniper(g, k) {
    k.prof([[-.13, .01], [.02, .008], [.1, .004], [.16, .012], [.4, .026], [.41, .044], [.4, .058], [-.1, .06], [-.13, .05]], .042, k.P, .005); k.tube(-.1, .16, .068, .018, M.steel); k.box(.03, .072, .07, .016, .034, M.dark); k.tube(.16, .74, .068, .0115, M.steel, 0, .0095); for (let i = 0; i < 5; i++) k.box(.3 + i * .06, .068, .045, .025, .004, M.hole);
    k.tube(.73, .81, .068, .0175, M.dark); for (const f of [.748, .768, .788]) k.box(f, .068, .01, .014, .037, M.hole); k.tube(.809, .813, .068, .007, M.hole);
    k.prof([[-.13, .052], [-.2, .05], [-.24, .066], [-.37, .066], [-.38, .05], [-.38, -.07], [-.36, -.075], [-.335, -.05], [-.23, -.0], [-.13, .012]], .036, k.P, .006); k.box(-.383, -.006, .014, .135, .038, M.poly); k.box(-.3, .076, .1, .02, .03, M.poly); k.box(-.265, .024, .07, .024, .0375, M.hole); k.grip(-.075, .01); k.guard(-.03, .012, .008);
    const b = k.tube(-.045, -.04, .066, .0052, M.steel, .036); b.rotation.set(0, 0, 1.2); b.scale.y = .05; const kn = new T.Mesh(G.ball, M.dark); kn.scale.setScalar(.0105); kn.position.set(.062, .058, .043); g.add(kn);
    k.tube(-.09, .13, .124, .0165, M.dark); k.tube(.13, .2, .124, .0165, M.dark, 0, .027); k.tube(.2, .25, .124, .027, M.dark); k.tube(-.15, -.09, .124, .022, M.dark); k.tube(.2495, .252, .124, .0235, M.lens); k.tube(-.152, -.1505, .124, .018, M.lens); k.tube(.0, .03, .143, .012, M.dark).rotation.x = 0; k.box(-.06, .1, .025, .03, .03); k.box(.1, .1, .025, .03, .03); k.rail(-.09, .15, .088); k.bipod(.36, .03);
    g.userData.sight = .124; g.userData.mag = k.prof([[.03, .01], [.1, .008], [.102, -.05], [.034, -.054]], .026, M.dark, .003); at(g, 'muzzle', .815, .068); at(g, 'port', .03, .074, .02); at(g, 'left', .24, .012);
  },
  lmg(g, k) {
    k.prof([[-.12, .0], [.15, -.006], [.17, .01], [.17, .062], [-.12, .062]], .05, k.P, .004); k.prof([[-.11, .06], [.15, .06], [.145, .088], [-.09, .094]], .046, M.dark, .005); k.rail(-.08, .13, .095); k.prof([[.17, .008], [.38, .016], [.38, .05], [.17, .056]], .046, k.P, .006); k.slots(.19, .37, .034, .046, 5, .016);
    k.tube(.17, .6, .068, .0135); for (let i = 0; i < 12; i++) k.tube(.39 + i * .013, .396 + i * .013, .068, .017, M.dark); k.tube(.59, .65, .068, .0175, M.dark, 0, .021); k.tube(.649, .652, .068, .009, M.hole); k.tube(.2, .48, .042, .007, M.steel); const h = k.box(.27, .118, .12, .014, .018, M.poly); h.rotation.x = -.08; k.box(.215, .098, .012, .04, .01); k.box(.32, .098, .012, .044, .01);
    k.prof([[-.12, .058], [-.16, .062], [-.33, .064], [-.335, -.06], [-.31, -.062], [-.27, -.02], [-.12, .008]], .038, k.P, .006); k.box(-.338, .002, .014, .125, .042, M.poly); k.grip(-.06, .0); k.guard(-.015, .028, .0); k.pin(-.1, .03, .053); k.pin(.14, .02, .053); k.bipod(.42, .03);
    const mg = new T.Group(); g.add(mg); const q = kit(mg, 0); q.prof([[.03, -.012], [.135, -.012], [.14, -.03], [.135, -.135], [.035, -.135]], .078, M.poly, .008); for (const y of [-.05, -.075, -.1]) q.box(.085, y, .085, .006, .08, M.dark); for (let i = 0; i < 6; i++) { const b = q.tube(.045, .1, .066 - i * .0135, .0052, M.brass, -.03 - Math.sin(i * .6) * .008); b.position.x = -.03 - Math.sin(i * .6) * .01; } g.userData.mag = mg;
    g.userData.sight = k.redDot(-.02, .102); at(g, 'muzzle', .654, .068); at(g, 'port', .04, .05, .028); at(g, 'left', .29, .006);
  },
  pistol(g, k) {
    const s = new T.Group(); g.add(s); const q = kit(s, 0); q.P = k.P; q.prof([[-.075, .04], [.115, .04], [.12, .05], [.116, .068], [-.07, .07], [-.078, .06]], .026, k.P, .003); for (let i = 0; i < 6; i++) q.box(-.062 + i * .006, .055, .0025, .024, .027, M.hole); q.box(.02, .062, .032, .012, .0275, M.steel); q.box(-.066, .074, .008, .008, .018); q.box(.108, .073, .005, .006, .004); q.tube(.112, .126, .056, .0068); q.tube(.1255, .127, .056, .0045, M.hole); g.userData.slide = s;
    k.prof([[-.07, .02], [.112, .022], [.112, .04], [-.075, .04]], .024, M.poly, .003); k.rail(.055, .105, .016, .016); k.prof([[-.072, .024], [-.016, .024], [-.026, -.03], [-.04, -.086], [-.096, -.082], [-.082, -.03]], .029, M.poly, .006); for (let i = 0; i < 7; i++) k.box(-.05 - i * .003, -.0 - i * .011, .034, .0024, .0305, M.dark); k.guard(-.014, .034, .022); k.box(.076, .004, .05, .02, .022, M.dark); k.tube(.1, .103, .004, .008, M.lens);
    g.userData.mag = k.prof([[-.092, -.076], [-.042, -.08], [-.044, -.093], [-.1, -.09]], .031, M.dark, .003); g.userData.sight = .0775; at(g, 'muzzle', .128, .056); at(g, 'port', .02, .064, .014); at(g, 'left', -.03, -.03);
  },
};
function hand(g, f, y, left, pistol) {
  const h = new T.Group(); h.position.set(left ? -.004 : .003, y, -f); const add = (geo, m, s, p, r = [0, 0, 0]) => { const o = new T.Mesh(geo, m); o.scale.set(...s); o.position.set(...p); o.rotation.set(...r); h.add(o); };
  if (left && !pistol) { add(G.box, M.glove, [.05, .02, .078], [0, -.018, 0]); add(G.ball, M.glove, [.034, .021, .046], [-.004, -.022, .004]); for (let i = 0; i < 4; i++) { add(G.cap, M.glove, [.0088, .0115, .0088], [.028, .002, -.03 + i * .02], [0, 0, .2]); add(G.cap, M.glove, [.0085, .0085, .0085], [.019, -.02, -.03 + i * .02], [0, 0, 1.1]); } add(G.cap, M.glove, [.0098, .0165, .0098], [-.03, .003, .014], [.3, 0, -.16]); add(G.cap, M.sleeve, [.036, .075, .036], [-.05, -.1, .12], [-.95, 0, -.36]); add(G.cyl, M.knuck, [.034, .028, .034], [-.022, -.047, .05], [-.95, 0, -.36]); }
  else { add(G.ball, M.glove, [.026, .043, .034], [left ? -.018 : .012, -.048, .022], [.25, 0, 0]); for (let i = 0; i < 3; i++) { add(G.cap, M.glove, [.0092, .0135, .0092], [left ? .008 : -.013, -.034 - i * .0195, -.022 + i * .007], [0, 0, 1.45]); add(G.box, M.knuck, [.008, .013, .018], [left ? -.024 : .024, -.034 - i * .0195, -.012 + i * .007]); } add(G.cap, M.glove, [.0085, .015, .0085], [left ? -.02 : .02, -.016, -.026], [1.35, 0, 0]); add(G.cap, M.glove, [.0098, .0155, .0098], [-.021, -.012, .008], [1.1, 0, .1]); add(G.cyl, M.knuck, [.032, .03, .032], [left ? -.03 : .02, -.09, .07], [-.95, 0, left ? -.3 : .25]); add(G.cap, M.sleeve, [.036, .08, .036], [left ? -.062 : .05, -.155, .15], [-.95, 0, left ? -.36 : .3]); }
  g.add(h); return h;
}
export function gun(id, camo = 0, hands = false) {
  const g = new T.Group(); BUILD[id](g, kit(g, camo)); g.userData.id = id;
  if (hands) { const F = { rifle: [-.05, .0], smg: [-.045, .0], shotgun: [-.055, .004], sniper: [-.075, .01], lmg: [-.06, .0], pistol: [-.045, .03] }[id]; hand(g, F[0], F[1], false); const l = g.userData.left.position; g.userData.lh = hand(g, -l.z, id === 'pistol' ? .02 : l.y, true, id === 'pistol'); }
  return g;
}
export { M as gunMat };
// Side-view pictures for the menus and the ammo card.
let thumbR; const thumbs = {};
export function thumb(id, camo, env) {
  const key = id + camo; if (thumbs[key]) return thumbs[key];
  thumbR ||= (() => { const r = new T.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true }); r.setSize(420, 180); return r; })();
  const s = new T.Scene(), g = gun(id, camo); g.rotation.y = -Math.PI / 2; s.add(g, new T.HemisphereLight('#ffffff', '#999', 5)); const d = new T.DirectionalLight('#fff', 7); d.position.set(.4, 1, 1.4); s.add(d); const e = new T.DirectionalLight('#ffd9b0', 2.2); e.position.set(-1, .2, 1); s.add(e);
  const b = new T.Box3().setFromObject(g), c = b.getCenter(new T.Vector3()), z = b.getSize(new T.Vector3()), h = Math.max(z.x / 420, z.y / 180) * 1.08, cam = new T.OrthographicCamera(-210 * h, 210 * h, 90 * h, -90 * h, .1, 10); cam.position.set(c.x, c.y, 3); thumbR.render(s, cam); return thumbs[key] = thumbR.domElement.toDataURL();
}
