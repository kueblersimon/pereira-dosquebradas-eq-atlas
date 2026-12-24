#!/usr/bin/env python3
"""
Archive what the plate animation and the zoomed-in 3D view need (network required).

  tectonics.json    today's coastline, trench, two west-east cuts through the sinking plate, Malpelo island
  city_block.json   ground height every ~450 m around Pereira and Dosquebradas
  plate_boundaries.json   edges of the plates of the whole Earth, for the first picture
  plate_motions.json      how each plate turns today, and points spread over the Earth with the plate they lie on

Usage: python3 scripts/fetch_tectonics.py [name.json ...]   (only the named files, or all of them)
Extra dependencies (not needed to rebuild the atlas): pillow, shapely.
"""

from __future__ import annotations

import hashlib
import io
import json
import math
import re
import sys
import tarfile
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from PIL import Image
from shapely.geometry import LineString, MultiPolygon, Point, Polygon, box, shape

RAW = Path(__file__).resolve().parent.parent / "data" / "raw"
SLAB_ITEM = "https://www.sciencebase.gov/catalog/item/5aa41473e4b0b1c392eaaf2d?format=json"
SLAB_FILE = "sam_slab2_dep_02.23.18.xyz"
LAND_URL = "https://registry.npmjs.org/world-atlas/-/world-atlas-2.0.2.tgz"  # Natural Earth 1:10m, public domain
PLATES_URL = "https://raw.githubusercontent.com/fraxen/tectonicplates/master/GeoJSON/PB2002_boundaries.json"  # Bird (2003), ODC-By 1.0
OUTLINES_URL = "https://raw.githubusercontent.com/fraxen/tectonicplates/master/GeoJSON/PB2002_plates.json"
# Table 1 of Argus, Gordon & DeMets (2011) as typed into the open software MintPy
MOTION_URL = "https://raw.githubusercontent.com/insarlab/MintPy/main/src/mintpy/objects/euler_pole.py"
MOTION_CODES = {"AF": "NU", "SO": "SM", "YA": "YZ"}  # names that differ between the two models
WINDOW = (-85.0, -1.5, -71.0, 10.5)
# Today's shape at the latitude of the earthquake, and north of the tear where the plate lies flatter
CUTS = {"here": 4.85, "north": 6.5}
CITY = (-75.84, 4.72, -75.56, 4.92)
ZOOM = 11


def get(url: str) -> bytes:
    with urllib.request.urlopen(url, timeout=120) as r:
        return r.read()


def topology(name: str) -> tuple[dict, str]:
    raw = get(LAND_URL)
    with tarfile.open(fileobj=io.BytesIO(raw)) as t:
        return json.load(t.extractfile(f"package/{name}.json")), hashlib.sha256(raw).hexdigest()


def rings(topo: dict) -> list:
    """Outer rings of all land areas, in degrees."""
    (sx, sy), (tx, ty) = topo["transform"]["scale"], topo["transform"]["translate"]

    def arc(i: int) -> list:
        x = y = 0
        out = []
        for dx, dy in topo["arcs"][i if i >= 0 else ~i]:
            x, y = x + dx, y + dy
            out.append((x * sx + tx, y * sy + ty))
        return out if i >= 0 else out[::-1]

    polys = (p for g in topo["objects"]["land"]["geometries"] for p in (g["arcs"] if g["type"] == "MultiPolygon" else [g["arcs"]]))
    return [r for r in ([c for i in p[0] for c in arc(i)] for p in polys) if len(r) >= 4]


def globe() -> dict:
    """Outlines of all continents, coarse, for the first picture of the plate animation."""
    topo, sha = topology("land-110m")
    return {"source": LAND_URL, "source_sha256": sha, "land": [[[round(x, 1), round(y, 1)] for x, y in r] for r in rings(topo)]}


def plates() -> dict:
    """Edges between the plates (PB2002). `pair` keeps the codes of the two neighbours."""
    raw = get(PLATES_URL)
    lines = []
    for f in json.loads(raw)["features"]:
        g, p = f["geometry"], f["properties"]
        for part in [g["coordinates"]] if g["type"] == "LineString" else g["coordinates"]:
            line = LineString([c[:2] for c in part]).simplify(0.15)
            lines.append({"pair": [p["PlateA"], p["PlateB"]], "line": [[round(x, 1), round(y, 1)] for x, y in line.coords]})
    return {"source": PLATES_URL, "source_sha256": hashlib.sha256(raw).hexdigest(), "boundaries": lines}


def motions() -> dict:
    """Turning poles of the plates (NNR-MORVEL56), read as text and never run, and points with the plate below them."""
    raw, shapes = get(MOTION_URL), get(OUTLINES_URL)
    table = raw.decode().split("NNR_MORVEL56_PMM = {")[1].split("\n}")[0]
    poles = {c: [float(a), float(b), float(w)] for c, a, b, w in re.findall(r"Tag\('(\w+)'\s*,\s*([-\d.]+)\s*,\s*([-\d.]+)\s*,\s*([-\d.]+)\)", table)}
    plates_ = [(f["properties"]["Code"], shape(f["geometry"]).buffer(0)) for f in json.loads(shapes)["features"]]
    n, points = 300, []
    for i in range(n):
        lat = math.degrees(math.asin(1 - 2 * (i + 0.5) / n))
        lon = (i * 137.50776405 + 180) % 360 - 180
        code = next((c for c, p in plates_ if p.contains(Point(lon, lat))), None)
        if code and MOTION_CODES.get(code, code) in poles:
            points.append([round(lon, 1), round(lat, 1), MOTION_CODES.get(code, code)])
    return {"source": MOTION_URL, "source_sha256": hashlib.sha256(raw).hexdigest(), "outlines": OUTLINES_URL, "outlines_sha256": hashlib.sha256(shapes).hexdigest(), "poles": poles, "points": points}


def land() -> tuple[list, list, str]:
    topo, sha = topology("land-10m")
    view, parts, malpelo = box(*WINDOW), [], None
    for ring in rings(topo):
        shp = Polygon(ring)
        c = shp.centroid
        if -82 < c.x < -81.3 and 3.7 < c.y < 4.3:
            malpelo = [round(c.x, 3), round(c.y, 3)]
        if not shp.intersects(view):
            continue
        cut = shp.buffer(0).intersection(view).simplify(0.02)
        parts += [g for g in getattr(cut, "geoms", [cut]) if g.geom_type == "Polygon" and g.area > 0.002]
    return [[[round(x, 2), round(y, 2)] for x, y in p.exterior.coords] for p in MultiPolygon(parts).geoms], malpelo, sha


def slab() -> tuple[dict, list, str]:
    url = next(f["url"] for f in json.loads(get(SLAB_ITEM))["files"] if f["name"] == SLAB_FILE)
    raw = get(url)
    rows: dict[float, list] = {}
    for line in raw.decode().splitlines():
        x, y, z = line.split(",")
        if z.strip() != "NaN" and WINDOW[1] <= float(y) <= WINDOW[3] and WINDOW[0] <= float(x) - 360 <= WINDOW[2] + 2:
            rows.setdefault(round(float(y), 2), []).append((round(float(x) - 360, 2), -float(z)))
    cuts = {k: [[x, round(z, 1)] for x, z in sorted(rows[lat])][::2] for k, lat in CUTS.items()}
    # Where the model starts, close to the trench. North of 7.5 degrees it follows another plate, so it is left out
    trench = [[min(rows[lat])[0], lat] for lat in sorted(rows) if lat <= 7.5 and abs(lat * 4 - round(lat * 4)) < 1e-6]
    return cuts, trench, hashlib.sha256(raw).hexdigest()


def city() -> dict:
    west, south, east, north = CITY
    nx, ny, n = 71, 51, 2**ZOOM
    px = lambda lon, lat: ((lon + 180) / 360 * n * 256, (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * n * 256)
    pts = [px(west + (east - west) * i / (nx - 1), south + (north - south) * j / (ny - 1)) for j in range(ny) for i in range(nx)]
    keys = sorted({(int(x) // 256, int(y) // 256) for x, y in pts})
    load = lambda k: Image.open(io.BytesIO(get(f"https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{ZOOM}/{k[0]}/{k[1]}.png"))).convert("RGB")
    with ThreadPoolExecutor(4) as ex:
        tiles = dict(zip(keys, ex.map(load, keys)))
    elev = []
    for x, y in pts:
        r, g, b = tiles[int(x) // 256, int(y) // 256].getpixel((int(x) % 256, int(y) % 256))
        elev.append(round(r * 256 + g + b / 256 - 32768))
    return {"bounds": CITY, "nx": nx, "ny": ny, "zoom": ZOOM, "order": "rows south to north, columns west to east", "elevation_m": elev}


def tectonics() -> dict:
    coast, malpelo, land_sha = land()
    cuts, trench, slab_sha = slab()
    return {
        "window": WINDOW, "land_url": LAND_URL, "land_sha256": land_sha, "slab_url": SLAB_ITEM, "slab_file": SLAB_FILE, "slab_sha256": slab_sha,
        "land": coast, "malpelo": malpelo, "trench": trench, "cut_latitudes": CUTS, "cuts": cuts,
    }


def main() -> None:
    docs = {"tectonics.json": tectonics, "city_block.json": city, "globe_land.json": globe, "plate_boundaries.json": plates, "plate_motions.json": motions}
    for name in sys.argv[1:] or docs:
        (RAW / name).write_text(json.dumps(docs[name](), separators=(",", ":")), encoding="utf-8")
        print(name, (RAW / name).stat().st_size // 1024, "KB")


if __name__ == "__main__":
    main()
