#!/usr/bin/env python3
"""
Download the photos and the clip listed in scripts/media.py from Wikimedia Commons and store web-sized copies in data/raw/.

Needs a network, Pillow and ffmpeg. Wikimedia limits automated downloads: the script waits as long as the server asks.
Files already present are kept, so a second run only fetches what is missing.

Usage: python3 scripts/fetch_media.py
"""

from __future__ import annotations

import io
import json
import subprocess
import tempfile
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

from PIL import Image, ImageOps

from media import COMMONS

RAW = Path(__file__).resolve().parent.parent / "data" / "raw"
HEADERS = {"User-Agent": "earthquake-atlas-fetch/1.0"}
LONG_SIDE = 1600


def get(url: str) -> bytes:
    for _ in range(8):
        try:
            return urllib.request.urlopen(urllib.request.Request(url, headers=HEADERS), timeout=120).read()
        except urllib.error.HTTPError as e:
            if e.code != 429:
                raise
            wait = int(e.headers.get("Retry-After") or 60)
            print(f"  server asks for a pause of {wait} s")
            time.sleep(wait + 2)
    raise SystemExit(f"still limited: {url}")


def save_photo(data: bytes, dest: Path) -> None:
    im = ImageOps.exif_transpose(Image.open(io.BytesIO(data))).convert("RGB")
    im.thumbnail((LONG_SIDE, LONG_SIDE), Image.LANCZOS)
    im.save(dest, quality=80, optimize=True)  # drops camera data, location included


def save_clip(data: bytes, dest: Path) -> None:
    """Small silent MP4 plus one frame as preview picture."""
    with tempfile.NamedTemporaryFile(suffix=".webm") as tmp:
        tmp.write(data)
        tmp.flush()
        run = ["ffmpeg", "-v", "error", "-y", "-i", tmp.name]
        subprocess.run([*run, "-an", "-map_metadata", "-1", "-vf", "scale=960:-2", "-c:v", "libx264", "-crf", "28", "-preset", "slow", "-pix_fmt", "yuv420p", "-movflags", "+faststart", str(dest)], check=True)
        subprocess.run([*run, "-ss", "1", "-frames:v", "1", "-vf", "scale=960:-2", "-q:v", "4", str(dest.with_suffix(".jpg"))], check=True)


def main() -> int:
    for name, title in COMMONS.items():
        dest = RAW / name
        if dest.exists():
            print(f"{name}: already here")
            continue
        q = urllib.parse.urlencode({"action": "query", "format": "json", "prop": "imageinfo", "iiprop": "url|extmetadata", "titles": f"File:{title}"})
        info = next(iter(json.loads(get(f"https://commons.wikimedia.org/w/api.php?{q}"))["query"]["pages"].values()))["imageinfo"][0]
        licence = info["extmetadata"]["LicenseShortName"]["value"]
        if licence != "CC BY 4.0":
            raise SystemExit(f"{title}: licence is now {licence}, check before using")
        data = get(info["url"].split("?")[0])
        (save_clip if name.endswith(".mp4") else save_photo)(data, dest)
        print(f"{name}: {dest.stat().st_size / 1024:.0f} KB")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
