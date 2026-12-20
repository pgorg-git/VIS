"""raw-intro-<lang>/*.png (1179 x 2556) -> public/intro/<lang>/*.webp (540 wide, the shape of the phone
frame in the intro) plus the highlight cut-outs hl-*.webp (rects.json, written by intro.js).
Usage: python -I appstore/generator/intro_webp.py appstore/generator public/intro"""
import json, sys
from pathlib import Path
from PIL import Image
G = Path(sys.argv[1]); PUB = Path(sys.argv[2])
SHOTS = ['home', 'workout', 'stats', 'food', 'ai-photo', 'coach', 'body-muscles', 'friends', 'profile', 'look']
# highlight cut-outs: name -> (rect, source shot, trim top/bottom in css px)
CROPS = {'next': ('next', 'home', 0, 0), 'exercise': ('exercise', 'workout', 0, 0),
         'coachcard': ('coachcard', 'coach', 0, 0), 'recovery': ('recovery', 'body-recovery', 46, 0), 'challenge': ('challenge', 'friends', 0, 0), 'ach': ('ach', 'profile', 0, -1)}
for lang in ('de', 'en'):
    raw = G / f'raw-intro-{lang}'; out = PUB / lang; out.mkdir(parents=True, exist_ok=True)
    rects = json.loads((raw / 'rects.json').read_text())
    for n in SHOTS:
        im = Image.open(raw / f'{n}.png').convert('RGB')
        im.resize((540, round(im.height * 540 / im.width)), Image.LANCZOS).save(out / f'{n}.webp', 'WEBP', quality=82, method=6)
    for name, (rk, src, t, b) in CROPS.items():
        r = rects[rk]; s = r['scale']
        y0 = r['y'] + t; h = r['h'] - t - (b if b >= 0 else 0)
        if name == 'ach': h = 142
        im = Image.open(raw / f'{src}.png').convert('RGB').crop((round(r['x'] * s), round(y0 * s), round((r['x'] + r['w']) * s), round((y0 + h) * s)))
        w = 600 if im.width > 600 else im.width
        im.resize((w, round(im.height * w / im.width)), Image.LANCZOS).save(out / f'hl-{name}.webp', 'WEBP', quality=84, method=6)
    print(lang, 'ok')
