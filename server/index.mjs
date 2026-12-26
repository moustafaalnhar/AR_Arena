// Starts the server: node server/index.mjs
import { readConfig } from './config.mjs';
import { openDb } from './db.mjs';
import { createApple } from './apple.mjs';
import { createGoogle } from './google.mjs';
import { createWayl } from './wayl.mjs';
import { createSignIn } from './links.mjs';
import { createGame } from './game.mjs';
import { createApp } from './http.mjs';
import { createPages } from './pages.mjs';
import { existsSync } from 'node:fs'; import { fileURLToPath } from 'node:url';

const log = (event, data = {}) => console.log(JSON.stringify({ at: new Date().toISOString(), event, ...data }));
let cfg; try { cfg = readConfig(); } catch (e) { console.error('Not started: ' + e.message); process.exit(1); }
const db = openDb(cfg.file), game = createGame({ db, secret: cfg.secret, apple: cfg.apple && createApple(cfg.apple), google: cfg.google && createGoogle(cfg.google), wayl: cfg.wayl && createWayl(cfg.wayl), signIn: cfg.signIn && createSignIn(cfg.signIn), early: cfg.early, origins: cfg.origins, log });
const at = d => fileURLToPath(new URL('../' + d, import.meta.url)), pages = existsSync(at('site/index.html')) && existsSync(at('www/index.html')) ? createPages({ '/': at('site'), '/play/': at('www') }) : null;
const server = createApp({ game, db, pages, origins: cfg.origins, proxies: cfg.proxies, tls: cfg.tls, log });
let sweeping = null; const sweep = () => sweeping ||= game.sweep().catch(e => log('sweep_failed', { error: e.message })).finally(() => sweeping = null);
const timer = setInterval(sweep, 6 * 36e5), first = setTimeout(sweep, 30000);
let round = null; const rounds = setInterval(() => { round ||= game.pay.round().catch(e => log('pay_round_failed', { error: e.message })).finally(() => round = null); }, 3 * 6e4);
server.on('error', e => { console.error('Not started: ' + e.message); process.exit(1); });
server.listen(cfg.port, cfg.host, () => log('started', { host: cfg.host, port: server.address().port, stores: game.stores, sandbox: cfg.allowSandbox }));

let closing = false;
async function stop(signal) {
  if (closing) return; closing = true; log('stopping', { signal }); clearInterval(timer); clearInterval(rounds); clearTimeout(first);
  const hard = setTimeout(() => server.closeAllConnections(), 10000);          // let running requests finish, but not for ever
  await new Promise(r => { server.close(r); server.closeIdleConnections(); }); clearTimeout(hard); await sweeping; await round; db.close(); log('stopped'); process.exit(0);
}
for (const s of ['SIGTERM', 'SIGINT']) process.on(s, () => stop(s));
