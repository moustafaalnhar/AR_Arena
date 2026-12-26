// SQLite storage. One file, one process. Everything that touches money runs inside tx(), so it happens completely or not at all.
import { DatabaseSync } from 'node:sqlite';

const MIGRATIONS = [`
  CREATE TABLE accounts (
    id TEXT PRIMARY KEY, secret_hash BLOB NOT NULL, profile TEXT NOT NULL, version INTEGER NOT NULL DEFAULT 1,
    debt INTEGER NOT NULL DEFAULT 0 CHECK (debt >= 0),      -- LP that was refunded after it had been spent
    clock INTEGER NOT NULL,                                 -- real time up to here has already been paid out as play time
    created INTEGER NOT NULL, seen INTEGER NOT NULL) STRICT;
  CREATE TABLE tickets (
    id TEXT PRIMARY KEY, account TEXT NOT NULL REFERENCES accounts(id), start INTEGER NOT NULL, issued INTEGER NOT NULL,
    used INTEGER, outcome TEXT) STRICT;
  CREATE INDEX tickets_issued ON tickets(issued);
  CREATE TABLE ledger (
    id INTEGER PRIMARY KEY AUTOINCREMENT, account TEXT NOT NULL REFERENCES accounts(id), at INTEGER NOT NULL,
    delta INTEGER NOT NULL, balance INTEGER NOT NULL CHECK (balance >= 0), debt INTEGER NOT NULL, kind TEXT NOT NULL, ref TEXT NOT NULL DEFAULT '', version INTEGER NOT NULL) STRICT;
  CREATE INDEX ledger_account ON ledger(account, id);
  CREATE TABLE purchases (
    key TEXT PRIMARY KEY,                                   -- one row per store transaction, for ever
    store TEXT NOT NULL, order_id TEXT UNIQUE, account TEXT REFERENCES accounts(id), product TEXT, quantity INTEGER NOT NULL DEFAULT 1, env TEXT NOT NULL,
    token TEXT, got TEXT NOT NULL, portion REAL NOT NULL DEFAULT 0, taken INTEGER NOT NULL DEFAULT 0,   -- how much was refunded, and the LP that took back
    finished INTEGER NOT NULL DEFAULT 0, event_at INTEGER NOT NULL DEFAULT 0, created INTEGER NOT NULL, updated INTEGER NOT NULL) STRICT;
  CREATE INDEX purchases_account ON purchases(account);
  CREATE INDEX purchases_open ON purchases(finished) WHERE finished = 0;
  CREATE TABLE ops (account TEXT NOT NULL, op TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (account, op)) STRICT;
  CREATE INDEX ops_at ON ops(at);
  CREATE TABLE notices (id TEXT PRIMARY KEY, at INTEGER NOT NULL) STRICT;
`, `
  ALTER TABLE accounts ADD COLUMN code_hash TEXT;                                       -- recovery code, only as a hash
  CREATE UNIQUE INDEX accounts_code ON accounts(code_hash) WHERE code_hash IS NOT NULL;
  CREATE TABLE links (method TEXT NOT NULL, person TEXT NOT NULL, account TEXT NOT NULL REFERENCES accounts(id), refresh TEXT, created INTEGER NOT NULL, PRIMARY KEY (method, person)) STRICT;
  CREATE UNIQUE INDEX links_account ON links(account, method);
  CREATE TABLE flows (id TEXT PRIMARY KEY, account TEXT NOT NULL REFERENCES accounts(id), method TEXT NOT NULL, ret TEXT NOT NULL, verifier TEXT NOT NULL, nonce TEXT NOT NULL, pkce TEXT NOT NULL,
    code TEXT, person TEXT, refresh TEXT, created INTEGER NOT NULL) STRICT;             -- a sign-in under way, for ten minutes
  CREATE INDEX flows_created ON flows(created);
  CREATE TABLE cards (account TEXT PRIMARY KEY REFERENCES accounts(id), pid TEXT NOT NULL UNIQUE, friend_code TEXT NOT NULL UNIQUE, name TEXT NOT NULL,   -- what other players may see
    level INTEGER NOT NULL DEFAULT 1, medal TEXT, season INTEGER NOT NULL DEFAULT 0, season_xp INTEGER NOT NULL DEFAULT 0, kills INTEGER NOT NULL DEFAULT 0, wave INTEGER NOT NULL DEFAULT 0) STRICT;
  CREATE INDEX cards_season ON cards(season, season_xp DESC); CREATE INDEX cards_kills ON cards(kills DESC); CREATE INDEX cards_wave ON cards(wave DESC);
  CREATE TABLE friends (a TEXT NOT NULL REFERENCES accounts(id), b TEXT NOT NULL REFERENCES accounts(id), state TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (a, b)) STRICT;   -- state: asked (a asked b), yes (both rows), block (a blocked b)
  CREATE INDEX friends_b ON friends(b, state);
  CREATE TABLE clans (id INTEGER PRIMARY KEY, name TEXT NOT NULL, name_key TEXT NOT NULL UNIQUE, tag TEXT NOT NULL UNIQUE, code TEXT NOT NULL UNIQUE, owner TEXT NOT NULL REFERENCES accounts(id), created INTEGER NOT NULL) STRICT;
  CREATE TABLE members (account TEXT PRIMARY KEY REFERENCES accounts(id), clan INTEGER NOT NULL REFERENCES clans(id), joined INTEGER NOT NULL) STRICT;
  CREATE INDEX members_clan ON members(clan);
  CREATE TABLE reports (by_account TEXT NOT NULL REFERENCES accounts(id), about TEXT NOT NULL REFERENCES accounts(id), name TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (by_account, about)) STRICT;
  CREATE INDEX reports_about ON reports(about);
`, `
  CREATE TABLE logins (account TEXT PRIMARY KEY REFERENCES accounts(id), user TEXT NOT NULL, key TEXT NOT NULL UNIQUE,      -- key: names that look alike share one
    salt BLOB NOT NULL, hash BLOB NOT NULL, created INTEGER NOT NULL, changed INTEGER NOT NULL) STRICT;
`, `
  CREATE TABLE oops (key TEXT PRIMARY KEY, app INTEGER NOT NULL, place TEXT NOT NULL, text TEXT NOT NULL, stack TEXT NOT NULL, phone TEXT NOT NULL, n INTEGER NOT NULL DEFAULT 1, first INTEGER NOT NULL, last INTEGER NOT NULL) STRICT;   -- errors in the game, without any account
`, `
  CREATE TABLE orders (ref TEXT PRIMARY KEY, account TEXT REFERENCES accounts(id), product TEXT NOT NULL, iqd INTEGER NOT NULL, env TEXT NOT NULL, url TEXT,      -- payments through Wayl; no account: it was deleted
    state TEXT NOT NULL DEFAULT 'open', asked INTEGER NOT NULL DEFAULT 0, created INTEGER NOT NULL, updated INTEGER NOT NULL) STRICT;                              -- state: open, paid, dead
  CREATE INDEX orders_account ON orders(account, created); CREATE INDEX orders_state ON orders(state, created);
`];

export function openDb(file = ':memory:') {
  const raw = new DatabaseSync(file), cache = new Map();
  raw.exec('PRAGMA journal_mode = WAL; PRAGMA synchronous = FULL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');
  const q = sql => { let s = cache.get(sql); if (!s) cache.set(sql, s = raw.prepare(sql)); return s; };
  let deep = false;
  const db = {
    raw, get: (sql, ...a) => q(sql).get(...a), all: (sql, ...a) => q(sql).all(...a), run: (sql, ...a) => q(sql).run(...a),
    // fn must be synchronous: nothing else can run in between, and IMMEDIATE also keeps a second process out.
    tx(fn) {
      if (deep) return fn();
      raw.exec('BEGIN IMMEDIATE'); deep = true;
      try { const r = fn(); if (typeof r?.then === 'function') throw Error('tx must be synchronous'); raw.exec('COMMIT'); return r; } catch (e) { raw.exec('ROLLBACK'); throw e; } finally { deep = false; }
    },
    close: () => raw.close(),
  };
  const { user_version: at } = raw.prepare('PRAGMA user_version').get();
  if (at > MIGRATIONS.length) throw Error('database was written by a newer server');
  for (let v = at; v < MIGRATIONS.length; v++) db.tx(() => { raw.exec(MIGRATIONS[v]); raw.exec(`PRAGMA user_version = ${v + 1}`); });
  return db;
}
