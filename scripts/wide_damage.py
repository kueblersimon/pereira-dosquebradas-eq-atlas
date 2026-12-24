"""
Damage across both cities from Microsoft AI for Good's building-by-building predictions (SRC-067).

The Copernicus and SERTIT layers cover central Pereira only. This one covers almost every building of the two
cities, but a computer made the marks from one satellite picture and only the publisher's team looked at them.
So the atlas counts only marks they did not label "unsure", shows 250 m squares and never single homes, and gives
every rate for three footprint versions.
"""

from __future__ import annotations

import csv
import gzip
import json
from pathlib import Path

import numpy as np
import shapely
from shapely import affinity
from shapely.geometry import shape
from shapely.ops import unary_union

from exposure_analysis import M_LAT, M_LON

SOURCE, IMAGE, BUILDINGS = "SRC-067", "SRC-068", "SRC-023"
VERSIONS = ("m", "o", "g")  # the first one is on the map, the others show how much the footprints matter
MIN_ROOFS = 20
SOFT_FV = 2.0  # Decree 932 factor for slow shaking. Groups the zones without looking at the damage
SHIFTS_M = (100, 300)
HOTTEST = 4


class Roofs:
    def __init__(self, raw: Path):
        with gzip.open(raw / "msft_damage_roofs.csv.gz", "rt", encoding="utf-8") as fh:
            rows = list(csv.DictReader(fh))
        self.sets = {}
        for v in VERSIONS:
            r = [x for x in rows if x["version"] == v]
            self.sets[v] = {
                "x": np.array([float(x["lon"]) for x in r]), "y": np.array([float(x["lat"]) for x in r]),
                "clear": np.array([x["clear"] == "1" for x in r]),
                "sure": np.array([x["mark"] == "s" for x in r]), "unsure": np.array([x["mark"] == "u" for x in r]),
            }
        self.area = unary_union([shape(f["geometry"]) for f in json.loads((raw / "msft_damage_area.geojson").read_text())["features"]])
        with (raw / "msft_spotcheck.csv").open(encoding="utf-8") as fh:
            self.looked_at = list(csv.DictReader(fh))

    def inside(self, geom, v: str = "m") -> np.ndarray:
        s = self.sets[v]
        return shapely.contains_xy(geom, s["x"], s["y"])

    def count(self, geom, v: str = "m") -> dict:
        s, i = self.sets[v], self.inside(geom, v)
        c = i & s["clear"]
        n, d = int(c.sum()), int((c & s["sure"]).sum())
        return {"roofs": int(i.sum()), "roofs_clear": n, "marked": d, "unsure": int((c & s["unsure"]).sum()), "per_1000": _rate(d, n)}

    def rated(self, geom) -> dict:
        """Main version plus the spread over all three."""
        got = [self.count(geom, v) for v in VERSIONS]
        rates = [g["per_1000"] for g in got if g["per_1000"] is not None]
        return {**got[0], "low": min(rates, default=None), "high": max(rates, default=None)}

    def ratio(self, a, b, v: str = "m") -> float:
        x, y = self.count(a, v), self.count(b, v)
        return (x["marked"] / x["roofs_clear"]) / (y["marked"] / y["roofs_clear"])

    def near(self, pts: np.ndarray, metres: float, which: str = "sure") -> np.ndarray:
        """For each point: is a marked roof (its middle) within `metres`?"""
        s = self.sets["m"]
        sel = s["clear"] & s[which]
        dx, dy = (pts[:, None, 0] - s["x"][sel]) * M_LON, (pts[:, None, 1] - s["y"][sel]) * M_LAT
        return (np.hypot(dx, dy) <= metres).any(axis=1)


def _rate(d: int, n: int) -> float | None:
    return round(1000 * d / n, 1) if n >= MIN_ROOFS else None


def build_grid(roofs: Roofs, cells: list[dict]) -> dict:
    """The squares of the Copernicus layer again, filled from the wider data."""
    out = []
    for f in cells:
        p, g = f["properties"], shape(f["geometry"])
        c = roofs.count(g)
        ok = c["roofs_clear"] >= MIN_ROOFS and c["roofs_clear"] >= c["roofs"] / 2
        why = None if ok else "outside_picture" if g.intersection(roofs.area).area < g.area / 2 else "cloud" if c["roofs_clear"] < c["roofs"] / 2 else "few_roofs"
        out.append({
            "type": "Feature",
            "geometry": f["geometry"],
            "properties": {
                "id": p["id"].replace("GRID-", "WIDE-"),
                "name": f"250 m cell: {c['marked']} of {c['roofs_clear']} roofs marked damaged by a computer" if ok else "250 m cell: no usable view from space",
                "category": "wide_damage", "municipality": p["municipality"],
                "confidence_tier": "satellite_unvalidated" if ok else "unverified_gap",
                "geometry_precision": "digitized_polygon", "cutoff_date": "2026-08-13", "source_ids": [SOURCE, IMAGE, BUILDINGS],
                "source_notes": (
                    "Computer prediction from one picture of 13 August 2026, looked at by the publisher's team, not checked on the ground. Marks labelled 'unsure' are not counted. Single squares are noisy."
                    if ok else "Too few roofs were visible to say anything. This does not mean undamaged."
                ),
                "assessed": ok, "why_not": why, "roofs": c["roofs"], "roofs_clear": c["roofs_clear"],
                "marked": c["marked"] if ok else None, "unsure": c["unsure"] if ok else None, "per_1000": c["per_1000"] if ok else None,
            },
        })
    return {"type": "FeatureCollection", "name": "wide_damage_grid", "features": out}


def soil_test(roofs: Roofs, soft, firm, comunas: dict) -> dict:
    """Is damage more common on soft ground? Checked by moving outlines and leaving out the worst districts."""
    hot = sorted(comunas, key=lambda n: -(roofs.count(comunas[n])["per_1000"] or 0))[:HOTTEST]
    away = unary_union([comunas[n] for n in hot])
    calm = [roofs.ratio(soft.difference(away), firm.difference(away), v) for v in VERSIONS]
    versions = [roofs.ratio(soft, firm, v) for v in VERSIONS]
    moved = []
    for m in SHIFTS_M:
        for x in (-m, 0, m):
            for y in (-m, 0, m):
                moved.append(roofs.ratio(*(affinity.translate(g, x / M_LON, y / M_LAT) for g in (soft, firm))))
    r1 = lambda v: round(v, 1)
    return {
        "soft": roofs.count(soft), "firm": roofs.count(firm),
        "ratio": r1(versions[0]), "ratio_versions": [r1(min(versions)), r1(max(versions))],
        "shift_m": max(SHIFTS_M), "ratio_moved": [r1(min(moved)), r1(max(moved))],
        "hottest_districts": hot, "hottest_marked": roofs.count(away)["marked"], "ratio_without_hottest": r1(calm[0]), "ratio_without_hottest_versions": [r1(min(calm)), r1(max(calm))],
        "without_hottest": {"soft": roofs.count(soft.difference(away)), "firm": roofs.count(firm.difference(away))},
    }


def by_decree(roofs: Roofs, zones: dict, fv: dict, comunas: dict) -> dict:
    picked = sorted(z for z in zones if fv[z] >= SOFT_FV)
    soft = unary_union([zones[z] for z in picked])
    test = soil_test(roofs, soft, unary_union(list(zones.values())).difference(soft), comunas)
    return {"soft_zones": picked, "rule": f"Decree 932 factor Fv of at least {SOFT_FV:g}", **test}


def by_city_label(roofs: Roofs, raw: Path, comunas: dict) -> dict:
    """The same test on the city's newer, finer map (SRC-073), which names each zone hard, firm or soft itself."""
    zones = {f["properties"]["ZRS_Code"]: (f["properties"]["ZRS"], shape(f["geometry"]).buffer(0)) for f in json.loads((raw / "pereira_ground_response_zones.geojson").read_text(encoding="utf-8"))["features"]}
    kind = lambda label: "mixed" if label.endswith("Firme-Blando") else "soft" if label.endswith("Blando") else "firm"
    groups = {k: unary_union([g for label, g in zones.values() if kind(label) == k]) for k in ("soft", "firm")}
    return {
        "source_id": "SRC-073", "zones": [{"zone": z, "label": label, "kind": kind(label), **roofs.rated(g)} for z, (label, g) in sorted(zones.items())],
        **soil_test(roofs, groups["soft"], groups["firm"].difference(groups["soft"]), comunas),
    }


def analyse(roofs: Roofs, raw: Path, ctx, grid: dict, experts: list[bool], sets: dict, severity: dict, zones: dict, fv: dict, dq_zones: dict, comuna_titles: dict, news: list[dict], aoi) -> dict:
    cities = {}
    for m, g in ctx.municipality.items():
        seen = unary_union([shape(f["geometry"]) for f in grid["features"] if f["properties"]["assessed"] and f["properties"]["municipality"] == m])
        n = ctx.footprints(g)
        cities[m] = {**roofs.rated(g), "buildings": n, "buildings_in_assessed_squares": ctx.footprints(seen), "covered_pct": round(100 * ctx.footprints(seen) / n)}
    dq_city = ctx.municipality["Dosquebradas"]
    places = []
    for f in news:
        if not f["geometry"]:
            continue
        x, y = f["geometry"]["coordinates"][:2]
        r = roofs.count(affinity.scale(shapely.Point(x, y).buffer(1, 32), 250 / M_LON, 250 / M_LAT))
        if r["per_1000"] is not None:
            places.append({"name": f["properties"]["name"], "municipality": f["properties"]["municipality"], "xy": [x, y], **r})
    places.sort(key=lambda p: -p["per_1000"])
    top_dq = next(p for p in places if p["municipality"] == "Dosquebradas")
    near_top = affinity.scale(shapely.Point(*top_dq["xy"]).buffer(1, 32), 500 / M_LON, 500 / M_LAT)
    # Fill (zone 5) lies on top of the others, as in Pereira, so each roof counts once
    dq = {z: (g if z == "5" else g.difference(dq_zones["5"])).intersection(dq_city) for z, g in dq_zones.items()}
    pts = {"sertit_destroyed": severity["Destroyed"], "sertit_damaged": severity["Damaged"], "copernicus": sets["copernicus"]}
    s = roofs.sets["m"]
    both = np.vstack([sets["copernicus"], sets["sertit"]])
    mine = roofs.inside(aoi) & s["clear"] & s["sure"]
    d = np.hypot((s["x"][mine][:, None] - both[:, 0]) * M_LON, (s["y"][mine][:, None] - both[:, 1]) * M_LAT).min(axis=1)
    look = {k: {q: sum(r["mark"] == m and r["seen"] == q for r in roofs.looked_at) for q in ("rubble", "unclear", "nothing")} for k, m in (("sure", "s"), ("unsure", "u"), ("not_marked", ""))}
    return {
        "source_ids": [SOURCE, IMAGE, "SRC-066", "SRC-073", "SRC-011", "SRC-012"],
        "picture_date": "2026-08-13",
        "squares": {
            "total": len(grid["features"]), "experts": sum(experts), "computer": sum(f["properties"]["assessed"] for f in grid["features"]),
            "new": sum(f["properties"]["assessed"] and not e for f, e in zip(grid["features"], experts)),
        },
        "cities": cities,
        "soil": {
            "Pereira": [{"zone": z, "fv": fv[z], **roofs.rated(g)} for z, g in sorted(zones.items())],
            "Dosquebradas": [{"zone": z, **roofs.rated(g)} for z, g in sorted(dq.items())],
        },
        "soil_test": by_decree(roofs, zones, fv, ctx.comuna),
        "soil_test_fine": by_city_label(roofs, raw, ctx.comuna),
        "dosquebradas_hotspot": {"name": top_dq["name"], "radius_m": 500, "marked": roofs.count(near_top)["marked"], "marked_in_city": cities["Dosquebradas"]["marked"], "zones": {z: roofs.count(g.intersection(near_top))["marked"] for z, g in sorted(dq.items())}, "zone_rates_without": {z: roofs.count(g.difference(near_top))["per_1000"] for z, g in sorted(dq.items())}},
        "districts": sorted(({"name": comuna_titles.get(n, n), **roofs.rated(g)} for n, g in ctx.comuna.items()), key=lambda r: -r["per_1000"]),
        "news_places": [{k: p[k] for k in ("name", "municipality", "roofs_clear", "marked", "per_1000")} for p in places],
        "checks": {
            "distance_m": 20,
            "found_of_expert_points": {k: {"points": len(v), "near_a_mark": int(roofs.near(v, 20).sum())} for k, v in pts.items()},
            "marks_in_expert_area": {"marks": int(mine.sum()), "near_an_expert_point": int((d <= 20).sum())},
            "our_look": look,
        },
    }
