#!/usr/bin/env python3
"""
Archive Microsoft AI for Good's building damage predictions for greater Pereira under data/raw/ (network required).

  msft_damage_roofs.csv.gz   one row per roof and footprint version: lon, lat, clear, mark
  msft_damage_area.geojson   outline of the picture that was assessed

The three GeoPackages on the Humanitarian Data Exchange add up to about 100 MB, so only what the atlas uses is
kept. Their SHA-256 values are checked first, so a re-run rebuilds the same snapshot or stops.
  version  m = Microsoft footprints (used for the map), o = Overture, g = Google (both used as cross-checks)
  clear    1 if less than half of the roof was hidden by cloud
  mark     s = damaged, label "confirmed" or "ground_truth"; u = damaged, label "unsure"; empty = not marked
Extra dependencies: shapely, numpy.
"""

from __future__ import annotations

import gzip
import hashlib
import io
import os
import sqlite3
import sys
import tempfile
import urllib.request
from pathlib import Path

import shapely

RAW = Path(__file__).resolve().parent.parent / "data" / "raw"
BASE = "https://data.humdata.org/dataset/7e4d0010-e05e-40d6-8c85-10d1139571e8/resource/"
STEM = "predicted_damage_pereira_20260813-"
FILES = {
    "m": ("4ab6fcd1-b0f4-4f2e-a116-fe57b7f99dc1", STEM + "msft_footprint_reviewed_plus_google_dam_vantor_reviewed.gpkg", "d42a1ebc723baffbace1cd0baa2d2263cc6815dc90ae7763c1667d98379cdf5f"),
    "o": ("b8439db4-47ec-41c7-9e14-50daa46b7aac", STEM + "overture_no_embedding_reviewed_vantor_reviewed.gpkg", "376ef17eb5a442696f81420b06a113849bd37912acd1a06eaa5997351cc2292e"),
    "g": ("38294d4f-37da-4836-99e2-65046a3e7512", STEM + "google_open_buildings_thresh0.2_reviewed_vantor_reviewed.gpkg", "90e149caea117dc158aa8caa2d1640a71bb8dd558f1ec12ce863c9492a5f3aa3"),
}
AREA = ("5bb4056d-461b-4336-af49-e2022f1b486b", "valid_area_mask-pereira_east.geojson", "48dae0f24716e84e7d78ee424e3d0269322ce2ba25357d2d6b9944a3710259c6")
ENVELOPE = {0: 0, 1: 32, 2: 48, 3: 48, 4: 64}  # bytes of the GeoPackage envelope before the WKB


def fetch(rid: str, name: str, digest: str) -> bytes:
    with urllib.request.urlopen(f"{BASE}{rid}/download/{name}", timeout=300) as r:
        body = r.read()
    got = hashlib.sha256(body).hexdigest()
    if got != digest:
        sys.exit(f"{name} changed at the source: {got}")
    return body


def roofs(body: bytes) -> list[tuple[float, float, int, str]]:
    with tempfile.TemporaryDirectory() as tmp:
        path = os.path.join(tmp, "d.gpkg")
        Path(path).write_bytes(body)
        con = sqlite3.connect(path)
        table, geom = con.execute("select table_name, column_name from gpkg_geometry_columns").fetchone()
        rows = con.execute(f'select "{geom}", damaged, unknown_pct, review_status from "{table}" order by fid').fetchall()
        con.close()
    shapes = shapely.from_wkb([r[0][8 + ENVELOPE[(r[0][3] >> 1) & 7]:] for r in rows])
    xy = shapely.get_coordinates(shapely.centroid(shapes)).round(6)
    out = []
    for (lon, lat), (_, damaged, cloud, status) in zip(xy.tolist(), rows):
        mark = ("s" if status in ("confirmed", "ground_truth") else "u") if damaged else ""
        out.append((lon, lat, int((cloud or 0) < 0.5), mark))
    return out


def main() -> int:
    text = io.StringIO()
    text.write("version,lon,lat,clear,mark\n")
    for version, spec in FILES.items():
        rows = roofs(fetch(*spec))
        for lon, lat, clear, mark in rows:
            text.write(f"{version},{lon:.6f},{lat:.6f},{clear},{mark}\n")
        print(version, len(rows), "roofs", sum(r[3] == "s" for r in rows), "marked sure", sum(r[3] == "u" for r in rows), "unsure")
    buf = io.BytesIO()
    with gzip.GzipFile(fileobj=buf, mode="wb", mtime=0) as z:
        z.write(text.getvalue().encode())
    (RAW / "msft_damage_roofs.csv.gz").write_bytes(buf.getvalue())
    (RAW / "msft_damage_area.geojson").write_bytes(fetch(*AREA))
    print(f"wrote {len(buf.getvalue()):,} bytes")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
