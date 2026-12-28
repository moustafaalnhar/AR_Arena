// Reads and checks the environment. Secrets come from here and nowhere else.
import { readFileSync } from 'node:fs';
const whole = (env, k, d) => { const v = env[k]; if (v === undefined || v === '') return d; if (!/^\d+$/.test(v)) throw Error(k + ' must be a whole number'); return +v; };
export function readConfig(env = process.env) {
  if (!env.TICKET_SECRET || env.TICKET_SECRET.length < 32) throw Error('TICKET_SECRET is missing or shorter than 32 characters. Make one with: openssl rand -base64 48');
  let account = null; const raw = env.GOOGLE_SERVICE_ACCOUNT_JSON || (env.GOOGLE_SERVICE_ACCOUNT_FILE ? readFileSync(env.GOOGLE_SERVICE_ACCOUNT_FILE, 'utf8') : '');
  if (raw) { try { account = JSON.parse(raw); } catch { } if (!account?.client_email || !account?.private_key) throw Error('the Google service account is not a valid key file'); }
  if (env.APPLE_APP_ID && !/^\d{5,15}$/.test(env.APPLE_APP_ID)) throw Error('APPLE_APP_ID must be the numeric Apple ID of the app');
  if (!!env.GOOGLE_PUSH_AUDIENCE !== !!env.GOOGLE_PUSH_EMAIL) throw Error('set both GOOGLE_PUSH_AUDIENCE and GOOGLE_PUSH_EMAIL, or neither');
  const url = (env.PUBLIC_URL || '').replace(/\/$/, ''), wantG = env.GOOGLE_CLIENT_ID || env.GOOGLE_CLIENT_SECRET, A = ['APPLE_SERVICES_ID', 'APPLE_TEAM_ID', 'APPLE_KEY_ID'], key = env.APPLE_KEY || (env.APPLE_KEY_FILE ? readFileSync(env.APPLE_KEY_FILE, 'utf8') : ''), wantA = key || A.some(k => env[k]);
  if ((wantG || wantA) && !/^https:\/\/[^/]+$/.test(url)) throw Error('PUBLIC_URL must be the https address of this server, for example https://api.example.com');
  if (wantG && !(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET)) throw Error('set both GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET, or neither'); if (wantA && !(key && A.every(k => env[k]))) throw Error('Sign in with Apple needs ' + A.join(', ') + ' and APPLE_KEY or APPLE_KEY_FILE');
  const id = env.APP_ID || 'com.ararena.game', allowSandbox = env.ALLOW_SANDBOX === '1';
  if (!!env.TLS_CERT !== !!env.TLS_KEY) throw Error('set both TLS_CERT and TLS_KEY, or neither');
  const testers = (env.WAYL_TESTERS || '').split(',').map(s => s.trim()).filter(Boolean); if (env.WAYL_KEY && !['test', 'live'].includes(env.WAYL_ENV)) throw Error('WAYL_ENV must be test or live');
  if (env.WAYL_KEY && !/^https:\/\/[^/]+$/.test(url)) throw Error('PUBLIC_URL must be the https address of this server, for payments through Wayl');
  return {
    wayl: env.WAYL_KEY ? { key: env.WAYL_KEY, env: env.WAYL_ENV, testers, publicUrl: url, back: env.WAYL_BACK || 'https://ararenas.online/paid/', secret: env.TICKET_SECRET } : null,
    // Only for a machine where another web server already has ports 80 and 443; otherwise a proxy in front does this better.
    tls: env.TLS_CERT ? { cert: readFileSync(env.TLS_CERT), key: readFileSync(env.TLS_KEY), minVersion: 'TLSv1.2' } : null,
    port: whole(env, 'PORT', 8787), host: env.HOST || '127.0.0.1', file: env.DB_FILE || 'ararena.db', secret: env.TICKET_SECRET, proxies: whole(env, 'TRUST_PROXY', 0), allowSandbox, early: env.IMPORT_EARLY === '1',
    // The two apps and the game's own website, plus any web address listed by the owner. https://localhost and capacitor://localhost are what Capacitor uses on Android and iPhone.
    origins: ['https://localhost', 'capacitor://localhost', 'https://ararenas.online', 'https://www.ararenas.online', ...(/^https:\/\/[^/]+$/.test(url) ? [url] : []), ...(env.ALLOWED_ORIGINS || '').split(',').map(s => s.trim().replace(/\/$/, '')).filter(Boolean)],
    signIn: wantG || wantA ? { publicUrl: url, secret: env.TICKET_SECRET, google: wantG ? { id: env.GOOGLE_CLIENT_ID, secret: env.GOOGLE_CLIENT_SECRET, scope: env.GOOGLE_SCOPE } : null, apple: wantA ? { id: env.APPLE_SERVICES_ID, team: env.APPLE_TEAM_ID, keyId: env.APPLE_KEY_ID, key } : null } : null,
    apple: env.APPLE_APP_ID ? { bundleId: id, appId: env.APPLE_APP_ID, allowSandbox } : null,
    google: account ? { packageName: env.GOOGLE_PACKAGE || 'my.ararenas', account, pushAudience: env.GOOGLE_PUSH_AUDIENCE, pushEmail: env.GOOGLE_PUSH_EMAIL, allowSandbox } : null,
  };
}
