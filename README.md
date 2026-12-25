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

## Going Back to the Earlier Version
The site as it was before the rebuild of 24 December 2026 stays online at <https://kueblersimon.github.io/pereira-dosquebradas-eq-atlas/v1/index.html>. Its source is commit `a1e710d` on `main`. The version after it, before the single 3D world, is at <https://kueblersimon.github.io/pereira-dosquebradas-eq-atlas/v2/index.html> (commit `532f262`). How to restore it: `AGENTS.md`, section 4.

---

## Key Features
- **Story (opening page)**: seventeen short steps in five parts: the push, the break, the damage, why here, and now. One bar with back, progress (tap it for the list of steps) and next. Each step has a "Look for" line, a legend, its sources, and a fold with the details. `app/src/components/StoryView.tsx` holds the player, `storySteps.tsx` the steps.
- **One 3D world**: the story flies from the whole planet with its plate edges down to a street, and every step can be zoomed out to see where it sits. On phones the picture shrinks to a strip while the text scrolls. `app/src/lib/world.ts`, `app/src/components/Journey.tsx`.
- **Photos and videos**: three freely licensed photos, stored with credit and licence (two teaching pictures come from other earthquakes and say so), plus newsroom videos that load from YouTube only after a tap. The list is `scripts/media.py`.
- **Interactive Map (`MapLibre GL JS` + `Esri World Light Gray` + open `AWS Terrarium` DEM hillshade)**
  - Distinct visual grammar: **solid circles** = satellite/official/citizen point observations, **solid areas** = the soil zones of both cities, **dashed polygons** = approximate sectors, **hollow circles** = the source names only an area, not a building, **cross-striped grey polygon** = `unverified_gap` (Dosquebradas outside the Copernicus area), **dotted indigo corridors** = clearly separated **Scientific Hypotheses** (`is_speculative: true`).
  - **All damage sources in one map** (default): each 250 m square shows the worst thing any source recorded: building inspections, notes of the gas company, areas of the geographic institute, a computer and experts reading satellite pictures. One tap shows a single source. Numbers are listed side by side, never added up.
  - **Search and street map**: find an address or place, and switch between the plain map, OpenStreetMap streets and a photo.
  - **Damage per 1,000 buildings, experts only**: 250 m cells dividing Copernicus damage by Overture building footprints. Cells outside the assessed area are grey, never zero. Zooming in fades the squares and shows each damaged building.
  - **Felt intensity**: USGS 1 km cells, faint where fewer than 3 people responded.
  - **Rock and soil at the surface**: the official Atlas Geológico de Colombia 2023 (1:500,000) in eight plain-language groups, original symbols and ages kept.
  - **Faults**: seven known active traces (GEM) and every fault the national atlas maps in the region, dotted where hidden. The app says what is not known: activity, tilt or depth.
  - **Icon pins, place names and a legend** that explains only what is switched on; optional 3D relief and satellite photo.
  - **Tap anything**: one plain sentence first, then technical details and sources.
  - **Swipe Compare Mode**: Touch-draggable split divider comparing *Damage* against *Type of ground* (inside "Choose what to see").
  - **Audit Mode**: Spotlights every approximate, gap, and speculative layer across the map.
- **Click-to-Trace Provenance Drawer**: Every feature opens exact metrics, underlying microzone correlation, caveats, clickable `source_ids`, SHA-256 hashes, and **Verify Source**.
- **The levels of this world**, all free to turn, zoom and show full screen:
  - **The break**: a block you can turn, tilt and zoom (also full screen), 150 km deep, with the start of the earthquake at 116 km, the waves, the USGS rupture model, the sinking plate, earlier quakes and mapped faults. Each layer says whether it is measured, a model, calculated, or our own extrapolation. White rings mark where the record of a fault ends, not where the fault is known to end.
  - **Finding the start**: three real stations hear the quick and the strong wave. The wait between them gives three distances, and only one place below the ground fits all three. Simplified and calculated, not their recordings.
  - **The slow collision**: from the whole planet and its inside to a 3D cut through the plates, with the Andes and their volcanoes growing, from 25 million years ago to 10 million years ahead. Arrows on the globe show how each plate moves today, and the cut shows what drives them: cold plates that sink and pull. The land stays in place and can be lifted off with a button. The past is a simplified reconstruction with published plate speeds, the future only continues today's speed and is not a forecast.
  - **The ground**: the real hills at true height, 2 or 4 times taller, cut open along a line through the city, or seen straight on as a geological cross-section. Eight places show published soil depths as columns. Where a limit is not known, the edge is blurred or marked `?`. The damage lies on the same hills, before and after this step.
  - **The buildings**: both waves climb through firm ground, volcanic ash and lake mud and sway low, 6-floor and 12-floor buildings. Gauges compare how far each one moves. A small physics model calculates it (`app/src/lib/shake.ts`). It explains a pattern and does not assess any real place. The Decree 932 curves are in its technical details.
  - **The recordings**: three instruments in Pereira from a preprint, and the station table.
- **People tab** (opens with "out of every 100 people", the rest folds into questions):
  - **Data Asymmetry Banner** contrasting Pereira's dual satellite coverage with Dosquebradas, where 97% of mapped buildings lie outside the Copernicus area and a computer reading of one satellite picture fills most of the gap.
  - **UNGRD/RUD registry timeline** (Aug 16 – Sept 17, 2026), with unpublished days shown as gaps.
  - **Damage survey by city** (18.6% of homes in Dosquebradas, 14.1% in Pereira). The story adds inspected buildings by height.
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
