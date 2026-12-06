"""Copies the icons rendered by variants.html (scripts/icon/out/) to where the apps use them.

  public/app-icons/<id>.png, <id>-64.png      web: picker preview, apple-touch-icon, favicon
  android .../mipmap-xxxhdpi/ic_alt_<id>*.png  Android launcher icons for the activity aliases
  android .../mipmap-anydpi-v26/ic_alt_<id>.xml

The standard icon ("default", the Aurora look) also becomes the web icons
(public/*-v5.png) and Android's .IconDefault alias. iOS: AppIcon (default) and
AppIcon-<id> sets in ios/App/App/Assets.xcassets.
Usage: python -I scripts/icon/place_variants.py
"""
import shutil
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent.parent
OUT = HERE / "out"
IDS = ["default", "graphite", "classic", "emerald", "barbell", "noir", "aurora", "chrome", "ocean", "violet", "ember", "gold", "rose"]
RES = ROOT / "android" / "app" / "src" / "main" / "res"

web = ROOT / "public" / "app-icons"
web.mkdir(exist_ok=True)
for i in IDS:
    shutil.copy(OUT / f"{i}-180.png", web / f"{i}.png")
    shutil.copy(OUT / f"{i}-64.png", web / f"{i}-64.png")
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
# standard web icons (index.html, vite.config.ts)
shutil.copy(OUT / "default-512.png", ROOT / "public" / "icon-512-v5.png")
shutil.copy(OUT / "default-maskable-512.png", ROOT / "public" / "icon-512-maskable-v5.png")
shutil.copy(OUT / "default-192.png", ROOT / "public" / "icon-192-v5.png")
shutil.copy(OUT / "default-180.png", ROOT / "public" / "apple-touch-icon-v5.png")
shutil.copy(OUT / "default-64.png", ROOT / "public" / "favicon-64-v5.png")

# iOS asset catalog
XC = ROOT / "ios" / "App" / "App" / "Assets.xcassets"
if XC.exists():
    shutil.copy(OUT / "default-1024.png", XC / "AppIcon.appiconset" / "AppIcon-512@2x.png")
    for i in IDS:
        if i == "default":
            continue
        d = XC / f"AppIcon-{i}.appiconset"
        d.mkdir(exist_ok=True)
        shutil.copy(OUT / f"{i}-1024.png", d / f"icon-{i}-1024.png")
        (d / "Contents.json").write_text(
            '{\n  "images": [\n    {\n      "filename": "icon-%s-1024.png",\n      "idiom": "universal",\n      "platform": "ios",\n      "size": "1024x1024"\n    }\n  ],\n  "info": {\n    "author": "xcode",\n    "version": 1\n  }\n}\n' % i,
            encoding="utf-8",
        )
print("ok")
