# Master Provenance & Audit Report (`PROVENANCE_REPORT.md`)

Generated: **2026-12-23**  
Verification Status: `python3 tests/verify_provenance.py` → **PASS** (22 canonical sources, 1,050 GeoJSON features, 0 orphan `source_ids`, 0 missing `cutoff_date` fields, 0 fabricated coordinates).

---

## 1. Feature Confidence Breakdown
| Confidence Tier | Count | Description |
|---|---:|---|
| `verified_official` | 39 | SGC/USGS seismic stations (`<=130 km`), ShakeMap MMI contours, Copernicus AOI polygon, official hospitals/airport/viaduct/schools, MinJusticia Cuba collapse |
| `satellite_unvalidated` | 445 | **193** Copernicus EMSR916 points (Pereira AOI02) + **252** ICube-SERTIT Charter 1048 UrbanP points (Pereira) — NOT field-validated |
| `citizen_reported` | 535 | **532** deduplicated ChatMap / OSM Colombia WhatsApp pins + **3** press-compiled landmark collapses (`mapadelterremoto.com`) |
| `approximate_digitized` | 24 | **10** Pereira Decreto 932 zones + **5** Dosquebradas CARDER zones + **9** urban sector/curfew boxes |
| `unverified_gap` | 2 | Dosquebradas satellite blind-spot polygon + `IE Popular Diocesano` (`geometry: null`, missing coords in MEN/SISE) |
| `scientific_hypothesis` | 5 | `HYP-001` through `HYP-005` (`is_speculative: true`, clearly separated dashed indigo corridors) |

---

## 2. Key Cross-Correlation & Anomaly Findings
1. **Dosquebradas Satellite Blind Spot (Data Asymmetry):**  
   Neither Copernicus EMSR916, ICube-SERTIT (Charter 1048), nor UNITAR-UNOSAT classified a single building in Dosquebradas (~4 km across Río Otún from Pereira AOI02). Yet official RUD records report **609 destroyed + 4,179 uninhabitable homes (4,788 unusable)** and MEN/SISE documents **3 collapsed/partially collapsed schools affecting 2,425 students**.
2. **Copernicus vs. ICube-SERTIT Disagreements (Pereira):**  
   Programmatic 20 m Haversine matching across raw point coordinates finds **137 overlapping pairs with 41 severity disagreements** (consistent with the official `datosdelterremoto.org` monitor's polygon-snapped **108 overlaps / 48–49 disagreements**).
3. **ChatMap Radius Overlap Deduplication:**  
   `datosdelterremoto.org` reports 532 citizen pins for Pereira and 521 for Dosquebradas — **521 overlap identically**. Taking the unique union yields **532 distinct pins**; splitting by the approximate Río Otún centerline assigns **487 to Pereira** and **45 north of the river to Dosquebradas**.
4. **Pereira RUD `viv_averiadas = 0` Coding Anomaly:**  
   Pereira's UNGRD RUD capture (`2026-09-17`) records `4,341` destroyed, `23,873` uninhabitable, `18,798` habitable, and **`0` `viv_averiadas`**, reflecting a municipal coding convention rather than zero damaged dwellings.
5. **Urban Strong-Motion Flag (`CM.CBOCA`):**  
   The closest SGC accelerograph to Pereira (**`CM.CBOCA`, 6.6 km away**) appears with `pga=null` at the summary level in USGS ShakeMap `stationlist.json` even though horizontal channels recorded `1.83%g PGA` and `3.71%g Sa(1.0s)`. Nearby DYFI macroseismic cells span a **9× range (`9.7%g–85.8%g`)**.
6. **Microzone Point Concentration:**  
   Under the approximate polygons, **684 of 977** Pereira mapped/reported points fall inside **Zona 3A (Centro–Álamos–Parque Industrial, 20–25 m volcanic ash, `Fv = 2.40`)**, and **29 of 38** Dosquebradas points fall inside **Zona 3 (~70 m deep fluvio-lacustrine basin)**.
7. **Fasecolda Insurance Concentration (COM-16B, Dec 2, 2026):**  
   **Risaralda** leads Colombia in private insurance payouts (**\$1.09T COP, 43.6% of \$2.50T national**), with **Pereira #1 (\$841.4B)** and **Dosquebradas #3 (\$219.7B)** — highlighting a sharp recovery gap against **55,327 RUD-registered households**.
8. **Zero Silent Fabrication (`IE Popular Diocesano`):**  
   `cod_dane: 166170000256` (1,221 students, `Colapso total`) has `geometry: null` in MEN/SISE (`confianza_geo: 3 - BAJA`). It is enforced to have `geometry: null` by `tests/verify_provenance.py`.

---

## 3. Exact Follow-Up Files Needed to Upgrade Approximate Layers to Official Vectors
To replace `approximate_digitized` and `unverified_gap` records with official GIS boundaries:
1. **Pereira Microzonation Vector — `Plano No. 14C` (Shapefile / GeoPackage, EPSG:3115 or 4326):**  
   Referenced in *Decreto 932 de 2011, Art. 6 (p. 35)* (Acuerdos 18 de 2000 & 23 de 2006). Request from **Secretaría de Planeación de Pereira / Curadurías Urbanas / AMCO**.
2. **Dosquebradas Microzonation Vector & `Tabla 5-2` PDF (Shapefile + non-scanned spectral table):**  
   From *CARDER / Universidad de los Andes (1999–2000), Proyecto para la Mitigación de Riesgo Sísmico de Pereira, Dosquebradas y Santa Rosa de Cabal*. Request from **CARDER** or **Alcaldía de Dosquebradas — Planeación Municipal**.
3. **Official Comunas & Barrios Polygons (Pereira & Dosquebradas):**  
   Export WMS/WFS layers from **IDE AMCO** (`https://ideamco.gov.co/geovisor/ideep.php?mun=dosquebradas` & Pereira equivalent).
4. **Dosquebradas Post-Event Remote Sensing (Pléiades / WorldView / Sentinel-1 InSAR):**  
   No public Rapid Mapping activation covered Dosquebradas; optical or InSAR damage proxy maps are required to close the satellite blind spot.
5. **Verified GPS Coordinate for `IE Popular Diocesano` (`166170000256`):**  
   Confirm field entrance coordinate along Vía Turín–La Popa (La Badea) from Secretaría de Educación de Dosquebradas.
6. **Raw SGC Accelerogram Waveforms (Pereira/Dosquebradas urban stations + `CM.CBOCA` audit):**  
   Request MiniSEED waveforms from **Servicio Geológico Colombiano (RNAC)** to test `HYP-001`, `HYP-002`, and `HYP-004`.
7. **OCR Extraction of `uniandes_pereira_ash_response.pdf` (SRC-020):**  
   Archived PDF is image-scanned; run Tesseract OCR to extract exact 1999 volcanic ash dynamic curve tables.
