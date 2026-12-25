"""Original score + effects for the 58 s film. Everything is synthesised here; no samples.
Raag Yaman, Sa = D. 120 bpm, one 8-beat cycle = 4 s, so 20 s, 44 s and 52 s all fall on sam."""
import json, os, sys
import numpy as np
from scipy.signal import butter, sosfilt, fftconvolve
from scipy.io import wavfile
SR, DUR = 48000, 58.0; N = int(SR * DUR); T = np.arange(N) / SR; R = np.random.default_rng(7); HERE = os.path.dirname(os.path.abspath(__file__))
SA = 293.665
bus = {k: np.zeros((N, 2)) for k in ['tanpura', 'shehnai', 'tabla', 'damru', 'conch', 'bells', 'river', 'oars', 'crowd', 'ghanti', 'fire', 'works']}
def put(b, x, t, g=1.0, pan=0.0):
    i = int(t * SR); 
    if i >= N: return
    if i < 0: x = x[-i:]; i = 0
    x = x[:N - i]; a = (pan + 1) * np.pi / 4; bus[b][i:i + len(x), 0] += x * g * np.cos(a) * 1.414; bus[b][i:i + len(x), 1] += x * g * np.sin(a) * 1.414
def filt(x, lo=None, hi=None, o=2):
    if lo and hi: s = butter(o, [lo, hi], 'band', fs=SR, output='sos')
    elif lo: s = butter(o, lo, 'high', fs=SR, output='sos')
    else: s = butter(o, hi, 'low', fs=SR, output='sos')
    return sosfilt(s, x)
def curve(pts, t=T): p = np.array(pts); return np.interp(t, p[:, 0], p[:, 1])
def noise(n): return R.standard_normal(n)
def smooth_noise(n, rate): m = max(4, int(n / SR * rate) + 4); return np.interp(np.arange(n), np.linspace(0, n, m), R.random(m))

# ---- tanpura: additive string whose bright partials sweep down, the 'jivari' buzz
def tan(f, d=6.5):
    t = np.arange(int(d * SR)) / SR; x = np.zeros_like(t); c = 24 * np.exp(-t * .9) + 4
    for n in range(1, 42):
        if n * f > 9000: break
        fn = f * n * np.sqrt(1 + 4e-5 * n * n); a = np.exp(-t * (.38 + .022 * n)) * (np.exp(-((n - c) / 5.5) ** 2) * .9 + .5 / n ** 1.1); x += a * np.sin(2 * np.pi * fn * t + R.random() * 6)
    return x * (1 - np.exp(-t * 160)) * np.minimum(1, (d - t) / .4)
def tanpura():
    st = [tan(SA * .75 / 1.0 / 2 * 1.0), tan(SA / 2), tan(SA / 2 * 1.0008), tan(SA / 4)]; t, i = 0.0, 0
    while t < 57: put('tanpura', st[i % 4], t, [.8, .75, .75, 1][i % 4], [-.35, .3, -.15, .1][i % 4]); t += [.72, .66, .66, 1.16][i % 4]; i += 1

# ---- shehnai: harmonic double-reed voice with formants, glides and breath
DEG = {'n': -1, 'S': 0, 'R': 2, 'G': 4, 'M': 6, 'P': 7, 'D': 9, 'N': 11, "S'": 12, "R'": 14, "G'": 16, "M'": 18, "P'": 19}
def shehnai(notes, gain, pan, octave=0, seed=1, glide=.045):
    r = np.random.default_rng(seed); semi = np.zeros(N); amp = np.zeros(N); last = None
    for (t, d, nn, orn) in notes:
        a, b = int(t * SR), min(N, int((t + d) * SR)); m = b - a
        if m <= 0: continue
        u = np.arange(m) / SR; tgt = DEG[nn] + 12 * octave; src = last if last is not None else tgt - 1.5; g = glide * (2.6 if 'm' in orn else 1); s = tgt + (src - tgt) * np.exp(-u / g * 1.6)
        if 'k' in orn: s += 1.9 * np.exp(-((u - .05) / .022) ** 2)      # kan (grace)
        if 'g' in orn: s += 1.0 * np.sin(2 * np.pi * 6.2 * u) * np.clip((u - .1) * 4, 0, 1)   # gamak
        s += .22 * np.sin(2 * np.pi * (5.4 + .3 * np.sin(u)) * u) * np.clip((u - .25) * 2.2, 0, 1); semi[a:b] = s; e = (1 - np.exp(-u / .018)) * (.86 + .14 * np.exp(-u * 5)); rel = .035 if 'l' in orn else .055; e *= np.clip((m / SR - u) / rel, 0.25 if 'l' in orn else 0, 1); amp[a:b] = np.maximum(amp[a:b], e * (1.12 if 'a' in orn else 1)); last = tgt
    f = SA * 2 ** (semi / 12); f *= 1 + .0016 * (smooth_noise(N, 18) - .5); ph = 2 * np.pi * np.cumsum(f) / SR; amp = filt(amp, hi=38, o=1); x = np.zeros(N)
    for n in range(1, 19):
        h = f * n; form = 1.0 * np.exp(-((h - 1150) / 520) ** 2) + .62 * np.exp(-((h - 2750) / 800) ** 2) + .20 * np.exp(-((h - 4300) / 900) ** 2) + .11 / n; x += form * np.sin(n * ph + n * n * .3) * (h < 11000)
    x = np.tanh(x * 1.3) * amp; x += filt(noise(N), 1500, 6000) * amp * .02; put('shehnai', x, 0, gain, pan)
def score():
    q = .25; al = [(6.4, .5, 'n', ''), (6.9, .4, 'R', 'l'), (7.3, 1.7, 'G', 'm'), (9.05, .28, 'M', 'l'), (9.33, .4, 'G', 'l'), (9.73, .7, 'R', 'mk'), (10.43, .28, 'n', 'l'), (10.71, 1.15, 'S', 'm'), (12.0, .5, 'G', 'l'), (12.5, .5, 'M', 'l'), (13.0, 1.0, 'P', 'mk'), (14.0, .25, 'M', 'l'), (14.25, .25, 'D', 'l'), (14.5, 1.2, 'P', 'm'), (16.0, .5, 'M', 'l'), (16.5, .5, 'D', 'l'), (17.0, .9, 'N', 'mk'), (17.9, .2, 'D', 'l'), (18.1, .3, 'N', 'l'), (18.4, 1.5, "S'", 'mg')]
    C = ["S' - N D N - D P M P D N D P M G", "G M P D N S' - N D N D P M - G R", "G - M P D N S' R' S' - - - N D N S'",
         "G R G M P - D P M G M P D - N D", "N S' R' G' R' S' N D P D N S' N D P M", "P M G M D P M P N D P D S' N D N",
         "S' - R' G' G' - R' S' N S' R' S' N D N -", "G' - M' G' R' G' R' S' N R' S' N D N S' -"]
    mel = []
    for i, c in enumerate(C):
        for j, k in enumerate(c.split()):
            if k == '-' : t, d, nn, o = mel[-1]; mel[-1] = (t, d + q, nn, 'k'); continue
            mel.append((20 + i * 4 + j * q, q, k, 'la' if j % 4 == 0 else 'l'))
    ti = []; t = 52.0
    for rep in range(3):
        for k in ['D', 'N', "S'"]: ti.append((t, .2 if k != "S'" else .3, k, 'la')); t += .1875 if k != "S'" else .29
    ti[-1] = (ti[-1][0], 1.5, "S'", 'g'); e = ti[-1][0] + 1.5; ti += [(e, .4, 'N', 'l'), (e + .4, .35, 'P', 'l'), (e + .75, 1.45, 'S', 'm')]
    shehnai(al + mel + ti, 1.0, -.12); lead = [(a, b, c, d) for a, b, c, d in mel if a >= 32] + ti[:9]
    shehnai([(a + .012, b, c, d) for a, b, c, d in lead], .42, .38, octave=-1, seed=3, glide=.06)

# ---- tabla
def modes(f, ks, amps, decs, d): t = np.arange(int(d * SR)) / SR; return sum(a * np.sin(2 * np.pi * f * k * t) * np.exp(-t / c) for k, a, c in zip(ks, amps, decs)) * (1 - np.exp(-t * 2500))
def click(d, lo, hi, dec): t = np.arange(int(d * SR)) / SR; return filt(noise(len(t)), lo, hi) * np.exp(-t / dec)
def pad(a, b): n = max(len(a), len(b)); return np.pad(a, (0, n - len(a))) + np.pad(b, (0, n - len(b)))
def bayan(d=.6, f0=78, bend=1.28, dec=.24): t = np.arange(int(d * SR)) / SR; f = f0 * (1 + (bend - 1) * np.clip(t / .16, 0, 1) ** 1.4) * (1 + .5 * np.exp(-t / .012)); ph = 2 * np.pi * np.cumsum(f) / SR; return (np.sin(ph) + .32 * np.sin(2 * ph) + .1 * np.sin(3 * ph)) * np.exp(-t / dec) * (1 - np.exp(-t * 900)) + click(d, 300, 1500, .006) * .25
TB = {'na': pad(modes(SA, [1, 2, 3, 4, 5.02], [.18, .9, .75, .3, .15], [.12, .30, .22, .10, .06], .7), click(.03, 2500, 9000, .004) * .9), 'tin': pad(modes(SA, [1, 2, 3], [.95, .30, .12], [.42, .2, .1], .8), click(.03, 1500, 6000, .004) * .4), 'te': click(.06, 700, 3800, .012) * 1.5 + modes(SA, [1.5, 2.6], [.3, .2], [.02, .015], .06), 'ti': click(.05, 1200, 5000, .009) * 1.3, 'ke': click(.07, 180, 1200, .016) * 1.8, 'ge': bayan(), 'gE': bayan(.9, 72, 1.55, .34)}
def bol(b, t, g=1):
    g *= R.uniform(.88, 1.06); t += R.uniform(-.004, .004)
    for k, p, w in {'dha': [('na', .22, 1), ('ge', -.22, 1.0)], 'dhi': [('tin', .22, .9), ('ge', -.22, .9)], 'na': [('na', .22, .9)], 'tin': [('tin', .22, .8)], 'ti': [('ti', .2, .6)], 'te': [('te', .2, .6)], 'ke': [('ke', -.2, .7)], 'ge': [('ge', -.22, .8)], 'DHA': [('na', .22, 1.2), ('gE', -.22, 1.4)]}[b]: put('tabla', TB[k], t, g * w, p)
def tabla():
    th = 'dha ge na ti na ke dhi na'.split(); lag = 'dha ti te dha ti te dha ge na dha ge te tin na ke na'.split(); fast = 'dha te te dha te te dha dha te te dha ge tin na ke na dha te dha te te ge dha dha te te ge na dhi na ge na'.split()
    for c, g in [(12, .35), (16, .5)]:
        for i in range(8): bol(th[i], c + i * .5, g)
        for i in (3, 7): bol('ti', c + i * .5 + .25, g * .6)
    [bol(b, 19 + i * .125, .4 + .07 * i) for i, b in enumerate('te te ge na te te ge na'.split())]
    for c in (20, 24, 28):
        for i in range(16): bol(th[i % 8], c + i * .25, .82 if i % 8 else 1.05)
        for i in (5, 13): bol('te', c + i * .25 + .125, .5)
    for c in (32, 36, 40):
        for i in range(32): bol(lag[(i // 1) % 16], c + i * .125, (.95 if i % 8 == 0 else .72))
    for c in (44, 48):
        for i in range(32): bol(fast[i], c + i * .125, 1.12 if i % 4 == 0 else .84)
        for b in range(8): bol('DHA', c + b * .5, .62)
        for i in range(8): bol('te', c + 3 + i * .125 + .0625, .6)
    t = 52.0
    for r in range(3): bol('dha', t, 1); bol('te', t + .094, .7); bol('dha', t + .1875, 1); bol('DHA', t + .375, 1.25); t += .665

def damru(t0, t1, g0, g1):
    t = t0; i = 0; k = 0
    while t < t1:
        u = (t - t0) / (t1 - t0); f = 470 if i % 2 else 400; d = pad(modes(f, [1, 1.59, 2.14, 2.65], [1, .5, .35, .2], [.035, .025, .02, .012], .14), click(.02, 1500, 7000, .003) * .8); put('damru', d, t, (g0 + (g1 - g0) * u) * (1.15 if i % 8 == 0 else .85), .45 if i % 2 else .30); i += 1; k = t % 1.0; t += .125 / (2 if k >= .5 else 1) * R.uniform(.96, 1.04)
def conch(t0, d, g, f=SA, pan=0):
    n = int(d * SR); t = np.arange(n) / SR; env = np.clip(t / .55, 0, 1) ** 1.5 * np.clip((d - t) / .7, 0, 1); fr = f * (1 - .06 * np.exp(-t / .16)) * (1 + .004 * np.sin(2 * np.pi * 4.6 * t) * np.clip(t - .8, 0, 1)) * (1 - .035 * np.clip((t - d + .6) / .6, 0, 1)); ph = 2 * np.pi * np.cumsum(fr) / SR; x = sum(np.sin(k * ph) * a * env ** (1 + .28 * k) for k, a in zip(range(1, 9), [1, .75, .52, .34, .2, .12, .07, .04])); put('conch', (x + filt(noise(n), 400, 2500) * env * .06) * (.9 + .1 * smooth_noise(n, 9)), t0, g, pan)
def bell(b, t, f, g, pan=0, d=5.5, br=1.0):
    ks = [.5, 1, 1.183, 1.506, 2.0, 2.514, 2.662, 3.011, 4.166, 5.43]; am = [.35, 1, .55, .5, .7, .35, .3, .28, .18, .1]; tt = np.arange(int(d * SR)) / SR; x = sum(a * np.sin(2 * np.pi * f * k * tt + R.random() * 6) * np.exp(-tt * (.65 + k * .75 * br)) * (1 + .15 * np.sin(2 * np.pi * (1.1 + k) * tt)) for k, a in zip(ks, am)); x += np.pad(click(.02, 2000, 9000, .003) * .5, (0, len(tt) - int(.02 * SR))); put(b, x * np.minimum(1, (d - tt) / .3), t, g, pan)
def bells():
    for t, f, g, p in [(1.2, 440, .5, -.4), (4.6, 587, .34, .5), (8.4, 440, .28, .4), (13.0, 587, .26, -.5), (17.0, 392, .3, .2), (54.4, 440, .8, -.2), (55.5, 587, .4, .4)]: bell('bells', t, f, g, p)
    for i in range(24): bell('bells', 20 + i * .5, [698, 740][i % 2], .28 if i % 2 else .40, .5 if i % 2 else -.5, 2.0, 2.2)
    for i in range(32): bell('bells', 44 + i * .25, [698, 740, 880, 740][i % 4], .24 if i % 4 else .42, [-.6, .6, -.3, .3][i % 4], 1.6, 2.6)
def ghanti():    # small hand bells shaken through the aarti; belongs to the effects bed
    for v, (f, p) in enumerate([(2090, -.6), (2380, .1), (1860, .6), (2640, -.2)]):
        t = 19.2 + v * .23
        while t < 33.5: bell('ghanti', t, f, .085 * float(np.interp(t, [19, 21, 30, 33.5], [.1, 1, 1, .05])) * R.uniform(.6, 1.1), p, .8, 3.2); t += R.uniform(.105, .15)
    for t, g in [(20.0, .5), (22.0, .38), (24.0, .4), (26.0, .38), (28.0, .45), (30.0, .38), (32.0, .3)]: bell('ghanti', t, 523, g * .7, -.3, 3.5)

# ---- effects
def river():
    for ch in (0, 1):
        x = filt(noise(N), 180, 900) * (.35 + .9 * smooth_noise(N, 1.3) ** 2) + filt(noise(N), 900, 3200) * smooth_noise(N, 2.4) ** 4 * .55; bus['river'][:, ch] += x * .5 * curve([(0, 1.25), (5, 1), (8, .7), (20, .45), (32, .55), (44, .4), (52, .5), (58, .8)])
    for _ in range(80):  # small laps against hulls and steps
        t = R.uniform(0, 57) if R.random() < .6 else R.uniform(0, 7); d = .16; n = int(d * SR); u = np.arange(n) / SR; f0 = R.uniform(320, 760); put('river', np.sin(2 * np.pi * np.cumsum(f0 * (1 + 2.2 * u)) / SR) * np.exp(-u / .035) * (1 - np.exp(-u * 500)), t, R.uniform(.05, .16), R.uniform(-.8, .8))
def oars():
    for t0, p, g in [(0.8, .5, 1), (6.2, -.4, .8), (9.5, .4, .9), (32.4, .5, .8), (35, -.5, .7), (40.6, .2, .9)]:
        for i in range(3):
            t = t0 + i * 1.75; n = int(.75 * SR); u = np.arange(n) / SR; s = filt(noise(n), 350, 3600) * (np.exp(-((u - .10) / .05) ** 2) + .7 * np.exp(-((u - .34) / .13) ** 2)); put('oars', s, t, .34 * g, p); f = 235 + 60 * np.sin(u * 9); w = np.sign(np.sin(2 * np.pi * np.cumsum(f) / SR)) * (R.random(n) < .6) * np.exp(-((u - .2) / .09) ** 2); put('oars', filt(w, 300, 1700), t - .12, .09 * g, p)
def crowd():
    env = curve([(0, .10), (5, .22), (8, .55), (14.8, .42), (15.8, .14), (17.2, .16), (18.2, .5), (23, .6), (26, 1.05), (31, 1.0), (35, .6), (37, .2), (39, .22), (41, .6), (44, .75), (48, .7), (53, .65), (56, .55), (58, .4)])
    for v in range(42):   # voices: glottal pulse trains through moving vowel formants, with syllable rhythm
        f0 = R.uniform(95, 165) if v % 2 else R.uniform(180, 270); pit = f0 * (1 + .16 * (smooth_noise(N, 2.6) - .5)); ph = np.cumsum(pit) / SR; src = 2 * (ph % 1) - 1; syl = np.clip(smooth_noise(N, R.uniform(7, 10)) * 1.7 - .55, 0, 1) * np.clip(smooth_noise(N, .5) * 2.2 - .7, 0, 1); a, b = R.uniform(380, 760), R.uniform(1050, 2100); x = filt(src, a * .8, a * 1.25) + .55 * filt(src, b * .88, b * 1.14) + .05 * filt(noise(N), 2500, 6000); put('crowd', x * syl * env, 0, .055 * R.uniform(.5, 1), R.uniform(-.95, .95))
    for ch in (0, 1): bus['crowd'][:, ch] += filt(noise(N), 250, 1200) * (.5 + .5 * smooth_noise(N, 5)) * env * .028
    for t0, g in [(26.2, .5), (45.2, .8), (48.4, .9), (50.6, .7)]:   # distant cheer
        n = int(2.4 * SR); u = np.arange(n) / SR; e = np.clip(u / .4, 0, 1) * np.exp(-np.clip(u - .7, 0, 9) / .6)
        for v in range(12): f = R.uniform(260, 520) * (1 + .22 * np.exp(-((u - .5) / .45) ** 2)); s = 2 * ((np.cumsum(f) / SR) % 1) - 1; put('crowd', filt(s, 700, 1900) * e, t0 + R.uniform(0, .3), .035 * g, R.uniform(-.9, .9))
def fire():
    env = np.exp(-((T - 16.4) / 1.35) ** 2) * .8 + np.exp(-((T - 38.0) / 1.5) ** 2) + .16 * np.exp(-((T - 28) / 3) ** 2); x = filt(noise(N), 40, 260) * (.5 + smooth_noise(N, 7)) * .5
    for _ in range(1500): t = R.uniform(12, 43); i = int(t * SR); m = int(R.uniform(.002, .010) * SR); x[i:i + m] += noise(m) * np.exp(-np.arange(m) / m * 4) * R.exponential(.75)
    x = filt(x, 60, 7000); put('fire', x * env, 0, .30, -.1)
def works():
    for s in json.load(open(os.path.join(HERE, 'fireworks.json'))):
        t, k, p, d, pan = s['t'], s['k'], s['p'], s['d'], float(np.clip(s['pan'] * 1.3, -.8, .8)); g = p * min(1.2, 190 / (d + 60)); lag = min(.42, d / 343 * .5); n = int(1.25 * SR); u = np.arange(n) / SR; w = np.sin(2 * np.pi * np.cumsum(620 + 900 * u + 25 * np.sin(2 * np.pi * 19 * u)) / SR) * np.clip(u / .5, 0, 1) * np.clip((1.25 - u) / .3, 0, 1); put('works', w * .035 + filt(noise(n), 1500, 6000) * u * .03, t - 1.25 + lag * .3, g, pan * .8)
        n = int(2.4 * SR); u = np.arange(n) / SR; f = 46 + 70 * np.exp(-u / .045); b = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-u / .26) * 1.1 + filt(noise(n), 40, 420) * np.exp(-u / .34) * 1.7 + filt(noise(n), 400, 4200) * np.exp(-u / .045) * .55; b *= 1 - np.exp(-u * 420); put('works', np.tanh(b), t + lag, .62 * g, pan); put('works', filt(noise(n), 60, 600) * np.exp(-((u - .55) / .4) ** 2) * .22, t + lag, g, -pan * .7)
        if k in (1, 2):
            c = np.zeros(n)
            for _ in range(150 if k == 2 else 70): i = int(R.uniform(.35, 1.9) * SR); m = int(.006 * SR); c[i:i + m] += noise(m) * np.exp(-np.arange(m) / m * 5) * R.uniform(.2, 1)
            put('works', filt(c, 1200, 9000) * np.exp(-u * .7), t + lag, .24 * g, pan)
def reverb(x, sec, wet, lo=250, hi=5200, seed=5):
    r = np.random.default_rng(seed); n = int(sec * SR); t = np.arange(n) / SR; o = x.copy()
    for ch in (0, 1): ir = sosfilt(butter(1, [lo, hi], 'band', fs=SR, output='sos'), r.standard_normal(n)) * np.exp(-t * 6.9 / sec); ir[:int(.018 * SR)] = 0; ir /= np.sqrt((ir ** 2).sum()); o[:, ch] += fftconvolve(x[:, ch], ir)[:N] * wet
    return o
def rms(x): return np.sqrt((x ** 2).mean() + 1e-12)
def main():
    for f in (tanpura, score, tabla, bells, ghanti, river, oars, crowd, fire, works): f()
    damru(20, 24, .30, .55); damru(28, 32, .4, .6); damru(43, 52, .5, .95); conch(2.2, 3.0, .35, SA * .75, -.3); conch(19.2, 3.6, 1.0, SA, -.25); conch(19.5, 3.4, .6, SA * 1.004, .35); conch(43.1, 2.6, .7, SA, .3); conch(53.9, 3.1, .8, SA, -.1)
    for k in bus: bus[k] /= max(1e-9, np.abs(bus[k]).max())
    peak = lambda pts: curve(pts)[:, None]; m = np.zeros((N, 2))
    m += bus['tanpura'] * .20 * peak([(0, .9), (6, 1.1), (20, .9), (44, .7), (52, .8), (58, 1)]); m += reverb(bus['shehnai'], 2.2, .55) * .27 * peak([(0, .8), (12, .85), (20, 1), (44, 1.2), (53, 1.15), (56, .7), (58, .45)]); m += reverb(bus['tabla'], 1.0, .22) * .60 * peak([(0, .8), (20, 1), (44, 1.15), (58, 1)]); m += reverb(bus['damru'], 1.2, .3) * .22; m += reverb(bus['conch'], 3.0, .7) * .20; m += reverb(bus['bells'], 2.6, .45) * .17
    fx = bus['river'] * .16 + bus['oars'] * .16 + reverb(bus['crowd'], 1.4, .4) * .26 + reverb(bus['ghanti'], 2, .35) * .15 + bus['fire'] * .20 + reverb(bus['works'], 3.2, .5, 80, 2600) * .62
    fxonly = fx + reverb(bus['conch'], 3.0, .8) * .10 + reverb(bus['bells'], 2.8, .6) * .045 * peak([(0, 1), (43, 1), (44, .3), (52, .3), (54, 1), (58, 1)])
    fade = (np.clip(T / .35, 0, 1) * np.clip((DUR - T) / 1.1, 0, 1) ** 1.3)[:, None]
    for name, x in [('music', m + fx * .72), ('effects', fxonly)]:
        x = x * fade; x -= x.mean(0); x = np.tanh(x * 1.15) / 1.15; out = os.path.join(HERE, '..', 'out', f'{name}_raw.wav'); wavfile.write(out, SR, (x / np.abs(x).max() * .89).astype(np.float32)); print(name, len(x) / SR, 'rms by 4 s:', ' '.join(f'{20 * np.log10(rms(x[i * SR:(i + 4) * SR])):.0f}' for i in range(0, 58, 4)))
main()
