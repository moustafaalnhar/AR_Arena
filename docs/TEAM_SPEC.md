# Team update: spec and contracts (22 Dec 2026)

Everything is judged by the host phone in `rules.js`. Players are real people standing in a real place, so rules must work with bodies and a camera.

## Modes
| id | name | respawn | notes |
|---|---|---|---|
| last, dm, infect | unchanged | unchanged | free-for-all group |
| tdm | Team Deathmatch (replaces `team`) | 10 s | first to the goal, or most kills when time ends |
| siege | Siege: attack or defend a tower | 30 s | rounds, sides swap |

`MODES.tdm.teams` and `MODES.siege.teams` are true. "Team battles" = both.

**Room settings, host only, lobby only:** `teamSize` (1 to 20, or 0 for no limit; default 0), `goal` for tdm (10, 20, 30, 50, or 0 = automatic as today), `minutes` (3, 5, 10, 15). A full team refuses more players; the other team is offered; with both full a new player waits as a spectator. The host can move players between teams. Start needs at least 1 per side; uneven teams are allowed but flagged in the snapshot.

## Down, 10 or 30 seconds, and looting (team battles)
- At 0 HP a player is down for 10 s in Team Deathmatch and 30 s in Siege, then returns with full health and fresh starting ammo, protected for 2 s.
- **Limited ammo:** each life starts with a full magazine in both weapons plus reserve: primary 2 more magazines, pistol 2 more. (Magazine size includes the player's upgrade.) Reloading moves rounds from reserve; the leftover rounds stay in reserve. Free-for-all and solo keep unlimited reserve.
- **Taking ammo:** a downed enemy can be looted once per down, by anyone on the other team. The killer can always do it within 12 s with one tap; any enemy can do it by aiming at the downed player from close range and holding for 1.2 s. Loot = the victim's remaining rounds, given as magazines for the looter's own primary: `ceil(victimRoundsFraction * 2)`, at least 1, at most 2, reserve never above 4 magazines. The victim's client reports its remaining fraction (0..1) in its regular messages; the host clamps it.
- The Resupply tactical in team battles gives 1 magazine instead of free ammo.

## Siege
A real, physical spot is the tower: a printed marker, or the marker shown full screen on a spare phone, tablet or laptop. The camera finds the marker and the 3D tower stands on it, in the real place, for everyone. One marker, id 7.
- Attackers win the round by destroying the tower (HP `600 + 150 * players on the smaller team`). Defenders win if it stands when the round clock (4 min) ends. Best of 3 rounds, sides swap each round (a 1-1 gives a third round with sides by coin).
- Attackers shoot the tower, normal weapon damage. They can also **plant a charge**: stand close (marker large in view) and hold 4 s. Fuse 25 s, then 45% of the tower's full HP. Defenders **defuse** the same way, 5 s. One charge at a time.
- Defenders **repair** close up: 12 HP per second while holding, not while a charge is planted, up to 60% of full HP.
- Interrupting: leaving the marker view for more than 0.6 s or going down cancels the hold.

## Contracts
`rules.js`: `createMatch(mode, settings)`, `setOptions(m, {teamSize, goal, minutes, mode})`, `setTeam(m, id, team, byHost)`, existing `hit/gadget/tick/snapshot/won`, new `loot(m, from, victim, now, viaAim)`, `towerHit(m, from, now, sidearm)`, `hold(m, from, action, on, now)` with action `plant|defuse|repair`.
Snapshot additions: `options:{teamSize,goal,minutes}`, `uneven`, per player `downIn` (ms, 0 when up), `lootable` (bool), `mags` (reserve primary magazines, only meaningful for yourself); siege: `siege:{round, score:[a,b], attackers:0|1, tower:{hp,max}, charge:null|{in:ms}, holds:[{id,action,done:0..1}]}`.
Events to one player: existing `confirm`, `hurt`, `flashed`; new `{t:'loot', mags, from}`, `{t:'looted', by}`, `{t:'respawn'}`, `{t:'tower', kind:'planted'|'defused'|'exploded'|'low'}`, `{t:'round', won, next}`.
Client to host (room.send): existing, plus `{t:'loot', of, aim}`, `{t:'towerhit', side}`, `{t:'hold', action, on}`, `{t:'ammo', f}`; host only `room.setOptions({...})`, `room.moveTeam(id, team)`.
`voice.js`: `const v = await openVoice(room)`; `v.available`, `v.reason` ('denied'|'none'|'preview'), `v.setChannel('team'|'all')`, `v.setMode('ptt'|'open'|'off')`, `v.talk(bool)`, `v.mute(id, bool)`, `v.onChange(fn)` with `{ [id]: { talking, muted, connected } }`, `v.close()`. Default is `off` until the player turns it on; default mode when on is push to talk.
`marker.js`: `findMarker(video, zoom)` -> `null | { corners:[{x,y}x4] in 0..1 of the video frame, size: side length as a fraction of the shorter video side, t }`; `markerSvg()` returns the printable marker.
`vision.js`: `vision.last` already carries the 17 body keypoints in the crop; it adds `box:{x,y,side}` = the crop in 0..1 video coordinates, so an overlay can be drawn on the person.
`world.js`: `showBody(null | { points:[{x,y,s}x17 in screen px], style:'down'|'mate'|'foe', label, progress })` draws the coloured highlight on a person; `showTower(null | { corners (screen px), hp:0..1, team, charge:0..1|null, shake })` anchors the 3D tower on the marker and keeps it steady between detections; `towerAim()` -> bool, true when the crosshair is on the tower.

## Who builds what
- Back end: rules.js, net.js, voice.js, marker.js, vision.js, native microphone permissions, tests.
- Front end: screens, HUD, hints, sound cues, languages, wiring in main.js.
- Art: showBody, showTower, tower model, marker presentation art.
