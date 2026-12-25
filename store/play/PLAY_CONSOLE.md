# Filling in Google Play Console

The answers below describe what the game does on 24 December 2026. The owner declares them, so read each one before saving, and change them when the game changes. Google words its questions differently from time to time; go by the meaning.

## 1. Before the first upload
1. Account: **Personal**. No D-U-N-S number. Real name, address and ID; no VPN.
2. Make the signing key once: `bash upload-key.sh` on your own server or computer, then add `PLAY_KEY` and `PLAY_KEY_PASSWORD` as secrets in GitHub. The next build hands out **AR-Arenas-google-play** (an `.aab` file).
3. Fill in the contact name and email: `site/contact.js` and `SITE` in `site/index.html`.
4. Run `server/setup.sh` again on the game server, so that the website's account deletion works.

## 2. Create the app
Name **AR Arenas: Laser Tag Shooter** · Default language English (United States) · **Game** · **Free** (a free app can never become a paid one; selling items inside it stays possible). Leave Play App Signing on.

## 3. Store listing
`en-US` and `ar` hold the title, the short and full description and four screenshots each. Same for both: `icon-512.png`, `feature-1024x500.png`. Category: Action. Website https://ararenas.online

## 4. App content
| Question | Answer |
|---|---|
| Privacy policy | https://ararenas.online/privacy/ |
| App access | Everything is open without a login: "Play as guest" on the first screen |
| Ads | No |
| Target age | 13–15, 16–17, 18 and over. Do not tick anything under 13: that brings the Families policy, and rooms with voice chat do not fit it. |
| News, health, government, financial features | No |
| Account deletion | https://ararenas.online/delete/ |

### Content rating
Category: game. Answer truthfully:
- Violence: yes. Shooting at machines, and at other players as in laser tag. Players are coloured in; no blood, no injuries, no dead bodies. Weapons look modern.
- Fear, sex, bad language, drugs, gambling: no.
- Players can interact: yes, voice chat. There is no text chat. Players can be blocked and names reported.
- Shares the user's location with other users: **yes**. Finding nearby rooms sends it, encrypted and rounded, to phones that host one.
- Buying digital goods: no, while nothing is sold. Change it on the day the shop opens.

### Data safety
Collects data: yes. Encrypted on the way: yes. Users can ask for deletion: yes. Shared with others: no.

| Type | Collected | Why | Needed |
|---|---|---|---|
| Personal info: user IDs (account number, username) | yes | App functionality, account management | yes |
| App activity: other actions (match results, progress) | yes | App functionality, fraud prevention | yes |
| App activity: other user-generated content (player and clan names) | yes | App functionality | optional |
| App info and performance: crash logs, diagnostics | yes | Analytics (finding and repairing faults), kept 60 days, not tied to a person | yes |
| Financial info: purchase history | only once something is sold | App functionality, fraud prevention | optional |

Not collected, in Google's sense of the word: camera pictures (never leave the phone); voice, clothes colours and location (go encrypted from phone to phone, and nobody in between can read them).

## 5. Testing, then the public launch
A new personal account needs a **closed test with at least 12 testers who stay in it for 14 days in a row** before Google allows a public launch.
1. Testing > Closed testing > create a track, upload the `.aab`, add the testers' Google addresses.
2. Send them the link. They must accept and install from Google Play. Ask 15 to 20 people, in case some leave. The test version from GitHub has another key: it must be removed first, and progress is kept only with an account or a recovery code.
3. After 14 days: Dashboard > Apply for production, and answer the questions about the test.

## 6. Money
Google does not pay out to Iraq, so the store version starts with a closed shop. See `docs/STORE_SETUP.md`.
