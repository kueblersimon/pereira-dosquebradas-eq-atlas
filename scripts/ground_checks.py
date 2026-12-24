"""
Damage seen on the ground (SRC-074, SRC-075) and by IGAC (SRC-076), and the map that brings all sources together.

The sources count different things: buildings a city inspector called unfit, damage a gas crew saw, areas IGAC marked,
roofs a computer flagged, points satellite analysts drew. So nothing is ever added up across sources. The joint map only
says how many of them recorded heavy damage in a square, and every square keeps the separate counts.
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
from wide_damage import HOTTEST, SHIFTS_M, SOFT_FV

INSPECTED, GAS, IGAC = "SRC-074", "SRC-075", "SRC-076"
MAX_SHARED = 4  # five or more records on one spot: the stated district fits the spot in about a third of them, so it is a placeholder
VERDICTS = ("HABITABLE", "USO RESTRINGIDO", "NO HABITABLE")
GAS_HEAVY = ("Colapso total", "Daños graves o colapso parcial")
GAS_LIGHT = ("Daños leves", "Daños moderados")
FLOORS = ((1, 1), (2, 2), (3, 3), (4, 5), (6, 99))


class Points:
    def __init__(self, rows: list[dict]):
        self.rows = rows
        self.x, self.y = (np.array([float(r[k]) for r in rows]) for k in ("lon", "lat"))

    def inside(self, geom) -> np.ndarray:
        return shapely.contains_xy(geom, self.x, self.y)

    def flag(self, key: str, values) -> np.ndarray:
        return np.array([r[key] in values for r in self.rows])


class Ground:
    def __init__(self, raw: Path):
        def read(name):
            opener = gzip.open if name.endswith(".gz") else open
            with opener(raw / name, "rt", encoding="utf-8") as fh:
                return list(csv.DictReader(fh))
        placed = lambda rows: [r for r in rows if r["lon"] and int(r["shared"]) <= MAX_SHARED]
        everything = read("inspections_pereira.csv.gz")
        self.total, self.verdicts = len(everything), {v: sum(r["use"] == v for r in everything) for v in VERDICTS}
        self.inspected = Points([r for r in placed(everything) if r["use"] in VERDICTS])
        self.by_height = Points([r for r in placed(read("inspections_pereira_height.csv.gz")) if r["use"] in VERDICTS and r["floors"].isdigit() and int(r["floors"])])
        gas = read("efigas_dosquebradas.csv")
        self.gas_total = len(gas)
        self.gas = Points([r for r in gas if r["lon"] and r["damage"] in GAS_HEAVY + GAS_LIGHT + ("Sin daños visibles",)])
        self.igac = Points(read("igac_affected_areas.csv"))


def build_grid(g: Ground, experts: list[dict], wide: list[dict], impacts: list[dict]) -> dict:
    unfit, limited = g.inspected.flag("use", ("NO HABITABLE",)), g.inspected.flag("use", ("USO RESTRINGIDO",))
    heavy, light = g.gas.flag("damage", GAS_HEAVY), g.gas.flag("damage", GAS_LIGHT)
    igac = {k: g.igac.flag("class", (v,)) for k, v in (("destroyed", "Destruido"), ("affected", "Afectado"), ("unconfirmed", "Por Confirmar"))}
    drawn = Points([
        {"lon": f["geometry"]["coordinates"][0], "lat": f["geometry"]["coordinates"][1], "sure": f["properties"]["severity"] != "Possibly damaged"}
        for f in impacts if f["properties"].get("dataset") in ("copernicus_emsr916", "icube_sertit_1048") and f["properties"]["severity"] != "Road interruption"
    ])
    sure = np.array([r["sure"] for r in drawn.rows])
    out = []
    for e, w in zip(experts, wide):
        cell, pe, pw = shape(e["geometry"]), e["properties"], w["properties"]
        i, a, b, d = g.inspected.inside(cell), g.gas.inside(cell), g.igac.inside(cell), drawn.inside(cell)
        n = lambda *m: int(np.logical_and.reduce(m).sum())
        c = {
            "insp_n": n(i), "insp_unfit": n(i, unfit), "insp_limited": n(i, limited),
            "gas_n": n(a), "gas_heavy": n(a, heavy), "gas_light": n(a, light),
            "igac_destroyed": n(b, igac["destroyed"]), "igac_affected": n(b, igac["affected"]), "igac_unconfirmed": n(b, igac["unconfirmed"]),
            "pc_clear": pw["roofs_clear"] if pw["assessed"] else None, "pc_marked": pw["marked"],
            "ex_assessed": bool(pe["assessed"] or d.any()), "ex_damaged": n(d, sure), "ex_possible": n(d, ~sure),
        }
        bad = [k for k, v in (("ground", c["insp_unfit"] + c["gas_heavy"]), ("igac", c["igac_destroyed"]), ("computer", c["pc_marked"] or 0), ("experts", c["ex_damaged"])) if v]
        some = c["insp_limited"] + c["gas_light"] + c["igac_affected"] + c["ex_possible"]
        looked = [k for k, v in (("ground", c["insp_n"] + c["gas_n"]), ("igac", c["igac_destroyed"] + c["igac_affected"]), ("computer", pw["assessed"]), ("experts", c["ex_assessed"])) if v]
        level = min(3, 1 + len(bad)) if bad else 1 if some else 0 if looked else None
        used = [s for s, v in ((INSPECTED, c["insp_n"]), (GAS, c["gas_n"]), (IGAC, "igac" in looked), ("SRC-067", pw["assessed"]), ("SRC-006", c["ex_assessed"]), ("SRC-007", c["ex_damaged"] + c["ex_possible"])) if v]
        out.append({
            "type": "Feature", "geometry": e["geometry"],
            "properties": {
                "id": pe["id"].replace("GRID-", "ALL-"),
                "name": "250 m cell: no usable report" if level is None else f"250 m cell: heavy damage recorded by {len(bad)} of {len(looked)} sources",
                "category": "all_damage", "municipality": pe["municipality"],
                "confidence_tier": "satellite_unvalidated" if level is not None else "unverified_gap", "geometry_precision": "digitized_polygon",
                "cutoff_date": "2026-11-25" if c["insp_n"] else "2026-08-19", "source_ids": used or ["SRC-023"],
                "source_notes": "Sources are listed side by side and never added up, because they count different things. A pale square was looked at without a record of damage. That does not prove it is undamaged.",
                "level": level, "heavy_from": bad, "looked_by": looked, "buildings": pe["footprints"], **c,
            },
        })
    return {"type": "FeatureCollection", "name": "all_damage_grid", "features": out}


def _share(n: int, d: int) -> float | None:
    return round(100 * n / d, 1) if d >= 20 else None


def analyse(g: Ground, ctx, grid: dict, zones: dict, fv: dict, dq_zones: dict, roofs) -> dict:
    p, unfit = g.inspected, g.inspected.flag("use", ("NO HABITABLE",))

    def count(geom) -> dict:
        i, b = p.inside(geom), ctx.footprints(geom)
        n, k = int(i.sum()), int(unfit[i].sum())
        return {"inspected": n, "unfit": k, "unfit_pct": _share(k, n), "buildings": b, "unfit_per_1000": round(1000 * k / b, 1), "inspected_per_1000": round(1000 * n / b)}

    soft = unary_union([zones[z] for z in zones if fv[z] >= SOFT_FV])
    firm = unary_union(list(zones.values())).difference(soft)
    ratio = lambda a, b, key: round(count(a)[key] / count(b)[key], 1)
    # The same four districts are left out as in the computer reading, so that both tests answer the same question
    hot = sorted(ctx.comuna, key=lambda n: -(roofs.count(ctx.comuna[n])["per_1000"] or 0))[:HOTTEST]
    away = unary_union([ctx.comuna[n] for n in hot])
    moved = [ratio(*(affinity.translate(s, x / M_LON, y / M_LAT) for s in (soft, firm)), "unfit_per_1000") for m in SHIFTS_M for x in (-m, 0, m) for y in (-m, 0, m)]
    h, bad = g.by_height, g.by_height.flag("use", ("NO HABITABLE",))
    floors = np.array([int(r["floors"]) for r in h.rows])
    on = {"soft": h.inside(soft), "firm": h.inside(firm)}
    heights = []
    for lo, hi in FLOORS:
        row = {"from": lo, "to": None if hi == 99 else hi}
        for k, where in on.items():
            m = where & (floors >= lo) & (floors <= hi)
            row[k] = {"inspected": int(m.sum()), "unfit": int(bad[m].sum()), "unfit_pct": _share(int(bad[m].sum()), int(m.sum()))}
        heights.append(row)

    heavy, broken = g.gas.flag("damage", GAS_HEAVY), g.igac.flag("class", ("Destruido",))
    real = g.igac.flag("class", ("Destruido", "Afectado"))
    dq = []
    for z, geom in sorted(dq_zones.items()):
        a, b, n = g.gas.inside(geom), g.igac.inside(geom), ctx.footprints(geom)
        k = int((a & heavy).sum())
        dq.append({
            "zone": z, "buildings": n, "gas_visits": int(a.sum()), "gas_heavy": k, "gas_heavy_pct": _share(k, int(a.sum())), "gas_heavy_per_1000": round(1000 * k / n, 1),
            "igac_areas": int((b & real).sum()), "igac_destroyed": int((b & broken).sum()), "igac_per_1000": round(1000 * int((b & real).sum()) / n, 1),
            "computer_per_1000": roofs.count(geom)["per_1000"], "computer_marked": roofs.count(geom)["marked"],
        })
    cells = [f["properties"] for f in grid["features"]]
    city = lambda m: [c for c in cells if c["municipality"] == m]
    return {
        "source_ids": [INSPECTED, GAS, IGAC, "SRC-066", "SRC-077"],
        "inspections": {"total": g.total, "verdicts": g.verdicts, "placed": len(p.rows), "max_shared": MAX_SHARED, "on_map": sum(c["insp_n"] for c in cells)},
        "gas": {"total": g.gas_total, "rated": len(g.gas.rows), "heavy": int(heavy.sum()), "on_map": sum(c["gas_n"] for c in cells)},
        "igac": {m: {k: int((g.igac.inside(geom) & g.igac.flag("class", (v,))).sum()) for k, v in (("destroyed", "Destruido"), ("affected", "Afectado"), ("unconfirmed", "Por Confirmar"))} for m, geom in ctx.municipality.items()},
        "squares": {m: {"total": len(city(m)), "looked_at": sum(c["level"] is not None for c in city(m)), "heavy": sum((c["level"] or 0) >= 2 for c in city(m)), "heavy_twice": sum(c["level"] == 3 for c in city(m))} for m in ctx.municipality},
        "soil_test": {
            "soft_zones": sorted(z for z in zones if fv[z] >= SOFT_FV), "soft": count(soft), "firm": count(firm),
            "ratio_per_building": ratio(soft, firm, "unfit_per_1000"), "ratio_moved": [min(moved), max(moved)], "shift_m": max(SHIFTS_M),
            "ratio_visits": ratio(soft, firm, "inspected_per_1000"),
            "hottest_districts": hot, "without_hottest": {"soft": count(soft.difference(away)), "firm": count(firm.difference(away))},
            "ratio_without_hottest": ratio(soft.difference(away), firm.difference(away), "unfit_per_1000"),
            "by_floors": heights,
        },
        "zones": [{"zone": z, "fv": fv[z], **count(geom)} for z, geom in sorted(zones.items())],
        "dosquebradas_zones": dq,
    }
