"""Instruments and effects shared by soundtrack.py and film_soundtrack.py. Everything is synthesised."""
import numpy as np
from scipy.signal import butter, sosfilt, fftconvolve
from scipy.io import wavfile

SR, DUR = 48000, 42.0
N = int(SR * DUR)
rng = np.random.default_rng(11)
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
