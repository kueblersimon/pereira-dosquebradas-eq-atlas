"""
Boundary, exposure and press-inventory helpers used by normalize_and_validate.py.

Why this module exists: raw point counts say as much about where people looked, and where
buildings stand, as about where damage happened. These helpers divide by building footprints
and restrict satellite comparisons to the area the satellite analysts actually covered.
"""

from __future__ import annotations

import csv
import gzip
import html
import json
import math
import re
from pathlib import Path

import numpy as np
import shapely
from shapely import affinity
from shapely.geometry import Point, box, mapping, shape
from shapely.ops import nearest_points, unary_union

KM2 = 111.32 * 110.57 * math.cos(math.radians(4.82))
M_LON, M_LAT = 111320 * math.cos(math.radians(4.82)), 110570
GRID_M = 250
MIN_FOOTPRINTS_FOR_RATE = 20
OVERTURE = "SRC-023"

SECTORS = [
    # id, title, municipality, comuna name or barrio names, curfew, note, extra sources
    ("COM-PER-CENTRO", "Centro", "Pereira", "Centro", True, "Historic core, mixed masonry and mid-rise concrete. Collapses include Hotel Dibeni and a building on Calle 21.", ["SRC-017", "SRC-021"]),
    ("COM-PER-UNIV", "Universidad", "Pereira", "Universidad", True, "Mid- to high-rise residential area and UTP campus. Early post-quake curfew.", ["SRC-017", "SRC-021"]),
    ("COM-PER-CUBA", "Cuba", "Pereira", "Cuba", True, "Curfew was declared for 'Subcentro Cuba'; the comuna outline is used as a stand-in. The Casa de Justicia de Cuba collapsed. No satellite analysis covered this area.", ["SRC-016", "SRC-021"]),
    ("COM-PER-VSANTANA", "Villa Santana", "Pereira", "Villasantana", False, "Hillside settlements. No satellite analysis covered this area.", ["SRC-021"]),
    ("COM-PER-OLAYA", "Olaya Herrera", "Pereira", ["Olaya Herrera"], False, "Barrio with a 4-storey building reported at risk of progressive collapse (6 families).", ["SRC-017"]),
    ("COM-DQ-SMONICA", "Santa Mónica / La Pradera / Los Cámbulos", "Dosquebradas", ["Santa Monica", "La Pradera", "Los Cambulos"], False, "Dozens of structurally damaged buildings reported (La Patria). IE Fabio Vásquez Botero, declared a total loss, is in La Pradera.", ["SRC-010", "SRC-017"]),
    ("COM-DQ-FRAILES", "Valher / Mirador de Frailes", "Dosquebradas", ["Valher", "Urbanización Mirador de Frailes"], False, "Hillside-to-valley transition. Only barrios with an OpenStreetMap outline are drawn.", ["SRC-017"]),
    ("COM-DQ-ACUARELA", "Bosques de la Acuarela / La Romelia", "Dosquebradas", ["La Romelia", "La Acuarela", "Bosques de La Acuarela I", "Bosques de Acuarela Et. III", "Bosques de la Acuarela Et. IV"], False, "Northern valley. The CARDER study describes fills in this area.", ["SRC-012", "SRC-018"]),
]
COMUNA_TITLES = {"Bostón": "Boston", "El Rocio": "El Rocío", "Comuna Olímpica": "Olímpica", "Villasantana": "Villa Santana"}


class Context:
    def __init__(self, raw: Path):
        self.features = json.loads((raw / "overture_context.geojson").read_text(encoding="utf-8"))["features"]
        geo = lambda kind: [(f["properties"], shape(f["geometry"])) for f in self.features if f["properties"]["kind"] == kind]
        self.municipality = {p["name"]: g for p, g in geo("municipality")}
        self.comuna = {p["name"]: g for p, g in geo("comuna")}
        self.barrio = [(p["name"], p["municipality"], g) for p, g in geo("barrio")]
        self.street: dict[str, list] = {}
        for p, g in geo("street"):
            self.street.setdefault(p["name"], []).append(g)
        with gzip.open(raw / "overture_buildings.csv.gz", "rt", encoding="utf-8") as fh:
            rows = list(csv.DictReader(fh))
        self.bx = np.array([float(r["lon"]) for r in rows])
        self.by = np.array([float(r["lat"]) for r in rows])

    def municipality_at(self, lon: float, lat: float) -> str:
        p = Point(lon, lat)
        return next((m for m, g in self.municipality.items() if g.contains(p)), "Regional")

    def footprints(self, geom) -> int:
        return int(shapely.contains_xy(geom, self.bx, self.by).sum())

    def address(self, along: str, cross: str, metres: float, toward: str) -> tuple[float, float]:
        """Colombian nomenclature: '<along> #<cross>-<metres>' lies that far past `cross`, heading to `toward`."""
        center = Point(-75.6946, 4.8144)  # Plaza de Bolívar: street names repeat across the metro area
        road = unary_union(self.street[along])

        def corner(name: str) -> Point:
            hit = road.intersection(unary_union(self.street[name]))
            if hit.is_empty:
                raise ValueError(f"{along} does not meet {name}")
            pts = hit.geoms if hasattr(hit, "geoms") else [hit]
            return min((g.centroid for g in pts), key=center.distance)

        a, b = corner(cross), corner(toward)
        length = math.hypot((b.x - a.x) * M_LON, (b.y - a.y) * M_LAT)
        t = min(metres / length, 1.0)
        p = nearest_points(road, Point(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t))[0]
        return round(p.x, 6), round(p.y, 6)


def _geom(g) -> dict:
    m = mapping(shapely.set_precision(g.simplify(3e-5), 1e-6))
    return json.loads(json.dumps(m))


def _count(geom, pts: np.ndarray) -> int:
    return int(shapely.contains_xy(geom, pts[:, 0], pts[:, 1]).sum()) if len(pts) else 0


def point_sets(impacts: list[dict]) -> dict[str, np.ndarray]:
    sets: dict[str, list] = {"copernicus": [], "sertit": [], "ciudadanos": []}
    for f in impacts:
        p = f["properties"]
        if not f["geometry"]:
            continue
        xy = f["geometry"]["coordinates"][:2]
        if p.get("dataset") == "copernicus_emsr916" and p["severity"] != "Road interruption":
            sets["copernicus"].append(xy)
        elif p.get("dataset") == "icube_sertit_1048":
            sets["sertit"].append(xy)
        elif p.get("dataset") == "chatmap_osm":
            sets["ciudadanos"].append(xy)
    return {k: np.array(v, dtype=float) for k, v in sets.items()}


def rate(ctx: Context, geom, cop: np.ndarray) -> dict:
    n, d = ctx.footprints(geom), _count(geom, cop)
    return {"footprints": n, "copernicus_buildings": d, "per_1000": round(1000 * d / n, 1) if n >= MIN_FOOTPRINTS_FOR_RATE else None}


def build_sectors(ctx: Context, sets: dict, aoi) -> tuple[list[dict], list[dict]]:
    """Real OSM outlines for named sectors, plus every remaining Pereira comuna for context."""
    used = {s[3] for s in SECTORS if isinstance(s[3], str)}
    rows = SECTORS + [
        ("COM-PER-" + re.sub(r"[^A-Z]", "", COMUNA_TITLES.get(n, n).upper().translate(str.maketrans("ÁÉÍÓÚ", "AEIOU"))), COMUNA_TITLES.get(n, n), "Pereira", n, False, "Comuna outline from OpenStreetMap.", [])
        for n in sorted(ctx.comuna) if n not in used
    ]
    feats, table = [], []
    for fid, title, muni, ref, curfew, note, sids in rows:
        g = ctx.comuna[ref] if isinstance(ref, str) else unary_union([bg for bn, bm, bg in ctx.barrio if bn in ref and bm == muni])
        inside = g.intersection(aoi)
        covered = round(100 * inside.area / g.area)
        r = rate(ctx, inside, sets["copernicus"])
        counts = {k: _count(g, sets[k]) for k in ("copernicus", "sertit", "ciudadanos")}
        rec = {
            "id": fid, "name": title, "municipality": muni, "area_km2": round(g.area * KM2, 2), "footprints": ctx.footprints(g),
            "copernicus_aoi_pct": covered, "copernicus_per_1000": r["per_1000"] if covered >= 25 else None, "copernicus_footprints_assessed": r["footprints"],
            **counts,
        }
        if isinstance(ref, str):
            table.append(rec)
        feats.append({
            "type": "Feature",
            "geometry": _geom(g),
            "properties": {
                "id": fid, "name": f"{muni} — {title}", "category": "comuna", "municipality": muni,
                "confidence_tier": "approximate_digitized", "geometry_precision": "digitized_polygon", "cutoff_date": "2026-12-16",
                "source_ids": [OVERTURE] + sids,
                "source_notes": f"{note} Outline: OpenStreetMap via Overture Maps (community-mapped, not the official AMCO/DANE layer).",
                "curfew_zone": curfew, "summary": note,
                "building_footprints": rec["footprints"], "copernicus_aoi_pct": covered, "copernicus_per_1000": rec["copernicus_per_1000"],
                "damage_counts": {**counts, "total": sum(counts.values())},
            },
        })
    return feats, table


def build_grid(ctx: Context, sets: dict, aoi) -> list[dict]:
    dx, dy = GRID_M / M_LON, GRID_M / M_LAT
    x0, y0 = -75.78, 4.76
    ix, iy = np.floor((ctx.bx - x0) / dx).astype(int), np.floor((ctx.by - y0) / dy).astype(int)
    cells: dict[tuple[int, int], int] = {}
    for k in zip(ix.tolist(), iy.tolist()):
        cells[k] = cells.get(k, 0) + 1
    out = []
    for (cx, cy), n in sorted(cells.items()):
        if n < MIN_FOOTPRINTS_FOR_RATE:
            continue
        g = box(x0 + cx * dx, y0 + cy * dy, x0 + (cx + 1) * dx, y0 + (cy + 1) * dy)
        muni = ctx.municipality_at(g.centroid.x, g.centroid.y)
        if muni == "Regional":
            continue
        pct = round(100 * g.intersection(aoi).area / g.area)
        assessed = pct >= 50
        damaged = _count(g, sets["copernicus"])
        r = round(1000 * damaged / n, 1) if assessed else None
        out.append({
            "type": "Feature",
            "geometry": _geom(g),
            "properties": {
                "id": f"GRID-{cx:02d}-{cy:02d}",
                "name": f"250 m cell: {damaged} mapped damaged of {n} footprints" if assessed else f"250 m cell: {n} buildings, not assessed by Copernicus",
                "category": "exposure_grid", "municipality": muni,
                "confidence_tier": "satellite_unvalidated" if assessed else "unverified_gap",
                "geometry_precision": "digitized_polygon", "cutoff_date": "2026-08-19", "source_ids": ["SRC-006", OVERTURE],
                "source_notes": (
                    "Mapped damage per building footprint. Not field-validated or adjusted for height, age or material; single cells are noisy."
                    if assessed else
                    "Outside the Copernicus area: no damage points here says nothing about damage."
                ),
                "footprints": n, "copernicus_buildings": damaged, "aoi_pct": pct, "assessed": assessed, "per_1000": r,
                "citizen_reports": _count(g, sets["ciudadanos"]),
            },
        })
    return out


def zone_test(ctx: Context, zone, sets: dict, aoi) -> dict:
    """Is mapped damage per building higher inside Zone 3A, and does that survive a badly drawn zone edge?"""
    def compare(z):
        a, b = rate(ctx, z.intersection(aoi), sets["copernicus"]), rate(ctx, aoi.difference(z), sets["copernicus"])
        return a, b, round(a["per_1000"] / b["per_1000"], 2)
    inside, outside, ratio = compare(zone)
    shifts = [compare(affinity.translate(zone, x / M_LON, y / M_LAT))[2] for x in (-300, 0, 300) for y in (-300, 0, 300)]
    return {"zone": "Zona 3A", "inside": inside, "rest_of_aoi": outside, "ratio": ratio, "shift_m": 300, "ratio_min": min(shifts), "ratio_max": max(shifts)}


def coverage_summary(ctx: Context, sets: dict, aoi) -> dict:
    out = {}
    for m, g in ctx.municipality.items():
        n, a = ctx.footprints(g), ctx.footprints(g.intersection(aoi))
        out[m] = {"footprints": n, "footprints_in_copernicus_aoi": a, "footprints_unassessed": n - a, "copernicus_building_points": _count(g, sets["copernicus"])}
    out["Pereira"]["note"] = "Pereira is clipped to the study window (-75.78, 4.76, -75.61, 4.89); its rural west and south are not counted."
    return out


def flag_ambiguous_zones(zones: list, impacts: list[dict]) -> int:
    """Mark points that fall in more than one hand-drawn soil zone; returns how many."""
    n = 0
    for f in impacts:
        if f["geometry"] and sum(z.contains(shape(f["geometry"])) for z in zones) > 1:
            f["properties"]["microzone_ambiguous"] = True
            n += 1
    return n


# --------------------------------------------------------------------------- press inventory
PHYSICAL = {
    "Edificación con daño", "Edificación colapsada", "Vivienda afectada", "Escuela o colegio", "Hospital o centro de salud",
    "Patrimonio o templo", "Servicio público", "Deslizamiento", "Vía afectada", "Puente",
}
SEVERITIES = ("Colapso", "Grave", "Moderado", "Leve", "Sin evaluar")
PRIVATE = re.compile(
    r"\bfamilia\b|\brescate de\b|donde viv|músico|propiedad de|\bde (?:don|doña|la señora|el señor)\b"
    r"|\b(?:[Cc]asa|[Vv]ivienda|[Aa]partamento|[Ff]inca|[Ll]ocal|[Nn]egocio|[Tt]aller|[Tt]ienda|[Ff]erretería|[Ee]dificio)s? de (?!Justicia|Moda|Gobierno|Cultura|Eventos)(?:[A-ZÁÉÍÓÚ][a-záéíóúñ]+ ?){2,}",
)


WITHHOLD = {"P-2328"}  # names a private owner in a form the pattern misses


def build_press_inventory(raw: Path) -> dict:
    clean = lambda s: html.unescape(re.sub(r"\s+", " ", re.sub(r"<!--.*?-->|<[^>]+>", "", s))).strip()
    items, dropped = [], {"not_physical": 0, "retracted": 0, "names_withheld": 0}
    for muni, cutoff in (("Pereira", "2026-08-26"), ("Dosquebradas", "2026-08-22")):
        page = (raw / f"mapadelterremoto_{muni.lower()}.html").read_text(encoding="utf-8")
        for card in re.findall(r'<li><button aria-haspopup="dialog" class="sc-tarjeta.*?</button></li>', page, re.S):
            code, severity = re.search(r">(P-\d+)</span><span[^>]*>(.*?)</span>", card, re.S).groups()
            title = clean(re.search(r'font-semibold leading-snug"[^>]*>(.*?)</span>', card, re.S).group(1))
            kind, _, sector = clean(re.search(r'mt-0\.5 block text-\[13px\]"[^>]*>(.*?)</span>', card, re.S).group(1)).partition(" · ")
            status = re.search(r"</svg>(Confirmado|Reportado|Verificando|Descartado)<", card).group(1)
            n = re.search(r"(\d+)(?:<!-- -->)? fuentes", card)
            if status == "Descartado":
                dropped["retracted"] += 1
                continue
            if kind not in PHYSICAL or severity not in SEVERITIES:
                dropped["not_physical"] += 1
                continue
            withheld = code in WITHHOLD or bool(PRIVATE.search(title)) or (kind == "Vivienda afectada" and not title.startswith("Barrio"))
            if withheld:
                dropped["names_withheld"] += 1
                title = "Vivienda o local particular"
            items.append({
                "code": code, "municipality": muni, "severity": severity, "kind": kind, "title": title, "sector": sector or None,
                "status": status, "n_sources": int(n.group(1)) if n else 1, "withheld": withheld, "cutoff_date": cutoff,
            })
    order = {s: i for i, s in enumerate(SEVERITIES)}
    items.sort(key=lambda r: (r["municipality"] != "Pereira", order[r["severity"]], -r["n_sources"], r["code"]))
    return {
        "source_ids": ["SRC-017"], "confidence_tier": "citizen_reported", "geometry_precision": "missing_geometry",
        "note": "Press compilation from the first two weeks after the earthquake. The archive carries no coordinates. Entries are listed here, and the news layer only counts them per neighbourhood. Titles of private homes are withheld.",
        "excluded": dropped, "items": items,
    }
