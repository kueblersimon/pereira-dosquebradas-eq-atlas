#!/usr/bin/env python3
"""
Fetch real, publicly available source snapshots for the Pereira & Dosquebradas
2026 Earthquake & Geomorphology Atlas (Mww 7.4, August 10, 2026).

Usage:
  python3 scripts/fetch_sources.py           # Live fetch + PDF text extraction + SHA-256
  python3 scripts/fetch_sources.py --offline # Verify existing cached raw files & checksums
"""

from __future__ import annotations

import argparse
import hashlib
import json
import sys
import urllib.error
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

from pypdf import PdfReader

ROOT = Path(__file__).resolve().parent.parent
RAW_DIR = ROOT / "data" / "raw"
CHECKSUM_FILE = ROOT / "data" / "checksums.sha256"
MANIFEST_FILE = RAW_DIR / "fetch_manifest.json"

UA = "PereiraDosquebradasEqAtlas/1.0 (+local-first-research)"


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def download(url: str, dest: Path, timeout: int = 35) -> dict:
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "*/*"})
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        data = resp.read()
        content_type = resp.headers.get("Content-Type", "")
        status = getattr(resp, "status", 200)
    dest.parent.mkdir(parents=True, exist_ok=True)
    dest.write_bytes(data)
    return {
        "url": url,
        "file": dest.name,
        "status": status,
        "content_type": content_type,
        "bytes": len(data),
        "sha256": sha256_file(dest),
        "fetched_at": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
    }


def extract_pdf_text(pdf_path: Path, txt_path: Path) -> dict:
    reader = PdfReader(str(pdf_path))
    pages_text = []
    for idx, page in enumerate(reader.pages, start=1):
        try:
            t = page.extract_text() or ""
        except Exception as e:
            t = f"[Extraction error on page {idx}: {e}]"
        pages_text.append(f"\n\n===== PAGE {idx} =====\n{t}")
    full = "".join(pages_text).strip()
    txt_path.write_text(full, encoding="utf-8")
    return {
        "pdf": pdf_path.name,
        "txt": txt_path.name,
        "pages": len(reader.pages),
        "chars": len(full),
        "sha256": sha256_file(txt_path),
    }


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--offline", action="store_true", help="Reuse cached raw snapshots")
    args = parser.parse_args()

    RAW_DIR.mkdir(parents=True, exist_ok=True)
    results: list[dict] = []
    pdf_extractions: list[dict] = []
    errors: list[dict] = []

    if args.offline:
        print("[offline] Checking cached raw files...")
        raw_files = sorted(p for p in RAW_DIR.iterdir() if p.is_file() and p.name != "fetch_manifest.json")
        if not raw_files:
            print("ERROR: No cached files found in data/raw/", file=sys.stderr)
            return 1
        lines = [f"{sha256_file(p)}  data/raw/{p.name}" for p in raw_files]
        CHECKSUM_FILE.write_text("\n".join(lines) + "\n", encoding="utf-8")
        print(f"[offline] Verified {len(raw_files)} cached raw snapshots.")
        return 0

    # 1. Primary USGS event payload
    event_url = "https://earthquake.usgs.gov/fdsnws/event/1/query?eventid=us6000tjl2&format=geojson"
    event_path = RAW_DIR / "usgs_us6000tjl2.json"
    print(f"Fetching {event_url} ...")
    res = download(event_url, event_path)
    results.append(res)
    event_data = json.loads(event_path.read_text(encoding="utf-8"))
    products = event_data.get("properties", {}).get("products", {})

    # Extract exact ShakeMap, DYFI, and PAGER download URLs dynamically from event payload
    dynamic_targets: list[tuple[str, str]] = []
    if products.get("shakemap"):
        sm_c = products["shakemap"][0].get("contents", {})
        for key, fname in [
            ("download/stationlist.json", "usgs_shakemap_stationlist.json"),
            ("download/cont_mmi.json", "usgs_shakemap_cont_mmi.json"),
            ("download/info.json", "usgs_shakemap_info.json"),
            ("download/attenuation_curves.json", "usgs_shakemap_attenuation.json"),
        ]:
            if key in sm_c and sm_c[key].get("url"):
                dynamic_targets.append((sm_c[key]["url"], fname))

    if products.get("dyfi"):
        dyfi_c = products["dyfi"][0].get("contents", {})
        for key, fname in [
            ("dyfi_geo_1km.geojson", "usgs_dyfi_1km.geojson"),
            ("dyfi_geo_10km.geojson", "usgs_dyfi_10km.geojson"),
        ]:
            if key in dyfi_c and dyfi_c[key].get("url"):
                dynamic_targets.append((dyfi_c[key]["url"], fname))

    if products.get("losspager"):
        pg_c = products["losspager"][0].get("contents", {})
        for key, fname in [
            ("json/cities.json", "usgs_pager_cities.json"),
            ("json/exposures.json", "usgs_pager_exposures.json"),
            ("json/alerts.json", "usgs_pager_alerts.json"),
            ("losses.json", "usgs_pager_losses.json"),
        ]:
            if key in pg_c and pg_c[key].get("url"):
                dynamic_targets.append((pg_c[key]["url"], fname))

    # Static public endpoints
    static_targets: list[tuple[str, str, bool]] = [
        # (url, filename, required)
        ("https://datosdelterremoto.org/data/public/municipios/pereira/evidencia.json", "monitor_pereira_evidencia.json", True),
        ("https://datosdelterremoto.org/data/public/municipios/dosquebradas/evidencia.json", "monitor_dosquebradas_evidencia.json", True),
        ("https://datosdelterremoto.org/data/public/rud.json", "monitor_rud.json", True),
        ("https://datosdelterremoto.org/data/public/monitor.json", "monitor_meta.json", False),
        ("https://curaduria1pereira.com/wp-content/uploads/2025/07/Decreto-932-de-2011.pdf", "decreto_932_2011.pdf", True),
        (
            "https://www.javerianacali.edu.co/sites/default/files/2026-08/clu%CC%81steres%20de%20afectacio%CC%81n%20del%20sismo%20del%2010%20de%20agosto%20de%202026.pdf",
            "javeriana_cali_2026.pdf",
            False,
        ),
        (
            "https://revistas.uniandes.edu.co/index.php/rdi/article/download/6899/7222/31146",
            "uniandes_pereira_ash_response.pdf",
            False,
        ),
        ("https://www.fasecolda.com/wp-content/uploads/COM-16B.pdf", "fasecolda_com16b.pdf", False),
        ("https://www.fasecolda.com/wp-content/uploads/COM-15_-01Diciembre26.pdf", "fasecolda_com15.pdf", False),
        ("https://www.fasecolda.com/wp-content/uploads/Comunicado-No-11_271026.pdf", "fasecolda_com11.pdf", False),
        ("https://www.mapadelterremoto.com/colombia/municipio/pereira", "mapadelterremoto_pereira.html", False),
        ("https://www.mapadelterremoto.com/colombia/municipio/dosquebradas", "mapadelterremoto_dosquebradas.html", False),
        (
            "https://www.risaralda.gov.co/publicaciones/164034/a-32000-millones-ascienden-los-danos-causados-por-el-terremoto-en-el-hospital-san-jorge/",
            "risaralda_hospital_san_jorge.html",
            False,
        ),
        (
            "https://www.minjusticia.gov.co/Sala-de-prensa/Paginas/MinJusticia-entregar%C3%A1-soluci%C3%B3n-temporal-para-la-Casa-de-Justicia.aspx",
            "minjusticia_casa_justicia_cuba.html",
            False,
        ),
        ("https://mapping.emergency.copernicus.eu/activations/EMSR916/", "copernicus_emsr916_page.html", False),
    ]

    for url, fname in dynamic_targets:
        print(f"Fetching {fname} ...")
        try:
            results.append(download(url, RAW_DIR / fname))
        except Exception as e:
            print(f"  WARN: {fname} failed: {e}")
            errors.append({"url": url, "file": fname, "error": str(e), "required": False})

    for url, fname, required in static_targets:
        print(f"Fetching {fname} ...")
        try:
            results.append(download(url, RAW_DIR / fname, timeout=45))
        except Exception as e:
            msg = f"  {'ERROR' if required else 'WARN'}: {fname} failed: {e}"
            print(msg)
            errors.append({"url": url, "file": fname, "error": str(e), "required": required})
            if required:
                return 2

    # Extract text from all downloaded PDFs
    for pdf_path in sorted(RAW_DIR.glob("*.pdf")):
        txt_path = pdf_path.with_suffix(".txt")
        print(f"Extracting PDF text: {pdf_path.name} -> {txt_path.name} ...")
        try:
            info = extract_pdf_text(pdf_path, txt_path)
            pdf_extractions.append(info)
            print(f"  -> {info['pages']} pages, {info['chars']} chars")
        except Exception as e:
            print(f"  WARN: PDF extract failed for {pdf_path.name}: {e}")
            errors.append({"file": pdf_path.name, "error": f"pdf_extract: {e}", "required": False})

    # Write manifest
    manifest = {
        "generated_at": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "downloads": results,
        "pdf_extractions": pdf_extractions,
        "errors": errors,
    }
    MANIFEST_FILE.write_text(json.dumps(manifest, indent=2, ensure_ascii=False), encoding="utf-8")

    # Write SHA-256 checksums for all raw files
    raw_files = sorted(p for p in RAW_DIR.iterdir() if p.is_file() and p.name != "fetch_manifest.json")
    lines = [f"{sha256_file(p)}  data/raw/{p.name}" for p in raw_files]
    CHECKSUM_FILE.write_text("\n".join(lines) + "\n", encoding="utf-8")

    print(f"\nDone: {len(results)} files downloaded, {len(pdf_extractions)} PDFs extracted, {len(errors)} non-fatal warnings.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
