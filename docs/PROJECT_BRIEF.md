# Project Brief, Design Goals & Deferred Roadmap

This document preserves the user's original intent, follow-up decisions, and upgrade roadmap so any agent picking up the repository has full context outside the original chat transcript.

---

## 1. Original Objective & Framing
Build a **local-first, reproducible, interactive geospatial atlas** (plus data-ingestion and provenance-verification pipeline) examining **Pereira (DANE `66001`)** and **Dosquebradas (DANE `66170`)**, Risaralda, Colombia, after the **August 10, 2026 Mww 7.4 earthquake** (~4–5 km near San José del Palmar, Chocó; ~103–116 km depth, USGS `us6000tjl2` / SGC revised M 7.4, 96–103 km).

### User Refinements (Prioritize These!)
- **Story focus over rigid A-vs-B scorecard:** Emphasize **where** damage occurred, **why** it occurred (geomorphology, volcanic ash $V_s < 280\text{ m/s}$, Dosquebradas' ~70 m fluvio-lacustrine basin, anthropic fills, intermediate-depth intraslab rupture, structural fatigue), **who** is affected (households, students/schools, Hospital San Jorge, insured vs. uninsured gap), and **what we do not know** (coverage & instrumentation blind spots).
- **Strict geographic scope:** Focus on **Pereira** and **Dosquebradas** (with San José del Palmar epicenter context). Do not dilute the core experience with other municipalities (regional benchmarks are only for contextual comparison charts like Javeriana Cali Table 2 and Fasecolda).
- **Bilingual (`EN` / `ES`):** Full toggle defaulting to English while retaining official Spanish decree/agency titles.
- **Mobile-optimized (Android priority):** Designed to work smoothly on an Android phone's default browser (Chrome) over HTTPS, with a bottom navigation bar, bottom-sheet Provenance Drawer, collapsible layer picker, touch swipe comparison, and a zero-WebGL 2D Canvas compatibility fallback (`?fallback=1`).
- **Informed Scientific Speculation Layer:** Explicitly requested by the user — implemented as `HYP-001` through `HYP-005` (`confidence_tier: "scientific_hypothesis"`, `is_speculative: true`), visually separated with dashed indigo corridors, proposed causal mechanisms, source anchors, and falsification/verification tests.
- **Explainer Animations:** One per idea: the break and the waves in 3D, the plates in 3D, the ground with stretched heights and a cut, waves climbing into buildings, and the **UNGRD RUD registry timeline**.
- **Story first (December 2026):** The user found the page cluttered, with duplicate illustrations and no clear thread. The app now opens with a guided story, shows each idea once, folds the details away, and adds real photos and videos of the damage.
- **Be ready (December 2026):** The user asked for a section on what to do in an earthquake and what to look for in buildings, with verified information only, plus official maps of meeting points or links to the government pages. No public map of meeting points was found for either city. The page says so, shows Pereira's six planned shelters from the city's own map, and links the official offices.
- **Wider damage data (December 2026):** The user found the damage data too local to compare with the ground, asked to keep it, and to analyse press or social media pictures only if no other source exists. One does: Microsoft's computer reading of a satellite picture (`SRC-067`), added as a second damage map with a damage-by-ground comparison. No picture analysis was started. Antigravity then found the official damage survey and 9,593 building inspections, which we checked and added. The inspections of Pereira then turned out to be public as map layers (`SRC-074`) and are in use. Dosquebradas has none online: somebody has to ask the city for them.
- **Rebuild of late December 2026:** The user liked the site and asked to keep a way back (see `AGENTS.md`, the `v1/` folder). Requests: one joined damage map with the option to separate the sources, more data on Dosquebradas, sea floor that does not look like water, a start from the whole planet with the Andes growing, realistic volcanoes with magma channels, a clear link between the pictures, height steps of 2 and 4 instead of 5, a cross-section like a geological profile, a gauge that compares the sway by ground and building height, more real photos of cracks and building heights, 3D views that move freely, legends next to the picture and visible on phone and desktop, fewer repetitions, and a searchable street map.
- **One world, one bar (24 December 2026):** The user liked the rebuild and asked for one progress bar with one way forward and back, plates on the globe with red edges, fewer separate 3D pictures, real zooms between the steps with the option to zoom out, a sign that the squares of the break are a calculation on a plane, a simple simulation of how the start is found, a picture that stays visible above the seismograph, and the damage before the explanation. The user also wondered whether the base of the crust is where the sinking plate starts. It is not, so the sheet stayed and got a clearer name and an explanation.
- **Movement and driving force (24 December 2026):** The user asked for the movement of the plates on the globe, for what science sees as the driving force in the cut, no lifted continent, more distance so that notes and buttons do not cover the scenes, the sinking plate instead of the bottom of the crust in the wave scene, a flash or crack in the break, and see-through marked balls around the stations instead of strings.
- **Less-Obvious & Cross-Correlated Sources:** Specifically sought insights discovered by correlating across datasets, including:
  - **Fasecolda COM-16B (`SRC-014`):** Risaralda = COP `$1.09T` (`43.6%` of Colombia payouts); Pereira `#1` (`$841.4B`) & Dosquebradas `#3` (`$219.7B`) vs. `55,327` RUD-registered families.
  - **Javeriana Cali Table 2 (`SRC-013`):** Pereira AOI02 = `9.58` damaged buildings / `10,000` hab. against `4.35` in Istmina at nearly the same hypocentral distance (132 vs. 130 km). Avoid the `45×` Cali Norte comparison: Cali is about 200 km away.
  - **SGC Accelerographs (`SRC-002`):** `CM.FLND` (`0.98 g` @ `0.3 s`), `CM.CIRS` (`0.78 g` @ `0.3 s`), `CM.SLNT` (`0.73 g` @ `1.0 s`) vs. `CM.NIZA` (`0.06 g` @ `1.0 s`, Vs30 570 m/s, so not a rock reference); plus `CM.CBOCA` (`6.5 km` from Pereira), which USGS manually flagged and withheld.
  - **Pereira RUD anomaly (`SRC-008`):** `viv_averiadas = 0` alongside `23,873` `nohabitables` (municipal coding convention, not zero damage).
  - **Copernicus vs. ICube-SERTIT disagreements:** `137` point-to-point matches (≤ 20 m) with `41` severity disagreements (vs. `108` / `48–49` via polygon snapping on `datosdelterremoto.org`).
  - **ChatMap radius deduplication:** `521` overlapping points between query radii → `532` unique union assigned by municipal boundary (`474` Pereira / `38` Dosquebradas / `20` elsewhere).

---

## 2. Core Design Principles
1. **Zero Silent Fabrication** — transparent gaps over fake precision.
2. **Source-First Provenance** — every marker, polygon, number, and chart links to `data/sources.json` with cutoff date, confidence tier, precision tag, and raw SHA-256 hash.
3. **Visual Legibility First** — light editorial-cartographic theme (`#F7F6F2` alabaster canvas, `#131A22` ink, `#C83E2B` damage, `#0E6BA8` geomorphology, `#B86B00` approximate, `#526071` gap, `#4F46E5` strictly reserved for hypotheses).
4. **Reproducible Local Pipeline** — deterministic builds and automated `verify_provenance.py` gate.

---

## 3. Hosting Decision
- **Active host:** Free **GitHub Pages** (`https://kueblersimon.github.io/pereira-dosquebradas-eq-atlas/`, deployed from `gh-pages` branch).
- **Backup archive:** Google Drive folder `4. Creativity / Earthquake Pereira 2026`.
- **Google Cloud:** User confirmed **not** to create a billed GCP project (automatic free Starter Tier returned `CANNOT_CREATE_PROJECT`).

---

## 4. Deferred Roadmap: Upgrading Approximate Polygons to Official Vectors
The current app works fully standalone with no additional files required. When the user later gathers official GIS layers from a laptop (free under Colombia's *Ley 1712 de 2014* — 10 business days via online PQRSD), follow these steps:

### Official Files to Request (Spanish PQRSD Copy-Paste)
1. **Pereira Microzonation (`Plano No. 14C` — Alcaldía de Pereira / AMCO):** *done with the city's public layer (`SRC-066`), found on 24 December 2026. The request below is only needed to confirm that it is Plano 14C and to get the subzones (2A, 3A and so on).*
   > *Solicito en formato abierto vectorial (Shapefile `.zip`, GeoPackage `.gpkg` o GeoJSON, indicando proyección MAGNA-SIRGAS / EPSG) la capa oficial del **Plano No. 14C — Microzonificación Sísmica de Pereira** (Decreto 932 de 2011, Art. 6; Acuerdos 18 de 2000 y 23 de 2006).*
2. **Dosquebradas Microzonation (Zones 1–5 + `Tabla 5-2` — CARDER / Alcaldía de Dosquebradas):** *a public copy of the zones is in use (`SRC-077`). The request still helps to confirm it and to get the design values.*
   > *Solicito la capa vectorial oficial (Shapefile/GeoPackage/GeoJSON) y la **Tabla 5-2 de coeficientes espectrales de diseño** del estudio de **Microzonificación Sísmica de Dosquebradas** (CARDER / Universidad de los Andes, 1999–2000, Proyecto para la Mitigación de Riesgo Sísmico de Pereira, Dosquebradas y Santa Rosa de Cabal).*
3. **Official Comunas & Barrios Polygons:** Export WMS/WFS from **IDE AMCO** (`https://ideamco.gov.co/geovisor/ideep.php?mun=dosquebradas` & Pereira equivalent) or **DANE MGN** (`geoportal.dane.gov.co`).
4. **Raw SGC Accelerograms (`bna.sgc.gov.co`):** Event `2026-08-10` M 7.4 San José del Palmar (especially `CM.CBOCA`, `CM.FLND`, `CM.CIRS`, `CM.SLNT`) to test `HYP-001`, `HYP-002`, and `HYP-004`.
5. **Verified GPS pin for `IE Popular Diocesano` (`166170000256`):** Entrance along Vía Turín–La Popa (La Badea) from Secretaría de Educación de Dosquebradas.
6. **OCR for `data/raw/uniandes_pereira_ash_response.pdf` (`SRC-020`)** & **post-event Dosquebradas remote sensing** (Pléiades / Sentinel-1 InSAR) to close the satellite blind spot.

### How to Plug New Vectors Into This Repo
1. Save raw files under `data/raw/` and register SHA-256 + metadata in `data/sources.json`.
2. Reproject from MAGNA-SIRGAS (`EPSG:3115` / `EPSG:9377`) to `EPSG:4326`.
3. For Dosquebradas, load the official polygons the way `build_microzonation()` in `scripts/official_maps.py` does for Pereira, and flip `confidence_tier` from `approximate_digitized` → `verified_official` and `geometry_precision` → `digitized_polygon`.
4. Re-run `normalize_and_validate.py`, `build_tiles_or_bundles.py`, `tests/verify_provenance.py`, `npm --prefix app run build`, `build_standalone_html.py`, and redeploy `gh-pages`.
