"""
Layers taken from Pereira's official map portal (Portal Geográfico de Pereira, mapas-pereira.opendata.arcgis.com),
and the seismic zones of Dosquebradas, which we found only as a copy in a consultancy's public field map.

The raw files are the servers' own GeoJSON downloads. Nothing is moved or redrawn. Pieces with the same name are joined,
and the detailed soil outlines are thinned by up to 3 m so that phones can draw them.
"""

from __future__ import annotations

import json
from pathlib import Path

from shapely.geometry import mapping, shape
from shapely.ops import unary_union

SIMPLIFY_DEG = 3 / 111_320


def _round(c):
    return [_round(x) for x in c] if isinstance(c[0], (list, tuple)) else [round(c[0], 6), round(c[1], 6)]


def _geom(g) -> dict:
    m = mapping(g)
    return {"type": m["type"], "coordinates": _round(m["coordinates"])}


def build_shelters(raw: Path) -> dict:
    """Places the city's land-use plan sets aside as temporary shelters after a disaster."""
    parts: dict[str, list] = {}
    for f in json.loads((raw / "pereira_shelters_plan.geojson").read_text(encoding="utf-8"))["features"]:
        parts.setdefault(f["properties"]["ENTIDAD"].strip(), []).append(shape(f["geometry"]).buffer(0))
    feats = []
    for i, (name, polys) in enumerate(sorted(parts.items()), 1):
        g = unary_union(polys)
        biggest = max(getattr(g, "geoms", [g]), key=lambda p: p.area).representative_point()
        feats.append({
            "type": "Feature",
            "geometry": _geom(g),
            "properties": {
                "id": f"SHELTER-PLAN-{i}", "name": name, "category": "planned_shelter", "municipality": "Pereira",
                "confidence_tier": "verified_official", "geometry_precision": "digitized_polygon",
                "cutoff_date": "2018-03-05", "source_ids": ["SRC-063"],
                "source_notes": "City land-use plan layer 'Refugios temporales de emergencia'. A planned shelter, not a meeting point, and not a statement that it is open or intact today.",
                "pin": [round(biggest.x, 6), round(biggest.y, 6)],
            },
        })
    return {"type": "FeatureCollection", "name": "shelters_planned", "features": feats}


def build_microzonation(raw: Path, zones: dict, spectra: dict) -> tuple[dict, dict]:
    """The city's seven soil zones: a thinned copy for the map, and the full outlines by id for counting.
    Fill (zone 6) is cut out of the zone below it, so every place has one zone."""
    shapes = {f["properties"]["ZONA"][-1]: (shape(f["geometry"]).buffer(0), f["properties"]["LEYENDA"]) for f in json.loads((raw / "pereira_microzonation.geojson").read_text(encoding="utf-8"))["features"]}
    if set(shapes) != set(zones):
        raise ValueError(f"unexpected soil zones: {sorted(shapes)}")
    fill = shapes["6"][0]
    feats, full = [], {}
    for z, info in sorted(zones.items()):
        g, legend = shapes[z]
        g = full[f"PER-MZ-Z{z}"] = g if z == "6" else g.difference(fill)
        feats.append({
            "type": "Feature",
            "geometry": _geom(g.simplify(SIMPLIFY_DEG)),
            "properties": {
                "id": f"PER-MZ-Z{z}", "name": info["name"], "zone_code": f"Zona {z}", "subzone": info["subzone"],
                "category": "microzonation", "municipality": "Pereira",
                "confidence_tier": "verified_official", "geometry_precision": "digitized_polygon",
                "cutoff_date": "2019-11-21", "source_ids": ["SRC-066", "SRC-011"],
                "source_notes": f"Outline: the city's map portal, legend '{legend}'. Soil description and design values: Decreto 932 de 2011, Art. 5 ({info['pages']}) and Tabla 1 (pp. 25–26), linked by zone number.",
                "color": info["color"], "spectral": spectra[f"Z{z}"],
                "soil_summary_en": info["soil_summary_en"], "soil_summary_es": info["soil_summary_es"],
                "vs_note": info["vs_note"], "t0_est_s": info["t0_est_s"],
                "damage_counts": {"copernicus": 0, "sertit": 0, "ciudadanos": 0, "total": 0},
            },
        })
    return {"type": "FeatureCollection", "name": "microzonation_pereira", "features": feats}, full


def build_dosquebradas_zones(raw: Path, zones: dict) -> tuple[dict, dict]:
    """The five zones of the CARDER study, thinned for the map, and the full outlines for counting."""
    parts: dict[str, list] = {}
    legend: dict[str, str] = {}
    for f in json.loads((raw / "dosquebradas_microzonation.geojson").read_text(encoding="utf-8"))["features"]:
        z = f["properties"]["zona"][-1]
        parts.setdefault(z, []).append(shape(f["geometry"]).buffer(0))
        legend[z] = f["properties"]["leyenda"]
    if set(parts) != set(zones):
        raise ValueError(f"unexpected soil zones in Dosquebradas: {sorted(parts)}")
    feats, full = [], {}
    for z, info in sorted(zones.items()):
        g = full[z] = unary_union(parts[z])
        feats.append({
            "type": "Feature", "geometry": _geom(g.simplify(SIMPLIFY_DEG)),
            "properties": {
                "id": f"DQ-MZ-Z{z}", "name": info["name"], "zone_code": f"Zona {z}", "subzone": legend[z],
                "category": "microzonation", "municipality": "Dosquebradas",
                "confidence_tier": "approximate_digitized", "geometry_precision": "digitized_polygon",
                "cutoff_date": "2000-04-01", "source_ids": ["SRC-077", "SRC-012"],
                "source_notes": f"Outline: copy in a public field map of the consultancy IDOM, legend '{legend[z]}'. It does not name its origin. The legend and the size of Zone 4 (1.50 of 26.14 km2, 5.7%) match the CARDER study of 1999-2000. Its design values are not public, so none are given.",
                "color": info["color"], "spectral": None,
                "soil_summary_en": info["en"], "soil_summary_es": info["es"], "vs_note": info["vs_note"], "t0_est_s": info["t0_est_s"],
                "damage_counts": {"copernicus": 0, "sertit": 0, "ciudadanos": 0, "total": 0},
            },
        })
    return {"type": "FeatureCollection", "name": "microzonation_dosquebradas", "features": feats}, full
