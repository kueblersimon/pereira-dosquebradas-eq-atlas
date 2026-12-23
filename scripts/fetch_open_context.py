#!/usr/bin/env python3
"""
Archive open geographic context for the atlas under data/raw/ (network required).

  overture_context.geojson       municipal boundaries, comunas, selected barrios, Rio Otun, a few streets
  overture_buildings.csv.gz      building-footprint centroids (lon, lat, footprint m2, contributing dataset)
  overture_places.json           middle of each neighbourhood named in the news layer (alone: --places)
  terrain_transect.json          elevations sampled from AWS Terrain Tiles along a Cuba-Centro-Dosquebradas line

The Overture release is pinned so that a re-run reproduces the archived snapshot.
Extra dependencies (not needed to rebuild the atlas): pyarrow, shapely, pillow.
"""

from __future__ import annotations

import csv
import gzip
import hashlib
import io
import json
import math
import os
import sys
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from urllib.parse import urlparse

import pyarrow.compute as pc
import pyarrow.fs as pafs
import pyarrow.parquet as pq
from PIL import Image
from shapely import wkb
from shapely.geometry import box, mapping

RAW = Path(__file__).resolve().parent.parent / "data" / "raw"
RELEASE = "2026-12-16.0"
BBOX = (-75.78, 4.76, -75.61, 4.89)
STREET_BOX = box(-75.700, 4.808, -75.685, 4.819)
STREETS = {"Carrera 7", "Carrera 8", "Calle 15", "Calle 16", "Calle 21"}
COMUNAS = {
    "Centro", "Bostón", "Universidad", "Villavicencio", "Río Otún", "San Nicolás", "El Jardín", "Oriente",
    "Villasantana", "Cuba", "San Joaquín", "El Oso", "Perla del Otún", "Consota", "El Rocio", "El Poblado",
    "Ferrocarril", "Comuna Olímpica",
}
# (name, municipality) of barrios used to outline the named Dosquebradas / Olaya sectors
BARRIOS = {
    ("Olaya Herrera", "Pereira"), ("Santa Monica", "Dosquebradas"), ("La Pradera", "Dosquebradas"),
    ("Los Cambulos", "Dosquebradas"), ("Valher", "Dosquebradas"), ("Urbanización Mirador de Frailes", "Dosquebradas"),
    ("La Romelia", "Dosquebradas"), ("La Acuarela", "Dosquebradas"), ("Bosques de La Acuarela I", "Dosquebradas"),
    ("Bosques de Acuarela Et. III", "Dosquebradas"), ("Bosques de la Acuarela Et. IV", "Dosquebradas"),
}
TRANSECT = [("Cuba", -75.7391, 4.8044), ("Plaza de Bolívar", -75.6946, 4.8144), ("Santa Mónica", -75.6793, 4.8246), ("La Romelia", -75.6557, 4.8562)]
TERRAIN_ZOOM = 13


def s3() -> pafs.S3FileSystem:
    kw = {}
    proxy = urlparse(os.environ.get("HTTPS_PROXY") or os.environ.get("https_proxy") or "")
    if proxy.hostname:
        kw["proxy_options"] = {"scheme": proxy.scheme or "http", "host": proxy.hostname, "port": proxy.port}
    return pafs.S3FileSystem(anonymous=True, region="us-west-2", connect_timeout=20, request_timeout=60, **kw)


def read_type(fs, theme: str, kind: str) -> list[dict]:
    base = f"overturemaps-us-west-2/release/{RELEASE}/theme={theme}/type={kind}/"
    x0, y0, x1, y1 = BBOX

    def scan(path: str) -> list[dict]:
        pf = pq.ParquetFile(fs.open_input_file(path))
        md = pf.metadata
        names = [md.schema.column(i).path for i in range(md.num_columns)]
        ix = {k: names.index(f"bbox.{k}") for k in ("xmin", "xmax", "ymin", "ymax")}
        groups = []
        for g in range(md.num_row_groups):
            st = {k: md.row_group(g).column(i).statistics for k, i in ix.items()}
            if st["xmin"].min <= x1 and st["xmax"].max >= x0 and st["ymin"].min <= y1 and st["ymax"].max >= y0:
                groups.append(g)
        if not groups:
            return []
        cols = [c for c in ("id", "geometry", "bbox", "names", "subtype", "sources") if c in pf.schema_arrow.names]
        t = pf.read_row_groups(groups, columns=cols).combine_chunks()
        b = t["bbox"].chunk(0)
        keep = pc.and_(
            pc.and_(pc.less_equal(b.field("xmin"), x1), pc.greater_equal(b.field("xmax"), x0)),
            pc.and_(pc.less_equal(b.field("ymin"), y1), pc.greater_equal(b.field("ymax"), y0)),
        )
        return t.filter(keep).to_pylist()

    files = [f.path for f in fs.get_file_info(pafs.FileSelector(base)) if f.size]
    with ThreadPoolExecutor(12) as ex:
        rows = [r for part in ex.map(scan, files) for r in part]
    for r in rows:
        r["geom"] = wkb.loads(r.pop("geometry"))
        r["name"] = (r.get("names") or {}).get("primary")
        r["dataset"] = r["sources"][0]["dataset"]
        r["license"] = r["sources"][0].get("license")
    return sorted(rows, key=lambda r: r["id"])


def round_coords(o):
    if isinstance(o, (list, tuple)):
        return [round(v, 6) if isinstance(v, float) else round_coords(v) for v in o]
    return o


def feature(r: dict, kind: str, geom=None) -> dict:
    g = mapping(geom if geom is not None else r["geom"])
    return {
        "type": "Feature",
        "geometry": {"type": g["type"], "coordinates": round_coords(g["coordinates"])},
        "properties": {"kind": kind, "name": r["name"], "overture_id": r["id"], "dataset": r["dataset"], "license": r["license"]},
    }


def build_context(fs) -> None:
    area = box(*BBOX)
    div = read_type(fs, "divisions", "division_area")
    muni = {r["name"]: r for r in div if r["subtype"] == "county" and r["name"] in ("Pereira", "Dosquebradas")}
    feats = [feature(r, "municipality", r["geom"].intersection(area)) for _, r in sorted(muni.items())]
    # OSM holds two Cuba / San Nicolás outlines; the locality-level one is the comuna.
    comunas: dict[str, dict] = {}
    for sub in ("macrohood", "locality"):
        comunas.update({r["name"]: r for r in div if r["subtype"] == sub and r["name"] in COMUNAS})
    feats += [feature(r, "comuna") for _, r in sorted(comunas.items())]
    for r in div:
        if r["subtype"] == "neighborhood":
            owner = next((m for m, mr in muni.items() if mr["geom"].contains(r["geom"].centroid)), None)
            if (r["name"], owner) in BARRIOS:
                f = feature(r, "barrio")
                f["properties"]["municipality"] = owner
                feats.append(f)
    feats += [feature(r, "river") for r in read_type(fs, "base", "water") if r["name"] == "Río Otún" and r["geom"].geom_type == "LineString"]
    feats += [
        feature(r, "street") for r in read_type(fs, "transportation", "segment")
        if r["name"] in STREETS and r["geom"].intersects(STREET_BOX)
    ]
    doc = {"type": "FeatureCollection", "name": "overture_context", "release": RELEASE, "bbox": BBOX, "features": feats}
    (RAW / "overture_context.geojson").write_text(json.dumps(doc, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print("context features:", len(feats))


def build_places(fs) -> None:
    """Middle of the neighbourhoods named in news reports. A name that means two different places in one city is refused."""
    global BBOX
    from news_reports import PLACES

    keep, BBOX = BBOX, (-75.92, 4.62, -75.52, 4.93)
    muni = {r["name"]: r["geom"] for r in read_type(fs, "divisions", "division_area") if r["subtype"] == "county" and r["name"] in ("Pereira", "Dosquebradas")}
    rows = [r for kind in ("division_area", "division") for r in read_type(fs, "divisions", kind) if r["subtype"] in ("neighborhood", "macrohood", "locality")]
    BBOX, out = keep, []
    for city, name in sorted({(m, n) for (m, _), n in PLACES.items()}):
        hits = [r for r in rows if r["name"] == name and muni[city].contains(r["geom"].centroid)]
        if not hits:
            raise SystemExit(f"{name} ({city}) is not in the open map")
        pts = [r["geom"].centroid for r in hits]
        spread = max(math.hypot((p.x - pts[0].x) * 110.9, (p.y - pts[0].y) * 110.6) for p in pts)
        if spread > 0.85:
            raise SystemExit(f"{name} ({city}) stands for places {spread:.1f} km apart")
        out.append({"municipality": city, "name": name, "lon": round(pts[0].x, 5), "lat": round(pts[0].y, 5), "overture_id": hits[0]["id"], "dataset": hits[0]["dataset"], "license": hits[0]["license"]})
    (RAW / "overture_places.json").write_text(json.dumps({"release": RELEASE, "places": out}, ensure_ascii=False, indent=0), encoding="utf-8")
    print("places:", len(out))


def build_buildings(fs) -> None:
    m2 = 111320 * 110570 * math.cos(math.radians(4.82))
    buf = io.StringIO()
    w = csv.writer(buf, lineterminator="\n")
    w.writerow(["lon", "lat", "area_m2", "dataset"])
    rows = read_type(fs, "buildings", "building")
    for r in rows:
        c = r["geom"].centroid
        w.writerow([f"{c.x:.6f}", f"{c.y:.6f}", round(r["geom"].area * m2), r["dataset"]])
    with (RAW / "overture_buildings.csv.gz").open("wb") as fh, gzip.GzipFile(fileobj=fh, mode="wb", mtime=0, filename="") as gz:
        gz.write(buf.getvalue().encode())
    print("buildings:", len(rows))


def build_terrain() -> None:
    n = 2**TERRAIN_ZOOM
    tiles: dict[tuple[int, int], Image.Image] = {}
    hashes: dict[str, str] = {}

    def px(x: int, y: int) -> float:
        key = (x // 256, y // 256)
        if key not in tiles:
            url = f"https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{TERRAIN_ZOOM}/{key[0]}/{key[1]}.png"
            data = urllib.request.urlopen(url, timeout=30).read()
            hashes[url] = hashlib.sha256(data).hexdigest()
            tiles[key] = Image.open(io.BytesIO(data)).convert("RGB")
        r, g, b = tiles[key].getpixel((x % 256, y % 256))
        return r * 256 + g + b / 256 - 32768

    def elev(lon: float, lat: float) -> float:
        fx = (lon + 180) / 360 * n * 256 - 0.5
        fy = (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * n * 256 - 0.5
        x, y = int(fx), int(fy)
        dx, dy = fx - x, fy - y
        return (px(x, y) * (1 - dx) + px(x + 1, y) * dx) * (1 - dy) + (px(x, y + 1) * (1 - dx) + px(x + 1, y + 1) * dx) * dy

    pts, marks, total = [], [{"name": TRANSECT[0][0], "km": 0.0}], 0.0
    for (_, ax, ay), (bn, bx, by) in zip(TRANSECT, TRANSECT[1:]):
        length = math.hypot((bx - ax) * 111.32 * math.cos(math.radians(4.82)), (by - ay) * 110.57)
        steps = round(length / 0.03)
        for i in range(steps):
            t = i / steps
            lon, lat = ax + (bx - ax) * t, ay + (by - ay) * t
            pts.append([round(total + length * t, 3), round(lon, 6), round(lat, 6), round(elev(lon, lat), 1)])
        total += length
        marks.append({"name": bn, "km": round(total, 3)})
    pts.append([round(total, 3), TRANSECT[-1][1], TRANSECT[-1][2], round(elev(*TRANSECT[-1][1:]), 1)])
    doc = {"zoom": TERRAIN_ZOOM, "columns": ["km", "lon", "lat", "elevation_m"], "waypoints": marks, "points": pts, "tiles_sha256": dict(sorted(hashes.items()))}
    (RAW / "terrain_transect.json").write_text(json.dumps(doc, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print("transect points:", len(pts), "km:", round(total, 2))


if __name__ == "__main__":
    fs = s3()
    build_places(fs)
    if "--places" in sys.argv:
        raise SystemExit(0)
    build_context(fs)
    build_buildings(fs)
    build_terrain()
