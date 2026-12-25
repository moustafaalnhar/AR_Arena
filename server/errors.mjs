// Shows the errors that happened in the game on players' phones: node server/errors.mjs [ararena.db]
import { DatabaseSync } from 'node:sqlite'; import { existsSync } from 'node:fs';
const file = process.argv[2] || process.env.DB_FILE || '/var/lib/ararena/ararena.db'; if (!existsSync(file)) { console.error('No database at ' + file); process.exit(1); }
const rows = new DatabaseSync(file, { readOnly: true }).prepare('SELECT * FROM oops ORDER BY last DESC LIMIT 15').all(), plain = s => s.replace(/[^\n\x20-\x7e\u00a0-\uffff]/g, ''), day = t => new Date(t).toISOString().slice(0, 16).replace('T', ' ');
console.log(rows.length ? `The latest ${rows.length} errors. Copy this and send it to Claude.\n` : 'No errors so far.');
for (const r of rows) console.log(`${r.n} times, last ${day(r.last)}, version ${r.app}, ${r.place}\n  ${plain(r.text)}\n  ${plain(r.stack).split('\n').slice(0, 4).join('\n  ')}\n  phone: ${plain(r.phone)}\n`);
