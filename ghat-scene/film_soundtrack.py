#!/usr/bin/env python3
"""Original soundtrack for the 32-second finished-scene film (FILM in scene.js). Synthesised, no samples.

    python3 film_soundtrack.py film.wav
"""
import sys
from sound_kit import *

CUT = [0, 7.0, 12.5, 18.0, 23.5]; END = 32.0      # camera cuts, all on the beat at 120 bpm
drone, lead, pads, drums, fx, amb = (Bus() for _ in range(6))
tm = np.arange(N) / SR

t0, i = 0.0, 0
while t0 < 31: drone.add(tanpura([SA * .75, SA, SA, SA / 2][i % 4]), t0, .5, [-.35, .1, .3, -.05][i % 4]); t0 += .92; i += 1
def run(t, degs, step, g=.4, bright=1.0):
    for k, d in enumerate(degs):
        if d is not None: lead.add(santoor(note(d), bright=bright), t + k * step + rng.uniform(-.004, .004), g * (1 if k % 4 == 0 else .74), .35 * np.sin(k * 1.3))
def flute(t, notes, g): lead.add(bansuri(notes), t, g, -.12)
# river: conch, then a slow flute | aarti | the climb | the crowd | the reveal
fx.add(conch(3.4), .7, .5, .05); flute(3.6, [(5, .6), (7, .5), (8, 1.1), (7, .4), (5, .9)], .55); run(5.0, [0, 2, 3, 5, 7, 8, 10, 12], .25, .3)
run(7.0, [5, 7, 8, 7, 10, 8, 7, 8, 5, 7, 8, 10, 8, 7, 5, 4, 5, 7, 8, 10, 12, 10], .25, .4); flute(9.0, [(8, .75), (10, .75), (8, .5), (7, .5), (5, .9)], .6)
run(12.5, [5, 7, 8, 10, 7, 8, 10, 12, 8, 10, 12, 13, 10, 12, 13, 15, 12, 13, 15, 17, 15, 13], .25, .42); flute(12.5, [(5, .75), (7, .75), (8, 1.0), (10, 1.0), (12, .5), (13, 1.4)], .66)
run(18.0, [10, 8, 7, 5, 7, 8, 7, 5, 4, 5, 7, 8, 10, 8, 7, 5, 7, 8, 10, 12, 13, 12], .25, .38); flute(18.5, [(10, 1.0), (8, .5), (7, .5), (8, 1.0), (10, .5), (12, 1.3)], .64)
run(23.5, [15, 13, 12, 13, 15, 13, 12, 10, 12, 13, 12, 10, 8, 10, 12, 13], .25, .42); flute(23.5, [(13, .75), (12, .25), (10, .5), (12, .5), (13, .5), (15, 1.5)], .74); flute(27.6, [(13, .5), (12, .5), (10, 1.0), (7, .5), (5, 1.7)], .6)
for t, d, dg, g, top in ((0, 7.6, [-5, 0], .5, 1200), (6.8, 6.2, [0, 3, 5], .65, 1900), (12.3, 6.2, [-6, -1, 2, 4], .8, 2500), (17.8, 6.2, [-5, 0, 3, 7], .8, 2400), (23.3, 5.0, [-5, 0, 3, 5, 7, 10], 1.1, 3200), (27.5, 4.5, [-5, 0, 3, 7, 10], 1.0, 2600)):
    a, b = strings(dg, d, top=top); pads.add(a, t, g, -.7); pads.add(b, t, g, .7)
BAR = [('ge', 'na'), ('ge',), ('na',), ('tin',), ('na',), ('ke',), ('ge', 'tin'), ('na',)]
def groove(t, bars, g):
    for b in range(bars):
        for k, hit in enumerate(BAR):
            x = t + b * 2 + k * .25 + rng.uniform(-.004, .004); v = g * (1 if k in (0, 4) else .72) * rng.uniform(.9, 1.05)
            for h in hit: drums.add(tabla(h), x, v * (.95 if h == 'ge' else .5), -.12 if h == 'ge' else .18)
            if k in (3, 5) and b % 2: drums.add(tabla('ke'), x + .125, v * .3, .1)
groove(7.0, 8, .8); groove(23.5, 2, 1.0)
for t in (6.25, 12.0, 17.5, 22.95):                                    # rolls into each cut
    for k in range(4): drums.add(tabla('na' if k % 2 else 'tin'), t + k * .125, .3 + .06 * k, .15)
for k in range(43): drums.add(manjira(), 7 + k * .5, .27 if k % 2 == 0 else .16, .45)
for t, g in ((7.0, .8), (12.5, .7), (18, .7), (23.5, 1.15), (27.5, .7)): d = tt(1.6); drums.add(np.sin(2 * np.pi * np.cumsum(38 + 45 * np.exp(-d * 16)) / SR) * np.exp(-d * 3.2), t, .8 * g)
for t, f, g, p in ((.05, 440, .22, .2), (7.0, 440, .34, -.2), (12.5, 293.66, .34, .1), (18, 440, .26, -.2), (23.5, 293.66, .55, 0), (25.5, 440, .24, .25), (27.5, 293.66, .42, 0), (29.5, 440, .24, -.2)): fx.add(bell(f), t, g, p)
for k in range(40): fx.add(metal(1245, .5, ((1, 1, 9), (2.4, .5, 14), (4.1, .2, 20)), .001), 7.1 + k * .13, .045, .3 * (-1) ** k)      # the priests' hand bells
fx.add(swept(2.2, 300, 4600, .6, .94), 21.4, .45)                       # rise into the reveal
for k in range(14): fx.add(chime(note(15 + int(rng.integers(0, 6)))), 12.6 + k * 1.3 + rng.uniform(0, .5), .08, rng.uniform(-.8, .8))
# ambience follows the camera: river, fire, crowd, river
for c, s in ((0, -1), (1, 1)):
    lap = .45 + .55 * np.maximum(0, np.sin(2 * np.pi * .37 * tm + s * .7) * .6 + np.sin(2 * np.pi * .61 * tm + s) * .4)
    amb.b[:, c] += filt(rng.standard_normal(N), 'band', [180, 1100]) * lap * np.interp(tm, [0, 6.8, 7.4, 23.3, 25, 32], [.45, .42, .12, .08, .22, .3])
    amb.b[:, c] += filt(rng.standard_normal(N), 'band', [90, 520]) * np.interp(tm, [0, 6.8, 7.3, 12.4, 13, 32], [.02, .04, .13, .13, .05, .05])
for k in range(60): t = rng.choice([rng.uniform(0, 7), rng.uniform(24, 31)]); d = tt(.13); f = rng.uniform(420, 1150); amb.add(np.sin(2 * np.pi * np.cumsum(f * (1 + 1.2 * d / .13)) / SR) * np.exp(-d * 34), t, .15 * rng.uniform(.3, 1), rng.uniform(-.9, .9))
for k in range(300): t = rng.uniform(.5, 31); d = tt(.02); amb.add(filt(noise(.02), 'band', [1200, 7500]) * np.exp(-d * 330), t, rng.random() ** 3 * np.interp(t, [6.8, 7.2, 12.4, 13], [.25, 1, 1, .4]), rng.uniform(-.8, .8))
crowd = np.zeros((N, 2)); ce = np.interp(tm, [0, 6, 8, 17.8, 18.6, 23, 25, 32], [.25, .4, .6, .6, 1.25, 1.2, .8, .5])
for v in range(34):
    f0 = rng.choice([rng.uniform(95, 150), rng.uniform(170, 250)]); n = int(DUR * 4.5) + 2; k = np.arange(n) / 4.5; pitch = np.interp(tm, k, f0 * (1 + rng.normal(0, .1, n))); syl = np.interp(tm, k, rng.random(n) ** 1.6 * (rng.random(n) > .28))
    s = 2 * ((np.cumsum(pitch) / SR + rng.random()) % 1) - 1; F = rng.uniform(420, 750); s = (filt(s, 'band', [F * .8, F * 1.25]) + .5 * filt(s, 'band', [F * 2.1, F * 2.7])) * syl; p = (rng.uniform(-.9, .9) + 1) * np.pi / 4; crowd += np.stack([s * np.cos(p), s * np.sin(p)], 1)
crowd *= ce[:, None] * .17

mix = drone.b * .75 + reverb(drone.b, 2.2) * .2 + lead.b * .85 + reverb(lead.b, 2.6) * .42 + pads.b * .62 + reverb(pads.b, 3) * .25 + drums.b * .95 + reverb(drums.b, 1.1, 250, 5000) * .16 + fx.b * .95 + reverb(fx.b, 2.8) * .34 + amb.b + crowd * .6 + reverb(crowd, 1.8) * .5
mix = np.stack([filt(mix[:, c], 'high', 32) + 1.5 * filt(mix[:, c], 'high', 2600, 1) for c in (0, 1)], 1)
mix = (mix * env([(0, 0), (.25, .95), (7, .95), (23.5, 1.08), (29.8, 1), (31.95, 0), (42, 0)]))[:int(END * SR)]
mix /= np.percentile(np.abs(mix), 99.9); mix = np.tanh(mix * .85) * .82
wavfile.write(sys.argv[1] if len(sys.argv) > 1 else 'film.wav', SR, (np.clip(mix, -1, 1) * 32767).astype(np.int16))
print('peak', abs(mix).max().round(3), 'section dB', [float(round(20 * np.log10(np.sqrt((mix[int(a * SR):int(b * SR)] ** 2).mean())), 1)) for a, b in zip(CUT, CUT[1:] + [END])])
