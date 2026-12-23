# Makes the music and the menu sounds from nothing but maths: original work, no samples. Run: python3 tools/make-audio.py (needs numpy, scipy, ffmpeg)
import numpy as np, subprocess, os, json, wave
from scipy.signal import butter, sosfilt, sosfiltfilt
R = 44100; rng = np.random.default_rng(7); OUT = os.path.join(os.path.dirname(__file__), '../www/audio/')
hz = lambda n: 440 * 2 ** ((n - 69) / 12)
def lp(x, f, o=2): return sosfilt(butter(o, min(f, R * .45), fs=R, output='sos'), x)
def hp(x, f, o=2): return sosfilt(butter(o, f, 'high', fs=R, output='sos'), x)
def bp(x, a, b): return sosfilt(butter(2, [a, b], 'band', fs=R, output='sos'), x)
T = lambda s: np.arange(int(s * R)) / R
def env(n, a, d, p=1): t = np.arange(n) / R; return np.minimum(1, t / max(a, 1e-4)) * np.exp(-np.maximum(0, t - a) / d) ** p
def saw(f, s, ph=0, vib=0):
    t = T(s); p = f * t + ph + (vib * f * np.sin(2 * np.pi * 5.2 * t) * np.minimum(1, t / .5) / (2 * np.pi * 5.2) if vib else 0); y = np.zeros(len(t)); k = 1
    while k * f < 9000 and k < 40: y += np.sin(2 * np.pi * k * p) / k; k += 1
    return y * .6
def fade(y, a=.004, b=.02):
    n, m = int(a * R), int(b * R); y = y.copy(); y[:n] *= np.linspace(0, 1, n); y[-m:] *= np.linspace(1, 0, m); return y

# ---- instruments: each returns mono
def horn(n, s, v=1):                                   # brass-like: brightness follows loudness
    y = sum(saw(hz(n) * d, s, rng.random(), .006) for d in (.997, 1.0, 1.004)); t = T(s); e = np.minimum(1, t / .07) * np.minimum(1, (s - t) / .16)
    return (lp(y, 520) * (1 - .6 * e) + lp(y, 2600) * e * .6) * e * v * .3
def pad(ns, s):
    t = T(s); y = sum(saw(hz(n) * d, s, rng.random()) for n in ns for d in (.994, 1.0, 1.007)); return lp(y, 850) * np.minimum(1, t / .5) * np.minimum(1, (s - t) / .6) * .09
def bass(n, s, v=1): y = saw(hz(n), s) + .7 * np.sin(2 * np.pi * hz(n) * T(s)); return lp(y, 420 + 500 * v) * env(len(y), .004, .11) * v * .5
def pluck(n, v=1):
    t = T(.5); f = hz(n); return np.sin(2 * np.pi * f * t + 2.2 * np.exp(-t / .05) * np.sin(2 * np.pi * f * 2.01 * t)) * np.exp(-t / .13) * v * .22
def taiko(v=1, f=62): t = T(.9); return (np.sin(2 * np.pi * (f * t + 34 * .05 * (1 - np.exp(-t / .05)))) * np.exp(-t / .24) + lp(rng.standard_normal(len(t)), 900) * np.exp(-t / .03) * .9) * v * .8
def rim(v=1): t = T(.12); return (np.sin(2 * np.pi * 1750 * t) * np.exp(-t / .008) + bp(rng.standard_normal(len(t)), 1800, 6000) * np.exp(-t / .025)) * v * .25
def hat(v=1): t = T(.07); return hp(rng.standard_normal(len(t)), 7500) * np.exp(-t / .014) * v * .12
def snare(v=1): t = T(.28); return (bp(rng.standard_normal(len(t)), 900, 7000) * np.exp(-t / .07) + np.sin(2 * np.pi * 190 * t) * np.exp(-t / .05)) * v * .34
def boom(v=1): t = T(3); return (np.sin(2 * np.pi * (36 * t + 60 * .09 * (1 - np.exp(-t / .09)))) * np.exp(-t / .8) + lp(rng.standard_normal(len(t)), 1600) * np.exp(-t / .22) * .7 + bp(rng.standard_normal(len(t)), 300, 1200) * np.exp(-t / .7) * .16) * v
def riser(s): t = T(s); n = rng.standard_normal(len(t)); k = t / s; return (lp(n, 700) * (1 - k) + hp(lp(n, 6000), 900) * k) * k ** 2.2 * .5 + np.sin(2 * np.pi * (55 * t + 60 * t * t / s)) * k ** 2 * .25

def room(x, s=2.4, wet=.25, ring=False):               # stereo reverb. ring: the tail of the end runs into the start, so the loop has no seam
    n = int(s * R); t = np.arange(n) / R; out = []
    for _ in range(2):
        ir = lp(rng.standard_normal(n), 5200) * np.exp(-t / (s / 5)); ir /= np.sqrt((ir ** 2).sum()); L = len(x) if ring else len(x) + n; out.append(np.fft.irfft(np.fft.rfft(x, L) * np.fft.rfft(ir, L), L))
    return np.array(out) * wet

# ---- menu theme: 24 bars at 96 beats a minute in D minor, 60 seconds, then round again
BPM = 96; B = 60 / BPM; BAR = 4 * B; N = int(24 * BAR * R); dry = np.zeros((2, N)); send = np.zeros(N); duck = np.ones(N)
def put(y, at, pan=0, wet=.3):
    i = (int(at * R) + np.arange(len(y))) % N; np.add.at(dry[0], i, y * min(1, 1 - pan)); np.add.at(dry[1], i, y * min(1, 1 + pan)); np.add.at(send, i, y * wet)
CH = [(38, (50, 57, 62, 65)), (38, (50, 57, 62, 65)), (34, (50, 58, 62, 65)), (36, (48, 55, 60, 64)), (38, (50, 57, 62, 65)), (41, (53, 57, 60, 65)), (31, (50, 55, 58, 62)), (33, (49, 57, 61, 64))]
MOT = [[(0, 62, 1.5), (1.5, 65, .5), (2, 69, 2)], [(0, 67, 1), (1, 65, 1), (2, 64, 2)], [(0, 65, 1.5), (1.5, 62, .5), (2, 58, 2)], [(0, 60, 1.5), (1.5, 64, .5), (2, 67, 2)], [(0, 62, 1.5), (1.5, 65, .5), (2, 74, 2)], [(0, 72, 1), (1, 69, 1), (2, 65, 2)], [(0, 67, 1.5), (1.5, 70, .5), (2, 74, 1), (3, 70, 1)], [(0, 69, 3), (3, 73, 1)]]
for b in range(24):
    at = b * BAR; root, ch = CH[b % 8]; part = b // 8; put(pad(ch, BAR + .5), at, -.15, .5); put(pad([c + 12 for c in ch[1:3]], BAR + .5) * .5, at, .3, .6)
    if part != 0 or b >= 4:                            # pulse
        for k in range(16): put(bass(root + (12 if k % 8 == 6 else 0), B / 4 * .95, (1 if k % 4 == 0 else .62) * (.6 if part == 2 and b < 20 else 1)), at + k * B / 4, 0, .04)
    if part != 1 or b % 2: [put(pluck(ch[(k * 3) % 4] + 12 + (12 if k % 5 == 4 else 0), .8 - .3 * (k % 2)), at + k * B / 2, .5 * (-1) ** k, .5) for k in range(8)]
    if part == 1:
        for (o, n, l) in MOT[b % 8]: put(horn(n - 12, l * B * .97), at + o * B, -.12, .55); put(horn(n - 24, l * B * .97, .6), at + o * B, .15, .4)
    if part == 2 and b >= 20:
        for (o, n, l) in MOT[b % 8]: put(horn(n - 12, l * B * .97, .7), at + o * B, .1, .7)
    hard = part == 1 or b in (6, 7) or b >= 20
    for o, v in ((0, 1), (1.5, .55), (2.5, .8)) if hard else ((0, .8), (2.5, .35)):
        put(taiko(v), at + o * B, 0, .3); i0 = int((at + o * B) * R); i = (i0 + np.arange(int(.28 * R))) % N; duck[i] = np.minimum(duck[i], 1 - .5 * v * np.exp(-np.arange(len(i)) / R / .09))
    if hard: [put(snare(.9), at + o * B, .05, .3) for o in (1, 3)]; [put(hat(.9 if k % 2 == 0 else .5), at + k * B / 2 + B / 4, .35, .05) for k in range(8)]
    for k in (3, 6, 11, 14): put(rim(.7 if part else .45), at + k * B / 4, -.4 + .1 * (k % 3), .35)
    if b % 8 == 7: [put(snare(.25 + .08 * k), at + (2 + k * .25) * B, 0, .3) for k in range(8)]; put(riser(BAR), at, 0, .3)
    if b % 8 == 0: put(boom(.55), at, 0, .4)
mix = dry * (.35 + .65 * duck) + room(send, 2.8, .9, True); mix = np.array([hp(np.tile(c, 2), 28)[N:] for c in mix])
def master(x, peak=.86, drive=1.5): x = np.array([c + 1.1 * hp(c, 1100) - .35 * lp(c, 90) for c in x]); x = np.tanh(x / np.percentile(np.abs(x), 99.7) * drive * .7); return x / np.abs(x).max() * peak
mix = master(mix); PRE = int(.5 * R); loop = np.concatenate([mix[:, -PRE:], mix, mix[:, :PRE]], 1)       # half a second of the neighbours on each side hides the padding that mp3 adds

# ---- start-up: rise, hit, four notes, tail
S = np.zeros(int(6.5 * R)); W = np.zeros_like(S)
def ps(y, at, wet=.4): i = int(at * R); y = y[:len(S) - i]; S[i:i + len(y)] += y; W[i:i + len(y)] += y * wet
ps(riser(1.1), 0); H = 1.1; ps(boom(1.1), H, .5); ps(taiko(1), H); ps(pad((38, 50, 57, 62, 65), 3.6) * 2, H - .2, .7)
for o, n, l in ((0, 62, .42), (.42, 65, .2), (.62, 69, .42), (1.04, 74, 1.7)): ps(horn(n - 12, l, 1.25), H + .05 + o, .7); ps(horn(n - 24, l, .8), H + .05 + o, .5); ps(pluck(n + 12, .7), H + .05 + o, .8)
for o, v in ((.42, .5), (.62, .7), (1.04, 1)): ps(taiko(v), H + .05 + o)
start = np.array([S, S]) + room(W, 3, .9)[:, :len(S)]; start = master(start, .9, 1.35); start = start * np.minimum(1, (6.5 - T(6.5)) / 1.6)

# ---- interface sounds, all tuned to D minor so they sit on the music
def bell(f, d=.12, v=1): t = T(d * 6); return sum(np.sin(2 * np.pi * f * r * t) * np.exp(-t / (d / q)) * a for r, a, q in ((1, 1, 1), (2.76, .35, 2.2), (5.4, .15, 4))) * v
def tick(v=1, lo=1600, hi=7000, d=.006): t = T(.06); return bp(rng.standard_normal(len(t)), lo, hi) * np.exp(-t / d) * v
def clack(f, v=1): t = T(.16); return (sum(np.sin(2 * np.pi * f * r * t + r) * np.exp(-t / (.03 / r ** .5)) * a for r, a in ((1, .9), (1.52, .6), (2.41, .5), (3.9, .3))) + bp(rng.standard_normal(len(t)), 700, 8000) * np.exp(-t / .009) * 1.6) * v
def sweep(f0, f1, s, v=1): t = T(s); f = f0 * (f1 / f0) ** (t / s); return np.sin(2 * np.pi * np.cumsum(f) / R) * np.sin(np.pi * t / s) ** .7 * v
def air(s, a, b, v=1): t = T(s); return bp(rng.standard_normal(len(t)), a, b) * np.sin(np.pi * t / s) ** 2 * v
def stack(*L): n = max(int(a * R) + len(y) for a, y in L); o = np.zeros(n); [o.__setitem__(slice(int(a * R), int(a * R) + len(y)), o[int(a * R):int(a * R) + len(y)] + y) for a, y in L]; return o
D = {
 'tap': stack((0, tick(1)), (0, bell(hz(81), .022, .55)), (0, sweep(300, 180, .04, .4))),
 'back': stack((0, tick(.8, 900, 4000)), (0, bell(hz(77), .02, .45)), (.045, bell(hz(69), .035, .5))),
 'tab': stack((0, tick(.7, 2500, 9000, .004)), (0, bell(hz(86), .016, .35))),
 'open': stack((0, air(.16, 700, 4500, .6)), (.02, bell(hz(69), .04, .35)), (.075, bell(hz(76), .05, .4))),
 'on': stack((0, tick(.8)), (0, bell(hz(74), .025, .5)), (.06, bell(hz(81), .05, .6))),
 'off': stack((0, tick(.8)), (0, bell(hz(81), .025, .45)), (.06, bell(hz(74), .04, .5))),
 'equip': stack((0, clack(620, .7)), (.075, clack(410, 1)), (.09, sweep(120, 70, .09, .8)), (.12, bell(1900, .05, .1))),
 'pickup': stack((0, air(.09, 500, 3000, .5)), (.04, clack(540, .9)), (.12, clack(760, .8)), (.16, bell(hz(74), .05, .5)), (.225, bell(hz(81), .09, .6))),
 'robbed': stack((0, clack(480, .8)), (.07, clack(330, .7)), (.1, bell(hz(69), .05, .4)), (.18, bell(hz(62), .1, .5))),
 'buy': stack((0, clack(700, .6)), (.06, bell(hz(74), .06, .5)), (.13, bell(hz(77), .06, .5)), (.2, bell(hz(81), .07, .55)), (.27, bell(hz(86), .16, .65))),
 'upgrade': stack((0, clack(500, .8)), (.05, clack(640, .6)), (.05, sweep(180, 900, .3, .35)), (.3, clack(860, .7)), (.31, bell(hz(81), .14, .6))),
 'reward': stack((0, air(.2, 2000, 9000, .35)), (.03, bell(hz(81), .08, .5)), (.1, bell(hz(88), .16, .55))),
 'join': stack((0, bell(hz(69), .05, .5)), (.08, bell(hz(74), .1, .6))),
 'leave': stack((0, bell(hz(74), .05, .45)), (.08, bell(hz(67), .1, .5))),
 'go': stack((0, taiko(1.1, 58)), (0, clack(300, .6)), (.02, air(.5, 300, 3000, .4)), (.05, horn(50, .7, 1.4)), (.05, horn(57, .7, 1.1))),
 'deny': stack((0, sum(saw(f, .09) for f in (138, 146)) * .5 * env(int(.09 * R), .002, .05)), (.11, sum(saw(f, .14) for f in (123, 131)) * .5 * env(int(.14 * R), .002, .07))),
}
QR = 32000; LEVEL = {'tab': .4, 'tap': .55, 'back': .55, 'open': .5, 'on': .55, 'off': .5, 'go': .95, 'deny': .55}; sheet = []; at = 0; MAP = {}
for k, y in D.items():
    y = fade(y + room(y, .5, .12)[0][:len(y)], .001, .03); y = y / np.abs(y).max() * LEVEL.get(k, .75); y = np.interp(np.arange(int(len(y) * QR / R)) * R / QR, np.arange(len(y)), lp(y, 14500, 4))
    big = np.nonzero(np.abs(y) > .002)[0][-1] + 1; y = y[:big + 200]; MAP[k] = [round(at / QR, 4), round(len(y) / QR, 4)]; y = np.concatenate([y, np.zeros(1600)]); sheet.append(y); at += len(y)
def wav(p, x, r): x = np.atleast_2d(x); w = wave.open(p, 'wb'); w.setnchannels(len(x)); w.setsampwidth(2); w.setframerate(r); w.writeframes((np.clip(x.T, -1, 1) * 32767).astype('<i2').tobytes()); w.close()
os.makedirs(OUT, exist_ok=True); wav(OUT + 'ui.wav', np.concatenate(sheet), QR)
for n, x, q in (('theme', loop, '96k'), ('start', start, '112k')): wav(f'/tmp/{n}.wav', x, R); subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', f'/tmp/{n}.wav', '-c:a', 'libmp3lame', '-b:a', q, OUT + n + '.mp3'], check=True)
open(os.path.join(os.path.dirname(__file__), '../www/js/audio-map.js'), 'w').write(f'// Made by tools/make-audio.py. Where each sound sits in audio/ui.wav: [start, length] in seconds.\nexport const UI = {json.dumps(MAP)}, LOOP = [{PRE / R - .25}, {PRE / R - .25 + N / R}], HIT = {H};\n')
print(N / R, {k: v[1] for k, v in MAP.items()})
