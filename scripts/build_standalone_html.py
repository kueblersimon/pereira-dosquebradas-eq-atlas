#!/usr/bin/env python3
"""
Build a single self-contained offline HTML artifact (app/dist/standalone-atlas.html)
using esbuild IIFE bundling + inlined CSS + inlined window.__ATLAS_DATA__.
"""

from __future__ import annotations

import base64
import json
import mimetypes
import subprocess
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
APP = ROOT / "app"
PUBLIC_DATA = APP / "public" / "data"
OUT_HTML = APP / "dist" / "standalone-atlas.html"

KEY_MAP = [
    ("sources", "sources.json"),
    ("eventSummary", "event_summary.json"),
    ("municipalComparison", "municipal_comparison.json"),
    ("impactsPoints", "impacts_points.geojson"),
    ("infrastructureNodes", "infrastructure_nodes.geojson"),
    ("satelliteCoverage", "satellite_coverage.geojson"),
    ("shakemapMmi", "shakemap_mmi.geojson"),
    ("shakemapStations", "shakemap_stations.geojson"),
    ("microzonationPereira", "microzonation_pereira.geojson"),
    ("microzonationDosquebradas", "microzonation_dosquebradas.geojson"),
    ("comunasApprox", "comunas_approx.geojson"),
    ("hypothesesGeo", "hypotheses.geojson"),
    ("wideDamage", "wide_damage_grid.geojson"),
    ("damageGrid", "damage_grid.geojson"),
    ("feltIntensity", "felt_intensity.geojson"),
    ("activeFaults", "active_faults.geojson"),
    ("geologyUnits", "geology_units.geojson"),
    ("underground", "underground.json"),
    ("tectonics", "tectonics.json"),
    ("relief", "relief.json"),
    ("media", "media.json"),
    ("pereiraRecords", "pereira_records.json"),
    ("pressInventory", "press_inventory.json"),
    ("newsReports", "news_reports.geojson"),
    ("newsList", "news_reports.json"),
    ("sheltersPlanned", "shelters_planned.geojson"),
    ("terrainTransect", "terrain_transect.json"),
]


def main() -> int:
    OUT_HTML.parent.mkdir(parents=True, exist_ok=True)
    esbuild = APP / "node_modules" / ".bin" / "esbuild"
    if not esbuild.exists():
        raise FileNotFoundError(f"esbuild not found at {esbuild}")

    with tempfile.TemporaryDirectory() as td:
        out_js = Path(td) / "bundle.js"
        cmd = [
            str(esbuild),
            str(APP / "src" / "main.tsx"),
            "--bundle",
            "--format=iife",
            "--minify",
            "--jsx=automatic",
            '--define:process.env.NODE_ENV="production"',
            "--loader:.css=css",
            f"--outfile={out_js}",
        ]
        subprocess.run(cmd, cwd=str(APP), check=True)
        js_text = out_js.read_text(encoding="utf-8")
        css_path = out_js.with_suffix(".css")
        css_text = css_path.read_text(encoding="utf-8") if css_path.exists() else ""

    payload: dict = {}
    for key, fname in KEY_MAP:
        payload[key] = json.loads((PUBLIC_DATA / fname).read_text(encoding="utf-8"))
    hyp_doc = json.loads((PUBLIC_DATA / "hypotheses.json").read_text(encoding="utf-8"))
    payload["hypothesesList"] = hyp_doc["hypotheses"]

    # Pictures travel inside the page. The clip stays online, because it would double the file size.
    pictures = {}
    for item in payload["media"]["items"]:
        for fname in filter(None, (item.get("file"), item.get("poster"))):
            mime = mimetypes.guess_type(fname)[0] or ""
            if mime.startswith("image/"):
                pictures[fname] = f"data:{mime};base64," + base64.b64encode((APP / "public" / "media" / fname).read_bytes()).decode()

    safe_json = json.dumps(payload, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")
    safe_js = js_text.replace("</script>", "<\\/script>")
    safe_css = css_text.replace("</style>", "<\\/style>")

    html = f"""<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />
    <title>Pereira &amp; Dosquebradas Earthquake &amp; Geomorphology Atlas — M 7.4 (Aug 10, 2026)</title>
    <meta name="description" content="Self-contained offline interactive geospatial atlas of the August 10, 2026 Mww 7.4 Colombia earthquake across Pereira and Dosquebradas." />
    <meta name="theme-color" content="#F7F6F2" />
    <link rel="icon" type="image/svg+xml" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' rx='6' fill='%23131A22'/%3E%3Cpolyline points='4,17 10,17 13,9 17,24 20,13 23,17 28,17' fill='none' stroke='%23F7F6F2' stroke-width='2.5' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E" />
    <link rel="preconnect" href="https://fonts.googleapis.com" />
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
    <link href="https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,500;9..144,600;9..144,700&family=IBM+Plex+Mono:wght@400;500;600&family=IBM+Plex+Sans:wght@400;500;600;700&display=swap" rel="stylesheet" />
    <style>{safe_css}</style>
  </head>
  <body>
    <div id="root"></div>
    <script>window.__ATLAS_DATA__={safe_json};window.__ATLAS_MEDIA__={json.dumps(pictures)};</script>
    <script>{safe_js}</script>
  </body>
</html>
"""
    OUT_HTML.write_text(html, encoding="utf-8")
    print(f"Wrote {OUT_HTML} ({OUT_HTML.stat().st_size / (1024 * 1024):.2f} MB)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
