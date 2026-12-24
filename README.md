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
  - Distinct visual grammar: **solid circles** = satellite/official/citizen point observations, **blurred patches** = `approximate_digitized` microzonation (the hand-placed boxes show in Audit Mode), **dashed polygons** = approximate sectors, **hollow circles** = the source names only an area, not a building, **cross-striped grey polygon** = `unverified_gap` (Dosquebradas outside the Copernicus area), **dotted indigo corridors** = clearly separated **Scientific Hypotheses** (`is_speculative: true`).
  - **Damage per 1,000 buildings**: 250 m cells dividing Copernicus damage by Overture building footprints. Cells outside the assessed area are grey, never zero. Zooming in fades the squares and shows each damaged building.
  - **Felt intensity**: USGS 1 km cells, faint where fewer than 3 people responded.
  - **Rock and soil at the surface**: the official Atlas Geológico de Colombia 2023 (1:500,000) in eight plain-language groups, original symbols and ages kept.
  - **Faults**: seven known active traces (GEM) and every fault the national atlas maps in the region, dotted where hidden. The app says what is not known: activity, tilt or depth.
  - **Guided tour**: six steps in everyday language, offered on the first visit.
  - **Icon pins, place names and a legend** that explains only what is switched on; optional 3D relief and satellite photo.
  - **Tap anything**: one plain sentence first, then technical details and sources.
  - **Swipe Compare Mode**: Touch-draggable split divider comparing *Damage* against *Type of ground* (inside "Choose what to see").
  - **Audit Mode**: Spotlights every approximate, gap, and speculative layer across the map.
  - **Regional Epicenter Inset**: Animated wave-propagation link from San José del Palmar (`us6000tjl2`) to Pereira–Dosquebradas (~62 km epicentral / ~132 km hypocentral).
- **Click-to-Trace Provenance Drawer**: Every feature opens exact metrics, underlying microzone correlation, caveats, clickable `source_ids`, SHA-256 hashes, and **Verify Source**.
- **Why here? tab** (plain words first, technical details one tap away):
  - **How the shaking reached the city**: side view to scale (62 km across, 116 km deep) with the two waves travelling. Arrival times are calculated from assumed average speeds, not recorded.
  - **Look under the ground in 3D**: a block you can turn, tilt, slide and zoom freely (also full screen), from the whole region down to the 250 m damage squares of the city. It has a 9-step tour, a 90-second clock for the break and the waves, and 13 layers. Each layer says whether it is measured, a model, calculated, or our own extrapolation.
    - The flat sheet is the USGS rupture model, which assumes one plane. The second plane that also fits, and a rough "break in 3D" cloud (our extrapolation), can be shown next to it.
    - White rings mark where the record of a fault ends. That is not where the fault is known to end.
  - **The bigger picture: plates over millions of years**: side view and map from 25 million years ago to 10 million years ahead, in eight chapters. The past is a simplified reconstruction with published plate speeds. The future only continues today's plate speed and is not a forecast.
  - **From the waves to your walls**: one 3D scene in which both waves climb through firm ground, volcanic ash and lake mud and sway low, 6-floor and 12-floor buildings. A small physics model calculates it (`app/src/lib/shake.ts`). It explains a pattern and does not assess any real place.
  - **A slice through the ground**: west-east cross-section through Pereira. Height and surface rock are data, depths are published ranges at five places, and the boundary is blurred wherever it is not known.
  - **What lies under your feet**: measured ground surface with published soil thicknesses drawn below it. Stretches without a published thickness are marked `?`.
  - **Every building has its own rhythm**: slider showing resonance for 2, 6 and 12 storeys.
  - Technical details keep the Decree 932 spectra, the elevation profile and the station table.
- **People tab** (opens with "out of every 100 people"):
  - **Data Asymmetry Banner** contrasting Pereira's dual satellite coverage with Dosquebradas, where 97% of mapped buildings lie outside the Copernicus area.
  - **UNGRD/RUD registry timeline** (Aug 16 – Sept 17, 2026), with unpublished days shown as gaps.
  - **Damage rate by comuna** and a searchable list of **243 press-reported places** (no coordinates, private homes withheld).
  - **What news and social media said** (off by default on the map): 13 reports retold in our own words with links, plus counts from the press list, pinned per neighbourhood and never per building. Reports that disagree are shown side by side, private names are left out, and social media posts appear only where fact-checkers had located them.
  - **Fasecolda Private Insurance Payouts** (`$841.4B` Pereira #1, `$219.7B` Dosquebradas #3, `$1.09T` Risaralda #1) vs. uninsured RUD households.
  - **Zero Silent Fabrication** card showing `IE Popular Diocesano` (1,221 students, total collapse, missing coordinates in MEN/SISE).
- **Scientific Hypotheses (`HYP-001`–`HYP-005`)**: Dedicated speculative synthesis tab with evidence anchors, proposed mechanisms, map jumps, and concrete falsification/verification tests.
- **Short first, details on request**: long explanations open with "More", so nothing was removed.
- **Audit Table & Export**: Search, filter, inspect every feature & source, and export **CSV** or **GeoJSON** preserving full provenance fields.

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
│   ├── sources.json             # Canonical source registry (SRC-001..SRC-056)
│   ├── checksums.sha256         # SHA-256 integrity hashes for all raw files
│   ├── schema/                  # Draft 2020-12 JSON Schemas
│   └── processed/               # Normalized GeoJSON/JSON layers + hypotheses
├── scripts/
│   ├── fetch_sources.py
│   ├── fetch_open_context.py    # Overture footprints/boundaries + elevation (network, extra deps)
│   ├── fetch_faults.py          # Active faults near Pereira from the GEM database (network)
│   ├── fetch_geology.py         # National geology, USGS rupture model and catalogue, relief block (network, extra deps)
│   ├── fetch_tectonics.py       # Coast, trench, plate cuts and city heights (network)
│   ├── underground.py           # Builds the geology, fault, 3D and plate-motion layers from data/raw
│   ├── exposure_analysis.py     # Damage per building, boundaries, press list
│   ├── news_reports.py          # Hand-read news reports, grouped by neighbourhood
│   ├── normalize_and_validate.py
│   └── build_tiles_or_bundles.py
├── tests/
│   └── verify_provenance.py
└── app/                         # Vite + React + TypeScript + MapLibre GL JS (Vanilla CSS)
```
