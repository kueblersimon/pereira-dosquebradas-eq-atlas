#!/usr/bin/env python3
"""
Archive the ground heights behind the two 3D blocks of the "Why here?" page (network required).

  relief_region.json   ground and sea-floor height every ~5.5 km, Pacific to the plains east of the Andes (plate animation)
  relief_city.json     ground height every ~110 m, Cerritos to the hills east of Pereira (height-stretched geology block)

Usage: python3 scripts/fetch_relief.py
Extra dependency (not needed to rebuild the atlas): pillow.
"""

from __future__ import annotations

import io
import json
import math
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from PIL import Image

RAW = Path(__file__).resolve().parent.parent / "data" / "raw"
# One row of the city grid lies exactly on the published west-east section at 4.812 N, so the block can be sliced there
GRIDS = {
    "relief_region.json": {"bounds": (-82.4, 3.6, -72.4, 7.2), "step": 0.05, "zoom": 7, "mean": 2},
    "relief_city.json": {"bounds": (-75.90, 4.766, -75.62, 4.896), "step": 0.001, "zoom": 12, "mean": 1},
}


def tile(key: tuple[int, int, int]) -> Image.Image:
    with urllib.request.urlopen("https://s3.amazonaws.com/elevation-tiles-prod/terrarium/%d/%d/%d.png" % key, timeout=60) as r:
        return Image.open(io.BytesIO(r.read())).convert("RGB")


def grid(bounds: tuple, step: float, zoom: int, mean: int) -> dict:
    west, south, east, north = bounds
    nx, ny, n = round((east - west) / step) + 1, round((north - south) / step) + 1, 2**zoom * 256
    px = [
        (int((west + step * i + 180) / 360 * n), int((1 - math.asinh(math.tan(math.radians(south + step * j))) / math.pi) / 2 * n))
        for j in range(ny) for i in range(nx)
    ]
    around = [(a, b) for a in range(-mean, mean + 1) for b in range(-mean, mean + 1)]
    keys = sorted({(zoom, (x + a) // 256, (y + b) // 256) for x, y in px for a, b in around})
    with ThreadPoolExecutor(6) as ex:
        tiles = {k: im.load() for k, im in zip(keys, ex.map(tile, keys))}

    def height(x: int, y: int) -> float:
        r, g, b = tiles[zoom, x // 256, y // 256][x % 256, y % 256]
        return r * 256 + g + b / 256 - 32768

    elev = [round(sum(height(x + a, y + b) for a, b in around) / len(around)) for x, y in px]
    return {"bounds": bounds, "step_deg": step, "nx": nx, "ny": ny, "zoom": zoom, "averaged_px": 2 * mean + 1, "order": "rows south to north, columns west to east", "elevation_m": elev}


def main() -> None:
    for name, spec in GRIDS.items():
        doc = grid(**spec)
        (RAW / name).write_text(json.dumps(doc, separators=(",", ":")), encoding="utf-8")
        e = doc["elevation_m"]
        print(name, doc["nx"], "x", doc["ny"], min(e), max(e), (RAW / name).stat().st_size // 1024, "KB")


if __name__ == "__main__":
    main()
