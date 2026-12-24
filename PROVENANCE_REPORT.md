# Master Provenance & Audit Report (`PROVENANCE_REPORT.md`)

Generated: **2026-12-24**  
Verification Status: `python3 tests/verify_provenance.py` → **PASS** (81 canonical sources, 5,472 GeoJSON features, 0 orphan `source_ids`, 0 missing `cutoff_date` fields, 0 fabricated coordinates).

---

## 1. Feature Confidence Breakdown
| Confidence Tier | Count | Description |
|---|---:|---|
| `verified_official` | 52 | **7** soil zones and **6** planned shelters from the city of Pereira, SGC/USGS seismic stations (`<=130 km`), ShakeMap MMI contours, Copernicus AOI polygon, official hospitals/airport/viaduct/schools, MinJusticia Cuba collapse |
| `satellite_unvalidated` | 2,513 | **991** squares of 250 m that join all damage sources (some of them were also visited, the app says which) + **922** squares of 250 m read by a computer in both cities (`SRC-067`), **155** expert-assessed 250 m damage-rate cells, plus **193** Copernicus EMSR916 points (Pereira AOI02) + **252** ICube-SERTIT Charter 1048 UrbanP points (Pereira) — NOT field-validated |
| `citizen_reported` | 599 | **40** neighbourhoods named in the news (centre of the neighbourhood, off by default), **23** USGS felt-intensity cells, plus **532** deduplicated ChatMap / OSM Colombia WhatsApp pins + **4** press-compiled landmark incidents (`mapadelterremoto.com`) |
| `approximate_digitized` | 763 | **692** fault traces + **44** surface rock units + **5** Dosquebradas CARDER zones (`SRC-077`) + **22** comuna and sector outlines from OpenStreetMap |
| `unverified_gap` | 1,540 | **211** joined squares that no source covers + **1,047** grid cells outside the Copernicus area + **280** squares without a clear view in the computer reading + Dosquebradas outside-area polygon + `IE Popular Diocesano` (`geometry: null`, missing coords in MEN/SISE) |
| `scientific_hypothesis` | 5 | `HYP-001` through `HYP-005` (`is_speculative: true`, clearly separated dashed indigo corridors) |

---

## 2. Key Cross-Correlation & Anomaly Findings
1. **Dosquebradas Outside the Experts' Satellite Area (see finding 13 for the wider data):**  
   The Copernicus area only clips the south bank of Dosquebradas: **61,091 of 62,713 mapped buildings (97%)** lie outside it, and just 4 damage points fall inside the municipality, all 26 to 113 m from the boundary. Yet official RUD records report **609 destroyed + 4,179 uninhabitable homes (4,788 unusable)** and MEN/SISE documents **3 collapsed/partially collapsed schools affecting 2,425 students**.
2. **Copernicus vs. ICube-SERTIT Disagreements (Pereira):**  
   Programmatic 20 m Haversine matching across raw point coordinates finds **137 overlapping pairs with 41 severity disagreements** (consistent with the official `datosdelterremoto.org` monitor's polygon-snapped **108 overlaps / 48–49 disagreements**).
3. **ChatMap Radius Overlap Deduplication:**  
   `datosdelterremoto.org` reports 532 citizen pins for Pereira and 521 for Dosquebradas, and **521 overlap identically**. The unique union is **532 pins**. By municipal boundary, **474 are in Pereira, 38 in Dosquebradas and 20 in neighbouring municipalities**. (An earlier version used a guessed river line: 487 / 45.)
4. **Pereira RUD `viv_averiadas = 0` Coding Anomaly:**  
   Pereira's UNGRD RUD capture (`2026-09-17`) records `4,341` destroyed, `23,873` uninhabitable, `18,798` habitable, and **`0` `viv_averiadas`**, reflecting a municipal coding convention rather than zero damaged dwellings.
5. **No Trusted Urban Strong-Motion Record (`CM.CBOCA`):**  
   The closest accelerograph (6.5 km) recorded only `1.83%g`, and USGS marked all its amplitudes `ManuallyFlagged` and withheld it from the ShakeMap. The file does not say why, so its low readings must not be read as weak shaking. A preprint (`SRC-031`, not peer reviewed) uses it as a rock reference and shows three stations on soft ground in Pereira with peaks of 0.19 to 0.29 g. Their coordinates are not published, and the values here were read off the chart. Of the 23 felt-intensity cells within 15 km, 15 rest on one response. The 8 with three or more agree on intensity 7.5–8.2.
6. **Damage per Building and Soil Zone, Experts' Points Only (see finding 13; recalculated on 24 December 2026 with the city's map, `SRC-066`):**  
   Raw counts (712 of 977 points in Zone 3, 168 in Zone 6) mostly reflect where buildings and observers are. Per 1,000 buildings inside the Copernicus area: **deep ash (Zone 3) 6.5, man-made fill (Zone 6) 4.0, thin ash (Zone 1) 1.1, river deposits (Zone 5) 0.6**. Zones 2 and 4 were not surveyed, and Zone 7 holds only 41 surveyed buildings.
   - Deep ash and fill together: 5.9 against 1.1 on all other ground, **5.4 times, or 2.0 to 7.2 if the outlines are moved by 100 or 300 m**. The other ground holds only 11 damaged buildings.
   - Deep ash alone against everything else: 2.8 times, but 0.8 to 3.0 if moved. This comparison is fragile, because fill strips run through the damaged centre.
   - Fill shows less damage than deep ash, although the decree gives it the highest long-period factor. Soil alone does not explain the pattern. Building height, age and material are not controlled for.
   - Zones 3 and 6 were grouped after we had seen the rates, so treat this as a description, not a test. The earlier figure (2.5 times inside a hand-drawn Zone 3A) is replaced.
7. **Fasecolda Insurance Concentration (COM-16B, Dec 2, 2026):**  
   **Risaralda** leads Colombia in private insurance payouts (**\$1.09T COP, 43.6% of \$2.50T national**), with **Pereira #1 (\$841.4B)** and **Dosquebradas #3 (\$219.7B)** — highlighting a sharp recovery gap against **55,327 RUD-registered households**.
8. **Zero Silent Fabrication (`IE Popular Diocesano`):**  
   `cod_dane: 166170000256` (1,221 students, `Colapso total`) has `geometry: null` in MEN/SISE (`confianza_geo: 3 - BAJA`). It is enforced to have `geometry: null` by `tests/verify_provenance.py`.
9. **Drawn, Calculated or Extrapolated Parts of the 3D View and the Plate Animation:**  
   These are illustrations, not map features, so they are not in the table above.
   - The USGS rupture model assumes one flat plane (strike 226°, dip 72°). A second plane (strike 124°, dip 59°) also fits the waves. Deep later earthquakes typically lie 32 km to the side of the first plane. The "break in 3D" cloud, 10 km thick, is our extrapolation.
   - Only 3 of the 7 active faults near Pereira have both a tilt and a depth in `SRC-025`. Garrapatas (50° NW) and the two Romeral traces (65° E, a system average) have a tilt in `SRC-055` but no depth. They are drawn dashed to 15 km, a depth we chose. The tilt of the Toro fault is unknown.
   - **Sources disagree on Armenia and Montenegro:** 72° east in `SRC-025`, steep to the west in `SRC-055`. We draw the east version, because `SRC-055` also describes both as normal faults with the west side up, which fits an east tilt better. That last step is our inference.
   - Past plate motion is calculated from the stage rotations of `SRC-056`, at the trench at 4.85° N. Today and the future use 51.9 mm per year toward N78°E, held constant. Other published values for today are 52.8 and 69.0. The dates for the rock entering the trench (3.3 to 3.6 million years ago) and for Malpelo reaching it (about 7.6 million years ahead) are our arithmetic.
   - Volcano dates come from `SRC-053` (full paper read) and `SRC-054` (a conference abstract, no full paper found). When the Panamá block arrived is disputed.
   - The scene "From the waves to your walls" is calculated, not recorded. Published: ash thickness and maximum depth of the lake deposits (`SRC-011`, `SRC-012`). Assumed by us: wave speeds in the ground, the incoming shaking, building rhythms, and the bend at which cracks are drawn.
   - The red plate edges on the globe come from the model PB2002 (`SRC-079`), simplified to about 17 km. The names stand where there was room.
   - The arrows on the globe are calculated from the turning poles of `SRC-080`. We could not open that paper and read its table from the open software MintPy. They show speed against the average of all plates (Nazca about 7 cm a year, South America about 1), not against the northern Andes (5 cm, `SRC-048`).
   - The loops inside the planet are drawn as an idea. That sinking plates pull most follows `SRC-081`, of which we read about the first half. How deep the plate reaches below Colombia is not in our sources.
   - The flash and the branching crack on the sheet are drawn. Only the order and the times come from `SRC-027`.
   - "How stations find the place" uses the real positions of CTRUJ, ARMEC and CANSE (`SRC-002`). The waits of 13.0 to 13.4 seconds are calculated with average speeds (7.7 and 4.4 km per second), not read off recordings, so the three distances meet perfectly. Real locations use many more stations and keep an error of several kilometres.
   - The dashed outline around the break is the edge of the flat plane that `SRC-027` assumes.
10. **Stretched Heights, Soil Columns and Pictures:**  
   - Heights come from `SRC-024`. The plate scene stretches the land 12 times. A button lifts it off for show. The city view offers true height, 2 and 4 times.
   - The soil columns use the depth ranges of `SRC-011`, `SRC-012` and `SRC-030`. Where only an upper or lower limit is published, the edge is blurred. The places for Cuba, the airport, filled-in land, the centre and the Otún lie in the matching zone of the city's map. The dot for Villa Santana sits on the drawn line, about 900 m north of the zone it describes. The Dosquebradas valley follows Zone 3 of `SRC-077`.
   - The photo (`SRC-057`) says "Colombia" in its caption. Only the Commons category says Pereira. It names no street and no cause, shows a single place and is not evidence of how common such damage was.
   - Newsroom videos (`SRC-058`): we confirmed title and channel only, not the footage, the place or the date.
11. **Safety Advice ("Be ready"):**  
   - Main line: the national guide `SRC-059`, pages 7 to 54 read. House questions: `SRC-061`, one and two storey brick houses only, written under the 1998 code.
   - Official texts disagree on three points (leaving an informal building, staying in bed, standing in the road). The page says so.
   - Shelters (`SRC-063`): plan of the city, last changed in 2018. Whether they are open or intact is unknown. In August 2026 the city also used places that are not on the plan (`SRC-065`).
   - No public list or map of evacuation meeting points was found for either city (searched 24 December 2026).
12. **Official Ground Map of Pereira (`SRC-066`), In Use Since 24 December 2026:**  
   Seven zones, last changed in November 2019. The hand-placed boxes it replaced matched it poorly (only 24% of the box for Zone 4 lay in its Zone 4). Design values come from Decreto 932 and are linked **by zone number**. The ash thickness agrees for zones 1 to 4 and 7, but in Zone 5 the wording differs (5 m of ash plus alluvium against 8 to 15 m of alluvium). The layer has no subzones and no survey scale.

13. **Wider Damage Data for Both Cities (`SRC-067`, added 24 December 2026):**  
   Microsoft AI for Good marked roofs on one satellite picture of 13 August. It covers 91% of the mapped buildings in Dosquebradas (experts: 3%) and 78% in Pereira. Still missing: the far west (Cerritos) and squares with cloud or few roofs.
   - **Reliability:** we count only marks not labelled `unsure`. In our own blind look at 48 random roofs outside the expert area, 11 of 20 counted marks showed rubble on or beside the roof, 3 were unclear, 6 showed no damage from above. None of 16 unmarked roofs showed rubble. **No visible damage does not mean undamaged:** the marks can only speak about collapse and very heavy damage. 34 of 46 buildings SERTIT calls destroyed and 67 of 182 Copernicus points have a mark within 20 m. The publisher states no accuracy.
   - **City rates per 1,000 clear roofs:** Pereira 5.1 (4.6 to 6.3 over three maps of roofs), Dosquebradas 2.0 (1.7 to 2.0). The official survey (finding 14) counts 44,887 damaged homes against 394 marked roofs, so most damage does not show from above.
   - **Pereira, soft ground (decree factor Fv of at least 2: zones 3, 4, 6, 7) against firmer ground:** 6.8 against 3.0, so 2.3 times (2.3 to 3.8 over the roof maps, 1.0 to 3.1 if the outlines move by up to 300 m). **Without Boston, El Rocío, San Nicolás and Centro: 2.7 against 2.6, so 1.0 times** (1.0 to 2.2). Leaving out the worst districts was decided after seeing the data. The deepest ash (Zone 4) has 1.5. Building height, age and material are not controlled for.
   - **Dosquebradas:** 30 of 73 marks lie within 500 m of La Graciela (Zone 1 on the zone map of `SRC-077`). The lake basin (Zone 3) is near the city average, which does not support `HYP-002`. The test is weak: few marks, and collapses only. The survey in finding 14 shows a larger damaged share for the city as a whole.
   - **Work by others:** a preprint (`SRC-069`, full text read) links damage in Pereira to blocks with poorer basic services: 1.48% of buildings against 0.75% in the best served quarter. We found no published comparison with soil.
   - **Second ground map (`SRC-073`):** the city's finer map, online since September 2026, names its zones hard, firm or soft. Soft against firm: 1.4 times (1.2 to 2.6 over the roof maps), 0.9 without the four districts (0.7 to 2.0). Same conclusion.
14. **Counts Made on the Ground (added 24 December 2026, found by Antigravity, checked by us in the originals):**
   - **Homes damaged or destroyed (`SRC-070`, p. 68, 3 October 2026):** Dosquebradas 17,102 of 92,087 (18.6%), Pereira 27,785 of 196,557 (14.1%). Published per city only. The plan says the numbers are still being compared with other registers. The register of `SRC-008` has 609 destroyed homes in Dosquebradas, this survey 1,991.
   - **9,593 inspected buildings in Pereira (`SRC-071`, pp. 219 to 221):** unfit to live in are 43.7% of four-storey and 36.1% of five-storey buildings, 25.6 to 31.4% of those with one to three, 13.1% of those with twelve or more. Only inspected buildings, probably chosen because of damage. Height cannot be separated from building type or place. The report's maps are too small to read single buildings, and we did not try to.
   - The same inspections are public with positions (`SRC-074`), see finding 15.
   - **Leads not used yet:** `docs/research/handoff/` holds Antigravity's reports on recordings, aftershocks, plate motion and faults. The school `IE Popular Diocesano` stays without a position: the city's map has a "Colegio Diocesano", but nothing links it to the DANE code.
15. **Inspections and Damage Lists With Positions (added 24 December 2026):**
   - **Pereira (`SRC-074`):** 12,185 inspections. 1,818 have no usable position, and about 3,000 sit on spots shared by five or more records that mostly do not fit their stated district. 7,192 are placed, 6,433 of them on the map's squares.
   - **Soft ground against firmer ground, unfit buildings per 1,000 buildings:** 36.2 against 14.4, so 2.5 times (1.4 to 3.0 if the outlines move by up to 300 m). Without the four hardest-hit districts 23.4 against 14.1, 1.7 times. **Per 100 inspected buildings:** 29.9 against 27.0, and 25 against 28 without the four districts. Inspectors went 2.3 times as often to soft ground. The first pair can overstate the effect of the ground, the second can understate it. The truth is probably in between, which is our inference.
   - **Dosquebradas:** 507 records of the gas company (`SRC-075`, who judged and how places were chosen is not stated) and 216 areas of the geographic institute (`SRC-076`, method not described). Heavy damage in 98 of the 358 squares somebody looked at, 15 of them from two sources or more. In Pereira 345 of 633, 110 from two or more. Pereira has more sources, so the two cities must not be compared by this count.
   - **Ground in Dosquebradas:** the three lists point to different zones. They do not show that the valley floor was hit harder, nor that it was not.
   - **Left out on purpose:** public layers that hold identity numbers, customer names or addresses. Such fields are neither stored nor shown.

---

## 3. Exact Follow-Up Files Needed to Upgrade Approximate Layers to Official Vectors
To replace `approximate_digitized` and `unverified_gap` records with official GIS boundaries:
1. **Pereira Microzonation Vector — `Plano No. 14C` (Shapefile / GeoPackage, EPSG:3115 or 4326):**  
   Largely done with `SRC-066` (see finding 12). Still to confirm: that it equals Plano 14C, its survey scale, and the subzones.  
   Referenced in *Decreto 932 de 2011, Art. 6 (p. 35)* (Acuerdos 18 de 2000 & 23 de 2006). Request from **Secretaría de Planeación de Pereira / Curadurías Urbanas / AMCO**.
2. **Dosquebradas Microzonation Vector & `Tabla 5-2` PDF (Shapefile + non-scanned spectral table):**  
   A copy of the zones is in use (`SRC-077`). Still to get: confirmation that it is the CARDER map, and the design values.  
   From *CARDER / Universidad de los Andes (1999–2000), Proyecto para la Mitigación de Riesgo Sísmico de Pereira, Dosquebradas y Santa Rosa de Cabal*. Request from **CARDER** or **Alcaldía de Dosquebradas — Planeación Municipal**.
3. **Official Comunas & Barrios Polygons (Pereira & Dosquebradas):**  
   Export WMS/WFS layers from **IDE AMCO** (`https://ideamco.gov.co/geovisor/ideep.php?mun=dosquebradas` & Pereira equivalent).
4. **Dosquebradas Post-Event Remote Sensing (Pléiades / WorldView / Sentinel-1 InSAR):**  
   No public Rapid Mapping activation covered Dosquebradas; optical or InSAR damage proxy maps are required to close the satellite blind spot.
5. **Verified GPS Coordinate for `IE Popular Diocesano` (`166170000256`):**  
   Confirm field entrance coordinate along Vía Turín–La Popa (La Badea) from Secretaría de Educación de Dosquebradas.
6. **Raw Accelerogram Waveforms (`CPER4`–`CPER6`, the fourth Pereira recording, `CM.CBOCA` audit):**  
   Ask the authors of `SRC-031` for station coordinates and the data supplement, and request MiniSEED waveforms from **Servicio Geológico Colombiano (RNAC)** to test `HYP-001`, `HYP-002`, and `HYP-004`.
7. **OCR Extraction of `uniandes_pereira_ash_response.pdf` (SRC-020):**  
   Archived PDF is image-scanned; run Tesseract OCR to extract exact 1999 volcanic ash dynamic curve tables.
