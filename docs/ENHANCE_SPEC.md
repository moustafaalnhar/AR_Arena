# Enhancements: spec and contracts (22 Dec 2026, evening)

Owner's remark that started this: "why should the player turn his phone so others can see he is out, why can't they see it from their phones?" He is right. The game must show it on everyone else's phone, for every person in view, not only the one in the crosshair.

## 1. See everyone (most important)
`vision.js` gains a second, multi-person detector (MoveNet MultiPose Lightning, up to 6 people, Apache-2.0; weights in /tmp/dev/human-models.tgz, `models/movenet-multipose.*`). The precise single-person crop at the crosshair stays for hits.
`everyone(video, zoom) -> [{ id, k:[17 {x,y,s} in 0..1 of the video frame], box, sig, band, t }]`, `id` stable between frames (simple tracker). Runs 3 to 5 times a second on strong phones, less on weak ones, never starving the crosshair detector; `vision.crowd = 'on'|'slow'|'off'` says what it settled on.
`who.js` (new, pure): `assign(people, players, me) -> Map(personId -> playerId)`: one-to-one matching of seen people to players using clothes, armband and continuity, with a minimum confidence and margin; unsure means no name. Used for highlights only and as a tie-breaker for hits.
`world.js`: `showBodies([{ id, points (screen px), style, label, progress }])` draws many highlights (up to 6), replacing single use of `showBody` (kept as a wrapper).

## 2. Down screen
Delete the "turn your screen outward" idea and its text in all languages. A downed player keeps seeing the live camera (greyed, weapon lowered, no shooting), a clear countdown, who took them down, the score, teammates and enemies highlighted, and can talk to the team.

## 3. Drones behind people
In solo, drones, shots and explosions farther away than a person are hidden by that person. `world.js`: `setOccluders([{ points, distance }])`, distance estimated from body height (1.7 m). Soft edge, cheap. Players' own hands and weapon are never hidden.

## 4. Armbands
Optional room setting `bands` (host, lobby): `off` (default) or `on`. Each player is told a colour to wear on both upper arms (tape, cloth, ribbon): in team battles the team colour (red or blue); in free-for-all a distinct colour out of 6. `vision` reads the upper-arm hue into `band` ('red'|'blue'|'green'|'yellow'|'orange'|'purple'|null, null when unsure). With bands on in team battles, scanning clothes is optional when each side has at most 1 player, and a person wearing a team's band can only be matched to that team.

## 5. Keep your account
Server: recovery code (24 characters, shown once, replaceable, stored hashed, rate limited), plus sign in with Google and with Apple (verify ID tokens server side; client ids come from environment; hidden in the game while not configured). Linking keeps the current account; signing in on a new phone moves the account there; conflicts are resolved by an explicit choice, never a silent merge. `account.js`: `acct.link = { available, methods:[], linked:[], createCode(), useCode(code), signIn(method), signOut() }`. Without a server: `acct.backup()` / `acct.restore(text)`, a plain text backup for free progress only, clearly labelled, never containing purchases (`bought`) and capped like a guest import.

## 6. Friends, clans, leaderboards
Server only; the game shows them when `acct.online`. `acct.social = { available, me:{name, code}, friends(), addFriend(code), answer(id, yes), removeFriend(id), block(id), clan(), createClan(name, tag), joinClan(code), leaveClan(), kick(id), board(kind, scope) }`; kind `season|kills|wave`, scope `world|friends|clan`, paged, own rank always included. Names: length limits, confusable and rude-word filter (small, documented, multi-language), report button, block. No chat text between strangers. No location, no real names asked.

## 7. Match clips
`clips.js`: keeps the last 12 s of play in memory (camera picture, 3D layer, small score line and AR Arenas mark; game sound only, NEVER voice chat or microphone), off by default on weak phones. `clips.available`, `clips.start()`, `clips.stop()`, `clips.save() -> { blob, type, seconds }`. After a match: preview, share or save. Nothing leaves the phone unless the player shares it. A one-line reminder that people in the clip should agree.

## 8. Seasons and weekly missions
Rules are already in `economy.js`: `seasonOn`, `tierOf`, `tierReward`, `SEASON_TIERS`, `TIER_XP`, `WEEKLY`, `weeklyOn`, `weekOf`; `profile.season {n, xp}`, `profile.weekly`; `applyMatch` also returns `tiers`, and `missions` holds daily and weekly ids. New skins with `season` and no `lp`: dunes, monsoon, ember, glacier, nightfall, sunstone. Season skins are only earned; show them as such, never as purchasable. The track is free, there is no paid pass.

## Not in this round
Room tracking with ARCore/ARKit (walls hiding drones, a tower that stays put when the marker is out of view). It needs native camera code that can only be judged on real phones.

## Highlight colours (owner's decision, replaces every earlier colour rule)
- **Team battles:** the colour is always the person's own TEAM colour, the same on every phone: red team #ff3b2f, blue team #2f8bff. **Alive = a coloured border (outline) only. Out = the whole body filled with that same team colour**, plus the "out" icon and seconds left. No violet, no "mate/foe" colours in team battles. Your own teammates also carry their name so you know who is on your side; enemies carry no name while alive.
- **Free for all:** alive = thin white border on identified players, out = filled violet (#c22bff).
- Contract: `showBodies([{ id, points, team: 0|1|null, out: bool, mate: bool, label, progress }])`. `style` is no longer used (keep `showBody`'s old styles mapping to this).
- The down screen, tips, armband colours, score bar and Siege tower use the same two team colours.
- The fill must stay readable at 10 m and in bright sun, let the person still be recognised as a person (about 60 to 70 percent), and be impossible to confuse with an outline.
