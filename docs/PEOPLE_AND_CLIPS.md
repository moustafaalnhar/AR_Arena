# Seeing everyone, armbands and clips

## Everyone in view
`vision.everyone(video, zoom)` uses MoveNet MultiPose Lightning (Apache-2.0, `www/lib/multipose.js`, 13 MB, loaded only when asked for). Call `vision.loadCrowd()` in the lobby, because unpacking takes about a second, and `vision.unloadCrowd()` when leaving a room. `everyone()` can be called in every loop: it decides itself when to look again.

It takes at most a fifth of the time. Too slow: smaller picture, then fewer looks, then none (`vision.crowd` becomes `slow` or `off`). It takes turns with the crosshair detector.

`who.assign()` gives names only when they are clear. `who.sides(people, players, me)`, called right after it, answers for the others whether at least the **team** is clear, and whether everybody they could be is out: `Map(personId -> { team, out })`. Use it for the coloured outline without a name.

### Measured on `vtest.avi`
397 pictures, five a second, up to six people, mostly in dark clothes and only 10 to 20 % of the picture high. Compared with the same detector on a picture twice as large.

| Long side of the picture for the detector | 320 (usual) | 384 (strong phones) |
|---|---|---|
| People found | 79 % | 87 % |
| People taller than 12 % of the picture found | 88 % | 94 % |
| A person gets a new number, in 79 s and about 1,500 sightings | 62 times | 42 times |
| The same with a shaking phone | 74 times | 60 times |

Names, with 11 of these people as players whose clothes the lobby would accept as different: right 114, wrong 3, no name 317 at 320 (right 147, wrong 15, no name 326 at 384). Passers-by in similar clothes were given a player's name 98 and 195 times. With all 28 people as players, almost everybody stays without a name. **In plain words: clothes alone are not enough when people dress alike. Bright, different shirts or armbands make the difference.**

### Armbands
A band counts when a strongly coloured stretch of the upper arm differs from the rest of the arm, twice in a row. With bands painted onto 12 people about a third of the picture high, all six colours were read right on 7 or 8 of the 12, and never as another band colour, except for people in red jackets: those can look like a red band. Farther than that, bands become too small to read. Use bands at least 5 cm wide in strong colours, and no red or orange shirts. Real tape on real arms has not been tried.

## Clips
`clips.start()`, then `clips.save()` gives the last 8 to 16 seconds: two recorders run half a step apart, because a running film cannot lose its beginning. Picture 480 x 854 at 24 a second, about 1 MB. It switches itself off when drawing takes more than 9 ms per picture (`clips.reason === 'slow'`); `clips.weak` says when to leave it off by default.

Only the game's own mixer may be recorded. `audio.js` offers it as `tap()`, a stream behind the game's output. A source with a device id, which is what a microphone has, is refused. Voice chat plays through separate audio elements and never reaches the recorder.

`clips.share(clip)` opens the share sheet. In the app this goes through the Share and Filesystem plugins, because Android's web view has no sharing of its own.
