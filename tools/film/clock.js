// Runs in the page before the game: a clock that can be moved on by hand, a camera made of pictures, and sound that is worked out instead of played.
(() => {
  const real = { now: performance.now.bind(performance), raf: window.requestAnimationFrame.bind(window), st: window.setTimeout.bind(window) }, DAY = new Date(2027, 1, 10, 18).getTime();
  let seed = window.FILM_SEED || 7; Math.random = () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  let base = 0, fixed = null; const now = () => fixed ?? real.now() - base; let q = [], raf = [], n = 1;
  performance.now = now; const RD = Date; window.Date = class extends RD { constructor(...a) { a.length ? super(...a) : super(DAY + now()); } static now() { return Math.floor(DAY + now()); } };
  const put = (f, ms, rep, a) => { const id = n++; q.push({ id, f, a, at: now() + Math.max(1, ms || 0), rep: rep ? Math.max(4, ms || 0) : 0 }); return id; }, cut = id => { q = q.filter(x => x.id !== id); };
  window.setTimeout = (f, ms, ...a) => put(f, ms, false, a); window.setInterval = (f, ms, ...a) => put(f, ms, true, a); window.clearTimeout = window.clearInterval = cut;
  window.requestAnimationFrame = f => { const id = n++; raf.push({ id, f }); return id; }; window.cancelAnimationFrame = id => { raf = raf.filter(x => x.id !== id); };
  const due = () => { for (let i = 0; i < 400; i++) { const t = now(); let b = null; for (const x of q) if (x.at <= t && (!b || x.at < b.at)) b = x; if (!b) return; if (b.rep) b.at = Math.max(b.at + b.rep, t - b.rep); else cut(b.id); try { b.f(...b.a); } catch (e) { console.error(e); } } };
  const draw = () => { const l = raf; raf = []; for (const x of l) try { x.f(now()); } catch (e) { console.error(e); } };
  const pump = () => { if (fixed === null) { due(); draw(); real.st(pump, 16); } }; pump();
  const F = window.FILM = { n: 0, t0: 0, list: [], people: () => F.list, each: null, paint: null, now, wait: ms => new Promise(r => real.st(r, ms)),
    freeze() { fixed = now(); F.t0 = fixed; F.anim(0); },
    anim(ms) { for (const a of document.getAnimations()) { try { if (a.playState !== 'paused') { a.pause(); if (!a._f) { a._f = 1; a.currentTime = 0; } } const e = a.effect?.getComputedTiming().endTime; a.currentTime = (a.currentTime || 0) + ms; if (e !== Infinity && a.currentTime >= e) a.finish(); } catch { } } },
    async step(ms) { fixed += ms; F.n++; due(); await 0; F.each?.((fixed - F.t0) / 1000, ms / 1000); if (!F.mute) draw(); F.anim(ms); F.camera(); await F.wait(0); },
    camera() { const c = document.getElementById('bg'), cam = document.getElementById('cam'); if (!c || !cam) return; if (!F.gc) { c.width = 988 * 2; c.height = 568 * 2; F.gc = c.getContext('2d'); F.gc.imageSmoothingQuality = 'high'; } F.paint?.(F.gc, c.width, c.height); const s = getComputedStyle(cam); c.style.transform = s.transform; c.style.translate = cam.style.translate; c.style.filter = s.filter;
      if (F.feed && F.n % 8 === 0) F.fc.drawImage(c, 0, 0, F.feed.width, F.feed.height); },
  };
  navigator.mediaDevices.getUserMedia = async () => { const c = F.feed = document.createElement('canvas'); c.width = 1280; c.height = 720; F.fc = c.getContext('2d'); F.fc.fillStyle = '#9a8f80'; F.fc.fillRect(0, 0, 1280, 720); const s = c.captureStream(10); const k = () => { F.fc.fillRect(0, 0, 1, 1); if (fixed === null) real.st(k, 90); }; k(); return s; };
  const Off = window.OfflineAudioContext; window.AudioContext = window.webkitAudioContext = function () { const a = new Off(2, 48000 * 90, 48000); F.ac = a; const t = () => fixed === null ? 0 : (fixed - F.t0) / 1000; Object.defineProperty(a, 'currentTime', { get: t }); Object.defineProperty(a, 'state', { get: () => 'running' }); a.resume = async () => { }; a.suspend = async () => { }; a.close = async () => { }; return a; };
  F.sound = async (from, to) => { const b = await F.ac.startRendering(), a = Math.floor(from * 48000), z = Math.floor(to * 48000), o = new Int16Array((z - a) * 2), L = b.getChannelData(0), R = b.getChannelData(1); for (let i = 0; i < z - a; i++) { o[i * 2] = Math.max(-1, Math.min(1, L[a + i])) * 32767; o[i * 2 + 1] = Math.max(-1, Math.min(1, R[a + i])) * 32767; } const u = new Uint8Array(o.buffer); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s); };
})();
