# Handoff prompt (paste into Claude Code)

You are continuing a source-search task for this repo. Read `AGENTS.md` and `docs/research/agy-source-search.md` (the brief: rules, questions A–D, output format) first.

## User overrides to the brief
- Do NOT commit or push anything unless the user says so. This `handoff/` folder is untracked on purpose.
- Deliver the final findings as chat text in the brief's format (headline <=10 lines, per-find blocks, table of NOT OPENED items).
- Brief rules still apply: label READ / ABSTRACT / NOT OPENED; quotes <=25 words in the original language with page/table/figure + the URL opened; no DOI/number/coordinate from memory; "not found" is valid; mark own conclusions INFERENCE; no private names; no ciudadregion.com / eldiario.com.co; no workarounds for human checks or paywalls.

## Status
| Section | State | Where |
|---|---|---|
| A (this earthquake) | DONE | `section_A_report.md` (worker report, ready-to-paste blocks + NOT OPENED table) |
| C (tectonic context) | DONE | `section_C_full_report.md |
| B (faults: Romeral, Toro, Garrapatas, Armenia/Montenegro/Ibagué) | NOT ANALYSED - sources were downloaded but no report written | see below |
| D (zoning vector data, ash thickness, IE Popular Diocesano location) | NOT WRITTEN - data fetched, partial leads | see below |

Final step after B and D: assemble A + B + C + D into one answer (merge the NOT OPENED tables).

## Section B - to do
Downloaded sources were in `/tmp/swarm_secb/` on the dev VM (may be gone; index of filenames in `sec_b_sources_index/files.txt`). Re-download from: Osorio 2008 `https://www2.sgc.gov.co/MGC/Documents/Falla_Ibague/Osorio-et-al-2008_PSDLFDI.pdf`; Diederix 2006 `https://revista.geologica.org.ar/raga/article/download/1238/1235`; Paris 1993 (Boletín Geológico 34(2-3)) `https://www2.sgc.gov.co/Publicaciones/Cientificas/Seriadas/Documents/BoletinVolumen34No2-3.pdf`; Vargas 2009 `https://www.scielo.org.mx/pdf/bsgm/v61n3/v61n3a4.pdf`; Lalinde 2014 `https://repository.eafit.edu.co/bitstreams/380fed21-45f9-45e5-ba2e-d61b10a0f4bf/download` (earlier download failed); RACCEFYN `https://raccefyn.co/index.php/raccefyn/es/article/download/2049/3465/26754`; SGC MNAS 2020 `https://libros.sgc.gov.co/index.php/editorial/catalog/book/38`.
Find for each fault: tilt, depth, slip rate, mapped line end, direction. Atlas has 72E/72E/90 for Armenia/Montenegro/Ibagué; SRC-055 (Paris 2000) says Armenia/Montenegro steeply W. Report both if they disagree. Known so far (SRC-055): Romeral 65E p.20, Garrapatas 50NW p.52, Ibagué ~vertical p.50, Toro unknown p.51. Toro dip/depth is the main gap. Wikipedia is not an acceptable source.

## Section D - to do (leads found)
Files indexed in `sec_d_data_index/` (small JSON/GeoJSON copies in `small/`).
- D.2 Pereira public ArcGIS layers: Microzonification `https://services3.arcgis.com/Zdpg0E6lri7EggIc/arcgis/rest/services/Microzonificaci%C3%B3n_Sismica/FeatureServer/2` (7 polygons ZONA 1-7, ash-thickness legend e.g. "Cenizas Volcanicas de 2 a 10 m"; created 2016, modified 2019, licence null) and `.../ZRS/FeatureServer/1` (10 zones 1A-5B, created 2026-09). Check CRS, counts, fields in `pereira_*_meta.json`. Whether either equals Decreto 932/2011 Plano 14C is NOT confirmed. Dosquebradas Tabla 5-2 vector: not found yet (Acuerdo 013/014 of 2000 PDFs were downloaded; unchecked).
- D.3 IE Popular Diocesano (DANE 166170000256): datos.gov.co `3y8s-i9t8` gives only "LA BADEA", Comuna 1, no coordinates. Dosquebradas POT `Equipamiento/FeatureServer/45` has "Colegio Diocesano" (centroid ~4.8233, -75.6997) - this is a NAME match only, not a DANE-code link. Do not treat as confirmed coordinates (invariant in AGENTS.md).
- D.1 measured ash/river deposit thickness: SGC 1999 boreholes, Posada 2025 (CC), not yet extracted.

## Not available to copy
Large PDFs (GEER-089, PAE, etc.) are not in the repo (public repo rule); re-download from URLs in the reports.
