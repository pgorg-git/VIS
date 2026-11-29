"""Copies the icons rendered by variants.html (scripts/icon/out/) to where the apps use them.

  public/app-icons/<id>.png, <id>-64.png      web: picker preview, apple-touch-icon, favicon
  android .../mipmap-xxxhdpi/ic_alt_<id>*.png  Android launcher icons for the activity aliases
  android .../mipmap-anydpi-v26/ic_alt_<id>.xml

The standard icon ("default") keeps Android's own ic_launcher. iOS takes the
<id>-1024.png files on the ios branch.
Usage: python -I scripts/icon/place_variants.py
"""
import shutil
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent.parent
OUT = HERE / "out"
IDS = ["default", "classic", "emerald", "barbell", "noir", "aurora", "chrome"]
RES = ROOT / "android" / "app" / "src" / "main" / "res"

web = ROOT / "public" / "app-icons"
web.mkdir(exist_ok=True)
for i in IDS:
    shutil.copy(OUT / f"{i}-180.png", web / f"{i}.png")
    shutil.copy(OUT / f"{i}-64.png", web / f"{i}-64.png")
    if i == "default":
        continue
    shutil.copy(OUT / f"{i}-legacy.png", RES / "mipmap-xxxhdpi" / f"ic_alt_{i}.png")
    shutil.copy(OUT / f"{i}-adaptive.png", RES / "mipmap-xxxhdpi" / f"ic_alt_{i}_bg.png")
    (RES / "mipmap-anydpi-v26" / f"ic_alt_{i}.xml").write_text(
        '<?xml version="1.0" encoding="utf-8"?>\n'
        '<!-- choosable app icon: the whole picture is the background layer -->\n'
        '<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">\n'
        f'    <background android:drawable="@mipmap/ic_alt_{i}_bg"/>\n'
        '    <foreground android:drawable="@android:color/transparent"/>\n'
        '</adaptive-icon>\n',
        encoding="utf-8",
    )
print("ok")
