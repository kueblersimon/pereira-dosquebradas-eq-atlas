#!/usr/bin/env python3
"""
Archive counts made on the ground, and the seismic zones of Dosquebradas, under data/raw/ (network required).

  inspections_pereira.csv.gz          the city's building inspections, November 2026 (class only)
  inspections_pereira_height.csv.gz   the same in September 2026, with the number of floors
  efigas_dosquebradas.csv             damage seen by the gas company EFIGAS in Dosquebradas, August 2026
  igac_affected_areas.csv             areas IGAC classed as affected or destroyed, both cities
  dosquebradas_microzonation.geojson  the five seismic zones of the CARDER study

Only class and position are asked for. Addresses, building names, descriptions and names of people stay on the servers.
Positions are rounded to 4 decimals (about 11 m), because the atlas shows 250 m squares and never single buildings.

Usage: python3 scripts/fetch_inspections.py
"""

from __future__ import annotations

import csv
import gzip
import io
import json
import urllib.parse
import urllib.request
from collections import Counter
from pathlib import Path

RAW = Path(__file__).resolve().parent.parent / "data" / "raw"
CITY = "https://services3.arcgis.com/Zdpg0E6lri7EggIc/arcgis/rest/services/"
IDOM = "https://services5.arcgis.com/a9zm1mBer1rufOmu/arcgis/rest/services/Pereira_Dosquebradas_Campo_WFL1/FeatureServer/"
EFIGAS = "https://services8.arcgis.com/eBOlVY8w2dPJfVlZ/arcgis/rest/services/Afectacion_Dosquebradas/FeatureServer/0"


def rows(layer: str, fields: str, order: str, extra: dict | None = None) -> list[dict]:
    out, page = [], 1000
    while True:
        q = {"where": "1=1", "outFields": fields, "outSR": 4326, "orderByFields": order, "resultOffset": len(out), "resultRecordCount": page, "f": "json", **(extra or {})}
        with urllib.request.urlopen(f"{layer}/query?{urllib.parse.urlencode(q)}", timeout=90) as r:
            got = json.load(r)["features"]
        out += got
        if len(got) < page:
            return out


def points(features: list[dict], use) -> list[dict]:
    """`shared` counts how many records sit on exactly the same position: large piles are placeholders, not buildings."""
    at = lambda f: (f.get("geometry") or {}).get("x") and (round(f["geometry"]["x"], 6), round(f["geometry"]["y"], 6))
    pile = Counter(at(f) for f in features)
    return [{"lon": f"{p[0]:.4f}" if (p := at(f)) else "", "lat": f"{p[1]:.4f}" if p else "", "shared": pile[p] if p else "", **use(f["attributes"])} for f in features]


def save(name: str, data: list[dict]) -> None:
    buf = io.StringIO()
    w = csv.DictWriter(buf, list(data[0]), lineterminator="\n")
    w.writeheader()
    w.writerows(data)
    body = buf.getvalue().encode()
    (RAW / name).write_bytes(gzip.compress(body, mtime=0) if name.endswith(".gz") else body)
    print(name, len(data), (RAW / name).stat().st_size // 1024, "KB")


def main() -> None:
    save("inspections_pereira.csv.gz", points(rows(CITY + "hABITABILIDAD_241126/FeatureServer/0", "FID,HABITABILI,NIVEL_DE_D", "FID"), lambda a: {"use": a["HABITABILI"], "damage": a["NIVEL_DE_D"]}))
    save("inspections_pereira_height.csv.gz", points(rows(CITY + "HABITABILIDAD16092026/FeatureServer/0", "FID,HABITABILI,PISOS", "FID"), lambda a: {"use": a["HABITABILI"], "floors": a["PISOS"]}))
    save("efigas_dosquebradas.csv", points(rows(EFIGAS, "OBJECTID_1,CATEGORIA,TIPO_DE_EDIFICACION", "OBJECTID_1"), lambda a: {"damage": a["CATEGORIA"], "building": a["TIPO_DE_EDIFICACION"]}))
    areas = rows(IDOM + "2", "FID,Concepto,Shape__Area", "FID", {"returnGeometry": "false", "returnCentroid": "true"})
    save("igac_affected_areas.csv", [{"lon": f"{f['centroid']['x']:.4f}", "lat": f"{f['centroid']['y']:.4f}", "class": f["attributes"]["Concepto"], "area_m2": round(f["attributes"]["Shape__Area"] or 0)} for f in areas])
    q = {"where": "1=1", "outFields": "zona,leyenda,hectares", "outSR": 4326, "geometryPrecision": 6, "f": "geojson"}
    with urllib.request.urlopen(f"{IDOM}16/query?{urllib.parse.urlencode(q)}", timeout=90) as r:
        doc = json.load(r)
    (RAW / "dosquebradas_microzonation.geojson").write_text(json.dumps(doc, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print("dosquebradas_microzonation.geojson", len(doc["features"]))


if __name__ == "__main__":
    main()
