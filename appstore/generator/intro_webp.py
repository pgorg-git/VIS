"""raw-intro-<lang>/*.png (1179 x 2556) -> public/intro/<lang>/*.webp (540 wide, same shape as the
phone frame in the intro, so every screen fills its phone edge to edge).
Usage: python -I appstore/generator/intro_webp.py"""
from pathlib import Path
from PIL import Image

HERE = Path(__file__).resolve().parent
PUBLIC = HERE.parent.parent / "public" / "intro"
for lang in ("de", "en"):
    out = PUBLIC / lang
    out.mkdir(parents=True, exist_ok=True)
    for png in sorted((HERE / f"raw-intro-{lang}").glob("*.png")):
        im = Image.open(png).convert("RGB")
        w = 540
        im = im.resize((w, round(im.height * w / im.width)), Image.LANCZOS)
        im.save(out / (png.stem + ".webp"), "WEBP", quality=82, method=6)
        print(lang, png.stem, im.size)
