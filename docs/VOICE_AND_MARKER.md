# Voice and marker: how they work and what they can do

## Messages and details the spec leaves open
- `{t:'ammo', f, mags}`: `f` is primary rounds left (magazine plus reserve) as a share of the starting three magazines, 0 to 1. `mags` is spare magazines and optional. The host clamps both.
- `confirm` also carries `of`, the id of the player that was hit. A tower hit confirms as `{r:'tower', dmg}`.
- Loot when already carrying four magazines answers `{t:'loot', mags:0}` and leaves the ammo for someone else.
- The Resupply tactical sends nothing back: the phone adds one magazine itself, the host counts along.
- `{t:'hold', on:true}` is sent once by the game; `net.js` repeats it. The host drops a hold that is not repeated for a second, so a frozen phone cannot plant a charge. A plant or defuse stops repeating after 15 s.
- Several people repairing do not repair faster. The round clock ends the round even while a fuse burns. Between rounds: phase `count` for 15 s, everyone gets `respawn` (fresh ammo), late arrivals join.
- `{t:'busy'}`: three people are already speaking in a large room.
- `size` in a marker result is a share of the shorter video side. Corners start at the marker's own top left and run clockwise.
- `vision.last.box`: keypoint k is at `x + k.x*w`, `y + k.y*h`, in 0..1 of the video. `side` equals `w`.

## Voice
Sound goes from phone to phone, encrypted by WebRTC, and never through our server (a TURN relay, if you run one, passes it on without being able to read it). It is off until the player turns it on. Push to talk is the default; while the button is up only silence is sent.

**Privacy.** Your microphone is attached only to connections with people who may hear you. On the team channel nobody on the other side has such a connection, so there is nothing to unmute or intercept in their app. Calls from outside the room, or from the other side, are not answered. Limit: the host's phone says who is in which team, so a modified host app could lie about teams.

**Size.** Up to 10 people who can hear each other are all connected (9 links per phone). In a larger group only speakers are connected: 3 at a time per group, each to at most 24 listeners, teammates first. The first word then needs up to about a second; the place is kept for 10 seconds after letting go. On the room channel with more than 25 people some players of the other team therefore hear nothing.

**iPhone and Android.** Android: `RECORD_AUDIO` and `MODIFY_AUDIO_SETTINGS`; Capacitor asks the player. iPhone: the usage text is in `Info.plist`, and `AppDelegate.swift` moves the sound from the earpiece to the loudspeaker. WebKit has a history of routing problems ([196539](https://bugs.webkit.org/show_bug.cgi?id=196539), [282939](https://bugs.webkit.org/show_bug.cgi?id=282939)), and the override follows Apple's advice in [this thread](https://developer.apple.com/forums/thread/821942). Neither has been tried on a real phone.

Players on different mobile networks may not reach each other without a TURN server. The same is true for the match itself, see README.

## Marker
Print `markerSvg()` on A4 at full width, matt paper, with the white rim. Trials: 25 views per cell over real photos, 480 x 270 frames, first the normal and then the fine pass; found and in the right place, in percent. "px" is the side of the black square.

| px | 12 | 16 | 20 | 25 | 32 | 40 | 60 | 100 | 220 |
|---|---|---|---|---|---|---|---|---|---|
| sharp | 100 | 100 | 100 | 100 | 100 | 100 | 100 | 100 | 100 |
| tilted 50 degrees | 28 | 88 | 100 | 100 | 100 | 100 | 100 | 100 | 92 |
| blur 1.5 px | 0 | 0 | 32 | 96 | 100 | 100 | 100 | 100 | 100 |
| strong noise | 80 | 92 | 100 | 100 | 100 | 100 | 100 | 100 | 100 |
| hard shade | 40 | 84 | 84 | 100 | 88 | 92 | 88 | 100 | 96 |

**Smallest reliable size: about 25 to 30 pixels.** In metres, calculated and not measured, for a 1920 x 1080 picture and a camera that sees 65 degrees along the long side:

| Marker | Black square | 25 px | 30 px | Close enough to plant (16 % of the picture) |
|---|---|---|---|---|
| A4 print, 200 mm wide | 165 mm | 10 m | 8 m | 1.4 m |
| Tablet, 150 mm wide | 124 mm | 7.5 m | 6 m | 1.1 m |
| Phone screen, 65 mm wide | 54 mm | 3.2 m | 2.7 m | 0.5 m |

A camera that delivers only 720p reaches two thirds of this. Far away the marker must be in the middle half of the picture's height. For a large field print it on A3 or bigger.

**False finds: 0** in 1,590 frames (795 frames of people walking, two sizes, both passes), and none for random patterns, a plain black square or the mirror image.
