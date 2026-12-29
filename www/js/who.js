// Who is who among the people in view. Pure logic, no camera and no browser, so it can be tested on its own.
//   createTracker().step(found, t)   gives each seen person an id that stays the same from one look to the next
//   assign(people, players, me)      Map person id -> player id; whoever is not clear stays out of the map
// People come from vision.everyone(): { id, k, box, sig, band, t }. Players come from the room state: { id, sig, band, team, waiting }.
export const BANDS = ['red', 'blue', 'green', 'yellow', 'orange', 'purple'];

/** How alike two sets of clothes are, 0 to 1: shirt, and trousers if both were seen. */
export function similarity(a, b) {
  if (!a || !b) return 0;
  const part = o => { let s = 0, x = 0, y = 0; for (let i = o; i < o + 16; i++) { s += Math.min(a[i], b[i]); x += a[i]; y += b[i]; } return x > .5 && y > .5 ? s : -1; };
  const top = part(0), legs = part(16); return legs < 0 ? top : top * .6 + legs * .4;
}
// Average several looks; trousers may be missing from some of them.
export function average(list) {
  const half = o => { const l = list.map(s => s.slice(o, o + 16)).filter(s => s.reduce((a, b) => a + b, 0) > .5); return Array.from({ length: 16 }, (_, i) => l.length ? +(l.reduce((a, s) => a + s[i], 0) / l.length).toFixed(3) : 0); };
  return [...half(0), ...half(16)];
}
const blend = (a, b, w) => { if (!a) return b; if (!b) return a; const o = []; for (const s of [0, 16]) { const has = v => { let n = 0; for (let i = s; i < s + 16; i++) n += v[i]; return n > .5; }, A = has(a), B = has(b); for (let i = s; i < s + 16; i++) o.push(A && B ? a[i] * (1 - w) + b[i] * w : A ? a[i] : b[i]); } return o; };

/* ---- the same person from look to look ---- */
const mid = b => ({ x: b.x + b.w / 2, y: b.y + b.h / 2 });
export function createTracker({ keep = 2500 } = {}) {
  let known = [], next = 1;
  return {
    /** found: [{ k, box, sig, band }] in 0..1 of the picture, ratio: width / height of the picture. Returns the same people with id, smoothed sig and a settled band. */
    step(found, t, ratio = 1.78) {
      known = known.filter(p => t - p.t < keep); const at = b => { const m = mid(b); return { x: m.x * ratio, y: m.y }; };
      // The phone itself turns, which moves everybody at once. Of all shifts that would bring one old place onto a new one, take the one that explains most people, and the smallest if several do.
      const old = known.filter(p => t - p.t < 900).map(p => { const a = at(p.box), dt = (t - p.t) / 1000; return { x: a.x + p.vx * dt, y: a.y + p.vy * dt, h: p.box.h, sig: p.sig }; }), now = found.map(f => ({ ...at(f.box), h: f.box.h, sig: f.sig })), pairs = []; let sx = 0, sy = 0;
      if (old.length > 1 && now.length > 1) { let top = -1; for (const [X, Y] of [[0, 0], ...old.flatMap(a => now.filter(b => Math.min(a.h, b.h) > .6 * Math.max(a.h, b.h)).map(b => [b.x - a.x, b.y - a.y]))]) { let v = -.5 * Math.hypot(X, Y); for (const a of old) { let m = 0; for (const b of now) { const d = Math.hypot(b.x - a.x - X, b.y - a.y - Y) / Math.max(a.h, b.h); if (d < .3) m = Math.max(m, (1 - d / .3) * (a.sig && b.sig ? .4 + .6 * similarity(a.sig, b.sig) : .7)); } v += m; } if (v > top + 1e-6) { top = v; sx = X; sy = Y; } } }
      found.forEach((f, i) => known.forEach(p => {                       // where the person should be by now, going on as before
        const dt = (t - p.t) / 1000, a = at(p.box), b = at(f.box), size = Math.max(f.box.h, p.box.h, .02), go = Math.min(dt, .8), far = Math.hypot(b.x - a.x - sx - p.vx * go, b.y - a.y - sy - p.vy * go) / size, s = p.sig && f.sig ? similarity(p.sig, f.sig) : .6, scale = Math.min(f.box.h, p.box.h) / size, reach = .3 + .7 * dt;
        if (far > reach * (s > .75 ? 2 : 1) || scale < .5 || (dt > 1 && s < .6)) return; pairs.push({ i, p, v: far + .5 * (1 - s) + .3 * (1 - scale) + (dt > .5 ? .1 : 0) });
      }));
      pairs.sort((a, b) => a.v - b.v); const gone = new Set(), got = new Map(); for (const { i, p } of pairs) if (!got.has(i) && !gone.has(p)) { got.set(i, p); gone.add(p); }
      return found.map((f, i) => {
        let p = got.get(i); if (!p) known.push(p = { id: next++, sig: null, reads: [], vx: 0, vy: 0 }); else { const dt = Math.max(.05, (t - p.t) / 1000), a = at(p.box), b = at(f.box); p.vx = p.vx * .6 + (b.x - a.x - sx) / dt * .4; p.vy = p.vy * .6 + (b.y - a.y - sy) / dt * .4; }
        p.box = f.box; p.t = t; p.sig = blend(p.sig, f.peek ? null : f.sig, .25); if (f.band !== undefined) p.reads.push(f.band); if (p.reads.length > 6) p.reads.shift();        // undefined: not looked at this time
        // A colour counts once it was read twice and clearly more often than any other.
        const n = {}; for (const b of p.reads) if (b) n[b] = (n[b] || 0) + 1; const top = Object.entries(n).sort((a, b) => b[1] - a[1]); return { ...f, id: p.id, sig: p.sig, band: top[0]?.[1] >= 2 && top[0][1] > 2 * (top[1]?.[1] || 0) ? top[0][0] : null, young: p.reads.length < 4, t };
      });
    },
    reset() { known = []; },
  };
}

/* ---- how a player stands: phone up, camera on the others ---- */
const mean = (k, l) => l.reduce((s, i) => s + k[i].s, 0) / l.length, len2 = (a, b, r) => Math.hypot((a.x - b.x) * r, a.y - b.y);
/** What the 17 points of one person say. ratio: width / height of the picture they are measured in.
 *  peek: only the head shows, the rest is behind a wall (measured: a face scores .3 or more even behind a phone, an empty wall under .23; the points below the wall then lie far too close to the head).
 *  size: shoulder to hip, for a peek worked out from the head. face: 1 towards us, -1 away, 0 unclear. phone: true held up, false hands hang down, null not seen. */
export function pose(k, ratio = 1) {
  const f = mean(k, [0, 1, 2, 3, 4]), many = [0, 1, 2, 3, 4].filter(i => k[i].s > .27).length >= 3, sh = { x: (k[5].x + k[6].x) / 2, y: (k[5].y + k[6].y) / 2 }, hp = { x: (k[11].x + k[12].x) / 2, y: (k[11].y + k[12].y) / 2 }, body = len2(sh, hp, ratio), head = Math.max(len2(k[3], k[4], ratio) * 3, len2(k[1], k[2], ratio) * 8), core = mean(k, [5, 6, 11, 12]);
  const peek = f >= .28 && many && head > 0 && (core < .35 || [5, 6, 11, 12].filter(i => k[i].s > .3).length < 3 || body < head * .62), size = peek ? head : body, face = f >= .28 && (peek || k[5].x > k[6].x) ? 1 : !peek && f < .2 && k[5].x < k[6].x ? -1 : 0, nose = { x: (k[3].x + k[4].x) / 2, y: (k[0].y + k[1].y + k[2].y) / 3 };
  const w = [9, 10].filter(i => k[i].s > .25), up = w.some(i => k[i].y > nose.y - size * .6 && k[i].y < nose.y + size * 1.15 && Math.abs(k[i].x - nose.x) * ratio < size * .75), down = !peek && w.length === 2 && w.every(i => k[i].s > .35 && k[i].y > hp.y - size * .12);
  return { peek, size, face, phone: up ? true : down ? false : null, nose };
}
// The others tell which way their camera points (0..359, compass) and whom it is on. me: this phone.
let here = { id: null, to: null }; export const stand = o => { here = { ...here, ...o }; };
const turn = (a, b) => Math.abs(((a - b) % 360 + 540) % 360 - 180);
/** true: this person stands the way that player's phone points, false: clearly not, null: unknown */
export function faces(q, p) { if (!q.face || typeof p.to !== 'number' || typeof here.to !== 'number') return null; const d = turn(p.to, here.to + (q.face > 0 ? 180 : 0)); return d < 50 ? true : d > 95 ? false : null; }
/** Something speaks against it: then only really alike clothes will do. */
const doubt = (q, p) => p.alive !== false && (q.phone === false || faces(q, p) === false), but = (s, q, p) => s >= .85 || p.alive === false ? s : doubt(q, p) ? s - .12 : q.phone === null && q.face > 0 ? s - .06 : s;          // turned to us and no phone to be seen in front: a little less
/** Only a head and a phone, no clothes to go by. It is the one player whose phone has us, or somebody it cannot name, in its sight. */
export function behind(q, players, me = here.id) {
  const l = players.filter(p => p.id !== me && !p.waiting && p.alive !== false), at = l.filter(p => p.eye === me && me !== null && faces(q, p) !== false); if (at.length === 1) return at[0]; if (at.length || q.phone === false) return null;
  const some = l.filter(p => p.eye === '?' && faces(q, p) !== false); if (some.length === 1 && (l.length === 1 || faces(q, some[0]))) return some[0]; const sure = some.filter(p => faces(q, p)); return sure.length === 1 ? sure[0] : null;
}

/* ---- people to players ---- */
export const SURE = .66, MARGIN = .2, LOOKS = 3, ONCE = .6;                           // chosen on film of 28 people in mostly dark clothes: a missing name is better than a wrong one
let memory = new Map(); export const forget = () => { memory = new Map(); };
// People who are not in the game, marked by the player. Whoever looks more like one of them than like a player gets no name.
let passers = []; export const newcomers = () => { passers = []; }, passer = (sig, s = SURE) => !!sig && passers.some(x => similarity(sig, x) >= Math.max(ONCE, s - .05));
export const ignore = sig => { if (sig) passers = [...passers, sig].slice(-8); }, unignore = sig => { passers = passers.filter(x => similarity(sig, x) < ONCE); };
/** One player for one person at most. A name needs enough likeness AND a clear lead over every other way to share out the names. */
export function assign(people, players, me) {
  const out = new Map(), cand = players.filter(p => p.id !== me && !p.waiting); if (!cand.length || !people.length) return out; const count = {}; for (const c of cand) if (c.band) count[c.band] = (count[c.band] || 0) + 1;
  const rows = people.slice(0, 8).map(q => {
    const { n = 0, s: old = {} } = memory.get(q.id) || {}, now = {}, list = [];
    if (q.peek && !q.sig) { const p = behind(q, players, me); memory.set(q.id, { n: n + 1, s: {} }); return { id: q.id, ready: true, list: p ? [{ id: p.id, s: .95 }] : [] }; }
    for (const c of cand) {
      if (q.band && c.band && q.band !== c.band) continue; const worn = q.band && q.band === c.band; let s;
      if (q.sig && c.sig) s = similarity(q.sig, c.sig) + (worn ? .1 : 0); else if (worn && count[c.band] === 1) s = .85; else continue;                                    // never a name only because nobody else is left: it could be anyone in the street
      s = but(s, q, c); s = old[c.id] === undefined ? s : old[c.id] * .8 + s * .2; now[c.id] = s; list.push({ id: c.id, s });
    }
    if (list.length && !(q.band && count[q.band]) && passer(q.sig, Math.max(...list.map(x => x.s)))) { list.length = 0; for (const k in now) delete now[k]; }
    memory.set(q.id, { n: n + 1, s: now }); return { id: q.id, ready: n + 1 >= LOOKS, list: list.filter(x => x.s >= SURE - .1).sort((a, b) => b.s - a.s).slice(0, 5) };
  });
  if (memory.size > 60) for (const k of [...memory.keys()].slice(0, memory.size - 40)) memory.delete(k);
  // Best total over all ways to give names; being nameless is worth SURE - .1, so weak likenesses do not push others around.
  const none = SURE - .1, n = rows.length, hope = Array(n + 1).fill(0); for (let i = n - 1; i >= 0; i--) hope[i] = hope[i + 1] + Math.max(none, rows[i].list[0]?.s ?? 0);
  const best = (bi, bc) => {
    let top = -1, names = null; const used = new Set(), now = Array(n).fill(null), go = (i, v) => {
      if (v + hope[i] <= top) return; if (i === n) { top = v; names = now.slice(); return; }
      for (const c of rows[i].list) { if (used.has(c.id) || (i === bi && c.id === bc)) continue; used.add(c.id); now[i] = c; go(i + 1, v + c.s); used.delete(c.id); } now[i] = null; go(i + 1, v + none);
    }; go(0, 0); return { top, names };
  };
  // Clear means: without this one name, every other way to share them out is noticeably worse. That covers two alike players as well as two alike people.
  const win = best(-1); win.names.forEach((c, i) => { if (c && rows[i].ready && c.s >= SURE && win.top - best(i, c.id).top >= MARGIN) out.set(rows[i].id, c.id); }); return out;
}
/** Call right after assign(). For people without a sure name the side can still be sure, when everybody they could be is on the same team.
 *  Map person id -> { team, out }; out is true or false when that is equally clear, otherwise null. `teams`: is this a team battle? */
export function sides(people, players, me, teams = true) {
  const out = new Map(); if (!teams) return out; const byId = new Map(players.map(p => [p.id, p])), state = l => l.every(p => !p.alive) ? true : l.every(p => p.alive) ? false : null;
  for (const q of people) {
    const m = memory.get(q.id); if (!m || m.n < LOOKS) continue; const worn = q.band && players.filter(p => p.id !== me && !p.waiting && p.band === q.band);
    if (worn?.length && worn.every(p => p.team === worn[0].team)) { out.set(q.id, { team: worn[0].team, out: state(worn) }); continue; }
    const l = Object.entries(m.s).filter(([id]) => byId.has(id)).sort((a, b) => b[1] - a[1]); if (!l.length || l[0][1] < SURE) continue; const near = l.filter(x => x[1] > l[0][1] - MARGIN).map(x => byId.get(x[0])); if (near.every(p => p.team === near[0].team)) out.set(q.id, { team: near[0].team, out: state(near) });
  } return out;
}
/** The single question, for a hit at the crosshair: whose clothes are these? Nobody's, if they are not alike enough: people who are not playing walk by too. */
export function identify(sig, others, band = null, q = null) {
  if (q?.peek && !sig) return behind(q, others);
  const n = band ? others.filter(p => p.band === band).length : 0, r = others.filter(p => !(band && p.band && p.band !== band)).map(p => { const worn = band && p.band === band; return { p, worn, s: sig && p.sig ? but(similarity(sig, p.sig) + (worn ? .1 : 0), q || {}, p) : worn && n === 1 ? .85 : 0 }; }).sort((a, b) => b.s - a.s);
  return r[0] && r[0].s >= ONCE && (r[0].worn || !passer(sig, r[0].s)) ? r[0].p : null;
}
