# AR Arenas: working notes
AR shooter for Android, iPhone (Capacitor) and web. Plain ES modules in `www/js`, no bundler, no framework; everything ships inside the app. Code style: dense, small modules, short comments that explain why. No em dashes in text.
- `economy.js` is the single source of truth for prices, levels and rewards, shared by game and server. Don't duplicate its numbers.
- `account.js` header is the contract between game and backend.
- Art is original. Never copy Call of Duty (or any brand's) weapons, names, logos, camos or characters. Weapon names are real words translated into each language (Thunder, Falcon, Lion), never Arabic written in Latin letters.
- The live camera is always the scene. Never add an artificial background world.
- With every release raise `APP` in `www/js/config.js` by one. Raise `OLDEST` too when older copies can no longer play with this one: they are then asked to update. Google Play lags behind by days (review), so keep `OLDEST` at the version that Play hands out unless playing together is impossible.
- `test/outline.py` draws players' borders on the real graphics path. Run it after any change to `www/lib/body.js`.
- `npm test` must pass. `test/shots.py` and `test/match.py` drive the real game in Chrome with fake cameras (/tmp/camL.mjpeg, /tmp/camP.mjpeg, camA/B/C).
- Text lives in `i18n.js` in English and Arabic (RTL). Every new string needs both.
