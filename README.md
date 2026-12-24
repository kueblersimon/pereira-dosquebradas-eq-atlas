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
- **Story (opening page)**: nine short chapters from the break to the open questions and what you can do. Each has one moving picture, a "Look for" line, its sources, and a way deeper into the map or the 3D scenes. `app/src/components/StoryView.tsx`.
- **Photos and videos**: one freely licensed photo, stored with credit and licence, plus newsroom videos that load from YouTube only after a tap. The list is `scripts/media.py`.
- **Interactive Map (`MapLibre GL JS` + `Esri World Light Gray` + open `AWS Terrarium` DEM hillshade)**
  - Distinct visual grammar: **solid circles** = satellite/official/citizen point observations, **solid areas** = the city's official soil map of Pereira, **blurred patches** = hand-placed soil zones of Dosquebradas (the boxes show in Audit Mode), **dashed polygons** = approximate sectors, **hollow circles** = the source names only an area, not a building, **cross-striped grey polygon** = `unverified_gap` (Dosquebradas outside the Copernicus area), **dotted indigo corridors** = clearly separated **Scientific Hypotheses** (`is_speculative: true`).
  - **Damage per 1,000 buildings**: 250 m cells dividing Copernicus damage by Overture building footprints. Cells outside the assessed area are grey, never zero. Zooming in fades the squares and shows each damaged building.
  - **Felt intensity**: USGS 1 km cells, faint where fewer than 3 people responded.
  - **Rock and soil at the surface**: the official Atlas Geológico de Colombia 2023 (1:500,000) in eight plain-language groups, original symbols and ages kept.
  - **Faults**: seven known active traces (GEM) and every fault the national atlas maps in the region, dotted where hidden. The app says what is not known: activity, tilt or depth.
  - **Icon pins, place names and a legend** that explains only what is switched on; optional 3D relief and satellite photo.
  - **Tap anything**: one plain sentence first, then technical details and sources.
  - **Swipe Compare Mode**: Touch-draggable split divider comparing *Damage* against *Type of ground* (inside "Choose what to see").
  - **Audit Mode**: Spotlights every approximate, gap, and speculative layer across the map.
- **Click-to-Trace Provenance Drawer**: Every feature opens exact metrics, underlying microzone correlation, caveats, clickable `source_ids`, SHA-256 hashes, and **Verify Source**.
- **In 3D tab**: five scenes, one at a time, each with short questions, a "How sure is this picture?" list and technical details:
  - **The break**: a block you can turn, tilt and zoom (also full screen), 116 km deep, with the waves, the USGS rupture model, the sinking plate, earlier quakes and mapped faults. Each layer says whether it is measured, a model, calculated, or our own extrapolation. White rings mark where the record of a fault ends, not where the fault is known to end.
  - **The slow collision**: a 3D cut through the plates from 24 million years ago to 10 million years ahead. The land lifts off to show the plate below. The past is a simplified reconstruction with published plate speeds, the future only continues today's speed and is not a forecast.
  - **The ground**: the real hills at true height, 5 or 9 times taller, cut open along a line through the city. Eight places show published soil depths as columns. Where a limit is not known, the edge is blurred or marked `?`. The same view can show the damage in both cities, marked by a computer. A chart below compares damage with the kind of ground.
  - **The buildings**: both waves climb through firm ground, volcanic ash and lake mud and sway low, 6-floor and 12-floor buildings. A small physics model calculates it (`app/src/lib/shake.ts`). It explains a pattern and does not assess any real place. The Decree 932 curves are in its technical details.
  - **The recordings**: three instruments in Pereira from a preprint, and the station table.
- **People tab** (opens with "out of every 100 people", the rest folds into questions):
  - **Data Asymmetry Banner** contrasting Pereira's dual satellite coverage with Dosquebradas, where 97% of mapped buildings lie outside the Copernicus area and a computer reading of one satellite picture fills most of the gap.
  - **UNGRD/RUD registry timeline** (Aug 16 – Sept 17, 2026), with unpublished days shown as gaps.
  - **Damage survey by city** (18.6% of homes in Dosquebradas, 14.1% in Pereira). The "In 3D" page adds inspected buildings by height.
  - **Damage rate by comuna**, by computer (both cities) or by experts (central Pereira), and a searchable list of **243 press-reported places** (no coordinates, private homes withheld).
  - **What news and social media said** (off by default on the map): 13 reports retold in our own words with links, plus counts from the press list, pinned per neighbourhood and never per building. Reports that disagree are shown side by side, private names are left out, and social media posts appear only where fact-checkers had located them.
  - **Fasecolda Private Insurance Payouts** (`$841.4B` Pereira #1, `$219.7B` Dosquebradas #3, `$1.09T` Risaralda #1) vs. uninsured RUD households.
  - **Zero Silent Fabrication** card showing `IE Popular Diocesano` (1,221 students, total collapse, missing coordinates in MEN/SISE).
- **Be ready tab**: what to do while it shakes (six situations), afterwards and before, how to read cracks, nine things to look for in a brick house, two myths, where official advice differs, Pereira's planned shelters, and links to the official offices. Each line names its source and page. No public map of evacuation meeting points was found for either city, and the page says so. `app/src/components/ReadyView.tsx`.
- **Evidence tab**: open questions, and all data and sources.
- **Scientific Hypotheses (`HYP-001`–`HYP-005`)**: Speculative synthesis kept apart from the facts, with evidence anchors, proposed mechanisms, map jumps, and concrete falsification/verification tests.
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
│   ├── sources.json             # Canonical source registry (SRC-001..SRC-058)
│   ├── checksums.sha256         # SHA-256 integrity hashes for all raw files
│   ├── schema/                  # Draft 2020-12 JSON Schemas
│   └── processed/               # Normalized GeoJSON/JSON layers + hypotheses
├── scripts/
│   ├── fetch_sources.py
│   ├── fetch_open_context.py    # Overture footprints/boundaries + elevation (network, extra deps)
│   ├── fetch_faults.py          # Active faults near Pereira from the GEM database (network)
│   ├── fetch_geology.py         # National geology, USGS rupture model and catalogue, relief block (network, extra deps)
│   ├── fetch_tectonics.py       # Coast, trench, plate cuts and city heights (network)
│   ├── fetch_relief.py          # Heights for the plate scene and the stretched hills (network)
│   ├── fetch_media.py           # Freely licensed photos and clip from Wikimedia Commons (network)
│   ├── media.py                 # List of photos and videos with captions, credits and licences
│   ├── underground.py           # Builds the geology, fault, 3D and plate-motion layers from data/raw
│   ├── exposure_analysis.py     # Damage per building, boundaries, press list
│   ├── news_reports.py          # Hand-read news reports, grouped by neighbourhood
│   ├── normalize_and_validate.py
│   └── build_tiles_or_bundles.py
├── tests/
│   └── verify_provenance.py
└── app/                         # Vite + React + TypeScript + MapLibre GL JS (Vanilla CSS)
```
