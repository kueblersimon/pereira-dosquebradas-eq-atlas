#!/usr/bin/env python3
"""
Provenance, schema, CRS, anti-fabrication, and checksum verification suite.
Exits non-zero if any feature lacks source_ids, cutoff_date, confidence_tier,
geometry_precision, references an orphan source_id, has invalid coordinates,
or violates scientific-hypothesis separation rules.
"""

from __future__ import annotations

import csv
import gzip
import hashlib
import io
import json
import re
import sys
from pathlib import Path

from jsonschema import Draft202012Validator
from shapely.geometry import shape

ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT / "data"
SCHEMA_DIR = DATA_DIR / "schema"
PROC_DIR = DATA_DIR / "processed"
SOURCES_FILE = DATA_DIR / "sources.json"
CHECKSUM_FILE = DATA_DIR / "checksums.sha256"

DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")

# Broad Colombia WGS84 bounds for sanity checking
COL_LON_MIN, COL_LON_MAX = -82.0, -66.0
COL_LAT_MIN, COL_LAT_MAX = -4.5, 13.5

IMPACT_FILES = {"impacts_points.geojson", "infrastructure_nodes.geojson"}
LAYER_FILES = {
    "comunas_approx.geojson",
    "microzonation_pereira.geojson",
    "microzonation_dosquebradas.geojson",
    "satellite_coverage.geojson",
    "shakemap_mmi.geojson",
    "shakemap_stations.geojson",
    "hypotheses.geojson",
    "damage_grid.geojson",
    "wide_damage_grid.geojson", "all_damage_grid.geojson",
    "felt_intensity.geojson",
    "active_faults.geojson",
    "geology_units.geojson",
    "news_reports.geojson",
    "shelters_planned.geojson",
}


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def iter_coords(coords):
    """Yield (lon, lat) pairs recursively from any GeoJSON coordinates array."""
    if not coords:
        return
    if isinstance(coords[0], (int, float)):
        yield (coords[0], coords[1])
    else:
        for item in coords:
            yield from iter_coords(item)


def check_underground() -> list[str]:
    """The texts say the whole break lies below the crust and that the city stands on mapped faults. Keep that true."""
    load = lambda name: json.loads((PROC_DIR / name).read_text(encoding="utf-8"))
    errs: list[str] = []
    m = load("underground.json")["model"]
    if not m["crust_base_km"] < m["top_km"] < m["main_band_km"][0] < m["main_band_km"][1] < m["bottom_km"]:
        errs.append(f"underground.json: rupture depths no longer support the text ({m})")
    twin = [q for q in load("underground.json")["quakes"] if q["date"] == "1979-11-23"]
    if not twin or twin[0]["km"] > 12:
        errs.append("underground.json: the 1979 earthquake no longer lies close to the 2026 one")
    if m["main_band_share"] < 0.9:
        errs.append("underground.json: less than 90% of the movement lies in the main depth band")
    u = load("underground.json")
    top = u["plate"]["at_start"]
    if not top["top_km"] < 96 < u["origin"]["depth_km"] < top["top_km"] + top["thickness_km"]:
        errs.append(f"underground.json: the earthquake no longer lies inside the modelled plate ({top})")
    for a in u["section"]["anchors"]:
        if a["high"] is None and a["id"] != "centro":
            errs.append(f"underground.json: section anchor {a['id']} lost its lower limit")
    rec = {s["id"]: s["sa_g"] for s in load("pereira_records.json")["stations"]}
    usgs = next(f["properties"] for f in load("shakemap_stations.geojson")["features"] if f["properties"]["id"] == "CM.CBOCA")
    periods = load("pereira_records.json")["periods_s"]
    for t, key in ((0.3, "sa_0p3_pct_g"), (1, "sa_1p0_pct_g")):
        ratio = 100 * rec["CBOCA"][periods.index(t)] / usgs[key]
        if not 0.7 < ratio < 1.03:  # RotD50 never exceeds the larger channel by more than reading error
            errs.append(f"pereira_records.json: chart reading at {t} s is {ratio:.2f} of the USGS value")
    if rec["CPER4"][periods.index(5)] is not None:
        errs.append("pereira_records.json: a value hidden in the published chart was filled in")
    faults = [f["properties"] for f in load("active_faults.geojson")["features"]]
    if min(f["distance_km"] for f in faults if f["catalog"] == "sgc_mapped") > 2.5:
        errs.append("active_faults.geojson: official faults near the centre are missing")
    for f in faults:
        if f["catalog"] == "sgc_mapped" and any(k in f for k in ("dip_deg", "lower_depth_km")):
            errs.append(f"{f['id']}: the national atlas gives no tilt or depth")
    return errs


def check_claims() -> list[str]:
    """Guards against specific past mistakes: each rule below was once broken in the published atlas."""
    load = lambda name: json.loads((PROC_DIR / name).read_text(encoding="utf-8"))
    errs: list[str] = []

    # The "not assessed" area must not cover ground the satellite analysts did assess
    cov = {f["properties"]["id"]: f for f in load("satellite_coverage.geojson")["features"]}
    gap = shape(cov["SAT-GAP-DQ-01"]["geometry"])
    aoi = [shape(f["geometry"]) for k, f in cov.items() if k != "SAT-GAP-DQ-01"]
    if any(gap.intersection(a).area > 1e-6 for a in aoi):  # ~0.01 km2, allows for outline simplification
        errs.append("SAT-GAP-DQ-01 overlaps the satellite area of interest")

    # A pin that only marks an area must say so; no incident may vanish or claim exact coordinates
    incidents = {f["properties"]["id"]: f["properties"] for f in load("impacts_points.geojson")["features"] if f["properties"].get("dataset") == "landmark_incident"}
    expected = {"INC-PER-DIBENI", "INC-PER-CLL21", "INC-PER-OLAYA", "INC-PER-CUBA-CJ", "INC-DQ-SMONICA"}
    if set(incidents) != expected:
        errs.append(f"Landmark incidents changed: {sorted(set(incidents) ^ expected)}")
    for fid, p in incidents.items():
        if p["geometry_precision"] not in ("address_interpolated", "comuna_approx", "missing_geometry"):
            errs.append(f"{fid} claims precision {p['geometry_precision']!r}, but its source gives no coordinates")

    # Schools the ministry places with less than high confidence must not be labelled exact
    for f in load("infrastructure_nodes.geojson")["features"]:
        p = f["properties"]
        if p["geometry_precision"] == "exact_coords" and "MEDIA" in p["source_notes"]:
            errs.append(f"{p['id']} is labelled exact although the ministry rates its location MEDIA")

    # Cells outside the assessed area carry no damage rate, and therefore cannot read as 'no damage'
    for f in load("damage_grid.geojson")["features"]:
        p = f["properties"]
        if p["assessed"] is not (p["per_1000"] is not None) or p["assessed"] is not (p["aoi_pct"] >= 50):
            errs.append(f"{p['id']} mixes up 'not assessed' and 'no damage'")

    # Wider damage data: no view is never 'no damage', no single homes, and the unsure marks stay uncounted
    wide = load("wide_damage_grid.geojson")["features"]
    for f in wide:
        p = f["properties"]
        if p["assessed"] is not (p["per_1000"] is not None) or (not p["assessed"] and (p["marked"] is not None or not p["why_not"])):
            errs.append(f"{p['id']} mixes up 'no clear view' and 'no damage'")
        if p["assessed"] and p["marked"] > p["roofs_clear"]:
            errs.append(f"{p['id']} has more marks than roofs")
        if f["geometry"]["type"] != "Polygon" or shape(f["geometry"]).area < 4e-6:
            errs.append(f"{p['id']} is smaller than a 250 m square: single roofs must not be published")
    w = load("municipal_comparison.json")["wide_damage"]
    if len(wide) != len(load("damage_grid.geojson")["features"]) or w["squares"]["computer"] != sum(f["properties"]["assessed"] for f in wide):
        errs.append("wide_damage_grid.geojson: squares missing or miscounted")
    if any(z["fv"] < 2 for z in w["soil"]["Pereira"] if z["zone"] in w["soil_test"]["soft_zones"]):
        errs.append("soft ground must be chosen by the decree's factor, not by the damage")

    # The joint map lists sources side by side, never sums them, and never shows less than a 250 m square
    joint = load("all_damage_grid.geojson")["features"]
    if len(joint) != len(wide):
        errs.append("all_damage_grid.geojson: squares missing")
    for f in joint:
        p = f["properties"]
        if (p["level"] is None) is not (not p["looked_by"] and not p["heavy_from"]) or (p["level"] or 0) >= 2 and not p["heavy_from"]:
            errs.append(f"{p['id']} mixes up 'nobody looked' and 'no damage'")
        if p["insp_unfit"] + p["insp_limited"] > p["insp_n"] or p["gas_heavy"] + p["gas_light"] > p["gas_n"]:
            errs.append(f"{p['id']} counts more damage than visits")
        if shape(f["geometry"]).area < 4e-6:
            errs.append(f"{p['id']} is smaller than a 250 m square: single buildings must not be published")
    g = load("municipal_comparison.json")["ground_checks"]
    if any(z["fv"] < 2 for z in g["zones"] if z["zone"] in g["soil_test"]["soft_zones"]):
        errs.append("inspections: soft ground must be chosen by the decree's factor, not by the damage")
    if any(f["properties"]["spectral"] for f in load("microzonation_dosquebradas.geojson")["features"]):
        errs.append("Dosquebradas: the design values of the study are not public and must not be filled in")

    # Archived inspection lists carry class and rounded position only: no address, name or free text
    allowed = {"lon", "lat", "shared", "use", "damage", "floors", "building", "class", "area_m2"}
    for name in ("inspections_pereira.csv.gz", "inspections_pereira_height.csv.gz", "efigas_dosquebradas.csv", "igac_affected_areas.csv"):
        body = (ROOT / "data" / "raw" / name).read_bytes()
        rows = list(csv.DictReader(io.StringIO((gzip.decompress(body) if name.endswith(".gz") else body).decode("utf-8"))))
        if set(rows[0]) - allowed or any(len(r["lon"].partition(".")[2]) > 4 for r in rows):
            errs.append(f"{name}: holds more than class and rounded position")

    # Transcribed survey tables must add up
    fs = load("municipal_comparison.json")["field_survey"]
    for k, c in fs["homes"]["cities"].items():
        if c["damaged"] + c["destroyed"] != c["affected"] or abs(100 * c["affected"] / c["homes"] - c["affected_pct"]) > 0.06:
            errs.append(f"field survey of {k} does not add up")
    rows = fs["inspections"]["by_storeys"]
    if sum(r["inspected"] for r in rows) != fs["inspections"]["total"] or any(r["habitable"] + r["restricted"] + r["unfit"] != r["inspected"] or abs(100 * r["unfit"] / r["inspected"] - r["unfit_pct"]) > 0.06 for r in rows):
        errs.append("inspections by height do not add up")

    # Stations USGS withheld must say why
    for s in load("event_summary.json")["regional_stations_130km"]:
        if s["flagged_in_shakemap"] and not s["shakemap_flags"]:
            errs.append(f"{s['id']} is flagged without the USGS flag value")

    # The press list never names private people, never carries retracted reports
    for i in load("press_inventory.json")["items"]:
        if i["status"] == "Descartado":
            errs.append(f"{i['code']} was retracted by the source but is listed")
        if not i["withheld"] and re.search(r"\bfamilia\b|\brescate de\b|donde viv|músico|propiedad de", i["title"]):
            errs.append(f"{i['code']} title may identify a private person")

    # News stays unconfirmed, marks areas only, and never reveals where a withheld private home is
    withheld = {i["code"] for i in load("press_inventory.json")["items"] if i["withheld"]}
    listed = {r["id"]: r for r in load("news_reports.json")["reports"]}
    used: set[str] = set()
    for f in load("news_reports.geojson")["features"]:
        p = f["properties"]
        used |= set(p["reports"])
        if p["confidence_tier"] != "citizen_reported" or p["geometry_precision"] != "comuna_approx":
            errs.append(f"{p['id']}: a news report claims more certainty than it has")
        if withheld & set(p["press_codes"]):
            errs.append(f"{p['id']} places a withheld private home")
        if not p["reports"] and not p["press_codes"]:
            errs.append(f"{p['id']} has no report behind it")
    if used != {k for k, r in listed.items() if r["pinned"]}:
        errs.append("news_reports: the pins and the list disagree about what is on the map")
    if any(not r["pinned"] and not r.get("where_en") for r in listed.values()):
        errs.append("news_reports: a report without a pin must say where it is about")
    if "newsReports: false" not in (ROOT / "app/src/context/AppContext.tsx").read_text(encoding="utf-8"):
        errs.append("the news layer must be off when the page opens")
    return errs


def check_media() -> list[str]:
    """Every picture has a free licence, a credit and a local file; videos are linked, never copied."""
    errs = []
    media = json.loads((PROC_DIR / "media.json").read_text(encoding="utf-8"))["items"]
    for m in media:
        where = f"media.json {m['id']}"
        for key in ("credit", "page", "source"):
            if not m.get(key):
                errs.append(f"{where}: {key} missing")
        for key in ("title", "text", "basis"):
            if not all(m[key].get(lang) for lang in ("en", "es")):
                errs.append(f"{where}: {key} needs English and Spanish")
        if m["kind"] == "video":
            if m.get("file") or m.get("poster"):
                errs.append(f"{where}: a newsroom video must not be copied")
        elif m.get("licence") not in ("CC BY 4.0", "Public domain") or not (ROOT / "data" / "raw" / m["file"]).exists():
            errs.append(f"{where}: free licence or raw file missing")
    return errs


def main() -> int:
    errors: list[str] = []

    if not SOURCES_FILE.exists():
        print("FAIL: data/sources.json missing", file=sys.stderr)
        return 1

    sources_doc = json.loads(SOURCES_FILE.read_text(encoding="utf-8"))
    sources = sources_doc.get("sources", [])
    source_ids = set()
    for s in sources:
        sid = s.get("source_id", "")
        if not re.match(r"^SRC-\d{3}$", sid):
            errors.append(f"Invalid source_id format: {sid!r}")
        if sid in source_ids:
            errors.append(f"Duplicate source_id: {sid}")
        source_ids.add(sid)
        for req in ("title", "publisher", "url", "cutoff_date", "confidence_tier"):
            if not s.get(req):
                errors.append(f"Source {sid} missing required field {req!r}")
        if s.get("cutoff_date") and not DATE_RE.match(s["cutoff_date"]):
            errors.append(f"Source {sid} invalid cutoff_date: {s['cutoff_date']!r}")

    impacts_schema = json.loads((SCHEMA_DIR / "impacts.schema.json").read_text(encoding="utf-8"))
    layers_schema = json.loads((SCHEMA_DIR / "layers.schema.json").read_text(encoding="utf-8"))
    impacts_val = Draft202012Validator(impacts_schema)
    layers_val = Draft202012Validator(layers_schema)

    total_features = 0
    seen_ids: set[str] = set()
    tier_counts: dict[str, int] = {}

    for fname in sorted(IMPACT_FILES | LAYER_FILES):
        fpath = PROC_DIR / fname
        if not fpath.exists():
            errors.append(f"Missing processed GeoJSON file: {fname}")
            continue
        doc = json.loads(fpath.read_text(encoding="utf-8"))
        validator = impacts_val if fname in IMPACT_FILES else layers_val
        for verr in validator.iter_errors(doc):
            errors.append(f"{fname} schema error at {list(verr.path)}: {verr.message}")

        for idx, feat in enumerate(doc.get("features", [])):
            total_features += 1
            props = feat.get("properties", {})
            fid = props.get("id", f"{fname}#{idx}")
            if fid in seen_ids:
                errors.append(f"Duplicate feature id across datasets: {fid}")
            seen_ids.add(fid)

            # Check provenance
            sids = props.get("source_ids") or []
            if not sids:
                errors.append(f"{fname}:{fid} has empty source_ids")
            for sid in sids:
                if sid not in source_ids:
                    errors.append(f"{fname}:{fid} references orphan source_id {sid}")

            cutoff = props.get("cutoff_date", "")
            if not DATE_RE.match(str(cutoff)):
                errors.append(f"{fname}:{fid} invalid cutoff_date {cutoff!r}")

            tier = props.get("confidence_tier", "unknown")
            tier_counts[tier] = tier_counts.get(tier, 0) + 1

            # Check hypothesis strict tagging
            if fname == "hypotheses.geojson":
                if tier != "scientific_hypothesis":
                    errors.append(f"{fname}:{fid} must use confidence_tier='scientific_hypothesis'")
                if props.get("is_speculative") is not True:
                    errors.append(f"{fname}:{fid} must set is_speculative=true")

            # Check CRS / WGS84 bounds
            geom = feat.get("geometry")
            if geom is not None:
                for lon, lat in iter_coords(geom.get("coordinates", [])):
                    if not (COL_LON_MIN <= lon <= COL_LON_MAX and COL_LAT_MIN <= lat <= COL_LAT_MAX):
                        errors.append(f"{fname}:{fid} out-of-bounds coord ({lon}, {lat})")
                        break
            else:
                if props.get("geometry_precision") != "missing_geometry":
                    errors.append(f"{fname}:{fid} has null geometry without missing_geometry precision flag")

    # Anti-fabrication guard: IE Popular Diocesano (missing coords in MEN/SISE) MUST NOT have fabricated geometry
    infra_doc = json.loads((PROC_DIR / "infrastructure_nodes.geojson").read_text(encoding="utf-8"))
    for feat in infra_doc.get("features", []):
        name_l = feat.get("properties", {}).get("name", "").lower()
        if "popular diocesano" in name_l and feat.get("geometry") is not None:
            errors.append("ANTI-FABRICATION VIOLATION: IE Popular Diocesano has fabricated coordinates!")

    errors += check_claims() + check_underground() + check_media()

    # Check JSON non-GeoJSON processed files reference valid sources
    for jname in ("event_summary.json", "municipal_comparison.json", "hypotheses.json", "press_inventory.json", "news_reports.json", "terrain_transect.json", "underground.json", "tectonics.json", "relief.json", "media.json", "pereira_records.json"):
        jpath = PROC_DIR / jname
        if not jpath.exists():
            errors.append(f"Missing processed JSON: {jname}")
            continue
        txt = jpath.read_text(encoding="utf-8")
        for ref in sorted(set(re.findall(r"SRC-\d{3}", txt))):
            if ref not in source_ids:
                errors.append(f"{jname} references orphan source_id {ref}")

    # Verify checksums
    if CHECKSUM_FILE.exists():
        for line in CHECKSUM_FILE.read_text(encoding="utf-8").splitlines():
            line = line.strip()
            if not line:
                continue
            expected, rel = line.split(None, 1)
            target = ROOT / rel.strip()
            if not target.exists():
                errors.append(f"Checksum target missing: {rel}")
            else:
                actual = sha256_file(target)
                if actual != expected:
                    errors.append(f"Checksum mismatch for {rel}: expected {expected[:12]} got {actual[:12]}")
    else:
        errors.append("data/checksums.sha256 missing")

    print(f"Verified {len(source_ids)} canonical sources, {total_features} GeoJSON features.")
    print("Confidence tier breakdown:", json.dumps(tier_counts, sort_keys=True))

    if errors:
        print(f"\nFAIL ({len(errors)} errors):", file=sys.stderr)
        for e in errors[:40]:
            print("  -", e, file=sys.stderr)
        return 1

    print("\nPASS: Zero orphan source_ids, zero missing cutoff_dates, zero schema/CRS/anti-fabrication violations.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
