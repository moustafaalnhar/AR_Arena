# AR Arenas: AR laser tag

One game, three outputs: Android app, iPhone app, and a web build that runs in Safari and Chrome.

## Build it (no Mac or Android Studio needed)

1. Create a GitHub repository and push this folder to its `main` branch.
2. In the repository: Settings > Pages > Source: **GitHub Actions**.
3. Open Actions > Build AR Arenas. When it finishes:
   - `AR-Arena-android` contains the APK. Install it over the old one (builds before number 11 had other keys and must be removed once).
   - The `web` job shows a link. Open it on any phone, allow camera and motion, and play, matches included.
   - The Android test builds share one public test key (`android/app/test.keystore`) and count upwards, so a new one installs over the old one and progress stays. Never sign a store release with that key.
   - `AR-Arena-ios-unsigned` must be signed with an Apple developer account before an iPhone will install it.

On a computer with Android Studio: `npm install`, `npx cap sync`, `npx cap open android`. On a Mac with Xcode: `npx cap open ios`.

## How it works

| File in `www/js` | Job |
|---|---|
| `rules.js` | Damage, gadgets, match types and winners. Change balance here. `npm test` checks it. |
| `vision.js` | Finds a person under the crosshair with MoveNet, on the phone. Tells players apart by shirt colour. |
| `net.js` | Rooms. The host phone judges every hit; phones talk directly over WebRTC. |
| `world.js` | Drones, shots, explosions and the weapon in hand, drawn over the live camera and lit to match it. |
| `guns.js` | The six weapon models, surfaces and camos. |
| `hands.js`, `viewmodel.js`, `grips.js` | Gloved hands, reloads, bolt and slide action, recoil, and where the fingers sit on each gun. |
| `main.js` | Screens, controls, drone waves, HUD. |
| `i18n.js` | English and Arabic text. |

There is no player limit in the game. Every phone connects to the host phone, so the real ceiling is the host's phone and Wi-Fi: use the strongest phone as host. For very large events, move `net.js` hosting to a small server; `rules.js` already runs in Node unchanged.

Rooms are introduced through the free public PeerJS server, so starting a match needs internet. For a public release, run your own (`npm i peer`) and set `window.SHUAA_PEER` in `index.html`. Players on different mobile networks need a relay: run `server/relay-setup.sh` on your server and put the line it prints into `RELAY` in `www/js/config.js` (`python3 test/relay.py HOST WORD` tests it).

## Tests

`npm test` covers the rules. `test/match.py` plays real two- and three-browser matches and `test/shots.py` plays the drone waves; both need Python Playwright and Chrome. `match.py` expects camera clips at `/tmp/camA.mjpeg`, `camB` and `camC`.

## Licences

MoveNet and TensorFlow.js: Apache 2.0. Hand mesh: WebXR Input Profiles, Copyright (c) 2019 Amazon, MIT (text in `www/lib/HAND-LICENSE.txt`). three.js, PeerJS and Capacitor: MIT. Changa font: OFL. Art and sounds are made in code for this game.

## Website and sound
- `site/index.html` is the public one-page website (Arabic and English). Store links, business name, address, phone, email and player videos go into the `SITE` block at the top of that file. Empty values are not shown.
- GitHub Pages serves the website at the root and the browser version of the game under `/play/`.
- `python3 tools/make-audio.py` makes the menu theme, the start-up theme and the menu sounds (`www/audio`). They are original and use no samples.

## Solo: drones, threat and powers
- `www/js/drones.js` holds every drone (numbers and models), `www/js/world.js` flies them, `www/js/main.js` buys the waves. Each kill adds heat, heat raises the threat (1 to 10), and threat unlocks new kinds and later marks of each kind.
- Courier drones carry one of eight powers (`POWERS`): health, weapon level, friendly drone, weapon on loan, freeze, chain blast, armour, slow motion.
- New players own only the pistol. `WEAPON_SHOP` and `levelReward` in `www/js/economy.js` decide when the others come.
- Holidays: from 15 December to 7 January `holidayOn` turns on snow, hats, lights, the carol and the free Noel skin. Nothing has to be switched off by hand.
