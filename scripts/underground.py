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
from shapely.prepared import prep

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


# What the USGS and INGEOMINAS fault report says about the tilt (Paris et al. 2000, page numbers as printed).
# Degrees only where the report gives a number.
REPORT_TILT = {
    "Romeral": {"dip": 65.0, "dir": "E", "page": 20, "en": "65° east, average of the whole 700 km fault system", "es": "65° al este, promedio de todo el sistema de 700 km"},
    "Montenegro": {"dip": None, "dir": "W", "page": 21, "en": "steep, to the west", "es": "fuerte, hacia el oeste"},
    "Armenia": {"dip": None, "dir": "W", "page": 21, "en": "very steep, to the west", "es": "muy fuerte, hacia el oeste"},
    "Ibague": {"dip": None, "dir": None, "page": 50, "en": "mostly straight down", "es": "casi siempre vertical"},
    "Toro": {"dip": None, "dir": None, "page": 51, "en": "unknown, evidence for both east and west", "es": "desconocida, con indicios hacia el este y hacia el oeste"},
    "Garrapatas": {"dip": 50.0, "dir": "NW", "page": 52, "en": "50° northwest", "es": "50° al noroeste"},
}


def build_faults(raw: Path, source: tuple[float, float, float]) -> dict:
    """Active faults (GEM) and every fault on the official 1:500,000 map (SGC), with the tilt test for the active ones."""
    lon, lat, depth = source
    feats = []
    for f in load(raw, "gem_active_faults_pereira.geojson")["features"]:
        p = f["properties"]
        base = p["name"].replace("_", " ").title().removesuffix(" Fault")
        km, dx = nearest(f["geometry"], lon, lat)
        report = REPORT_TILT[base]
        feats.append({
            "geometry": f["geometry"],
            "properties": {
                "id": f"FAULT-{p['catalog_id'].replace('_', '-')}",
                "name": f"{base} Fault",
                "name_es": f"Falla {base.replace('Ibague', 'Ibagué')}",
                "cutoff_date": "2021-06-24",
                "source_ids": ["SRC-025", "SRC-055"],
                "source_notes": f"{p['catalog_name']} record {p['catalog_id']} in the GEM database. Regional trace: do not use it at street scale.",
                "catalog": "gem_active",
                "slip_type": p.get("slip_type"),
                "slip_rate_mm_yr": first(p.get("net_slip_rate")),
                "dip_deg": first(p.get("average_dip")),
                "dip_dir": p.get("dip_dir"),
                "lower_depth_km": first(p.get("lower_seis_depth")),
                "report_dip_deg": report["dip"],
                "report_dip_dir": report["dir"],
                "report_tilt_en": report["en"],
                "report_tilt_es": report["es"],
                "report_page": report["page"],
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


def later_offset(quakes: list, corner: list, strike: float, dip: float, since: str) -> int:
    """Typical (median) distance in km between the deep earthquakes since the main one and the modelled plane."""
    st, di = math.radians(strike), math.radians(dip)
    normal = (-math.cos(st) * math.sin(di), math.sin(st) * math.sin(di), -math.cos(di))
    at = lambda c: (c[0] * KX, c[1] * KY, -c[2])
    o = at(corner)
    far = sorted(abs(sum((a - b) * n for a, b, n in zip(at(q["p"]), o, normal))) for q in quakes if q["date"] >= since and q["p"][2] >= 50)
    return round(far[len(far) // 2])


def build_relief(raw: Path) -> dict:
    """Ground heights for the plate animation and for the height-stretched geology block."""
    region = load(raw, "relief_region.json")
    return {"source_ids": ["SRC-024", "SRC-026"], "region": {k: region[k] for k in ("bounds", "nx", "ny", "elevation_m")}, "city": build_city(raw, "relief_city.json")}


def build_city(raw: Path, name: str = "city_block.json") -> dict:
    """Finer relief around the two cities for zooming in, coloured with the same surface units."""
    c = load(raw, name)
    w, s, e, n = c["bounds"]
    units = [(prep(shape(f["geometry"])), group_of(f["properties"]["symbol"])) for f in load(raw, "sgc_agc2023_units.geojson")["features"]]
    keys = list(GROUPS)
    group = []
    for j in range(c["ny"]):
        for i in range(c["nx"]):
            here = Point(w + (e - w) * i / (c["nx"] - 1), s + (n - s) * j / (c["ny"] - 1))
            g = next((g for u, g in units if u.contains(here)), None)
            group.append(keys.index(g) if g else -1)
    return {**{k: c[k] for k in ("bounds", "nx", "ny", "elevation_m")}, "group": group}


# Nazca plate against the North Andean Block at 4 N 78 W: (mm per year, direction). Sagiya & Mora-Paez (2020), Table 2
PLATE_SPEED = (51.9, 78)
PLATE_SPEED_RANGE = (51.9, 69.0)
# Nazca plate against South America since 26 million years ago. Wilson & DeMets (2025), Table 2, stage rotations:
# (start of the step in million years, pole latitude, pole longitude, degrees per million years)
PLATE_STAGES = [
    (0.781, 58.22, -96.65, 0.656), (2.581, 57.94, -102.84, 0.819), (3.596, 57.22, -105.49, 0.819), (6.010, 62.79, -98.78, 0.814),
    (7.176, 68.30, -90.86, 0.993), (8.108, 65.31, -101.65, 1.289), (9.960, 68.35, -107.23, 1.175), (11.076, 63.39, -93.61, 0.948),
    (12.494, 70.82, -111.00, 1.146), (13.759, 64.87, -106.66, 1.120), (15.974, 70.42, -101.10, 1.251), (18.715, 76.38, -73.52, 1.621),
    (22.342, 29.53, -88.96, 1.619), (24.109, 64.88, -110.98, 1.348), (26.420, 69.73, 165.45, 1.262),
]
# The northern Andes themselves drift northeast at 8.6 mm a year today (SRC-047). Direction rounded to N 55 E
ANDES_DRIFT = (8.6, 55)
# Volcanoes active in recent geological time, a selection from Monsalve-Bustamante (2020), Table 1
VOLCANOES = [
    ("Galeras", -77.3592, 1.2214), ("Puracé (Coconucos)", -76.3833, 2.3167), ("Nevado del Huila", -76.0286, 2.9238), ("Cerro Machín", -75.3862, 4.4866),
    ("Nevado del Tolima", -75.3295, 4.6586), ("Nevado del Ruiz", -75.3192, 4.8931), ("Cerro Bravo", -75.2925, 5.0909),
]


def plate_velocity(pole_lat: float, pole_lon: float, rate: float, lat: float, lon: float) -> tuple[float, float]:
    """East and north speed (mm per year, the same as km per million years) at a place, for a plate turning around a pole."""
    a, b, d = math.radians(pole_lat), math.radians(lat), math.radians(lon - pole_lon)
    w = math.radians(rate) * 6371
    return w * (math.sin(a) * math.cos(b) - math.cos(a) * math.sin(b) * math.cos(d)), w * math.cos(a) * math.sin(d)


def build_history(lat: float, lon: float) -> list[dict]:
    """How fast the sea floor arrived at one place on the trench, step by step back in time."""
    out, since = [], 0.0
    for until, *pole in PLATE_STAGES:
        east, north = plate_velocity(*pole, lat, lon)
        out.append({"from_ma": since, "to_ma": until, "east": round(east, 1), "north": round(north, 1)})
        since = until
    return out


def age_of(km: float, history: list[dict], less: float = 0) -> float:
    """Million years the plate needed for its last `km` towards the east."""
    for h in history:
        east = h["east"] - less
        step = east * (h["to_ma"] - h["from_ma"])
        if km <= step:
            return h["from_ma"] + km / east
        km -= step
    raise ValueError("longer than the record")


def plate_moves(raw: Path) -> list:
    """Points on the Earth with today's movement in mm a year, east and north, measured against the average of all plates."""
    doc = load(raw, "plate_motions.json")
    out = []
    for lon, lat, code in doc["points"]:
        plat, plon, rate = doc["poles"][code]
        (a, b), (p, q), w = map(math.radians, (lat, lon)), map(math.radians, (plat, plon)), math.radians(rate) * 6371  # km per million years = mm a year
        east = w * (math.sin(p) * math.cos(a) - math.cos(p) * math.sin(a) * math.cos(b - q))
        north = w * math.cos(p) * math.sin(b - q)
        out.append([lon, lat, round(east, 1), round(north, 1), code])
    return out


def build_tectonics(raw: Path, event: dict) -> dict:
    """Plate animation: today's shapes from data, moved back with published speeds and forward at today's."""
    t = load(raw, "tectonics.json")
    lon, lat, depth = event["geometry"]["coordinates"]
    speed, bearing = PLATE_SPEED
    east = speed * math.sin(math.radians(bearing))
    cuts = {}
    for name, cut in t["cuts"].items():
        kx = 111.32 * math.cos(math.radians(t["cut_latitudes"][name]))
        cuts[name] = [[round((x - cut[0][0]) * kx, 1), z] for x, z in cut]
    x0 = t["cuts"]["here"][0][0]
    kx = 111.32 * math.cos(math.radians(t["cut_latitudes"]["here"]))
    start = (lon - x0) * kx
    # The start lies inside the plate: nearest point on its top, and the length of plate between there and the trench
    top = LineString(cuts["here"])
    sunk = top.project(Point(start, depth))
    # Malpelo island rides on the Nazca plate: straight on, in the direction of motion, until it meets the trench
    mx, my = t["malpelo"][0] * KX, t["malpelo"][1] * KY
    far = LineString([(mx, my), (mx + 1500 * math.sin(math.radians(bearing)), my + 1500 * math.cos(math.radians(bearing)))])
    hit = far.intersection(LineString([(x * KX, y * KY) for x, y in t["trench"]]))
    malpelo_km = Point(mx, my).distance(hit)
    history = build_history(t["cut_latitudes"]["here"], x0)
    andes_east = ANDES_DRIFT[0] * math.sin(math.radians(ANDES_DRIFT[1]))
    return {
        "source_ids": ["SRC-045", "SRC-046", "SRC-047", "SRC-048", "SRC-049", "SRC-050", "SRC-051", "SRC-029", "SRC-052", "SRC-053", "SRC-054", "SRC-056", "SRC-079", "SRC-080", "SRC-081"],
        "window": t["window"], "land": t["land"], "globe": load(raw, "globe_land.json")["land"], "plate_edges": [b["line"] for b in load(raw, "plate_boundaries.json")["boundaries"]], "plate_moves": plate_moves(raw), "trench": t["trench"], "malpelo": t["malpelo"], "volcanoes": [{"name": n, "lon": x, "lat": y} for n, x, y in VOLCANOES],
        "speed_mm_yr": speed, "bearing_deg": bearing, "east_mm_yr": round(east, 1), "speed_range_mm_yr": PLATE_SPEED_RANGE, "history": history,
        "cuts": cuts, "cut_lat": t["cut_latitudes"],
        "start": {"x_km": round(start), "depth_km": round(depth)}, "pereira_x_km": round((PEREIRA[0] - x0) * kx), "ruiz_x_km": round((-75.3192 - x0) * kx),
        "coast_x_km": round((coast_at(t["land"], t["cut_latitudes"]["here"]) - x0) * kx),
        "derived": {"rock_in_trench_ma": round(age_of(sunk, history), 1), "rock_in_trench_late_ma": round(age_of(sunk, history, andes_east), 1), "sunk_km": round(sunk, 1), "inside_km": round(top.distance(Point(start, depth)), 1), "malpelo_km": round(malpelo_km), "malpelo_in_ma": round(malpelo_km / speed, 1)},
    }


def coast_at(land: list, lat: float) -> float:
    """Longitude where a line of latitude reaches the Pacific coast of the mainland."""
    main = max((shape({"type": "Polygon", "coordinates": [r]}).buffer(0) for r in land), key=lambda p: p.area)
    cut = main.intersection(LineString([(-85, lat), (-71, lat)]))
    return min(g.bounds[0] for g in getattr(cut, "geoms", [cut]))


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
    props_time = event["properties"]["time"]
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
    mt = event["properties"]["products"]["moment-tensor"][0]["properties"]
    planes = [(round(float(mt[f"nodal-plane-{i}-strike"])), round(float(mt[f"nodal-plane-{i}-dip"]))) for i in (1, 2)]
    used = (round(float(ffm["model-strike"])), round(float(ffm["model-dip"])))
    other = next(p for p in planes if p != used)
    event_date = datetime.fromtimestamp(props_time / 1000, UTC).date().isoformat()
    return {
        "source_ids": ["SRC-001", "SRC-024", "SRC-026", "SRC-027", "SRC-028", "SRC-029", "SRC-032", "SRC-033", "SRC-005"],
        "groups": [{"id": k, "color": v[0], "en": v[1], "es": v[2]} for k, v in GROUPS.items()],
        "block": {**{k: block[k] for k in ("bounds", "nx", "ny", "elevation_m")}, "group": [by_symbol[i] if i >= 0 else -1 for i in block["symbol_index"]]},
        "city": build_city(raw),
        "event_date": event_date,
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
            "later_quakes_off_km": later_offset(quakes, patches[0]["c"][0], float(ffm["model-strike"]), float(ffm["model-dip"]), event_date),
            "strongest_t_s": strongest["t"], "other_plane": {"strike": other[0], "dip": other[1]},
            "main_band_km": [88, 111], "main_band_share": round(sum(p["m"] for p in main) / total, 3),
            "t05_s": marks[0.05], "t95_s": marks[0.95], "crust_base_km": round(crust),
        },
        "quakes": quakes,
        "plate": build_plate(raw, olon, olat),
        "section": build_section(raw),
        "patches": [{k: p[k] for k in ("c", "slip", "t")} for p in patches],
    }
