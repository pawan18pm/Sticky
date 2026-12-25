#!/usr/bin/env python3
"""Original soundtrack for "Ghat at dusk", synthesised from scratch (no samples, no loops).

    pip install numpy scipy
    python3 soundtrack.py soundtrack.wav [stems_folder]

Music: tanpura drone, santoor, bansuri, strings and tabla in raga Bhoopali (Sa = D), an evening raga.
Effects: every wipe, crowd pop, wave, lamp, spark and bell is placed on the stage times in scene.js.
"""
import sys, os
import numpy as np
from scipy.signal import butter, sosfilt, fftconvolve
from scipy.io import wavfile

SR, DUR = 48000, 42.0
N = int(SR * DUR)
rng = np.random.default_rng(11)
T = [0, 3.6, 7.8, 11.8, 16.0, 20.0, 24.0, 29.4, 33.4, 37.4]   # stage starts, then the hero shot
SA = 146.83
SCALE = [0, 2, 4, 7, 9]                                       # Sa Re Ga Pa Dha
def note(d): return SA * 2 ** ((12 * (d // 5) + SCALE[d % 5]) / 12)

# ------------------------------------------------------------------ helpers
def tt(d): return np.arange(int(SR * d)) / SR
def filt(x, kind, f, order=2): return sosfilt(butter(order, np.array(f) / (SR / 2), kind, output='sos'), x)
def noise(d): return rng.standard_normal(int(SR * d))
def smooth(a, b, x): u = np.clip((x - a) / (b - a), 0, 1); return u * u * (3 - 2 * u)
def fade(x, a=.005, b=.02):
    n, m = min(int(SR * a), len(x)), min(int(SR * b), len(x)); x = x.copy()
    if n: x[:n] *= np.linspace(0, 1, n)
    if m: x[-m:] *= np.linspace(1, 0, m)
    return x
class Bus:
    def __init__(s): s.b = np.zeros((N, 2))
    def add(s, x, t, g=1.0, pan=0.0):
        """pan: -1 left .. 1 right (number, or an array as long as x)"""
        i = int(round(t * SR)); j0 = max(0, -i); x = x[j0:]; i = max(0, i); n = min(len(x), N - i)
        if n <= 0: return
        p = (np.asarray(pan) + 1) * np.pi / 4; p = p[j0:][:n] if p.ndim else p
        s.b[i:i + n, 0] += x[:n] * g * np.cos(p) * 1.414; s.b[i:i + n, 1] += x[:n] * g * np.sin(p) * 1.414
def env(points):
    """automation curve over the whole piece"""
    x, y = zip(*points); return np.interp(np.arange(N) / SR, x, y)[:, None]
def reverb(x, sec, lo=200, hi=6000, pre=.02):
    n = int(SR * sec); t = np.arange(n) / SR; out = np.zeros_like(x)
    for c in (0, 1):
        ir = filt(rng.standard_normal(n), 'band', [lo, hi]) * np.exp(-6.2 * t / sec); ir *= np.minimum(1, t / .012); ir /= np.sqrt((ir ** 2).sum())
        w = fftconvolve(x[:, c], ir)[:N]; k = int(SR * pre); out[k:, c] = w[:N - k]
    return out

# ------------------------------------------------------------------ instruments
def tanpura(f, d=5.0):
    t = tt(d); x = np.zeros_like(t)
    for k in range(1, 34):
        if f * k > 9000: break
        jaw = np.exp(-((k - (4 + 15 * np.exp(-t * .9))) / 5.5) ** 2)          # the slow "buzz" sweep of the jawari
        x += np.sin(2 * np.pi * f * k * (1 + .00004 * k * k) * t + rng.uniform(0, 6.28)) * (np.exp(-t * (.55 + .05 * k)) / k ** .9 + .16 * jaw * np.exp(-t * .75))
    return fade(x * .22, .012, .5)
def santoor(f, d=1.7, bright=1.0):
    t = tt(d); x = np.zeros_like(t)
    for det in (-.0011, .0009, .0002):
        for k, a in ((1, 1), (2, .55), (3, .34), (4, .2), (5, .13), (6.02, .09), (8.05, .05)):
            if f * k < 14000: x += a * bright ** (k - 1) * np.sin(2 * np.pi * f * k * (1 + det) * t + rng.uniform(0, 6.28)) * np.exp(-t * (2.3 + 1.5 * k))
    n = int(.012 * SR); x[:n] += filt(noise(.012), 'band', [1800, 7000]) * np.linspace(1, 0, n) * .55
    return fade(x * .3, .001, .15)
def bansuri(notes):
    """one breath: [(scale degree, seconds), ...] with glides between the notes"""
    d = sum(n[1] for n in notes); t = tt(d); lf = np.zeros_like(t); i = 0
    for deg, s in notes: j = min(len(t), i + int(s * SR)); lf[i:j] = np.log2(note(deg)); i = j
    lf[i:] = np.log2(note(notes[-1][0])); k = np.hanning(int(.085 * SR)); k /= k.sum()
    lf = np.convolve(np.pad(lf, len(k), 'edge'), k, 'same')[len(k):-len(k)]
    vib = .0055 * np.sin(2 * np.pi * 5.1 * t + .4 * np.sin(t)) * smooth(.25, .9, t); ph = 2 * np.pi * np.cumsum(2 ** (lf + vib)) / SR
    a = smooth(0, .12, t) * (1 - smooth(d - .3, d, t)) * (.86 + .1 * np.sin(2 * np.pi * 5.1 * t + 1))
    tone = np.sin(ph) + .26 * np.sin(2 * ph + .4) + .11 * np.sin(3 * ph) + .035 * np.sin(4 * ph)
    return (tone + filt(noise(d)[:len(t)], 'band', [900, 5200]) * .085) * a * .42
def strings(degs, d, a=1.2, r=1.4, top=2400):
    t = tt(d); L = np.zeros_like(t); Rr = np.zeros_like(t)
    for dg in degs:
        f = note(dg)
        for v in range(6):
            p = (f * (1 + rng.uniform(-.0035, .0035)) * t + .0009 * f * .02 * np.sin(2 * np.pi * rng.uniform(4, 6) * t + v) + rng.random()) % 1; s = 2 * p - 1
            if v % 2: L += s
            else: Rr += s
    e = smooth(0, a, t) * (1 - smooth(d - r, d, t))
    return filt(L, 'low', top, 3) * e * .06, filt(Rr, 'low', top, 3) * e * .06
def tabla(k):
    if k == 'na': t = tt(.38); f = SA * 2; x = sum(a * np.sin(2 * np.pi * f * m * t) * np.exp(-t * q) for m, a, q in ((1, .35, 16), (2, .8, 13), (3, 1, 15), (4, .45, 24), (5, .2, 34))) * .4; c = .5
    elif k == 'tin': t = tt(.6); f = SA * 2; x = sum(a * np.sin(2 * np.pi * f * m * t) * np.exp(-t * q) for m, a, q in ((1, 1, 7), (2, .5, 10), (3, .2, 18))) * .42; c = .2
    elif k == 'ge': t = tt(.55); f = 62 + 46 * np.exp(-t * 13) + 14 * smooth(.04, .22, t); x = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 7) * 1.05; x = np.tanh(x * 1.5) * .8; c = .22
    else: t = tt(.09); x = filt(noise(.09), 'band', [500, 2600]) * np.exp(-t * 62) * .5; c = 0
    n = int(.006 * SR); x = x.copy(); x[:n] += filt(noise(.006), 'high', 1500) * np.linspace(1, 0, n) * c
    return fade(x, .0008, .03)
def metal(f, d, parts, atk=.002):
    t = tt(d); x = np.zeros_like(t)
    for r, a, q in parts:
        for det in (0, .0016): x += a * .5 * np.sin(2 * np.pi * f * r * (1 + det) * t + rng.uniform(0, 6.28)) * np.exp(-t * q)
    return fade(x, atk, .3)
def bell(f=440, d=6.5): return metal(f, d, ((.5, .4, .55), (1, 1, .7), (1.19, .55, .95), (1.5, .35, 1.2), (2, .6, 1.3), (2.51, .35, 2), (3.01, .28, 2.6), (4.2, .18, 4), (5.4, .1, 6)))
def manjira(d=.9): return metal(2350, d, ((1, 1, 5), (1.483, .7, 6), (2.07, .5, 8), (2.71, .3, 11)), .001) * .25
def chime(f): return metal(f, 1.6, ((1, 1, 3), (2.76, .4, 6), (5.4, .15, 10)), .001) * .3
def conch(d=3.2):
    t = tt(d); f = 293.66 * (1 - .13 * np.exp(-t * 5.5)) * (1 + .0045 * np.sin(2 * np.pi * 4.6 * t) * smooth(.6, 1.4, t)) * (1 - .05 * smooth(d - .35, d, t)); ph = 2 * np.pi * np.cumsum(f) / SR
    e = smooth(0, .4, t) * (1 - smooth(d - .55, d, t)); b = .35 + .65 * smooth(.1, .9, t)
    x = sum(np.sin(k * ph + k) * a * b ** (k - 1) for k, a in ((1, 1), (2, .72), (3, .5), (4, .3), (5, .18), (6, .1), (7, .06))); return (x + filt(noise(d), 'band', [400, 2200])[:len(t)] * .12) * e * .3
def swept(d, f0, f1, q=.45, peak=.7):
    """whoosh: noise through a moving band, in overlapping blocks"""
    n = int(SR * d); x = rng.standard_normal(n); out = np.zeros(n); B = 2048; w = np.hanning(B)
    for i in range(0, n - B, B // 4):
        u = (i + B / 2) / n; fc = f0 * (f1 / f0) ** u; S = np.fft.rfft(x[i:i + B] * w); fr = np.fft.rfftfreq(B, 1 / SR); S *= np.exp(-(np.log2(np.maximum(fr, 1) / fc) / q) ** 2); out[i:i + B] += np.fft.irfft(S, B) * w / np.sqrt(fc / 800)
    t = np.linspace(0, 1, n); return out * np.where(t < peak, (t / peak) ** 1.8, ((1 - t) / (1 - peak)) ** 1.3) * 3

drone, lead, pads, drums, fx, amb = (Bus() for _ in range(6))

# ------------------------------------------------------------------ music
t0, i = 0.0, 0
while t0 < 40: drone.add(tanpura([SA * .75, SA, SA, SA / 2][i % 4]), t0, .5, [-.35, .1, .3, -.05][i % 4]); t0 += .92; i += 1

def run(t, degs, step, g=.5, bright=1.0):
    for k, d in enumerate(degs):
        if d is not None: lead.add(santoor(note(d), bright=bright), t + k * step + rng.uniform(-.004, .004), g * (1 if k % 4 == 0 else .74), .35 * np.sin(k * 1.3))
run(.15, [5, None, None, None, 7, None], .5, .38, .7)                                    # plain boxes: almost nothing
run(T[1], [0, 1, 2, 3, 4, 5, 6, 7, 8, 7, 5, 4, 5, None, 7, None], .25, .5)              # modelling: climbs with the wipe
run(T[2], [8, 7, 5, 7, 8, 10, 8, 7, 5, 4, 5, 7, 5, None, 4, None], .25, .5)
run(T[3], [5, 7, 8, 10, 7, 8, 10, 12, 8, 10, 12, 13, 10, 8, 7, 8], .25, .52)             # crowd: busier and higher
for t, ph in ((16.0, [10, 8, 7, 5, 7, 8, 7, 5, 4, 5, 7, 8, 7, 5, 4, 3]), (20.0, [5, 7, 8, 7, 10, 8, 7, 8, 12, 10, 8, 7, 8, 7, 5, None])): run(t, ph, .25, .34)
lead.add(bansuri([(8, .75), (7, .25), (5, .5), (7, 1.0), (5, .25), (4, .25), (5, .85)]), 16.0, .62, -.15)
lead.add(bansuri([(5, .5), (7, .5), (8, 1.0), (10, .5), (8, .25), (7, .25), (8, .85)]), 20.0, .64, -.15)
lead.add(bansuri([(10, .9), (8, .4), (7, .5), (5, 1.3)]), 24.25, .5, -.15)                 # night falls
run(26.0, [0, 2, 3, 5, 7, 8, 10, 12, 13, 15], .15, .4)                                   # lamps climb the temple
run(27.75, [15, 13, 12, 10, 12, 13], .25, .32)
for t, ph in ((29.4, [10, 12, 13, 12, 10, 8, 10, 12, 10, 8, 7, 8, 10, 8, 7, 5]), (33.4, [15, 13, 12, 13, 15, 13, 12, 10, 12, 13, 12, 10, 8, 10, 12, 13])): run(t, ph, .25, .4)
lead.add(bansuri([(10, 1.0), (12, .5), (13, 1.0), (12, .25), (10, .25), (8, .9)]), 29.4, .68, -.12)
lead.add(bansuri([(13, .75), (12, .25), (10, .5), (12, .5), (13, .5), (15, 1.4)]), 33.4, .74, -.12)
lead.add(bansuri([(13, .5), (12, .5), (10, 1.0), (8, .5), (7, .5), (5, 1.5)]), 37.4, .62, -.12)
for t, d, dg, g, top in ((7.6, 4.8, [0, 3], .35, 1400), (11.6, 4.8, [0, 2, 3], .45, 1700), (15.8, 4.6, [-1, 2, 4], .6, 2000), (19.8, 4.8, [0, 3, 5, 7], .65, 2200), (24.0, 5.6, [-5, 0, 3], .7, 1500), (29.2, 4.6, [-5, 0, 3, 5, 7], .95, 2800), (33.2, 4.6, [-6, -1, 2, 4, 7], 1.05, 3200), (37.2, 4.8, [-5, 0, 3, 5, 7, 10], 1.05, 3200)):
    a, b = strings(dg, d, top=top); pads.add(a, t, g, -.7); pads.add(b, t, g, .7)

# tabla, keherwa (8 beats of 0.25 s). Drops out as night falls, returns with the fire and smoke
DHA, DHIN = ('ge', 'na'), ('ge', 'tin'); BAR = [DHA, ('ge',), ('na',), ('tin',), ('na',), ('ke',), DHIN, ('na',)]
def groove(t, bars, g, fill=True):
    for b in range(bars):
        for k, hit in enumerate(BAR):
            tm = t + b * 2 + k * .25 + rng.uniform(-.004, .004); v = g * (1 if k in (0, 4) else .72) * rng.uniform(.9, 1.05)
            for h in hit: drums.add(tabla(h), tm, v * (.95 if h == 'ge' else .5), -.12 if h == 'ge' else .18)
            if k in (3, 5) and b % 2: drums.add(tabla('ke'), tm + .125, v * .3, .1)
        if fill and b == bars - 1:
            for k in range(6): drums.add(tabla('na' if k % 2 else 'tin'), t + b * 2 + 1.25 + k * .125, g * (.28 + .06 * k), .15)
for k in range(8): drums.add(tabla('ge' if k % 4 == 0 else 'ke'), 12.0 + k * .5, .45 + .03 * k)
groove(16.0, 4, .72); groove(29.4, 4, 1.0); groove(37.4, 1, .9, False)
for k in range(17): drums.add(manjira(), 29.4 + k * .5, .3 if k % 2 == 0 else .18, .45)
for t, g in ((29.4, .9), (33.4, 1.15), (37.4, 1.0)): d = tt(1.6); drums.add(np.sin(2 * np.pi * np.cumsum(38 + 45 * np.exp(-d * 16)) / SR) * np.exp(-d * 3.2), t, .8 * g)

# ------------------------------------------------------------------ effects
def pan_sweep(d, a, b): return np.linspace(a, b, int(SR * d))
fx.add(swept(1.4, 260, 3200), T[1], .55)                                                 # wipe, bottom to top
fx.add(swept(1.4, 500, 1700), T[2], .55, pan_sweep(1.4, -.9, .9))                        # wipe, left to right
fx.add(swept(1.5, 420, 2300), T[4], .55, pan_sweep(1.5, -.9, .9))
fx.add(swept(1.5, 2400, 240), T[5], .55)                                                 # wipe, top to bottom
for k in range(26):                                                                      # chisels carving the stone
    t = T[1] + .15 + 1.9 * (k / 26) ** .9 + rng.uniform(0, .04); f = rng.uniform(1700, 3300); d = tt(.12)
    fx.add(np.sin(2 * np.pi * f * d) * np.exp(-d * 55) + filt(noise(.12), 'band', [1500, 6000]) * np.exp(-d * 90) * .6, t, .13 * rng.uniform(.5, 1), rng.uniform(-.7, .7))
for k in range(5): d = tt(.35); fx.add(np.sin(2 * np.pi * np.cumsum(55 + 70 * np.exp(-d * 30)) / SR) * np.exp(-d * 13) + filt(noise(.35), 'low', 420) * np.exp(-d * 22) * .7, T[1] + .12 + k * .26, .42, rng.uniform(-.4, .4))
for k in range(240): d = tt(.03); fx.add(filt(noise(.03), 'band', [900, 5200]) * np.exp(-d * 190), T[2] + 1.35 * rng.random(), .13 * rng.random(), rng.uniform(-.8, .8))   # stone grit
fx.add(metal(1760, 1.6, ((1, 1, 3), (1.5, .5, 4), (2.9, .3, 6))), T[2] + .75, .1, .2)    # brass glint
for k in range(64):                                                                      # people pop in
    u = rng.random() ** .8; d = tt(.09); f = 260 + 620 * u + rng.uniform(-60, 60); fx.add(np.sin(2 * np.pi * np.cumsum(f * (1 + .7 * np.exp(-d * 60))) / SR) * np.exp(-d * 48), T[3] + .1 + 1.75 * u, .15 * rng.uniform(.6, 1), rng.uniform(-.85, .85))
fx.add(conch(), 24.55, .62, .05)                                                         # shankh as night falls
for k in range(46):                                                                      # lamps catch, from the river upwards
    u = k / 46; t = 25.15 + 2.1 * u + rng.uniform(-.03, .03); d = tt(.3); fx.add(filt(noise(.3), 'band', [250, 1500]) * smooth(0, .03, d) * np.exp(-d * 15), t, .2, rng.uniform(-.8, .8))
    if k % 3 == 0: fx.add(chime(note(10 + k // 6)), t, .15, rng.uniform(-.7, .7))
for k in range(9): fx.add(chime(note(15 + int(rng.integers(0, 6)))), 29.7 + k * .42 + rng.uniform(0, .2), .1, rng.uniform(-.8, .8))   # petals
rise = swept(2.4, 300, 5200, .6, .94); fx.add(rise, 31.05, .5); fx.add(bell(220, 6)[:int(1.6 * SR)][::-1] * .9, 31.8, .24)         # swell into the glow
for t, f, g, p in ((0.05, 440, .2, .2), (29.4, 440, .34, -.2), (33.4, 293.66, .52, 0), (35.4, 440, .24, .25), (37.4, 293.66, .5, 0), (38.9, 440, .3, .25), (40.0, 293.66, .34, -.1)): fx.add(bell(f), t, g, p)

# ambience: birds, river, crowd, crickets, fire
for k in range(17):
    t = rng.uniform(.3, 21); d = tt(rng.uniform(.07, .16)); f = rng.uniform(2600, 4300)
    for r in range(int(rng.integers(2, 5))): amb.add(fade(np.sin(2 * np.pi * np.cumsum(f * (1 + rng.uniform(.05, .25) * np.sin(np.pi * d / d[-1]))) / SR) * np.sin(np.pi * d / d[-1]) ** 2), t + r * .17, .09 * rng.uniform(.4, 1), rng.uniform(-.9, .9))
tm = np.arange(N) / SR
for c, sgn in ((0, -1), (1, 1)):
    w = filt(rng.standard_normal(N), 'band', [180, 1100]); lap = .45 + .55 * np.maximum(0, np.sin(2 * np.pi * .37 * tm + sgn * .7) * .6 + np.sin(2 * np.pi * .61 * tm + sgn) * .4)
    amb.b[:, c] += w * lap * np.interp(tm, [0, 19.9, 21.2, 24, 29, 42], [.03, .03, .42, .32, .15, .13])
for k in range(70):                                                                      # drips and small waves
    t = 20.3 + 21 * rng.random() ** 1.7; d = tt(.13); f = rng.uniform(420, 1150); amb.add(np.sin(2 * np.pi * np.cumsum(f * (1 + 1.2 * d / .13)) / SR) * np.exp(-d * 34), t, .15 * rng.uniform(.3, 1), rng.uniform(-.9, .9))
crowd = np.zeros((N, 2)); cenv = np.interp(tm, [0, 11.8, 13.8, 24, 26, 29.4, 40, 42], [0, 0, 1, .9, .7, 1, .9, .3])
for v in range(34):                                                                      # a murmur: many blurred voices, no words
    f0 = rng.choice([rng.uniform(95, 150), rng.uniform(170, 250)]); nn = int(DUR * 4.5) + 2; pitch = np.interp(tm, np.arange(nn) / 4.5, f0 * (1 + rng.normal(0, .1, nn))); syl = np.interp(tm, np.arange(nn) / 4.5, rng.random(nn) ** 1.6 * (rng.random(nn) > .28))
    s = 2 * ((np.cumsum(pitch) / SR + rng.random()) % 1) - 1; F = rng.uniform(420, 750); s = (filt(s, 'band', [F * .8, F * 1.25]) + .5 * filt(s, 'band', [F * 2.1, F * 2.7])) * syl; p = (rng.uniform(-.9, .9) + 1) * np.pi / 4; crowd[:, 0] += s * np.cos(p); crowd[:, 1] += s * np.sin(p)
crowd *= cenv[:, None] * .17
cr = np.sin(2 * np.pi * 4350 * tm) * (np.sin(2 * np.pi * 31 * tm) > 0) * (np.sin(2 * np.pi * 1.7 * tm) > .25); cr2 = np.sin(2 * np.pi * 3920 * tm) * (np.sin(2 * np.pi * 27 * tm) > .1) * (np.sin(2 * np.pi * 1.3 * tm + 1) > .3); ce = np.interp(tm, [24.6, 26, 29.4, 31, 42], [0, .03, .024, .01, .01]); ce[tm < 24.6] = 0
amb.b[:, 0] += filt(cr, 'low', 6000) * ce; amb.b[:, 1] += filt(cr2, 'low', 6000) * ce
fe = np.interp(tm, [25.0, 26, 29.4, 30.4, 42], [0, .4, .5, 1, .9]); fe[tm < 25] = 0
for c in (0, 1): amb.b[:, c] += filt(rng.standard_normal(N), 'band', [90, 520]) * fe * .1 * (.8 + .2 * np.sin(2 * np.pi * (3.1 + c) * tm))
for k in range(330):
    t = 25.2 + 16.6 * rng.random(); d = tt(.02); amb.add(filt(noise(.02), 'band', [1200, 7500]) * np.exp(-d * 330), t, rng.random() ** 3 * .95 * np.interp(t, [25, 29.4, 30.4], [.35, .5, 1]), rng.choice([-.6, .6]) + rng.uniform(-.2, .2))

# ------------------------------------------------------------------ mix
drone.b *= env([(0, .25), (1.2, .8), (11, .85), (24, .9), (26, 1.05), (29.4, .8), (40, .8), (42, .5)])
stems = {
    'drone': drone.b * .8 + reverb(drone.b, 2.2) * .22,
    'lead': lead.b * .85 + reverb(lead.b, 2.6) * .42,
    'strings': pads.b * .62 + reverb(pads.b, 3) * .25,
    'drums': drums.b * .95 + reverb(drums.b, 1.1, 250, 5000) * .16,
    'fx': fx.b * .95 + reverb(fx.b, 2.8) * .34,
    'ambience': amb.b + crowd * .6 + reverb(crowd, 1.8) * .5,
}
duck = np.ones(N)                                                                        # music steps back under the conch and the big hits
for t, d, g in ((24.6, 2.8, .72), (33.35, .5, .8)): duck *= 1 - (1 - g) * smooth(t - .15, t + .15, tm) * (1 - smooth(t + d - .4, t + d + .2, tm))
for k in ('drone', 'lead', 'strings'): stems[k] = stems[k] * duck[:, None]
mix = sum(stems.values()); mix = np.stack([filt(mix[:, c], 'high', 32) + 1.5 * filt(mix[:, c], 'high', 2600, 1) for c in (0, 1)], 1)   # treble lift for phone speakers
arc = env([(0, .8), (3.6, .85), (16, .95), (24, .9), (29.4, 1), (33.4, 1.08), (40.2, 1.05), (41.95, 0), (42, 0)])
mix = mix * arc; mix /= np.percentile(np.abs(mix), 99.9); mix = np.tanh(mix * .85) * .82
if __name__ == '__main__':
    out = sys.argv[1] if len(sys.argv) > 1 else 'soundtrack.wav'; wavfile.write(out, SR, (np.clip(mix, -1, 1) * 32767).astype(np.int16))
    for k, v in stems.items(): r = [20 * np.log10(np.sqrt((v[int(a * SR):int(b * SR)] ** 2).mean()) + 1e-9) for a, b in zip(T, T[1:] + [DUR])]; print(f'{k:9}', ' '.join(f'{x:6.1f}' for x in r))
    if len(sys.argv) > 2:
        os.makedirs(sys.argv[2], exist_ok=True)
        for k, v in stems.items(): wavfile.write(os.path.join(sys.argv[2], k + '.wav'), SR, (np.clip(v / np.abs(v).max() * .8, -1, 1) * 32767).astype(np.int16))
