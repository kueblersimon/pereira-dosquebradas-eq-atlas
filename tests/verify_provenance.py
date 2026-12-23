#!/usr/bin/env python3
"""
Provenance, schema, CRS, anti-fabrication, and checksum verification suite.
Exits non-zero if any feature lacks source_ids, cutoff_date, confidence_tier,
geometry_precision, references an orphan source_id, has invalid coordinates,
or violates scientific-hypothesis separation rules.
"""

from __future__ import annotations

import hashlib
import json
import re
import sys
from pathlib import Path

from jsonschema import Draft202012Validator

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

    # Check JSON non-GeoJSON processed files reference valid sources
    for jname in ("event_summary.json", "municipal_comparison.json", "hypotheses.json"):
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
