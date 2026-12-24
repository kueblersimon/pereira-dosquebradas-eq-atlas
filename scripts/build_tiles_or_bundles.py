#!/usr/bin/env python3
"""
Copy and minify validated processed datasets + sources registry into app/public/data/
and emit manifest.json with feature counts, byte sizes, and SHA-256 checksums.
"""

from __future__ import annotations

import hashlib
import json
import shutil
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PROC_DIR = ROOT / "data" / "processed"
SOURCES_FILE = ROOT / "data" / "sources.json"
OUT_DIR = ROOT / "app" / "public" / "data"


def sha256_bytes(b: bytes) -> str:
    return hashlib.sha256(b).hexdigest()


def main() -> int:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    files_meta = []

    targets = sorted(PROC_DIR.iterdir()) + [SOURCES_FILE]
    for src in targets:
        if not src.is_file() or src.suffix not in (".json", ".geojson"):
            continue
        raw_obj = json.loads(src.read_text(encoding="utf-8"))
        compact = json.dumps(raw_obj, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
        dest = OUT_DIR / src.name
        dest.write_bytes(compact)

        entry = {
            "file": src.name,
            "bytes": len(compact),
            "sha256": sha256_bytes(compact),
        }
        if isinstance(raw_obj, dict) and raw_obj.get("type") == "FeatureCollection":
            entry["feature_count"] = len(raw_obj.get("features", []))
        elif src.name == "sources.json" and isinstance(raw_obj, dict):
            entry["source_count"] = len(raw_obj.get("sources", []))
        files_meta.append(entry)
        print(f"Bundled {src.name}: {len(compact):,} bytes" + (f" ({entry['feature_count']} features)" if "feature_count" in entry else ""))

    # Photos and the hosted clip named in media.json, nothing else
    media_dir = OUT_DIR.parent / "media"
    shutil.rmtree(media_dir, ignore_errors=True)
    media_dir.mkdir()
    for item in json.loads((PROC_DIR / "media.json").read_text(encoding="utf-8"))["items"]:
        for key in ("file", "poster"):
            if item.get(key):
                shutil.copyfile(ROOT / "data" / "raw" / item[key], media_dir / item[key])

    manifest = {
        "generated_at": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "bundle_dir": "app/public/data",
        "files": files_meta,
        "total_bytes": sum(f["bytes"] for f in files_meta),
    }
    (OUT_DIR / "manifest.json").write_text(
        json.dumps(manifest, indent=2, ensure_ascii=False), encoding="utf-8"
    )
    print(f"\nManifest written: {len(files_meta)} datasets, {manifest['total_bytes'] / 1024:.1f} KB total.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
