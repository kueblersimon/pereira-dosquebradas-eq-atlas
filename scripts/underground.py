"""
Geology, faults and the rupture model: turns the archived raw files into map layers and the 3D underground view.

Used by normalize_and_validate.py. Pure functions of data/raw/, no network.
"""

from __future__ import annotations

import json
import math
from datetime import UTC, datetime
from pathlib import Path

from shapely.affinity import scale
from shapely.geometry import LineString, Point, shape

PEREIRA = (-75.6946, 4.8144)
KY = 110.57
KX = 111.32 * math.cos(math.radians(PEREIRA[1]))

# Eight plain-language groups. The original symbol, description and age stay on every feature.
GROUPS = {
    "flow": ("#E7B04C", "Old volcanic mudflows and debris", "Antiguos flujos de lodo y escombros volcánicos"),
    "ash": ("#D9853B", "Volcanic ash and pumice", "Ceniza volcánica y pómez"),
    "loose": ("#F2E2A0", "Loose river, lake and slope deposits", "Depósitos sueltos de ríos, lagos y laderas"),
    "lava": ("#8C5A4A", "Younger lava", "Lava más joven"),
    "layers": ("#B9C48A", "Old layers of sandstone and mudstone", "Capas antiguas de arenisca y lodolita"),
    "seafloor": ("#7FA58C", "Old sea-floor lava (basalt)", "Lava antigua del fondo marino (basalto)"),
    "magma": ("#C58FA8", "Magma that cooled underground", "Magma que se enfrió bajo tierra"),
    "reshaped": ("#9A8FBF", "Rock reshaped by heat and pressure", "Roca transformada por calor y presión"),
}


def group_of(symbol: str | None) -> str | None:
    """Maps an atlas symbol (age-kind, for example Q-vc or K2-Vm) to one of the plain groups."""
    if not symbol or "-" not in symbol:
        return None  # reservoirs carry a name instead of a symbol
    age, kind = symbol.rsplit("-", 1)
    if kind == "vc":
        return "flow"
    if kind == "p":
        return "ash"
    if kind in ("Vi",) or symbol == "n8-Hi":
        return "lava"
    if kind in ("Vm", "VCm"):
        return "seafloor"
    if kind[0] == "S" or kind == "VCc":
        return "layers"
    if kind[0] in "PH" or kind == "Mag":
        return "magma"
    if kind[0] == "M":
        return "reshaped"
    if age.startswith("Q"):
        return "loose"
    raise ValueError(f"No plain group for geology symbol {symbol!r}")


def load(raw: Path, name: str) -> dict:
    return json.loads((raw / name).read_text(encoding="utf-8"))


def nearest(geometry: dict, lon: float, lat: float) -> tuple[float, float]:
    """Distance in km from a point to a line, and the east-west offset of the nearest point on it."""
    line = scale(shape(geometry), KX, KY, origin=(0, 0))
    here = Point(lon * KX, lat * KY)
    on = line.interpolate(line.project(here)) if line.geom_type == "LineString" else min(
        (g.interpolate(g.project(here)) for g in line.geoms), key=here.distance
    )
    return here.distance(on), on.x - here.x


def first(v: str | None) -> float | None:
    return float(v.strip("()").split(",")[0]) if v else None


def build_faults(raw: Path, source: tuple[float, float, float]) -> dict:
    """Active faults (GEM) and every fault on the official 1:500,000 map (SGC), with the tilt test for the active ones."""
    lon, lat, depth = source
    feats = []
    for f in load(raw, "gem_active_faults_pereira.geojson")["features"]:
        p = f["properties"]
        base = p["name"].replace("_", " ").title().removesuffix(" Fault")
        km, dx = nearest(f["geometry"], lon, lat)
        feats.append({
            "geometry": f["geometry"],
            "properties": {
                "id": f"FAULT-{p['catalog_id'].replace('_', '-')}",
                "name": f"{base} Fault",
                "name_es": f"Falla {base.replace('Ibague', 'Ibagué')}",
                "cutoff_date": "2021-06-24",
                "source_ids": ["SRC-025"],
                "source_notes": f"{p['catalog_name']} record {p['catalog_id']} in the GEM database. Regional trace: do not use it at street scale.",
                "catalog": "gem_active",
                "slip_type": p.get("slip_type"),
                "slip_rate_mm_yr": first(p.get("net_slip_rate")),
                "dip_deg": first(p.get("average_dip")),
                "dip_dir": p.get("dip_dir"),
                "lower_depth_km": first(p.get("lower_seis_depth")),
                "epicentre_km": round(km, 1),
                "needed_dip_deg": round(math.degrees(math.atan2(depth, km))),
                "needed_dip_dir": "W" if dx > 0 else "E",
            },
        })
    for i, f in enumerate(load(raw, "sgc_agc2023_faults.geojson")["features"], 1):
        kind, name = f["properties"]["type"], f["properties"]["name"]
        base = name.removeprefix("Falla de ").removeprefix("Falla del ") if name else None
        feats.append({
            "geometry": f["geometry"],
            "properties": {
                "id": f"FAULT-SGC-{i:03d}",
                "name": f"{base} Fault" if base else "Unnamed fault",
                "name_es": name or "Falla sin nombre",
                "cutoff_date": "2022-03-31",
                "source_ids": ["SRC-026"],
                "source_notes": f"Atlas Geológico de Colombia 2023, 1:500,000, type '{kind}'. The atlas does not state here whether the fault is active, how it tilts or how deep it goes. Do not use it at street scale.",
                "catalog": "sgc_mapped",
                "fault_type": kind,
                "covered": "cubierta" in kind,
            },
        })
    for f in feats:
        f["type"] = "Feature"
        f["properties"].update({
            "category": "fault_context", "municipality": "Regional", "confidence_tier": "approximate_digitized", "geometry_precision": "digitized_line",
            "distance_km": round(nearest(f["geometry"], *PEREIRA)[0], 1),
        })
    return {"type": "FeatureCollection", "name": "active_faults", "features": sorted(feats, key=lambda x: (x["properties"]["catalog"], x["properties"]["distance_km"]))}


def build_units(raw: Path) -> dict:
    feats = []
    for i, f in enumerate(load(raw, "sgc_agc2023_units.geojson")["features"], 1):
        p = f["properties"]
        g = group_of(p["symbol"])
        color, en, es = GROUPS[g]
        feats.append({
            "type": "Feature",
            "geometry": f["geometry"],
            "properties": {
                "id": f"GEO-{i:03d}", "name": en, "name_es": es,
                "category": "geology", "municipality": "Regional", "confidence_tier": "approximate_digitized", "geometry_precision": "digitized_polygon",
                "cutoff_date": "2022-03-31", "source_ids": ["SRC-026"],
                "source_notes": "Atlas Geológico de Colombia 2023, 1:500,000. At this scale a pen line is about 250 m wide. Borders were simplified by up to about 45 m. Thin covers such as the volcanic ash on top of Pereira are not drawn at this scale.",
                "group": g, "color": color, "symbol": p["symbol"], "unit": p["unit"], "age": p["age"], "description": p["description"],
            },
        })
    return {"type": "FeatureCollection", "name": "geology_units", "features": feats}


# Depth in metres to the base of the old volcanic debris along the section. "low" to "high" is the range the source gives;
# high None means the base was not reached. West and east limits are approximate, because the sources name areas, not lines.
SECTION_ANCHORS = [
    {"id": "cerritos", "from": -75.90, "to": -75.79, "low": 40, "high": 750, "source": "SRC-030"},
    {"id": "olimpica", "from": -75.758, "to": -75.754, "low": 150, "high": 220, "source": "SRC-011"},
    {"id": "airport", "from": -75.746, "to": -75.726, "low": 40, "high": 70, "source": "SRC-011"},
    {"id": "centro", "from": -75.704, "to": -75.684, "low": 150, "high": None, "source": "SRC-011"},
    {"id": "santana", "from": -75.672, "to": -75.659, "low": 8, "high": 22, "source": "SRC-011"},
]


def build_section(raw: Path) -> dict:
    """West-east cut through Pereira: height and surface unit are data, everything below comes from SECTION_ANCHORS."""
    prof = load(raw, "section_profile.json")
    lat, pts = prof["lat"], prof["points"]
    line = LineString([(pts[0][0], lat), (pts[-1][0], lat)])
    strips = []
    for f in load(raw, "sgc_agc2023_units.geojson")["features"]:
        cut = shape(f["geometry"]).intersection(line)
        for g in getattr(cut, "geoms", [cut]):
            if g.geom_type == "LineString" and not g.is_empty:
                xs = [c[0] for c in g.coords]
                strips.append({"from": round(min(xs), 4), "to": round(max(xs), 4), "group": group_of(f["properties"]["symbol"]), "symbol": f["properties"]["symbol"]})
    strips.sort(key=lambda s: s["from"])
    rock = next(s for s in strips if s["group"] == "magma")
    return {"source_ids": ["SRC-011", "SRC-024", "SRC-026", "SRC-030"], "lat": lat, "points": pts, "strips": strips, "rock_from": rock["from"], "anchors": SECTION_ANCHORS}


def build_plate(raw: Path, lon: float, lat: float) -> dict:
    """Top of the sinking plate (USGS Slab2), thinned to 0.1 degrees, and its values at the epicentre."""
    s = load(raw, "slab2_block.json")
    w, south = s["bounds"][:2]
    fx, fy = (lon - w) / s["step_deg"], (lat - south) / s["step_deg"]
    i, j = int(fx), int(fy)
    a, b = fx - i, fy - j
    at = lambda k: sum(s[k][(j + q) * s["nx"] + i + p] * (a if p else 1 - a) * (b if q else 1 - b) for p in (0, 1) for q in (0, 1))
    cols, rws = range(0, s["nx"], 2), range(0, s["ny"], 2)
    pick = [s["top_km"][r * s["nx"] + c] for r in rws for c in cols]
    return {
        "bounds": [w, south, round(w + cols[-1] * s["step_deg"], 2), round(south + rws[-1] * s["step_deg"], 2)], "nx": len(cols), "ny": len(rws),
        "top_km": [None if v is None else round(v, 1) for v in pick],
        "at_start": {"top_km": round(at("top_km")), "uncertainty_km": round(at("uncertainty_km")), "thickness_km": round(at("thickness_km"))},
    }


def build_underground(raw: Path, event: dict) -> dict:
    """Everything the 3D view draws: relief with surface geology, and the USGS rupture model with slip and timing."""
    block = load(raw, "regional_block.json")
    keys = list(GROUPS)
    by_symbol = [keys.index(g) if (g := group_of(s)) else -1 for s in block["symbols"]]
    model = load(raw, "usgs_finite_fault.geojson")
    patches = []
    for f in model["features"]:
        p, ring = f["properties"], f["geometry"]["coordinates"][0][:4]
        patches.append({"c": [[round(x, 4), round(y, 4), round(z / 1000, 1)] for x, y, z in ring], "slip": round(p["slip"], 2), "t": round(p["trup"], 1), "m": p["sf_moment"]})
    total = sum(p["m"] for p in patches)
    mid = lambda p: sum(c[2] for c in p["c"]) / 4
    main = [p for p in patches if 88 <= mid(p) <= 111]
    timed, run, marks = sorted(patches, key=lambda p: p["t"]), 0.0, {}
    for p in timed:
        run += p["m"]
        for q in (0.05, 0.95):
            if run >= q * total:
                marks.setdefault(q, p["t"])
    strongest = max(patches, key=lambda p: p["slip"])
    slon, slat = (sum(c[i] for c in strongest["c"]) / 4 for i in (0, 1))

    # Base of the crust in the layered Earth model USGS used for this rupture
    layers = []
    for line in (raw / "usgs_finite_fault.fsp").read_text(encoding="utf-8").splitlines():
        cols = line.strip("% ").split()
        if len(cols) == 6:
            try:
                layers.append([float(c) for c in cols])
            except ValueError:
                pass
    crust = next(r[0] for r in layers if r[1] >= 7.9)

    # Earlier earthquakes: the deep ones line up along the sinking plate
    olon, olat, odep = event["geometry"]["coordinates"]
    quakes = []
    for f in load(raw, "usgs_catalog_block.geojson")["features"]:
        x, y, z = f["geometry"]["coordinates"]
        when = datetime.fromtimestamp(f["properties"]["time"] / 1000, UTC).date().isoformat()
        if f["id"] == event["id"] or z is None:
            continue
        quakes.append({"p": [round(x, 3), round(y, 3), round(z)], "mag": f["properties"]["mag"], "date": when,
                       "km": round(math.dist((x * KX, y * KY, z), (olon * KX, olat * KY, odep)))})

    props = event["properties"]["products"]["origin"][0]["properties"]
    ffm = event["properties"]["products"]["finite-fault"][0]["properties"]
    hypo = model["metadata"]["hypocenter"]
    return {
        "source_ids": ["SRC-001", "SRC-024", "SRC-026", "SRC-027", "SRC-028", "SRC-029", "SRC-032", "SRC-033", "SRC-005"],
        "groups": [{"id": k, "color": v[0], "en": v[1], "es": v[2]} for k, v in GROUPS.items()],
        "block": {**{k: block[k] for k in ("bounds", "nx", "ny", "elevation_m")}, "group": [by_symbol[i] if i >= 0 else -1 for i in block["symbol_index"]]},
        "origin": {
            "lon": event["geometry"]["coordinates"][0], "lat": event["geometry"]["coordinates"][1], "depth_km": event["geometry"]["coordinates"][2],
            "horizontal_error_km": float(props["horizontal-error"]), "vertical_error_km": round(float(props["vertical-error"]), 1),
        },
        "model": {
            "lon": hypo["lon"], "lat": hypo["lat"], "depth_km": hypo["depth"],
            "strike": round(float(ffm["model-strike"])), "dip": round(float(ffm["model-dip"])),
            "length_km": float(ffm["model-length"]), "width_km": float(ffm["model-width"]),
            "top_km": round(min(c[2] for p in patches for c in p["c"])), "bottom_km": round(max(c[2] for p in patches for c in p["c"])),
            "max_slip_m": round(strongest["slip"], 1), "strongest": {"lon": round(slon, 3), "lat": round(slat, 3), "depth_km": round(mid(strongest))},
            "main_band_km": [88, 111], "main_band_share": round(sum(p["m"] for p in main) / total, 3),
            "t05_s": marks[0.05], "t95_s": marks[0.95], "crust_base_km": round(crust),
        },
        "quakes": quakes,
        "plate": build_plate(raw, olon, olat),
        "section": build_section(raw),
        "patches": [{k: p[k] for k in ("c", "slip", "t")} for p in patches],
    }
