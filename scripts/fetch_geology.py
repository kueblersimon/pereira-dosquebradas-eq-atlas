#!/usr/bin/env python3
"""
Archive official geology, the USGS rupture model and regional relief under data/raw/ (network required).

  sgc_agc2023_units.geojson     rock and soil units around the cities, clipped and simplified (tolerance ~45 m)
  sgc_agc2023_faults.geojson    mapped faults in the whole 3D block, simplified by up to ~45 m
  usgs_finite_fault.geojson     USGS finite-fault model of us6000tjl2, unchanged
  usgs_finite_fault.fsp         the same model with its layered Earth model, unchanged
  usgs_catalog_block.geojson    USGS catalogue, magnitude 4+, 1970 to 2026-12-22, inside the 3D block, unchanged
  slab2_block.json              USGS Slab2: top, uncertainty and thickness of the sinking plate inside the block, values unchanged
  section_profile.json          ground height every ~150 m along the west-east section through Pereira
  regional_block.json           3 km grid of elevation and surface unit for the 3D underground view

Usage: python3 scripts/fetch_geology.py [path to an already downloaded agc2023.gdb.zip]
       python3 scripts/fetch_geology.py --plate-and-section   (only the two files that need no geodatabase)
Extra dependencies (not needed to rebuild the atlas): pyogrio, shapely >= 2.1, pillow.
"""

from __future__ import annotations

import hashlib
import io
import json
import math
import sys
import tempfile
import urllib.request
from pathlib import Path

import shapely
from PIL import Image
from pyogrio.raw import read
from shapely import STRtree, from_wkb
from shapely.geometry import MultiPolygon, Point, box, mapping

RAW = Path(__file__).resolve().parent.parent / "data" / "raw"
AGC_URL = "https://www2.sgc.gov.co/MGC/Documents/Atlas_2023/agc2023.gdb.zip"
FFM_URL = "https://earthquake.usgs.gov/product/finite-fault/us6000tjl2_1/us/1786734841617/FFM.geojson"
CATALOG_URL = "https://earthquake.usgs.gov/fdsnws/event/1/query?format=geojson&starttime=1970-01-01&endtime=2026-12-23&minlatitude=3.9&maxlatitude=5.4&minlongitude=-77.1&maxlongitude=-75.2&minmagnitude=4&orderby=time"
SLAB_ITEM = "https://www.sciencebase.gov/catalog/item/5aa41473e4b0b1c392eaaf2d?format=json"
SECTION = (-75.90, -75.62, 4.812)
CITY = (-76.02, 4.55, -75.36, 5.10)
BLOCK = (-77.10, 3.90, -75.20, 5.40)
STEP_KM = 3.0
SIMPLIFY_DEG = 0.0004
ZOOM = 8


def rows(gdb: str, layer: str, bbox):
    meta, _, geoms, fields = read(gdb, layer=layer, bbox=bbox)
    for i, g in enumerate(geoms):
        yield from_wkb(g), {name: fields[j][i] for j, name in enumerate(meta["fields"])}


def clean(v):
    v = str(v).strip() if v is not None else ""
    return v or None


def rounded(geom, digits=5):
    return json.loads(json.dumps(mapping(geom)), parse_float=lambda s: round(float(s), digits))


def polygons(geom):
    return [g for g in getattr(geom, "geoms", [geom]) if g.geom_type == "Polygon"]


def write(name: str, doc: dict) -> None:
    (RAW / name).write_text(json.dumps(doc, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"{name}: {(RAW / name).stat().st_size / 1024:.0f} KB")


def build_units(gdb: str, origin: dict) -> None:
    window = box(*CITY)
    parts, attrs = [], []
    for geom, a in rows(gdb, "UC", CITY):
        for poly in polygons(shapely.make_valid(geom).intersection(window)):
            parts.append(poly)
            attrs.append((clean(a["SimboloUC"]), clean(a["Descripcion"]), clean(a["Edad"]), clean(a["UGIntegradas"])))
    # Coverage simplification moves shared borders together, so no gaps open between neighbours
    simple = shapely.coverage_simplify(parts, SIMPLIFY_DEG)
    merged: dict[tuple, list] = {}
    for poly, key in zip(simple, attrs):
        merged.setdefault(key, []).extend(polygons(poly))
    feats = [
        {"type": "Feature", "geometry": rounded(MultiPolygon(p)), "properties": dict(zip(("symbol", "description", "age", "unit"), k))}
        for k, p in sorted(merged.items(), key=lambda t: str(t[0]))
    ]
    write("sgc_agc2023_units.geojson", {"type": "FeatureCollection", **origin, "simplify_deg": SIMPLIFY_DEG, "features": feats})


def build_faults(gdb: str, origin: dict) -> None:
    window = box(*BLOCK)
    feats = []
    for geom, a in rows(gdb, "Fallas", BLOCK):
        cut = geom.intersection(window)
        if not cut.is_empty:
            feats.append({"type": "Feature", "geometry": rounded(cut.simplify(SIMPLIFY_DEG), 4), "properties": {"type": clean(a["Tipo"]), "name": clean(a["NombreFalla"])}})
    write("sgc_agc2023_faults.geojson", {"type": "FeatureCollection", **origin, "window": BLOCK, "features": feats})


def build_block(gdb: str) -> None:
    n = 2**ZOOM
    tiles: dict[tuple[int, int], Image.Image] = {}

    def elevation(lon: float, lat: float) -> int:
        fx = (lon + 180) / 360 * n * 256
        fy = (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * n * 256
        key = (int(fx) // 256, int(fy) // 256)
        if key not in tiles:
            url = f"https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{ZOOM}/{key[0]}/{key[1]}.png"
            with urllib.request.urlopen(url, timeout=60) as r:
                tiles[key] = Image.open(io.BytesIO(r.read())).convert("RGB")
        r, g, b = tiles[key].getpixel((int(fx) % 256, int(fy) % 256))
        return round(r * 256 + g + b / 256 - 32768)

    west, south, east, north = BLOCK
    nx = round((east - west) * 111.32 * math.cos(math.radians(4.65)) / STEP_KM) + 1
    ny = round((north - south) * 110.57 / STEP_KM) + 1
    units = list(rows(gdb, "UC", BLOCK))
    tree = STRtree([g for g, _ in units])
    elev, sym = [], []
    for j in range(ny):
        for i in range(nx):
            lon, lat = west + (east - west) * i / (nx - 1), south + (north - south) * j / (ny - 1)
            elev.append(elevation(lon, lat))
            hit = tree.query(Point(lon, lat), predicate="intersects")
            sym.append(clean(units[hit[0]][1]["SimboloUC"]) if len(hit) else None)
    names = sorted({s for s in sym if s})
    write("regional_block.json", {"bounds": BLOCK, "nx": nx, "ny": ny, "order": "rows south to north, columns west to east", "elevation_m": elev, "symbols": names, "symbol_index": [names.index(s) if s else -1 for s in sym]})


def build_plate() -> None:
    with urllib.request.urlopen(SLAB_ITEM, timeout=60) as r:
        files = {f["name"]: f["url"] for f in json.load(r)["files"]}
    west, south, east, north = BLOCK
    step, nx, ny = 0.05, round((east - west) / 0.05) + 1, round((north - south) / 0.05) + 1
    doc = {"source_url": SLAB_ITEM, "bounds": BLOCK, "step_deg": step, "nx": nx, "ny": ny, "order": "rows south to north, columns west to east", "source_sha256": {}}
    for key, code in (("top_km", "dep"), ("uncertainty_km", "unc"), ("thickness_km", "thk")):
        name = f"sam_slab2_{code}_02.23.18.xyz"
        with urllib.request.urlopen(files[name], timeout=120) as r:
            raw = r.read()
        doc["source_sha256"][name] = hashlib.sha256(raw).hexdigest()
        grid: list = [None] * (nx * ny)
        for line in raw.decode().splitlines():
            x, y, v = (float(c) for c in line.replace(",", " ").split()[:3])
            i, j = round((x - 360 - west) / step), round((y - south) / step)
            if 0 <= i < nx and 0 <= j < ny and not math.isnan(v):
                grid[j * nx + i] = round(abs(v), 2)
        doc[key] = grid
    write("slab2_block.json", doc)


def build_section() -> None:
    west, east, lat = SECTION
    zoom, n, count = 12, 2**12, 208
    tiles: dict[int, Image.Image] = {}
    fy = (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * n * 256
    pts = []
    for k in range(count):
        lon = west + (east - west) * k / (count - 1)
        fx = (lon + 180) / 360 * n * 256
        tx = int(fx) // 256
        if tx not in tiles:
            with urllib.request.urlopen(f"https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{zoom}/{tx}/{int(fy) // 256}.png", timeout=60) as r:
                tiles[tx] = Image.open(io.BytesIO(r.read())).convert("RGB")
        r_, g, b = tiles[tx].getpixel((int(fx) % 256, int(fy) % 256))
        pts.append([round(lon, 5), round(r_ * 256 + g + b / 256 - 32768)])
    write("section_profile.json", {"lat": lat, "zoom": zoom, "points": pts})


def main() -> None:
    build_plate()
    build_section()
    if "--plate-and-section" in sys.argv:
        return
    with urllib.request.urlopen(FFM_URL, timeout=60) as r:
        (RAW / "usgs_finite_fault.geojson").write_bytes(r.read())
    with urllib.request.urlopen(FFM_URL.replace("FFM.geojson", "complete_inversion.fsp"), timeout=60) as r:
        (RAW / "usgs_finite_fault.fsp").write_bytes(r.read())
    with urllib.request.urlopen(CATALOG_URL, timeout=90) as r:
        (RAW / "usgs_catalog_block.geojson").write_bytes(r.read())
    with tempfile.TemporaryDirectory() as td:
        path = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(td) / "agc2023.gdb.zip"
        if len(sys.argv) < 2:
            urllib.request.urlretrieve(AGC_URL, path)
        gdb = f"/vsizip/{path}/agc2023.gdb"
        origin = {"source_url": AGC_URL, "source_sha256": hashlib.sha256(path.read_bytes()).hexdigest(), "window": CITY}
        build_units(gdb, origin)
        build_faults(gdb, origin)
        build_block(gdb)


if __name__ == "__main__":
    main()
