# Agent Operating Guide (`AGENTS.md`)

This repository is the **Pereira & Dosquebradas Earthquake & Geomorphology Atlas (M 7.4, August 10, 2026)** — a local-first, reproducible, bilingual (`EN`/`ES`), mobile-optimized interactive geospatial web app and provenance-checked data pipeline.

Before making changes, read:
- [`docs/PROJECT_BRIEF.md`](docs/PROJECT_BRIEF.md) — original user request, framing, design preferences, and deferred GIS upgrade roadmap.
- [`README.md`](README.md) — repository structure and quickstart.
- [`PROVENANCE_REPORT.md`](PROVENANCE_REPORT.md) — data audit, cross-correlation anomalies, and upgrade checklist.
- [`SOURCES.md`](SOURCES.md) — human-readable master bibliography, generated from `data/sources.json`.

---

## 1. Non-Negotiable Invariants

1. **Zero Silent Fabrication:** Never invent coordinates, casualty/damage counts, or official polygon boundaries.
   - Missing geometries stay `geometry: null` with `geometry_precision: "missing_geometry"` and `confidence_tier: "unverified_gap"`.
   - `tests/verify_provenance.py` explicitly fails if `IE Popular Diocesano` (`cod_dane: 166170000256`) receives fabricated coordinates.
   - If a dataset is absent (e.g., 97% of Dosquebradas' buildings lie outside the Copernicus area), render a first-class **Coverage Blind Spot / Data Gap** state. The wider computer reading (`SRC-067`) has gaps too: squares with cloud, few roofs or no picture stay `null`.
2. **Strict Source-First Provenance:** Every GeoJSON feature must carry:
   `id`, `name`, `category`, `municipality`, `confidence_tier`, `geometry_precision`, `cutoff_date` (`YYYY-MM-DD`), non-empty `source_ids` resolving in `data/sources.json`, and `source_notes`.
3. **Epistemic Separation for Speculation:** Informed scientific hypotheses (`HYP-001`–`HYP-005`) must stay isolated in `hypotheses.geojson` / `hypotheses.json` with `confidence_tier: "scientific_hypothesis"` and `is_speculative: true`, rendered with distinct dashed indigo styling and falsification/verification tests.
4. **Rates, Not Raw Counts:** Compare areas by damage per building inside the assessed area (`exposure_analysis.py`). "Not assessed" is `null`, never `0`.
5. **Pin Honesty:** A pin that marks an area uses `comuna_approx` (drawn hollow), one placed from a street address uses `address_interpolated`. Only published coordinates are `exact_coords`.
6. **Private People:** Never publish names of private individuals from the press archive (`PRIVATE` / `WITHHOLD` in `exposure_analysis.py`).
7. **Reproducible Local Pipeline:** Keep all raw snapshots under `data/raw/` with SHA-256 hashes in `data/checksums.sha256` and deterministic normalization under `scripts/`.

---

## 2. Pipeline & Mandatory Verification Commands

```bash
# 1. Refresh raw snapshots (omit --offline to fetch live endpoints)
python3 scripts/fetch_sources.py --offline

# 2. Rebuild processed GeoJSON/JSON, cross-correlations, and schemas
python3 scripts/normalize_and_validate.py

# 3. Copy/minify datasets into app/public/data/ + manifest.json
python3 scripts/build_tiles_or_bundles.py

# 4. MANDATORY GATE — must exit 0 (0 orphan source_ids, 0 missing cutoff_dates, 0 CRS/anti-fabrication errors)
python3 tests/verify_provenance.py

# 5. Typecheck & build web app
npm --prefix app run build

# 6. Optional: refresh single-file offline HTML (app/dist/standalone-atlas.html)
python3 scripts/build_standalone_html.py
```

---

## 3. Frontend Architecture & Known Pitfalls (Do Not Regress!)

- **Stack:** Vite 6 + React 19 + TypeScript + MapLibre GL JS v5 + **Vanilla CSS** (`app/src/styles/tokens.css`, `layout.css`, `components.css`). Do **not** introduce TailwindCSS unless the user explicitly asks.
- **Plain Language First:** Readers are residents, not engineers. Every view opens with everyday words in `EN` and `ES`; technical names, factors and codes go inside `TechDetails` or the drawer's technical section. Never drop a detail, and never let the simple sentence claim more than the data. Story text lives in `components/StoryView.tsx`, map text in `lib/explain.ts` (tapped features). Animations must respect `prefers-reduced-motion`.
- **One idea, one picture, one bar:** The story (`StoryView.tsx`, texts and shots in `storySteps.tsx`) is the opening page and the only place for the 3D scenes. It shows one step at a time. There is exactly one bar to move on (`player-bar`: back, progress with a list of all steps, next). Do not add a second row of steps, tabs or sliders. Closer looks are buttons ("Look closer"), details sit in one fold per step (`ChapterFold`), and the hand-moved time bar lives only in there. Order: the push, the break, the damage, why here, and now. Damage comes before the explanation (user request).
- **One 3D world:** `lib/world.ts` joins five levels (planet, Colombia, the break, the cities, the street) in shared kilometres, so moving between steps is a real camera flight and a place stays where it is on the screen. `Journey.tsx` is the only component that mounts `Stage3D`. "Zoom out" is offered at every step below the planet, and a frame marks where one was. A new scene must become a level or a setting there, never a separate drawing. On phones the picture shrinks to a strip while the text scrolls, so the moving buildings stay visible above the seismograph.
- **Calculated, and it says so:** The squares of the break carry the words "Calculated on one flat sheet" and the outline of that sheet. The search for the start (`lib/locate.ts`) uses three real stations with calculated arrival times and says that these are not their recordings. See-through balls around the stations, marked with seconds and kilometres, meet in the start, and the epicentre is the ground above it (user request). The flash and the branching crack are drawing on top of the model's times. The sinking plate is what the break scenes show. The brown sheet is off unless somebody switches it on (user request). It is the bottom of South America's crust, not the start of the sinking plate. The answer `crust-plate` explains the difference.
- **What moves the plates:** Arrows on the globe come from published turning poles (`SRC-080`, `plate_moves` in `tectonics.json`) and are measured against the average of all plates, so they differ from the 5 cm a year against the northern Andes. The loops in the cut planet are an idea, and the text follows `SRC-081`: sinking cold plates pull most, plates and mantle are one system. Do not go back to "hot currents carry the plates".
- **Keep the picture free:** every shot below the planet uses `clear(home, room)` so that the note on top and the buttons at the foot do not cover it. The land is not lifted by itself (user request).
- **Animations start by themselves** through the one story clock in `lib/clock.ts`. It waits for the camera to arrive, and shows a still, telling moment when the device asks for less motion or after a step back.
- **All damage in one map, every source kept (user request):** `all_damage_grid` is the default layer: for each 250 m square the worst thing any source recorded, with the number of sources that saw heavy damage. The sources count different things: list them side by side, never add them up. The legend and the layer panel switch to one source at a time: `inspections` (city of Pereira `SRC-074`, gas company in Dosquebradas `SRC-075`), `igacAreas` (`SRC-076`), `wideDamage` (computer, `SRC-067`), `damageGrid` (experts). Built by `scripts/ground_checks.py` and `scripts/wide_damage.py`. Publish 250 m squares only, never single buildings, addresses, building names or customer names. Leave out computer marks labelled `unsure`. A pale square never means safe, and a mark we could not confirm is not "wrong": the building may be damaged inside.
- **Damage against ground:** Group zones by the decree's factor (`Fv >= 2`), never by the damage itself. Always show the result without the four hardest-hit districts next to it (`SoilDamage.tsx`).
- **Counts made on the ground beat pictures:** `data/raw/field_surveys.json` holds transcribed tables of the damage survey (`SRC-070`) and the inspections by height (`SRC-071`), shown in `FieldSurvey.tsx`. Inspected buildings are not all buildings, and inspectors did not go everywhere equally often. So show unfit buildings per 1,000 buildings and per 100 inspected ones together. Many inspection records share one map spot that does not fit their district: `fetch_inspections.py` and `ground_checks.py` leave those out.
- **Stretched heights:** The factor is always stated. The ground scenes offer true height, 2 and 4 times (the user found 5 too much). The plate scene exaggerates more and says so.
- **Photos and videos (`scripts/media.py`):** Copy only files with a free licence (CC BY 4.0 or public domain), with credit, licence and page. A picture from another earthquake must say so in its caption. Newsroom and social media videos are embedded after a tap (`youtube-nocookie.com`), never copied. **Educational, not sensational (user request):** each item explains one thing about buildings, no collapses as they happen, no recognisable victims, no names of private people. Say what we did not check. `verify_provenance.py` enforces the rest.
- **Safety advice (`components/ReadyView.tsx`, page "Be ready"):** Every line must follow an official text we opened ourselves, shown with its page (`From`). The national guide `SRC-059` is the main line. Where sources differ, say so instead of mixing them. Never call a house safe, never invent a meeting point, and keep planned shelters apart from meeting points. Shelters come from `scripts/official_maps.py`, unchanged from the city's portal.
- **Say how sure we are:** Every new illustration states what is measured, modelled, rough or not drawn (see `HowSure` in `components/Plain.tsx`). Never draw a fault tilt, depth or activity the source does not give.
- **No false precision:** Pereira's soil zones are the city's own polygons (`SRC-066`, `scripts/official_maps.py`), drawn with thin solid edges. Counting uses the full outlines, the map a copy thinned by up to 3 m. Zone 6 (fill) lies on top of the others and is cut out of them, so each place has one zone. The portal does not say whether the layer equals Plano 14C, and it has no subzones (2A, 3A and so on). Dosquebradas' zones come from a public copy that fits the CARDER study (`SRC-077`). The copy does not name its origin, so they stay `approximate_digitized` until CARDER or the city confirms them.
- **Language & Device Priority:** Bilingual `EN`/`ES` toggle (default `en`, preserving official Spanish decree/agency titles). **Mobile-first for Android**: bottom navigation bar, swipe/tap-expandable bottom-sheet `ProvenanceDrawer`, collapsible layer panel, touch targets `>= 44px`, and zero horizontal overflow (`scrollWidth <= innerWidth` at `390px`).
- **Basemap — DO NOT switch back to CARTO:** CARTO raster tiles returned an **`"API KEY REQUIRED — carto.com/basemaps/apikey"`** watermark. Keep zero-API-key **`Esri World Light Gray Base`** + **`World Light Gray Reference`** (above hillshade) + open **`AWS Terrarium DEM`** hillshade.
- **Android WebView & Proxy Safety:** Keep all four protections intact:
  1. `app/src/components/ErrorBoundary.tsx` wrapping `<App />` in `app/src/main.tsx` (prevents silent white screens).
  2. `app/src/components/FallbackCanvasMap.tsx` — pure HTML5 2D `<canvas>` interactive map (Esri tiles, hatched/striped/dotted layers, touch pan/pinch/zoom, tap-to-inspect into `ProvenanceDrawer`), triggered automatically when WebGL2 or Blob Workers are blocked or manually via `?fallback=1`.
  3. `app/vite.config.ts` with `base: './'`, `host: '0.0.0.0'`, and `allowedHosts: true` on both `server` and `preview` (prevents Vite 6 `403 Forbidden` behind preview proxies).
  4. `app/src/context/AppContext.tsx` checks `window.__ATLAS_DATA__` first (for `standalone-atlas.html`) and otherwise fetches relative `./data/${f}`.
- **Scanned PDFs in `data/raw/`:** `decreto_932_2011.pdf` (17 pages) and `uniandes_pereira_ash_response.pdf` (6 pages) are image-scanned. `pypdf` extracts almost no text from them; **Decreto 932 `Tabla 1` (pp. 25–26) and Zone 1–7 descriptions (pp. 32–35)** were visually transcribed from rendered PNG pages. Run OCR (or visual inspection) before modifying any values.
- **ChatMap Radius Overlap:** `datosdelterremoto.org` returns overlapping query-radius citizen reports (`521` of Dosquebradas' `521` pins appear inside Pereira's `532`). `normalize_and_validate.py` deduplicates by `id` (`532` unique union) and attributes municipality by the geoBoundaries outline (`474` Pereira / `38` Dosquebradas / `20` elsewhere).
- **Street map and search:** `BaseMapSwitch` offers the plain map, OpenStreetMap streets (`lib/streetTiles.ts`, Esri streets in the offline file, which sends no referrer) and a photo. `MapSearch` looks through our own places while typing and asks Nominatim only when the search is submitted, as its rules demand. Keep it that way.
- **Base map ends at zoom 16:** Esri's light gray tiles print "Map data not yet available" on closer levels here, so both sources carry `maxzoom: 16`.
- **Map overlays register on `style.load`, not `load`:** `load` waits for every basemap tile, so one stalled tile would hide all data layers.

---

## 4. Hosting, Git & Backup Conventions

- **GitHub Repository:** `https://github.com/kueblersimon/pereira-dosquebradas-eq-atlas`
  - `main`: full source, raw checksummed snapshots, pipeline, tests, docs.
  - `gh-pages`: compiled `app/dist/` contents + empty `.nojekyll` file (including `standalone-atlas.html`).
- **Live HTTPS Site (free):** `https://kueblersimon.github.io/pereira-dosquebradas-eq-atlas/`
  - User explicitly chose **free GitHub Pages** over a billed Google Cloud project (automatic free GCP Starter Tier returned `CANNOT_CREATE_PROJECT`). Do not provision GCP billing or Cloud Run unless explicitly asked.
- **Google Drive Backup:** `4. Creativity / Earthquake Pereira 2026`
  - Folder ID: `11KwojrP6RipMr1sxiCTbD9k8t2SoW0OB`
  - Bundle zip (`pereira-dosquebradas-eq-atlas-bundle.zip`) File ID: `1RoD20Bo3X9TvlbdpkRJkLCRctT6PT0rc`
  - `standalone-atlas.html` File ID: `1YMWeCvrujXyXECeVeYjypCYFar0Yhlv5`

### The older version (user request: always be able to go back)
`https://kueblersimon.github.io/pereira-dosquebradas-eq-atlas/v1/index.html` is the site as it was on 24 December 2026 before the rebuild, source commit `a1e710d` on `main`. `v2/` is the version of 24 December 2026 before the single 3D world, source commit `532f262`. Every deploy must carry the `v1/` and `v2/` folders along. To go back, check out that commit and deploy it.

### Deploying Updates to GitHub Pages
```bash
npm --prefix app run build && python3 scripts/build_standalone_html.py
rm -rf /tmp/gh-pages-deploy && mkdir -p /tmp/gh-pages-deploy
git fetch origin gh-pages && git archive origin/gh-pages v1 v2 | tar -x -C /tmp/gh-pages-deploy   # keep the older versions
cp -r app/dist/. /tmp/gh-pages-deploy/ && touch /tmp/gh-pages-deploy/.nojekyll
git -C /tmp/gh-pages-deploy init && git -C /tmp/gh-pages-deploy checkout -b gh-pages
git -C /tmp/gh-pages-deploy add -A && git -C /tmp/gh-pages-deploy commit -m "Deploy updated atlas"
git -C /tmp/gh-pages-deploy push https://github.com/kueblersimon/pereira-dosquebradas-eq-atlas.git gh-pages --force
rm -rf /tmp/gh-pages-deploy
```
