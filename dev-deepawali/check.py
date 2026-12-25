"""Flash, colour, black-frame and length checks on finished files."""
import json, subprocess, sys
import numpy as np
def probe(f): return json.loads(subprocess.check_output(['ffprobe', '-v', 'error', '-show_streams', '-of', 'json', f]))['streams']
def frames(f, w=54, h=96): d = subprocess.check_output(['ffmpeg', '-nostdin', '-v', 'error', '-i', f, '-vf', f'scale={w}:{h}:flags=area', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-']); return np.frombuffer(d, np.uint8).reshape(-1, h, w, 3)
bad = 0
for i, f in enumerate(sys.argv[1:]):
    s = probe(f); v = next(x for x in s if x['codec_type'] == 'video'); a = next((x for x in s if x['codec_type'] == 'audio'), None); dv = float(v['duration']); da = float(a['duration']) if a else dv
    print(f, f"{v['width']}x{v['height']}", v['r_frame_rate'], 'frames', v['nb_frames'], 'picture', dv, 's sound', da, 's colour', v.get('color_space'), v.get('pix_fmt')); bad += abs(dv - da) > .034
    if i: continue
    x = (frames(f) / 255.0) ** 2.2; Y = x @ [.2126, .7152, .0722]; m = Y.mean((1, 2)); d = np.abs(np.diff(m)); fps = eval(v['r_frame_rate'])
    # WCAG general flash: opposing changes of >=10% relative luminance over >=25% of the picture, more than 3 per second
    up = ((Y[1:] - Y[:-1]) > .1).mean((1, 2)); dn = ((Y[:-1] - Y[1:]) > .1).mean((1, 2)); fl = np.maximum(up, dn) > .25; worst = max((fl[k:k + int(fps)].sum() for k in range(len(fl))), default=0); print('largest single-frame jump in average light %.4f at %.2f s; frames that count as a flash in the worst second: %d' % (d.max(), d.argmax() / fps, worst)); bad += worst > 3
    blk = np.where(m[int(fps):-int(fps)] < .002)[0]; print('black frames inside the film:', len(blk)); bad += len(blk) > 0; same = int((np.abs(np.diff(x, axis=0)).max((1, 2, 3)) == 0).sum()); print('repeated (frozen) frames:', same)
print('PASS' if not bad else 'FAIL'); sys.exit(bool(bad))
