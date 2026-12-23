# Pereira & Dosquebradas Earthquake & Geomorphology Atlas (M 7.4, August 10, 2026)

A **local-first, reproducible, bilingual (EN / ES), mobile-optimized** interactive geospatial atlas investigating **where**, **why**, and **who** was impacted across **Pereira (DANE `66001`)** and **Dosquebradas (DANE `66170`)** following the **August 10, 2026 Mww 7.4 earthquake** (~4–5 km near San José del Palmar, Chocó; ~103–116 km depth, USGS `us6000tjl2`).

Every metric, marker, polygon, chart, and hypothesis resolves to a canonical **`data/sources.json`** registry with cutoff dates, confidence tiers, geometry precision flags, and SHA-256 checksums of archived raw snapshots.

---

## Quickstart

### 1. Re-run Data Pipeline & Verification (optional — processed bundles already included)
```bash
pip install -r requirements.txt
python3 scripts/fetch_sources.py --offline   # or omit --offline to refresh live endpoints
python3 scripts/normalize_and_validate.py
python3 scripts/build_tiles_or_bundles.py
python3 tests/verify_provenance.py
```

### 2. Run the Interactive Web App
```bash
cd app
npm install
npm run dev
```
Open `http://127.0.0.1:5173`. Works seamlessly on **Android mobile viewports** (bottom navigation, swipeable bottom-sheet Provenance Drawer, collapsible layer controls, touch swipe comparison) and desktop screens.

---

## Key Features
- **Interactive Map (`MapLibre GL JS` + `Esri World Light Gray` + open `AWS Terrarium` DEM hillshade)**
  - Distinct visual grammar: **solid circles** = satellite/official/citizen point observations, **hatched dashed polygons** = `approximate_digitized` microzonation & sectors, **cross-striped grey polygon** = `unverified_gap` (Dosquebradas satellite blind spot), **dotted indigo corridors** = clearly separated **Scientific Hypotheses** (`is_speculative: true`).
  - **Swipe Compare Mode**: Touch-draggable split divider comparing *Observed Impacts & Gaps* against *Soils & Terrain*.
  - **Audit Mode**: Spotlights every approximate, gap, and speculative layer across the map.
  - **Regional Epicenter Inset**: Animated wave-propagation link from San José del Palmar (`us6000tjl2`) to Pereira–Dosquebradas (~62 km epicentral / ~132 km hypocentral).
- **Click-to-Trace Provenance Drawer**: Every feature opens exact metrics, underlying microzone correlation, caveats, clickable `source_ids`, SHA-256 hashes, and **Verify Source**.
- **Physics & Why Lab**:
  - Interactive animated **West-to-East Geological Profile & Wave-Trapping Explainer**.
  - **Period-Matching Resonance Chart & Animated Building-Sway Simulator** plotting verbatim **Decreto 932 de 2011** spectra against **real Aug 10, 2026 SGC accelerograph peaks** (`CM.FLND`, `CM.CIRS`, `CM.SLNT`, `CM.NIZA`).
- **Who & Impact Panel**:
  - **Data Asymmetry Banner** contrasting Pereira's dual satellite coverage against Dosquebradas' 0-building satellite blind spot.
  - **32-Day UNGRD/RUD Surge Scrubber** (Aug 16 – Sept 17, 2026).
  - **Fasecolda Private Insurance Payouts** (`$841.4B` Pereira #1, `$219.7B` Dosquebradas #3, `$1.09T` Risaralda #1) vs. uninsured RUD households.
  - **Zero Silent Fabrication** card showing `IE Popular Diocesano` (1,221 students, total collapse, missing coordinates in MEN/SISE).
- **Scientific Hypotheses (`HYP-001`–`HYP-005`)**: Dedicated speculative synthesis tab with evidence anchors, proposed mechanisms, map jumps, and concrete falsification/verification tests.
- **Audit Table & Export**: Search, filter, inspect all 1,050 features & 22 sources, and export **CSV** or **GeoJSON** preserving full provenance fields.

---

## Repository Structure
```text
pereira-dosquebradas-eq-atlas/
├── README.md
├── SOURCES.md
├── PROVENANCE_REPORT.md
├── requirements.txt
├── data/
│   ├── raw/                     # Archived snapshots (PDFs, JSON, GeoJSON, HTML)
│   ├── sources.json             # Canonical source registry (SRC-001..SRC-022)
│   ├── checksums.sha256         # SHA-256 integrity hashes for all raw files
│   ├── schema/                  # Draft 2020-12 JSON Schemas
│   └── processed/               # Normalized GeoJSON/JSON layers + hypotheses
├── scripts/
│   ├── fetch_sources.py
│   ├── normalize_and_validate.py
│   └── build_tiles_or_bundles.py
├── tests/
│   └── verify_provenance.py
└── app/                         # Vite + React + TypeScript + MapLibre GL JS (Vanilla CSS)
```
