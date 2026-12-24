// The website and the browser version of the game, served from the same address as the accounts. Only files that were there at the start can be asked for, so no path can lead anywhere else.
import fs from 'node:fs'; import path from 'node:path'; import { gzip } from 'node:zlib'; import { promisify } from 'node:util'; import { pipeline } from 'node:stream';
const TYPE = { html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', json: 'application/json', svg: 'image/svg+xml', txt: 'text/plain; charset=utf-8', png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp', woff2: 'font/woff2', mp4: 'video/mp4', mp3: 'audio/mpeg', m4a: 'audio/mp4', ogg: 'audio/ogg', wav: 'audio/wav', glb: 'model/gltf-binary', bin: 'application/octet-stream', wasm: 'application/wasm' };
const TEXT = new Set(['html', 'js', 'json', 'svg', 'txt']), zip = promisify(gzip);
/** dirs: { '/': folder, '/play/': folder } */
export function createPages(dirs) {
  const files = new Map(), packed = new Map();
  for (const [at, dir] of Object.entries(dirs)) for (const e of fs.readdirSync(dir, { recursive: true, withFileTypes: true })) {
    if (!e.isFile() || e.name.startsWith('.')) continue; const full = path.join(e.parentPath, e.name), url = at + path.relative(dir, full).split(path.sep).join('/'), s = fs.statSync(full), ext = path.extname(e.name).slice(1).toLowerCase();
    const f = { full, size: s.size, ext, type: TYPE[ext] || 'application/octet-stream', tag: `"${s.size.toString(36)}-${Math.round(s.mtimeMs).toString(36)}"` }; files.set(url, f); if (e.name === 'index.html') files.set(url.slice(0, -10), f);
  }
  /** Answers and returns true, or returns false when there is no such page */
  return async function serve(req, res, where) {
    let url; try { url = decodeURIComponent(where); } catch { return false; } const f = files.get(url);
    if (!f) { if (!files.has(url + '/')) return false; res.writeHead(301, { location: url + '/', 'content-length': 0 }).end(); return true; }
    const head = { 'content-type': f.type, etag: f.tag, 'cache-control': 'no-cache', 'x-content-type-options': 'nosniff', 'x-frame-options': 'SAMEORIGIN', 'referrer-policy': 'strict-origin-when-cross-origin', 'accept-ranges': 'bytes', vary: 'Accept-Encoding' };
    if (req.headers['if-none-match']?.includes(f.tag.slice(1, -1))) { res.writeHead(304, head).end(); return true; }
    if (TEXT.has(f.ext) && /\bgzip\b/.test(req.headers['accept-encoding'] || '') && !req.headers.range) {
      if (!packed.has(url)) packed.set(url, fs.promises.readFile(f.full).then(b => zip(b)).catch(e => { packed.delete(url); throw e; })); const b = await packed.get(url);
      res.writeHead(200, { ...head, 'content-encoding': 'gzip', 'content-length': b.length }); res.end(req.method === 'HEAD' ? undefined : b); return true;
    }
    // iPhones play a video only when they can ask for parts of it
    let a = 0, z = f.size - 1, status = 200; const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
    if (m && (m[1] || m[2])) { if (m[1]) { a = +m[1]; if (m[2]) z = Math.min(z, +m[2]); } else a = Math.max(0, f.size - +m[2]); if (a > z) { res.writeHead(416, { ...head, 'content-range': `bytes */${f.size}` }).end(); return true; } status = 206; head['content-range'] = `bytes ${a}-${z}/${f.size}`; }
    res.writeHead(status, { ...head, 'content-length': z - a + 1 }); if (req.method === 'HEAD' || !f.size) { res.end(); return true; }
    pipeline(fs.createReadStream(f.full, { start: a, end: z }), res, () => { }); return true;
  };
}
