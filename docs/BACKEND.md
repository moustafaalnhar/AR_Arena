# AR Arenas server

A small Node 22 program (22.16 or newer) that owns player accounts, LP, items and purchases. It needs no packages: only Node itself. Prices, levels and rewards come from the game's own `www/js/economy.js`, which the server loads unchanged, so there is one set of numbers.

The game works without it. While `SERVER` in `www/js/config.js` is empty, profiles stay on each phone and nothing is for sale.

## Run it

```
export TICKET_SECRET="$(openssl rand -base64 48)"   # make once, keep it, never commit it
node server/index.mjs                               # listens on 127.0.0.1:8787
curl http://127.0.0.1:8787/healthz                  # {"ok":true}
```

`npm test` runs all tests, including replayed tickets, forged results, parallel buying, copied receipts, refunds and false certificates. They use a private test certificate authority and a fake Google, never the real shops.

## Settings (environment variables)

| Name | Needed | Meaning |
|---|---|---|
| `TICKET_SECRET` | always | At least 32 random characters. Signs match tickets. **Never change it on a running game:** it also locks the Google and Apple links, so those players could not sign in again, and tickets on offline phones are lost. |
| `DB_FILE` | | SQLite file, default `ararena.db` in the current folder. |
| `HOST`, `PORT` | | Default `127.0.0.1` and `8787`. |
| `TRUST_PROXY` | behind a proxy | How many proxies stand in front, usually `1`. Without it every player seems to have the proxy's address and shares one rate limit. Leave at `0` if there is no proxy, or callers could invent their address. |
| `ALLOWED_ORIGINS` | web build | Comma list of web pages that may call the server, for example `https://name.github.io`. The two apps are always allowed. |
| `APP_ID` | | Default `com.ararena.game`. Must equal the bundle id of the iPhone app. |
| `GOOGLE_PACKAGE` | | Default `my.ararenas`. Must equal the package name in Google Play. |
| `GOOGLE_SERVICE_ACCOUNT_JSON` or `GOOGLE_SERVICE_ACCOUNT_FILE` | Android sales | The service account key: its content, or a path to it. |
| `GOOGLE_PUSH_AUDIENCE` and `GOOGLE_PUSH_EMAIL` | recommended | The audience and the service account of the Pub/Sub push subscription. Set both or neither. |
| `APPLE_APP_ID` | iPhone sales | The app's numeric Apple ID. Setting it is what turns Apple purchases on. |
| `PUBLIC_URL` | sign-in | The server's own https address, for example `https://api.example.com`. |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Google sign-in | An OAuth client of type *Web application*. Its redirect address is `<PUBLIC_URL>/v1/links/callback/google`. |
| `APPLE_SERVICES_ID`, `APPLE_TEAM_ID`, `APPLE_KEY_ID`, `APPLE_KEY` or `APPLE_KEY_FILE` | Apple sign-in | A Services ID, your team, and a Sign in with Apple key (.p8). Return address `<PUBLIC_URL>/v1/links/callback/apple`. |
| `IMPORT_EARLY` | tests only | `1`: a phone's own progress from before there was a server comes along in full (up to level 40 and 25,000 LP). Anyone could invent that, so `setup.sh` removes it since 24 December 2026. |
| `ALLOW_SANDBOX` | testing only | `1` also accepts test purchases, which cost nothing. See STORE_SETUP.md. |

Without Google or Apple settings the server refuses that shop's purchases with `unavailable`, and the app keeps its shop closed on that system.

## Put it online

**The short way:** on a fresh Ubuntu or Debian server, as root, `bash server/setup.sh your.domain` does all of the following, plus the relay and a daily backup, and prints the two lines the game needs. Run it again to update.

By hand:

1. Rent a small Linux server and point a domain at it, for example `api.example.com`. Phones insist on `https`.
2. Put a web server with automatic certificates in front. With Caddy the whole file is `api.example.com { reverse_proxy 127.0.0.1:8787 }`. Set `TRUST_PROXY=1`.
3. Run the server as its own user, restart it when it stops, and keep the variables in a file only that user can read. For systemd: `ExecStart=/usr/bin/node server/index.mjs`, `EnvironmentFile=/etc/ararena.env`, `Restart=always`.
4. Put `https://api.example.com` in `www/js/config.js`, run `npx cap sync`, and build the apps again.

Or use Docker: `docker build -f server/Dockerfile -t ararena-server .` in the repository root, then run it with `-v ararena:/data`, `-p 127.0.0.1:8787:8787` and the variables above.

Run one copy only. SQLite and the rate limits live inside one process. SIGTERM lets running requests finish (at most 10 seconds) and closes the database.

## Backup

`node server/backup.mjs ararena.db backup-2026-12-22.db` makes a checked copy while the server is running. Do it daily and keep copies on another machine. Do not copy the `.db` file by hand while the server runs.

After a restore, players lose what happened since the copy. A Google purchase that was consumed but is missing from the restored data is refused as `claimed`, so an old receipt cannot be paid again; settle those by hand from the Play Console order list. Apple bundles can be claimed again through Restore, by the account they were bought for.

## Requests

JSON over POST unless noted. `Authorization: Bearer <id>.<secret>` except for the first two. Every answer has `ok`; a refusal has a short `code`.

| Path | Does |
|---|---|
| `GET /healthz` | Is it alive |
| `POST /v1/accounts` | New anonymous account, optionally `{ profile }` from the phone. Returns the secret, once. |
| `GET /v1/profile` | Profile, version, debt, and which shops can be used |
| `POST /v1/match/start` | A signed ticket for one match |
| `POST /v1/match/finish` | `{ ticket, result }`. Returns the rewards and the next ticket. |
| `POST /v1/buy`, `/v1/equip` | Spend LP, change equipment |
| `POST /v1/purchases` | `{ store: "google", product, token }` or `{ store: "apple", jws }` |
| `POST /v1/links/code`, `/use` | Make a recovery code, use one |
| `POST /v1/links/register`, `/login`, `/password`, `/logout` | User name and password |
| `POST /v1/links/begin`, `/finish`, `/drop`, `GET /v1/links/callback/...` | Sign in with Google or Apple |
| `GET /v1/app` | Newest version of the game, and the oldest one that may still play with it |
| `POST /v1/oops` | An error report from a phone, without any account. 30 an hour per address, kept for 60 days. `ararena-errors` on the server shows the latest. |
| `POST /v1/account/delete` | Delete the account and its data |
| `POST /v1/social/...`, `/v1/clan`, `/v1/clan/...` | Name, friends, block, report, rankings, clans |
| `POST /v1/webhooks/google`, `/v1/webhooks/apple` | News from the shops: refunds, reversals, purchases the phone never reported |

## How the important parts work

**Matches.** The server notes the time when it gives out a ticket and again when the result arrives. A match can never be longer than the real time between the two, and a minute is never paid twice, even with many tickets. `economy.js` then limits kills, waves and score by that time. Each finished match returns the next ticket, so the game never has to ask before a match. Matches played without signal wait on the phone and are paid later, up to 12 hours of play; a ticket is good for 7 days. Sending the same ticket again returns the first answer.

**Money and LP.** Each change is one database transaction. Profile rows have a version number, and `ledger` records every LP change with its reason and the new balance: `import`, `match`, `buy`, `purchase`, `refund`, `refund_reversed`, `debt`.

**First import.** A phone may bring its local profile once, when the account is created. That data can be edited by its owner, so it is trusted only up to level 5 and 500 LP in total, a few days of play. Items and upgrades count at their LP price; the rewards of the kept levels are free. Statistics are cut below the numbers that give the rarer medals. Local purchases are ignored. The limits are in `IMPORT` in `www/js/import.js`; the text backup uses the same. A player who played for long without a server will lose what lies above them, so **turn the server on before the public launch**.

**Purchases.** One shop transaction pays one account, once, for ever; the row stays in `purchases` even after a refund. Google purchases are looked up in Google's own records and consumed (LP packs) or acknowledged (bundles) only after the player has the goods. Apple receipts are checked by their signature, up to Apple's root certificate, whose fingerprint is fixed in `server/apple.mjs`. A receipt that names another account is refused.

**Refunds.** What the purchase gave is taken back: LP, and items unless the player also earned them by level or bought them in another purchase. If the LP is already spent, the rest is recorded as `debt`. LP never goes below zero. LP earned by playing pays the debt first; newly bought LP is always delivered in full. Every 6 hours the server also reads Google's list of voided purchases, in case a message was lost, and repeats any consume that failed.

**Guests and accounts.** Every phone gets an anonymous account the first time it reaches the server: that is the guest. Registering puts a name and a password on that same account, so nothing is copied or lost; it pays 300 LP once. Passwords are stored as salted scrypt hashes. A wrong name and a wrong password get the same answer. Guessing is limited per phone, per address and per name. There is no e-mail: only the recovery code helps against a forgotten password. An account is on one phone at a time.

**Keeping an account.** A recovery code has 24 characters, is shown once and stored only as a hash. It keeps working until the player makes a new one. Signing in uses the phone's own browser and Google's or Apple's page; we ask for nothing but proof that it is the same person, and store a keyed hash of that. The one-time code that comes back works only on the phone that began, so a link sent to someone else cannot steal an account. Bringing an account to a phone always shuts out the phone that had it before. If both accounts have progress, the player picks one; nothing is mixed.

**Google's scope.** We ask for `openid` alone, so that no e-mail address reaches us. Google's guide says that `profile` or `email` should be added. If Google refuses, set `GOOGLE_SCOPE="openid email"`; the server still ignores the address. Try this once before going live.

**Other players** see a card: made-up id, name, level, medal, clan tag, ranked numbers. New players get a made-up name. Names are checked for length, mixed alphabets, digits that look like phone numbers, web addresses and a small list of rude words in several languages (`server/names.mjs`; have a native speaker check your main languages). Five different reports replace a name and appear in the log as `name_reported`. At most 100 friends and 30 clan members. Rankings can be wrong where players cheat, see below.

**Deleting.** `acct.deleteAccount()` removes the account, ledger, links, friends, clan place, reports and cards at once. Of purchases only a fingerprint of the receipt stays, so that it cannot be used again. Accounts nobody opened for two years are deleted too, unless something was bought. Copies in your backups disappear when those are deleted: keep them no longer than 30 days.

## What can go wrong, in plain words

| Danger | What protects you | What remains |
|---|---|---|
| Someone edits the app to claim huge scores | Server clock, single-use tickets, limits per second, daily limits for LP and XP | **A patient cheat can still pretend to play.** Matches run between phones and the server never sees them, so kills and wins are the phone's word. A day of invented matches pays at most 120 LP and 6,000 XP plus the rewards of the levels that XP reaches. The full fix is to host matches on a server and count there. |
| Someone edits the app to unlock every weapon | LP, items and purchases live on the server, so the change is gone at the next answer. In a room the host's phone asks the server what each player owns (`/v1/proof`, `/v1/vouch`); a claim without proof becomes the free pistol. | Alone on their own phone they can still look at an unlocked weapon. The phone that hosts judges the match, so a changed app can cheat in its own room. When the host cannot reach the server, claims are believed so that friends can still play. |
| Fake or copied receipts | Checked with Google, or by Apple's signature; one account each | Very little |
| Buy, spend, then ask for a refund | Refund messages, 6-hourly check, debt | Items bought with the refunded LP stay; the debt is owed in LP |
| A phone's account key is stolen | Only a hash is on the server; requests need https | The key is in the app's own storage, unprotected on a rooted phone |
| The player deletes the app or loses the phone | Android and iCloud backups may bring the key back | **Without a recovery code or sign-in the account is gone, bought items too**, because a receipt works for one account only. The game should offer a code right after the first purchase. |
| Too many requests | Limits per address, account and receipt; small bodies; timeouts | A large attack needs a protection service in front |
| An Apple certificate is withdrawn | Dates, chain and root are checked | The server does not ask Apple's revocation service (OCSP), Apple's own library can |
| The server is broken into | Nothing can protect the data then | It holds no real names, e-mails or cards. Replace the Google key and `TICKET_SECRET`. |

The log is one JSON line per event and never contains secrets or purchase tokens.

## The purchases plugin

`@capgo/native-purchases` 8.11.2, pinned. It is the last release for Capacitor 8 (version 9 needs Capacitor 9), uses Play Billing 9.1.0 and StoreKit 2, and was released on 30 November 2026. Its licence is MPL-2.0: fine in a closed app, but keep the notice, and publish any change you make to the plugin's own files.

`cordova-plugin-purchase` (MIT, also maintained) was the alternative. It ships its own 800 KB JavaScript shop layer with its own idea of ownership, which this game does not need: here the server decides.

`capacitor.config.json` sets `autoFinishTransactions` to `false`. **Do not remove it.** Otherwise the plugin closes purchases by itself before the server has delivered them.

Sources: [Google purchases.products](https://developers.google.com/android-publisher/api-ref/rest/v3/purchases.products), [Google purchase security](https://developer.android.com/google/play/billing/security), [voided purchases](https://developers.google.com/android-publisher/api-ref/rest/v3/purchases.voidedpurchases/list), [Pub/Sub push authentication](https://docs.cloud.google.com/pubsub/docs/authenticate-push-subscriptions), [Apple notification types](https://developer.apple.com/documentation/appstoreservernotifications/notificationtype), [Apple root fingerprints](https://support.apple.com/126047), [Apple's server library](https://github.com/apple/app-store-server-library-node).
