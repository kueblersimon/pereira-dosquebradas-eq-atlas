"""
Layers taken from Pereira's official map portal (Portal Geográfico de Pereira, mapas-pereira.opendata.arcgis.com).

The raw files are the portal's own GeoJSON downloads. Nothing is moved or redrawn; pieces with the same name are joined.
"""

from __future__ import annotations

import json
from pathlib import Path

from shapely.geometry import mapping, shape
from shapely.ops import unary_union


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
