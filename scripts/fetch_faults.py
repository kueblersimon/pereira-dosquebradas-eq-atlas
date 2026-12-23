#!/usr/bin/env python3
"""
Archive mapped active faults near Pereira under data/raw/gem_active_faults_pereira.geojson.

Source: GEM Global Active Faults Database (CC BY-SA 4.0), pinned to one commit so a re-run gives the same file.
Geometry and attributes are copied unchanged; only faults passing within RADIUS_KM of Plaza de Bolivar are kept.

Usage: python3 scripts/fetch_faults.py [url]      (a file:// URL to a local clone also works)
"""

from __future__ import annotations

import json
import math
import sys
import urllib.request
from pathlib import Path

from shapely.affinity import scale
from shapely.geometry import Point, shape

COMMIT = "56816508ad92fd6846dad1163b1c8c01376a2cd1"
URL = f"https://raw.githubusercontent.com/GEMScienceTools/gem-global-active-faults/{COMMIT}/geojson/gem_active_faults_harmonized.geojson"
CENTER = (-75.6946, 4.8144)
RADIUS_KM = 60
OUT = Path(__file__).resolve().parent.parent / "data" / "raw" / "gem_active_faults_pereira.geojson"


def distance_km(geometry: dict) -> float:
    """Shortest distance from the city centre to the fault trace, on a local flat projection."""
    kx, ky = 111.32 * math.cos(math.radians(CENTER[1])), 110.57
    return scale(shape(geometry), kx, ky, origin=(0, 0)).distance(Point(CENTER[0] * kx, CENTER[1] * ky))


def main() -> None:
    with urllib.request.urlopen(sys.argv[1] if len(sys.argv) > 1 else URL, timeout=120) as r:
        db = json.load(r)
    keep = [f for f in db["features"] if f.get("geometry") and distance_km(f["geometry"]) <= RADIUS_KM]
    keep.sort(key=lambda f: f["properties"]["catalog_id"])
    doc = {"type": "FeatureCollection", "source_commit": COMMIT, "radius_km": RADIUS_KM, "features": keep}
    OUT.write_text(json.dumps(doc, indent=1, ensure_ascii=False), encoding="utf-8")
    print(f"{len(keep)} faults within {RADIUS_KM} km -> {OUT}")


if __name__ == "__main__":
    main()
