// Safe copy of a live database: node server/backup.mjs [ararena.db] backup-2026-12-22.db
import { DatabaseSync, backup } from 'node:sqlite';
import { existsSync } from 'node:fs';
const a = process.argv.slice(2), to = a.pop(), from = a[0] || process.env.DB_FILE || 'ararena.db';
if (!to || !existsSync(from) || existsSync(to)) { console.error(!to ? 'Say where to write the copy.' : !existsSync(from) ? 'No database at ' + from : to + ' already exists.'); process.exit(1); }
const db = new DatabaseSync(from, { readOnly: true }); await backup(db, to); db.close();
const c = new DatabaseSync(to), ok = c.prepare('PRAGMA integrity_check').get().integrity_check; c.close(); console.log(ok === 'ok' ? 'Copied and checked: ' + to : 'The copy is damaged: ' + ok); process.exit(ok === 'ok' ? 0 : 1);
