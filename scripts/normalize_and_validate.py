#!/usr/bin/env python3
"""
Deterministic normalization, cross-correlation, provenance linking, and schema validation
pipeline for the Pereira & Dosquebradas Earthquake & Geomorphology Atlas (M 7.4, Aug 10, 2026).

Reads raw snapshots under data/raw/ and emits:
  - data/sources.json
  - data/processed/event_summary.json
  - data/processed/municipal_comparison.json
  - data/processed/impacts_points.geojson
  - data/processed/infrastructure_nodes.geojson
  - data/processed/satellite_coverage.geojson
  - data/processed/shakemap_mmi.geojson
  - data/processed/shakemap_stations.geojson
  - data/processed/microzonation_pereira.geojson
  - data/processed/microzonation_dosquebradas.geojson
  - data/processed/comunas_approx.geojson
  - data/processed/hypotheses.geojson
  - data/processed/hypotheses.json
"""

from __future__ import annotations

import hashlib
import json
import math
import sys
from pathlib import Path
from typing import Any

from jsonschema import Draft202012Validator
from shapely.geometry import Point, shape
from shapely.ops import unary_union

import numpy as np
import exposure_analysis as exposure
import wide_damage
import ground_checks
import news_reports
import official_maps
import media
import underground

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "data" / "raw"
PROC = ROOT / "data" / "processed"
SCHEMA = ROOT / "data" / "schema"
SOURCES_PATH = ROOT / "data" / "sources.json"
CHECKSUM_PATH = ROOT / "data" / "checksums.sha256"

# Pereira / Dosquebradas municipal reference centers (WGS84)
PEREIRA_CENTER = (-75.694647, 4.814351)  # Plaza de Bolívar (Nominatim)
DOSQUEBRADAS_CENTER = (-75.679588, 4.824922)  # Santa Mónica / urban axis (Nominatim)

ACCESS_DATE = "2026-12-23"


def write_sources_md(doc: dict) -> None:
    """Human-readable twin of data/sources.json."""
    rows = doc["sources"]
    out = [
        "# Master Sources Registry (SOURCES.md)", "",
        f"Generated automatically from `data/sources.json` ({len(rows)} canonical sources, access date: {ACCESS_DATE}).", "",
        "| ID | Title | Publisher | Cutoff | Tier | Raw SHA-256 (prefix) |", "|---|---|---|---|---|---|",
    ]
    out += [f"| **{s['source_id']}** | [{s['title']}]({s['url']}) | {s['publisher']} | `{s['cutoff_date']}` | `{s['confidence_tier']}` | `{(s['sha256'] or '—')[:12]}` |" for s in rows]
    out += ["", "## Source Details, Spatial Precision & Caveats", ""]
    for s in rows:
        out += [
            f"### {s['source_id']} — {s['title']}",
            f"- **Publisher:** {s['publisher']}",
            f"- **URL:** {s['url']}",
            f"- **Publication / Cutoff / Access:** `{s['publication_date']}` / `{s['cutoff_date']}` / `{s['access_date']}`",
            f"- **Spatial Precision:** {s['spatial_precision']}",
            f"- **Confidence Tier:** `{s['confidence_tier']}`",
            f"- **License:** {s['license']}",
        ]
        if s["raw_file"]:
            out.append(f"- **Archived Snapshot:** `{s['raw_file']}` (SHA-256: `{s['sha256']}`)")
        out += [f"- **Caveats / Notes:** {s['notes']}", ""]
    (ROOT / "SOURCES.md").write_text("\n".join(out), encoding="utf-8")


def sha256_file(path: Path) -> str:
    if not path.exists():
        return ""
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def haversine_m(lon1: float, lat1: float, lon2: float, lat2: float) -> float:
    r = 6371000.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.asin(math.sqrt(a))


def build_sources() -> dict:
    access = ACCESS_DATE
    raw_specs = [
        {
            "source_id": "SRC-001",
            "title": "USGS Earthquake Hazards Program — Event us6000tjl2 (Mww 7.4 San José del Palmar)",
            "publisher": "U.S. Geological Survey (USGS)",
            "url": "https://earthquake.usgs.gov/earthquakes/eventpage/us6000tjl2",
            "publication_date": "2026-08-10",
            "cutoff_date": "2026-12-23",
            "access_date": access,
            "spatial_precision": "exact_coords (epicenter & moment tensor)",
            "confidence_tier": "verified_official",
            "license": "U.S. Public Domain",
            "raw_file": "data/raw/usgs_us6000tjl2.json",
            "notes": "Final USGS location: 4.8601°N, -76.2558°W, depth 116.13 km, origin 2026-08-10T12:34:28 UTC (07:34 local). Earlier automated bulletin reported 108.2 km depth. Moment tensor duration 25 s, M0 = 1.66×10²⁰ N·m.",
        },
        {
            "source_id": "SRC-002",
            "title": "USGS ShakeMap v1+ (us6000tjl2) — MMI Contours & Strong-Motion Station List",
            "publisher": "USGS / Servicio Geológico Colombiano (CM network)",
            "url": "https://earthquake.usgs.gov/earthquakes/eventpage/us6000tjl2/shakemap/intensity",
            "publication_date": "2026-08-10",
            "cutoff_date": "2026-12-23",
            "access_date": access,
            "spatial_precision": "exact_coords (stations) & interpolated contours",
            "confidence_tier": "verified_official",
            "license": "U.S. Public Domain / SGC attribution",
            "raw_file": "data/raw/usgs_shakemap_stationlist.json",
            "notes": "Contains 524 stations/DYFI cells nationally including 19 CM-network accelerographs within 120 km of Pereira. Note: CM.CBOCA (6.5 km from Pereira) recorded 1.83%g PGA, but every amplitude carries the USGS flag ManuallyFlagged, so it was deliberately left out of the ShakeMap. The reason is not stated in the file.",
        },
        {
            "source_id": "SRC-003",
            "title": "USGS Did You Feel It? (DYFI) 1 km & 10 km Geocoded Macroseismic Cells",
            "publisher": "U.S. Geological Survey (USGS)",
            "url": "https://earthquake.usgs.gov/earthquakes/eventpage/us6000tjl2/dyfi/intensity",
            "publication_date": "2026-08-10",
            "cutoff_date": "2026-12-23",
            "access_date": access,
            "spatial_precision": "1 km UTM grid cells",
            "confidence_tier": "citizen_reported",
            "license": "U.S. Public Domain",
            "raw_file": "data/raw/usgs_dyfi_1km.geojson",
            "notes": "Crowdsourced perceived intensity reports (CDI up to 9.1 nationally; 1,257 responses). Self-selection and connectivity outages bias coverage.",
        },
        {
            "source_id": "SRC-004",
            "title": "USGS LossPAGER (us6000tjl2) — Red Alert Exposures & Cities",
            "publisher": "U.S. Geological Survey (USGS)",
            "url": "https://earthquake.usgs.gov/earthquakes/eventpage/us6000tjl2/pager",
            "publication_date": "2026-08-10",
            "cutoff_date": "2026-12-23",
            "access_date": access,
            "spatial_precision": "regional grid / city centroid",
            "confidence_tier": "verified_official",
            "license": "U.S. Public Domain",
            "raw_file": "data/raw/usgs_pager_exposures.json",
            "notes": "Rapid loss model triggered RED alert level with estimated max MMI VIII across western Colombia / Eje Cafetero.",
        },
        {
            "source_id": "SRC-005",
            "title": "Servicio Geológico Colombiano (SGC) — Official FAQ & Revised Event Parameters",
            "publisher": "Servicio Geológico Colombiano (SGC)",
            "url": "https://www2.sgc.gov.co/Noticias/Paginas/Sismo-de-magnitud-7-4-el-SGC-resolvio-las-preguntas-mas-frecuentes-para-entender-el-evento.aspx",
            "publication_date": "2026-08-14",
            "cutoff_date": "2026-08-14",
            "access_date": access,
            "spatial_precision": "regional epicenter",
            "confidence_tier": "verified_official",
            "license": "Colombian Public Information",
            "raw_file": None,
            "notes": "SGC preliminary bulletin reported M 6.7 at 82 km depth; revised bulletin elevated to M 7.4 at 96–103 km depth (4.99°N, -76.29°W). Confirmed no link to Puracé volcano activity.",
        },
        {
            "source_id": "SRC-006",
            "title": "Copernicus EMS Rapid Mapping Activation EMSR916 — AOI02 Pereira",
            "publisher": "European Union / Copernicus Emergency Management Service",
            "url": "https://mapping.emergency.copernicus.eu/activations/EMSR916/",
            "publication_date": "2026-08-11",
            "cutoff_date": "2026-08-19",
            "access_date": access,
            "spatial_precision": "exact_coords (satellite roof photo-interpretation)",
            "confidence_tier": "satellite_unvalidated",
            "license": "Copernicus Open Access (EU)",
            "raw_file": "data/raw/monitor_pereira_evidencia.json",
            "notes": "AOI02 covers Pereira south of Río Otún (182 affected buildings + 11 road interruptions = 193 ancillary features; 190,000 est. pop in AOI). Almost all of Dosquebradas lies outside the AOI, which only clips its south bank. Satellite photo-interpretation only; not field-validated.",
        },
        {
            "source_id": "SRC-007",
            "title": "ICube-SERTIT / International Charter Space & Major Disasters (Charter 1048) — Pereira",
            "publisher": "ICube-SERTIT / International Charter 1048",
            "url": "https://datosdelterremoto.org/municipio/pereira/",
            "publication_date": "2026-08-11",
            "cutoff_date": "2026-08-19",
            "access_date": access,
            "spatial_precision": "exact_coords (Pléiades 15:54 UTC Aug 11, 2026)",
            "confidence_tier": "satellite_unvalidated",
            "license": "© ICube-SERTIT 2026 (non-commercial humanitarian use)",
            "raw_file": "data/raw/monitor_pereira_evidencia.json",
            "notes": "252 UrbanP points in Pereira Centro / Olaya Herrera corridor (46 Destroyed, 121 Damaged, 85 Possibly damaged). Zero coverage of Dosquebradas.",
        },
        {
            "source_id": "SRC-008",
            "title": "UNGRD Registro Único de Damnificados (RUD) — Daily Time Series Archive",
            "publisher": "UNGRD Colombia (archived via datosdelterremoto.org)",
            "url": "https://datosdelterremoto.org/rud.html",
            "publication_date": "2026-09-17",
            "cutoff_date": "2026-09-17",
            "access_date": access,
            "spatial_precision": "municipal aggregate (DIVIPOLA 66001 / 66170)",
            "confidence_tier": "verified_official",
            "license": "Open Public Archive / Attribution required",
            "raw_file": "data/raw/monitor_rud.json",
            "notes": "32 daily captures (2026-08-16 to 2026-09-17). RUD measures administrative registrations in progress, subject to verification. ANOMALY: Pereira reports viv_averiadas=0 while recording 23,873 nohabitables and 18,798 habitables — indicating a municipal coding difference rather than zero damaged homes. Capture stopped 2026-09-18 after identical values repeated since 2026-09-13.",
        },
        {
            "source_id": "SRC-009",
            "title": "ChatMap Citizen Damage Reports — OpenStreetMap Colombia / UN Mappers / HOT",
            "publisher": "OSM Colombia / UN Mappers / HOT (archived via datosdelterremoto.org)",
            "url": "https://datosdelterremoto.org/",
            "publication_date": "2026-12-21",
            "cutoff_date": "2026-12-21",
            "access_date": access,
            "spatial_precision": "exact_coords (user GPS WhatsApp pin)",
            "confidence_tier": "citizen_reported",
            "license": "Open / Crowdsourced (unvalidated)",
            "raw_file": "data/raw/monitor_pereira_evidencia.json",
            "notes": "532 deduplicated reports in the Pereira–Dosquebradas conurbation (521 overlap between the two municipality query radii in datosdelterremoto.org). Reports include photo/video metadata but are NOT manually verified structurally.",
        },
        {
            "source_id": "SRC-010",
            "title": "MEN / SISE — Affected Educational Facilities (Dosquebradas & National)",
            "publisher": "Ministerio de Educación Nacional (MEN) via datosdelterremoto.org",
            "url": "https://datosdelterremoto.org/municipio/dosquebradas/",
            "publication_date": "2026-09-17",
            "cutoff_date": "2026-09-17",
            "access_date": access,
            "spatial_precision": "exact_coords (2 schools) / missing_geometry (1 school)",
            "confidence_tier": "verified_official",
            "license": "Colombian Public Information",
            "raw_file": "data/raw/monitor_dosquebradas_evidencia.json",
            "notes": "3 Dosquebradas public schools totaling 2,425 enrolled students: IE Fabio Vásquez Botero (Colapso total, 537), IE Megacolegio Bernardo López Pérez (Colapso parcial, 667), and IE Popular Diocesano (Colapso total, 1,221 — MISSING COORDINATES in source; NOT fabricated on map). Administrative report, not engineering certification.",
        },
        {
            "source_id": "SRC-011",
            "title": "Decreto 932 de 2011 — Reglamentación de Transición de Microzonificación Sísmica de Pereira",
            "publisher": "Alcaldía de Pereira / AMCO (Gaceta Metropolitana No. 77, Oct 2011)",
            "url": "https://curaduria1pereira.com/wp-content/uploads/2025/07/Decreto-932-de-2011.pdf",
            "publication_date": "2011-10-01",
            "cutoff_date": "2011-10-01",
            "access_date": access,
            "spatial_precision": "narrative zone limits (Plano 14C absent in PDF)",
            "confidence_tier": "verified_official",
            "license": "Colombian Municipal Decree (Public Domain)",
            "raw_file": "data/raw/decreto_932_2011.pdf",
            "notes": "EXACT spectral table (Tabla 1, pp. 25–26) & Zone 1–7 descriptions (pp. 32–35) visually transcribed from scanned PDF. Key rule (Art. 3, p. 28): soils with >=10 m of volcanic ash / residual soil / anthropic fill exhibit Vs < 280 m/s and cannot be assigned NSR-10 profiles A, B, or C. Official Plano 14C vector shapefile is NOT embedded — the map uses the city's own polygons from SRC-066 instead.",
        },
        {
            "source_id": "SRC-012",
            "title": "Microzonificación Sísmica de Dosquebradas — CARDER / Universidad de los Andes (1999–2000)",
            "publisher": "CARDER / Universidad de los Andes (cited via EspectroCol & archive PDF)",
            "url": "https://es.scribd.com/document/445128767/Microzonificacion-Sismica-Dosquebradas",
            "publication_date": "2000-04-01",
            "cutoff_date": "2000-04-01",
            "access_date": access,
            "spatial_precision": "approximate_digitized (5 homogeneous zones)",
            "confidence_tier": "approximate_digitized",
            "license": "Technical Reference / Non-vectorized",
            "raw_file": None,
            "notes": "Documents Dosquebradas' 5 homogeneous seismic zones including Zone 3 (fluvio-lacustrine and marshy deposits up to ~70 m thick in central valley: La Rosa, Los Naranjos, Galaxia, Romelia) and Zone 5 (anthropic fills including Playa Rica, San Félix, Guayacán, Bosques de la Acuarela). We found no official download of the zones. A copy that fits the study is SRC-077.",
        },
        {
            "source_id": "SRC-013",
            "title": "Seis clústeres de afectación del sismo del 10 de agosto de 2026",
            "publisher": "Instituto de Estudios Interculturales, Pontificia Universidad Javeriana Cali",
            "url": "https://www.javerianacali.edu.co/sites/default/files/2026-08/clu%CC%81steres%20de%20afectacio%CC%81n%20del%20sismo%20del%2010%20de%20agosto%20de%202026.pdf",
            "publication_date": "2026-08-19",
            "cutoff_date": "2026-08-19",
            "access_date": access,
            "spatial_precision": "municipal / AOI cluster analysis",
            "confidence_tier": "verified_official",
            "license": "Academic Publication",
            "raw_file": "data/raw/javeriana_cali_2026.pdf",
            "notes": "Table 2 shows Pereira AOI02 = 182 damaged buildings (9.58 per 10,000 hab.), comparable to Buenaventura (10.47) and Quibdó (10.14), and 45x Cali Norte (0.21) despite greater epicentral distance than Istmina (4.35). Demonstrates damage variance is governed by soils & building typology rather than distance alone.",
        },
        {
            "source_id": "SRC-014",
            "title": "Fasecolda Reporte No. 16 (COM-16B) — Insured Claims & Payouts by City",
            "publisher": "Fasecolda / Superintendencia Financiera de Colombia",
            "url": "https://www.fasecolda.com/wp-content/uploads/COM-16B.pdf",
            "publication_date": "2026-12-09",
            "cutoff_date": "2026-12-02",
            "access_date": access,
            "spatial_precision": "municipal financial aggregate",
            "confidence_tier": "verified_official",
            "license": "Public Press Release",
            "raw_file": "data/raw/fasecolda_com16b.pdf",
            "notes": "Total national payouts reached COP $2.50T as of Dec 2, 2026 (subsequent press reports Dec 17–23 cited $2.87T–$3.11T). Risaralda leads Colombia at $1.09T (43.6%). Pereira is #1 city ($841.4B COP) and Dosquebradas is #3 ($219.7B COP). Covers INSURED formal homes, businesses & copropiedades ($709.4B) — excludes uninsured informal housing.",
        },
        {
            "source_id": "SRC-015",
            "title": "Gobernación de Risaralda — Hospital Universitario San Jorge Damage Report",
            "publisher": "Gobernación de Risaralda",
            "url": "https://www.risaralda.gov.co/publicaciones/164034/a-32000-millones-ascienden-los-danos-causados-por-el-terremoto-en-el-hospital-san-jorge/",
            "publication_date": "2026-08-14",
            "cutoff_date": "2026-08-14",
            "access_date": access,
            "spatial_precision": "landmark_centroid (Cras 3–4, Clls 24–26)",
            "confidence_tier": "verified_official",
            "license": "Colombian Public Information",
            "raw_file": "data/raw/risaralda_hospital_san_jorge.html",
            "notes": "78-year-old structure (built 1948, 560 beds, 1,300 staff; survived 4 earthquakes). Preliminary damages COP $32,000M. Closed 5th floor (60 beds), 4th floor (20 beds), 7 adult ICU cubicles, pediatric ICU, and temporary elevator outage while maintaining ~80% operations.",
        },
        {
            "source_id": "SRC-016",
            "title": "Ministerio de Justicia — Collapse of Casa de Justicia de Cuba & Temporary Solution",
            "publisher": "Ministerio de Justicia y del Derecho (Colombia)",
            "url": "https://www.minjusticia.gov.co/Sala-de-prensa/Paginas/MinJusticia-entregar%C3%A1-soluci%C3%B3n-temporal-para-la-Casa-de-Justicia.aspx",
            "publication_date": "2026-12-16",
            "cutoff_date": "2026-12-16",
            "access_date": access,
            "spatial_precision": "landmark_centroid (Cra 21 bis / Cll 77 Cuba)",
            "confidence_tier": "verified_official",
            "license": "Colombian Public Information",
            "raw_file": "data/raw/minjusticia_casa_justicia_cuba.html",
            "notes": "Confirms earthquake caused collapse of the Cuba Casa de Justicia building; temporary container units deployed at Estación de Bomberos de Cuba (Dec 2026).",
        },
        {
            "source_id": "SRC-017",
            "title": "Mapa del Terremoto de Colombia — Press-Compiled Municipal Damage Inventories",
            "publisher": "mapadelterremoto.com (open press compilation)",
            "url": "https://www.mapadelterremoto.com/colombia/municipio/pereira",
            "publication_date": "2026-08-26",
            "cutoff_date": "2026-09-01",
            "access_date": access,
            "spatial_precision": "landmark_centroid / neighborhood",
            "confidence_tier": "citizen_reported",
            "license": "Public Web Compilation (requires cross-check)",
            "raw_file": "data/raw/mapadelterremoto_pereira.html",
            "notes": "Compiles 286 public press points for Pereira (196 physical damage; incl. Hotel Dibeni collapse Cra 8 #15-55, Calle 21 Cras 7-8 collapse, Olaya Herrera 4-story collapse, UTP Facultad de Ciencias Ambientales collapse, Estadio Hernán Ramírez Villegas perimeter walls) and ~70 points for Dosquebradas (incl. Ferreléctricos Av. Simón Bolívar, Santa Mónica, Cámbulos, Viaducto inspection). Press mentions are NOT structural engineering audits.",
        },
        {
            "source_id": "SRC-018",
            "title": "Dosquebradas October 2026 Housing Balance & Decree 1422/2026 POT Adjustment",
            "publisher": "CiudadRegión / Risaraldahoy / NotiToro (synthesized press record)",
            "url": "https://www.aptologia.com/guias/dosquebradas-terremoto-2026-viviendas-destruidas-ajuste-pot-suelo-seguro",
            "publication_date": "2026-11-08",
            "cutoff_date": "2026-10-19",
            "access_date": access,
            "spatial_precision": "municipal aggregate",
            "confidence_tier": "citizen_reported",
            "license": "Press Compilation",
            "raw_file": None,
            "notes": "Reports 609 destroyed + 4,179 uninhabitable dwellings = 4,788 unusable homes in Dosquebradas (matching UNGRD RUD Sept 17 snapshot!), COP $1.05M/month 3-month rent subsidy, and exceptional POT zoning update under Decreto Legislativo 1422 de 2026.",
        },
        {
            "source_id": "SRC-019",
            "title": "OpenStreetMap / Nominatim Geocoded Landmark Coordinates",
            "publisher": "OpenStreetMap contributors (ODbL)",
            "url": "https://nominatim.openstreetmap.org/",
            "publication_date": "2026-12-23",
            "cutoff_date": "2026-12-23",
            "access_date": access,
            "spatial_precision": "landmark_centroid",
            "confidence_tier": "verified_official",
            "license": "ODbL 1.0",
            "raw_file": "data/raw/nominatim_landmarks.json",
            "notes": "Provides geocoded WGS84 coordinates for verified hospitals, airport, viaduct, stadium, university, fire station, and neighborhood reference anchors.",
        },
        {
            "source_id": "SRC-020",
            "title": "Evaluación de la respuesta dinámica del subsuelo en depósitos de cenizas volcánicas (Pereira)",
            "publisher": "Universidad de los Andes — Revista de Ingeniería",
            "url": "https://revistas.uniandes.edu.co/index.php/rdi/article/download/6899/7222/31146",
            "publication_date": "2000-01-01",
            "cutoff_date": "2000-01-01",
            "access_date": access,
            "spatial_precision": "regional geotechnical study",
            "confidence_tier": "verified_official",
            "license": "Academic Publication",
            "raw_file": "data/raw/uniandes_pereira_ash_response.pdf",
            "notes": "Historical benchmark from the January 25, 1999 Mw 6.2 Quindío/Armenia earthquake documenting Pereira volcanic ash dynamic amplification and site periods. Note: archived PDF is image-scanned (OCR pending for full numerical extraction).",
        },
        {
            "source_id": "SRC-021",
            "title": "Curfew Zones & National Humanitarian Context (Aug 2026, ReliefWeb & Wikipedia Synthesis)",
            "publisher": "OCHA ReliefWeb (eq-2026-000146-col) / U.S. Embassy Colombia / Wikipedia",
            "url": "https://reliefweb.int/disaster/eq-2026-000146-col",
            "publication_date": "2026-10-27",
            "cutoff_date": "2026-10-27",
            "access_date": access,
            "spatial_precision": "municipal / national aggregate",
            "confidence_tier": "citizen_reported",
            "license": "CC BY / Public Humanitarian Notice",
            "raw_file": None,
            "notes": "Over 50 days post-event, 778,282 people remained affected across 16 departments (WFP Oct 27, 2026). Documents early post-event curfews in Pereira Centro, Comuna Universidad, and Subcentro Cuba, plus closure of Aeropuerto Matecaña.",
        },
        {
            "source_id": "SRC-022",
            "title": "Informed Scientific Synthesis & Speculative Hypotheses (Atlas Analytical Layer)",
            "publisher": "Pereira–Dosquebradas EQ Atlas Analytical Synthesis",
            "url": "https://github.com/local-atlas/pereira-dosquebradas-eq-atlas#hypotheses",
            "publication_date": "2026-12-23",
            "cutoff_date": "2026-12-23",
            "access_date": access,
            "spatial_precision": "schematic hypothesis corridor",
            "confidence_tier": "scientific_hypothesis",
            "license": "CC BY 4.0",
            "raw_file": None,
            "notes": "EXPLICITLY SPECULATIVE analytical hypotheses correlating verified seismology (SRC-001, SRC-002), microzonation (SRC-011, SRC-012), satellite observations (SRC-006, SRC-007), RUD (SRC-008), and insurance data (SRC-014). Each hypothesis includes falsification/verification tests and MUST NOT be interpreted as established official fact.",
        },
        {
            "source_id": "SRC-023",
            "title": "Overture Maps 2026-12-16.0 — Building Footprints, Boundaries, Streets & Río Otún",
            "publisher": "Overture Maps Foundation (OpenStreetMap, Google Open Buildings, Microsoft ML Buildings, geoBoundaries)",
            "url": "https://docs.overturemaps.org/release-calendar/",
            "publication_date": "2026-12-16",
            "cutoff_date": "2026-12-16",
            "access_date": access,
            "spatial_precision": "building footprints; community-mapped comuna and barrio outlines; municipal boundaries (geoBoundaries)",
            "confidence_tier": "approximate_digitized",
            "license": "ODbL 1.0 (OpenStreetMap, Google, Microsoft layers); CC BY 4.0 (geoBoundaries)",
            "raw_file": "data/raw/overture_context.geojson",
            "notes": "159,606 building footprints in the study window, archived as centroids in data/raw/overture_buildings.csv.gz. Footprints are map or machine-detected roofs, not a cadastre: they carry no reliable height, age or material, and one roof can cover several homes. The release post-dates the earthquake, so some demolished buildings may be missing. Comuna outlines are OpenStreetMap contributions, not the official AMCO/DANE layer.",
        },
        {
            "source_id": "SRC-024",
            "title": "Terrain Tiles on AWS (Terrarium) — Elevation Transect Cuba–Centro–Dosquebradas",
            "publisher": "Mapzen / Tilezen, hosted by AWS Open Data",
            "url": "https://registry.opendata.aws/terrain-tiles/",
            "publication_date": "2017-01-01",
            "cutoff_date": "2017-01-01",
            "access_date": access,
            "spatial_precision": "zoom-13 elevation tiles (~19 m pixels); transect every ~30 m, the 3D hills every ~110 m",
            "confidence_tier": "approximate_digitized",
            "license": "Open data, attribution required (see Tilezen joerd attribution)",
            "raw_file": "data/raw/terrain_transect.json",
            "notes": "Surface elevation only: it shows landform and says nothing about sediment thickness or bedrock depth. Tiles pre-date the earthquake; the exact survey date is not stated, so the dates here mark the dataset's publication year.",
        },
        {
            "source_id": "SRC-025",
            "title": "GEM Global Active Faults Database — Mapped Faults within 60 km of Pereira",
            "publisher": "GEM Foundation (Styron & Pagani 2020); traces from Active Tectonics of the Andes and SARA",
            "url": "https://github.com/GEMScienceTools/gem-global-active-faults",
            "publication_date": "2020-10-01",
            "cutoff_date": "2021-06-24",
            "access_date": access,
            "spatial_precision": "regional fault traces with few vertices; can be off by kilometres at street scale",
            "confidence_tier": "approximate_digitized",
            "license": "CC BY-SA 4.0",
            "raw_file": "data/raw/gem_active_faults_pereira.geojson",
            "notes": "Seven traces pass within 60 km of Plaza de Bolívar. This is a worldwide compilation made for hazard models, not a local fault map: it leaves out faults that the national atlas (SRC-026) draws near the cities, and no trace may be used to judge a building plot. Tilt and depth are recorded for three of the seven; those end 23 to 32 km down.",
        },
        {
            "source_id": "SRC-026",
            "title": "Atlas Geológico de Colombia 2023, escala 1:500 000",
            "publisher": "Servicio Geológico Colombiano",
            "url": "https://www2.sgc.gov.co/MGC/Paginas/agc_500K2023.aspx",
            "publication_date": "2023-10-20",
            "cutoff_date": "2022-03-31",
            "access_date": access,
            "spatial_precision": "1:500,000 national map; a pen line is about 250 m wide on the ground",
            "confidence_tier": "approximate_digitized",
            "license": "CC BY 4.0 as stated in the explanatory memoir; the data download itself carries no separate statement we found",
            "raw_file": "data/raw/sgc_agc2023_units.geojson",
            "notes": "Clipped from the official geodatabase (SHA-256 in the archived files; publication date is the date of that file). The atlas compiles work published up to 31 March 2022; faults are in data/raw/sgc_agc2023_faults.geojson. Shows the rock and soil at the surface, not a microzonation. Thin covers such as the volcanic ash on Pereira are not drawn. For faults the atlas gives a type and sometimes a name, but not whether they are active, how they tilt or how deep they go. The eight plain-language groups are this atlas's own simplification.",
        },
        {
            "source_id": "SRC-027",
            "title": "USGS Finite Fault Model — us6000tjl2 (version 1, reviewed)",
            "publisher": "United States Geological Survey, NEIC",
            "url": "https://earthquake.usgs.gov/earthquakes/eventpage/us6000tjl2/finite-fault",
            "publication_date": "2026-08-14",
            "cutoff_date": "2026-08-14",
            "access_date": access,
            "spatial_precision": "275 patches of 6 x 6 km on one assumed flat plane",
            "confidence_tier": "approximate_digitized",
            "license": "Public Domain (USGS)",
            "raw_file": "data/raw/usgs_finite_fault.geojson",
            "notes": "A computer reconstruction from distant seismic stations (76 waveforms, no local GPS or shaking records). The flat plane, its tilt and its size are assumptions of the method. USGS states that the break could also have happened on a second plane at a different angle, so direction and position are less certain than depth. Its starting point lies about 24 km from the USGS catalogue location, which shows how uncertain the position is.",
        },
        {
            "source_id": "SRC-028",
            "title": "USGS Earthquake Catalogue — magnitude 4 and above around Pereira, 1970 to 2026",
            "publisher": "United States Geological Survey (ComCat)",
            "url": "https://earthquake.usgs.gov/earthquakes/search/",
            "publication_date": "2026-12-22",
            "cutoff_date": "2026-12-22",
            "access_date": access,
            "spatial_precision": "single-event locations, often off by 10 km or more for small or old events",
            "confidence_tier": "verified_official",
            "license": "Public Domain (USGS)",
            "raw_file": "data/raw/usgs_catalog_block.geojson",
            "notes": "Window: 3.9 to 5.4 N, 77.1 to 75.2 W. Older and smaller earthquakes are incomplete, and some depths were fixed by the analyst instead of measured. Magnitudes mix several scales: the 23 November 1979 event is listed as 6.4, while Colombian accounts give 7.2.",
        },
        {
            "source_id": "SRC-029",
            "title": "USGS Slab2 — Subduction Zone Geometry Model, South America Region",
            "publisher": "United States Geological Survey (Hayes, 2018)",
            "url": "https://doi.org/10.5066/F7PV6JNV",
            "publication_date": "2018-02-23",
            "cutoff_date": "2018-02-23",
            "access_date": access,
            "spatial_precision": "0.05 degree grid; stated depth uncertainty about 24 km below the 2026 epicentre",
            "confidence_tier": "approximate_digitized",
            "license": "Public Domain (USGS)",
            "raw_file": "data/raw/slab2_block.json",
            "notes": "A model built from earlier earthquakes and other surveys. It gives the top, thickness and uncertainty of the sinking plate. Published before the 2026 earthquake, so it is an independent check on whether that earthquake lay inside the plate.",
        },
        {
            "source_id": "SRC-030",
            "title": "Uso de métodos geofísicos e isotópicos en la construcción de un modelo hidrogeológico conceptual para los acuíferos de Pereira y Dosquebradas",
            "publisher": "Recursos Naturales y Ambiente 58 (CATIE), with survey data by CARDER and Universidad Nacional de Colombia (2007)",
            "url": "https://repositorio.catie.ac.cr/handle/11554/6887",
            "publication_date": "2009-12-31",
            "cutoff_date": "2007-12-31",
            "access_date": access,
            "spatial_precision": "survey of 210.75 km2 around Cerritos, west of the city; no coordinates published",
            "confidence_tier": "approximate_digitized",
            "license": "No licence stated. Only facts are cited here; figures are linked, not copied.",
            "raw_file": None,
            "notes": "Five gravity and magnetic profiles, ten electrical tomographies and one seismic line longer than 2 km. Pereira formation up to 300 m thick on the seismic line and up to 750 m in the El Agrado sector; top of the Cretaceous basement down to 991 m in the west. Figures 3 and 4 show the seismic section and a generalised block model. Published December 2009; the day is a placeholder.",
        },
        {
            "source_id": "SRC-031",
            "title": "Engineering attributes of ground motions from the August 2026 San José del Palmar, Colombia, earthquake (preprint)",
            "publisher": "Macedo & Liu, Georgia Institute of Technology, via Research Square",
            "url": "https://doi.org/10.21203/rs.3.rs-11130668/v1",
            "publication_date": "2026-09-23",
            "cutoff_date": "2026-09-23",
            "access_date": access,
            "spatial_precision": "three stations in Pereira and one on rock; the study gives no coordinates for the three",
            "confidence_tier": "approximate_digitized",
            "license": "CC BY 4.0",
            "raw_file": "data/raw/preprint_fig15b_pereira.png",
            "notes": "Not peer reviewed. The values were read off Figure 15(b) by scripts/digitize_pereira_spectra.py because the study's page lists no data files. At station CBOCA the reading matches the USGS station list. A fourth Pereira recording is mentioned but not shown. The text describes CPER4 as richer in slow shaking and CPER5 in quick shaking, while the chart shows the reverse, so the two names may be swapped.",
        },
        {
            "source_id": "SRC-032",
            "title": "Multiple plates subducting beneath Colombia, as illuminated by seismicity and velocity from the joint inversion of seismic and gravity data",
            "publisher": "Syracuse, Maceira, Prieto, Zhang & Ammon, Earth and Planetary Science Letters (2016); accepted manuscript via OSTI",
            "url": "https://doi.org/10.1016/j.epsl.2016.03.050",
            "publication_date": "2016-08-31",
            "cutoff_date": "2016-08-31",
            "access_date": access,
            "spatial_precision": "model nodes every 0.5 degrees (about 55 km)",
            "confidence_tier": "approximate_digitized",
            "license": "Accepted manuscript, approved for public release. Only findings are cited; no figure is copied.",
            "raw_file": None,
            "notes": "Peer reviewed. Tomography from earthquake waves and gravity: a tear in the Nazca plate at 5 degrees N, with deep seismicity shifted by about 250 km across it. South of it the plate dips about 40 degrees at 100 km depth. The date is that of the released manuscript.",
        },
        {
            "source_id": "SRC-033",
            "title": "Deep geometry of subduction below the Andean belt of Colombia as revealed by seismic tomography",
            "publisher": "Seccia, doctoral thesis, Università di Bologna",
            "url": "https://amsdottorato.unibo.it/id/eprint/4290/",
            "publication_date": "2012-12-31",
            "cutoff_date": "2009-12-31",
            "access_date": access,
            "spatial_precision": "regional tomography; well constrained in central and western Colombia down to 160 km",
            "confidence_tier": "approximate_digitized",
            "license": "No licence stated. Only findings are cited; no figure is copied.",
            "raw_file": None,
            "notes": "10,813 P and 8,614 S arrival times from 1,405 earthquakes recorded in 2006-2009. Infers a plate tear at 5 degrees N and a possible second one at 3 degrees N. The year is from the thesis; the day is a placeholder.",
        },
        {
            "source_id": "SRC-034",
            "title": 'La reconstrucción de Pereira duraría 5 años y costaría cerca de $10 billones',
            "publisher": "La Patria",
            "url": "https://www.lapatria.com/eje-cafetero/la-reconstruccion-de-pereira-duraria-5-anos-y-costaria-cerca-de-10-billones-hay-120",
            "publication_date": "2026-08-19",
            "cutoff_date": "2026-08-19",
            "access_date": access,
            "spatial_precision": "neighbourhood or street named in the text",
            "confidence_tier": "citizen_reported",
            "license": "All rights reserved. Facts restated in our own words and linked; no text or image copied.",
            "raw_file": None,
            "notes": 'Names the zones hit hardest in Pereira. No count per zone.',
        },
        {
            "source_id": "SRC-035",
            "title": 'Report on deaths and affected homes in Dosquebradas, 11 August 2026',
            "publisher": "La Patria",
            "url": "https://www.lapatria.com/eje-cafetero/al-menos-7-personas-han-muerto-en-dosquebradas-250-casas-afectadas",
            "publication_date": "2026-08-11",
            "cutoff_date": "2026-08-11",
            "access_date": access,
            "spatial_precision": "neighbourhood or street named in the text",
            "confidence_tier": "citizen_reported",
            "license": "All rights reserved. Facts restated in our own words and linked; no text or image copied.",
            "raw_file": None,
            "notes": 'Written the day after the earthquake. Says Portal del Parque was destroyed; SRC-039, two days later, describes towers with structural damage and a possible risk of collapse.',
        },
        {
            "source_id": "SRC-036",
            "title": 'Barrios y zonas más afectadas tras el sismo',
            "publisher": "La República",
            "url": "https://www.larepublica.co/especiales/catastrofe-nacional/barrios-y-zonas-mas-afectadas-tras-el-sismo-hay-cinco-capitales-con-alerta-roja-4457811",
            "publication_date": "2026-08-13",
            "cutoff_date": "2026-08-13",
            "access_date": access,
            "spatial_precision": "neighbourhood or street named in the text",
            "confidence_tier": "citizen_reported",
            "license": "All rights reserved. Facts restated in our own words and linked; no text or image copied.",
            "raw_file": None,
            "notes": 'National summary based on Asocapitales. Also names la Circunvalar, an avenue that cannot be reduced to one pin.',
        },
        {
            "source_id": "SRC-037",
            "title": 'Report from Pereira on the day after the earthquake',
            "publisher": "El Colombiano",
            "url": "https://www.elcolombiano.com/colombia/todo-cayo-antes-de-que-pudiera-sacarla-pereira-destruida-temblor-FC39808739",
            "publication_date": "2026-08-11",
            "cutoff_date": "2026-08-11",
            "access_date": access,
            "spatial_precision": "neighbourhood or street named in the text",
            "confidence_tier": "citizen_reported",
            "license": "All rights reserved. Facts restated in our own words and linked; no text or image copied.",
            "raw_file": None,
            "notes": 'Eyewitness report. The article names private people; this atlas does not repeat any name.',
        },
        {
            "source_id": "SRC-038",
            "title": 'Tras el terremoto, Pereira se despide de su emblemático edificio Invico',
            "publisher": "La Opinión",
            "url": "https://laopinion.co/colombia/tras-el-terremoto-pereira-se-despide-de-su-emblematico-edificio-invico-asi-sera-su",
            "publication_date": "2026-11-28",
            "cutoff_date": "2026-11-28",
            "access_date": access,
            "spatial_precision": "neighbourhood or street named in the text",
            "confidence_tier": "citizen_reported",
            "license": "All rights reserved. Facts restated in our own words and linked; no text or image copied.",
            "raw_file": None,
            "notes": 'Announces a demolition for 29 November 2026. Later press reports (Vanguardia and RTVC Noticias) say the building was blown up that day; we saw them only as search excerpts.',
        },
        {
            "source_id": "SRC-039",
            "title": 'Dosquebradas: decretan toque de queda nocturno por emergencia tras el terremoto',
            "publisher": "Risaralda Hoy",
            "url": "https://risaraldahoy.com/dosquebradas-decretan-toque-de-queda-nocturno-hasta-el-viernes-por-emergencia-tras-el-terremoto/",
            "publication_date": "2026-08-13",
            "cutoff_date": "2026-08-13",
            "access_date": access,
            "spatial_precision": "neighbourhood or street named in the text",
            "confidence_tier": "citizen_reported",
            "license": "All rights reserved. Facts restated in our own words and linked; no text or image copied.",
            "raw_file": None,
            "notes": 'Reports statements by the city about Portal del Parque that differ from SRC-035.',
        },
        {
            "source_id": "SRC-040",
            "title": 'Dosquebradas refuerza atención en La Graciela y Miraflores',
            "publisher": "Alcaldía de Dosquebradas",
            "url": "https://dosquebradas.gov.co/web/dosquebradas/ciudad/sala-de-prensa/noticias/303-vigencia-2026/9988-dosquebradas-refuerza-atencion-en-la-graciela-y-miraflores",
            "publication_date": "2026-08-17",
            "cutoff_date": "2026-08-17",
            "access_date": access,
            "spatial_precision": "neighbourhood or street named in the text",
            "confidence_tier": "citizen_reported",
            "license": "All rights reserved. Facts restated in our own words and linked; no text or image copied.",
            "raw_file": None,
            "notes": 'City press notice. The slope failure is not explicitly attributed to the earthquake.',
        },
        {
            "source_id": "SRC-041",
            "title": 'Alcaldía de Dosquebradas ha entregado más de 3.000 ayudas humanitarias y avanza en las visitas técnicas a predios',
            "publisher": "Alcaldía de Dosquebradas",
            "url": "https://www.dosquebradas.gov.co/web/dosquebradas/ciudad/sala-de-prensa/noticias/303-vigencia-2026/9977-alcaldia-de-dosquebradas-ha-entregado-mas-de-3000-ayudas-humanitarias-y-avanza-en-las-visitas-tecnicas-a-predios",
            "publication_date": "2026-08-13",
            "cutoff_date": "2026-08-13",
            "access_date": access,
            "spatial_precision": "neighbourhood or street named in the text",
            "confidence_tier": "citizen_reported",
            "license": "All rights reserved. Facts restated in our own words and linked; no text or image copied.",
            "raw_file": None,
            "notes": 'City press notice. Lists where inspections were concentrated, not how much damage was found. San Rafael is named but has no position in the open map.',
        },
        {
            "source_id": "SRC-042",
            "title": 'Serviciudad entrega parte de tranquilidad sobre el acueducto en Dosquebradas',
            "publisher": "Alcaldía de Dosquebradas / Serviciudad",
            "url": "https://www.dosquebradas.gov.co/web/dosquebradas/ciudad/sala-de-prensa/noticias/303-vigencia-2026/9971-serviciudad-entrega-parte-de-tranquilidad-y-mantiene-estable-la-infraestructura-principal-de-acueducto-en-dosquebradas",
            "publication_date": "2026-08-11",
            "cutoff_date": "2026-08-11",
            "access_date": access,
            "spatial_precision": "neighbourhood or street named in the text",
            "confidence_tier": "citizen_reported",
            "license": "All rights reserved. Facts restated in our own words and linked; no text or image copied.",
            "raw_file": None,
            "notes": "Notice by the city's water company.",
        },
        {
            "source_id": "SRC-043",
            "title": 'Fact-check: a video of a collapsing building shared as Peru was filmed in Pereira',
            "publisher": "Chequeado",
            "url": "https://chequeado.com/ultimas-noticias/no-este-video-del-derrumbe-de-un-edificio-no-es-del-terremoto-en-peru/",
            "publication_date": "2026-08-21",
            "cutoff_date": "2026-08-21",
            "access_date": access,
            "spatial_precision": "neighbourhood or street named in the text",
            "confidence_tier": "citizen_reported",
            "license": "All rights reserved. Facts restated in our own words and linked; no text or image copied.",
            "raw_file": None,
            "notes": 'Social media video, place checked by fact-checkers. The video itself is not copied here.',
        },
        {
            "source_id": "SRC-044",
            "title": 'Fact-check: video of builders holding on to steel bars during the earthquake',
            "publisher": "Maldita.es",
            "url": "https://maldita.es/desinfo/20260813/este-video-muestra-obreros-aferrados-a-las-cabillas-durante-el-sismo-de-colombia-de-2026/",
            "publication_date": "2026-08-13",
            "cutoff_date": "2026-08-13",
            "access_date": access,
            "spatial_precision": "neighbourhood or street named in the text",
            "confidence_tier": "citizen_reported",
            "license": "All rights reserved. Facts restated in our own words and linked; no text or image copied.",
            "raw_file": None,
            "notes": 'Social media video, place checked by fact-checkers. The page carries a correction of its first verdict.',
        },
        {
            "source_id": "SRC-045",
            "title": 'Creation of the Cocos and Nazca plates by fission of the Farallon plate',
            "publisher": 'Lonsdale, Tectonophysics 404, 237-264 (2005)',
            "url": "https://doi.org/10.1016/j.tecto.2005.05.011",
            "publication_date": "2005-06-27",
            "cutoff_date": "2005-06-27",
            "access_date": access,
            "spatial_precision": "plate scale",
            "confidence_tier": "approximate_digitized",
            "license": 'All rights reserved. Only the date is cited.',
            "raw_file": None,
            "notes": 'Peer reviewed. The Cocos plate split off and spreading began 23 million years ago; the rest of the Farallon plate became the Nazca plate.',
        },
        {
            "source_id": "SRC-046",
            "title": 'The Combia Volcanic Province: Miocene post-collisional magmatism in the northern Andes',
            "publisher": 'Weber et al., in The Geology of Colombia, vol. 3, Servicio Geológico Colombiano (2020)',
            "url": "https://doi.org/10.32685/pub.esp.37.2019.12",
            "publication_date": "2020-11-26",
            "cutoff_date": "2020-11-26",
            "access_date": access,
            "spatial_precision": "regional",
            "confidence_tier": "approximate_digitized",
            "license": 'Servicio Geológico Colombiano, open access. Only findings are cited.',
            "raw_file": None,
            "notes": 'Summarises Wagner et al. (2017, SRC-053) and Montes et al. (2012, 2015): volcanoes along the whole Pacific margin at about 14 million years, gradual flattening of the plate from 9 to 6, volcanoes silent between 6 and 4, active again from 4 to 3 million years ago south of the tear. The Panamá-Chocó block joined South America before 12 million years ago; other authors date the collision and the closing of the seaway differently.',
        },
        {
            "source_id": "SRC-047",
            "title": 'Contributions of space geodesy for geodynamic studies in Colombia: 1988 to 2017',
            "publisher": 'Mora-Páez, Kellogg & Freymueller, in The Geology of Colombia, vol. 4, Servicio Geológico Colombiano (2020)',
            "url": "https://doi.org/10.32685/pub.esp.38.2019.14",
            "publication_date": "2020-04-30",
            "cutoff_date": "2020-04-30",
            "access_date": access,
            "spatial_precision": "GPS stations",
            "confidence_tier": "approximate_digitized",
            "license": 'Servicio Geológico Colombiano, open access. Only findings are cited.',
            "raw_file": None,
            "notes": 'The northern Andes move northeast at 8.6 mm a year against South America. The Panamá block pushes in at 15 to 18 mm a year.',
        },
        {
            "source_id": "SRC-048",
            "title": 'Interplate coupling along the Nazca subduction zone on the Pacific coast of Colombia deduced from GeoRED GPS observation data',
            "publisher": 'Sagiya & Mora-Páez, in The Geology of Colombia, vol. 4, Servicio Geológico Colombiano (2020)',
            "url": "https://doi.org/10.32685/pub.esp.38.2019.15",
            "publication_date": "2020-05-28",
            "cutoff_date": "2020-05-28",
            "access_date": access,
            "spatial_precision": "plate model evaluated at 4 N 78 W",
            "confidence_tier": "approximate_digitized",
            "license": 'Servicio Geológico Colombiano, open access. Only values are cited.',
            "raw_file": None,
            "notes": 'Table 2: the Nazca plate moves at 51.9 mm a year towards N 78 E against the North Andean Block (Mora-Páez et al., 2019). Two other models give 52.8 and 69.0. The atlas uses 51.9 for today and the future, and SRC-056 for the past.',
        },
        {
            "source_id": "SRC-049",
            "title": 'A model of the Quindío and Risaralda Quaternary deposits',
            "publisher": 'Espinosa-Baquero, in The Geology of Colombia, vol. 4, Servicio Geológico Colombiano (2020)',
            "url": "https://doi.org/10.32685/pub.esp.38.2019.09",
            "publication_date": "2020-11-27",
            "cutoff_date": "2020-11-27",
            "access_date": access,
            "spatial_precision": "regional",
            "confidence_tier": "approximate_digitized",
            "license": 'Servicio Geológico Colombiano, open access. Only findings are cited.',
            "raw_file": None,
            "notes": 'The fan of volcanic mudflows that carries Pereira and Armenia grew during almost the entire Pleistocene (which began 2.6 million years ago).',
        },
        {
            "source_id": "SRC-050",
            "title": 'The volcanic front in Colombia: Segmentation and recent and historical activity',
            "publisher": 'Monsalve-Bustamante, in The Geology of Colombia, vol. 4, Servicio Geológico Colombiano (2020)',
            "url": "https://doi.org/10.32685/pub.esp.38.2019.03",
            "publication_date": "2020-11-27",
            "cutoff_date": "2020-11-27",
            "access_date": access,
            "spatial_precision": "volcano summits, arc seconds",
            "confidence_tier": "approximate_digitized",
            "license": 'Servicio Geológico Colombiano, open access. Coordinates cited from Table 1.',
            "raw_file": None,
            "notes": 'Volcano positions, and the 265 km gap between the central and southern volcanoes.',
        },
        {
            "source_id": "SRC-051",
            "title": 'Geological evolution of the Nevado del Ruiz Volcanic Complex',
            "publisher": 'Ceballos-Hernández et al., in The Geology of Colombia, vol. 4, Servicio Geológico Colombiano (2020)',
            "url": "https://doi.org/10.32685/pub.esp.38.2019.07",
            "publication_date": "2020-11-27",
            "cutoff_date": "2020-11-27",
            "access_date": access,
            "spatial_precision": "volcano",
            "confidence_tier": "approximate_digitized",
            "license": 'Servicio Geológico Colombiano, open access. Only the ages are cited.',
            "raw_file": None,
            "notes": 'The first Ruiz volcano grew from about 1.8 million years ago.',
        },
        {
            "source_id": "SRC-052",
            "title": 'Natural Earth land polygons, 1:10m',
            "publisher": 'Natural Earth, packaged by world-atlas 2.0.2',
            "url": "https://www.naturalearthdata.com/",
            "publication_date": "2018-05-21",
            "cutoff_date": "2018-05-21",
            "access_date": access,
            "spatial_precision": "about 1 km, simplified to 0.02 degrees here",
            "confidence_tier": "approximate_digitized",
            "license": 'Public domain',
            "raw_file": 'data/raw/tectonics.json',
            "notes": 'Coastline of today, the position of Malpelo island and, for the planet view, a coarse outline of all continents. The date is approximate. The coast is not reconstructed for the past or the future.',
        },
        {
            "source_id": "SRC-053",
            "title": 'Transient slab flattening beneath Colombia',
            "publisher": 'Wagner et al., Geophysical Research Letters 44(13), 6616-6623 (2017)',
            "url": "https://doi.org/10.1002/2017GL073981",
            "publication_date": "2017-07-03",
            "cutoff_date": "2017-07-03",
            "access_date": access,
            "spatial_precision": "regional",
            "confidence_tier": "approximate_digitized",
            "license": 'Full paper read. Only findings are cited, the PDF is not stored here.',
            "raw_file": None,
            "notes": 'Peer reviewed. About 125 rock ages compiled. From 14 to 9 million years ago a nearly continuous line of volcanoes ran from 1.5 to 7 N. From 9 it grew shorter and weaker, and from 5.9 to 4 there was none north of 3 N, which points to a flat plate. First returns at 3.8 and 3.5, the whole modern line from 3 million years ago. The authors propose a tear along the extinct Sandra Ridge. The gap between 3 and 4.5 N before 6 million years ago may only reflect missing samples.',
        },
        {
            "source_id": "SRC-054",
            "title": 'Geochronological Evidence of Flat slab Subduction in Colombia',
            "publisher": 'Ishimwe et al., AGU Fall Meeting Abstracts (December 2024)',
            "url": "https://par.nsf.gov/biblio/10635174-geochronological-evidence-flat-slab-subduction-colombia",
            "publication_date": "2024-12-01",
            "cutoff_date": "2024-12-01",
            "access_date": access,
            "spatial_precision": "regional",
            "confidence_tier": "approximate_digitized",
            "license": 'Conference abstract, public access repository. Only findings are cited.',
            "raw_file": None,
            "notes": 'Conference abstract, not peer reviewed as a paper. New rock dates: volcanoes active from 10.5 to 6.4 million years ago, then about 4 million years of silence, back at 2.1 million years ago south of the tear.',
        },
        {
            "source_id": "SRC-055",
            "title": 'Map and Database of Quaternary Faults and Folds in Colombia and its Offshore Regions',
            "publisher": 'Paris, Machette, Dart and Haller, U.S. Geological Survey Open-File Report 00-0284 (2000)',
            "url": "https://pubs.usgs.gov/of/2000/ofr-00-0284/ofr-00-0284.pdf",
            "publication_date": "2000-01-01",
            "cutoff_date": "2000-12-31",
            "access_date": access,
            "spatial_precision": "one average tilt per fault, no depth; map compiled at 1:1,500,000",
            "confidence_tier": "approximate_digitized",
            "license": 'U.S. Geological Survey report (preliminary, not reviewed to USGS editorial standards)',
            "raw_file": "data/raw/usgs_ofr_00_0284.pdf",
            "notes": 'Average tilt: Romeral system 65 E (p. 20), Garrapatas 50 NW (p. 52), Ibagué commonly vertical (p. 50), Toro unknown (p. 51), Montenegro high to the west and Armenia very high to the west (p. 21). The last two disagree with SRC-025, which has 72 E. The report also calls both normal faults with the west side up, which fits an east tilt better. Day of publication approximate.',
        },
        {
            "source_id": "SRC-056",
            "title": 'Changes in Motion of the Nazca/Farallon Plate Over the Last 34 Million Years',
            "publisher": 'Wilson and DeMets, Journal of Geophysical Research: Solid Earth 130, e2025JB031933 (2025)',
            "url": "https://doi.org/10.1029/2025JB031933",
            "publication_date": "2025-10-21",
            "cutoff_date": "2025-10-21",
            "access_date": access,
            "spatial_precision": "whole plate, steps of about 1 to 4 million years",
            "confidence_tier": "approximate_digitized",
            "license": 'CC BY-NC-ND 4.0. Rotation values from Table 2 are cited, the PDF is not stored here.',
            "raw_file": None,
            "notes": 'Peer reviewed, open access. Table 2 gives the turning of the Nazca plate against South America step by step. The atlas calculates from it how fast the sea floor arrived at the trench at 4.85 N. The authors find sudden slowdowns, one of about 30 mm a year in the north 5.9 million years ago, and link it to the flat plate under northern Colombia. Date given is the date of acceptance.',
        },
        {
            "source_id": "SRC-057",
            "title": 'Category: Pereira 2026 Colombia earthquake (photos and video by World Central Kitchen)',
            "publisher": 'Wikimedia Commons, first published by World Central Kitchen on Flickr',
            "url": "https://commons.wikimedia.org/wiki/Category:Pereira_2026_Colombia_earthquake",
            "publication_date": "2026-08-12",
            "cutoff_date": "2026-08-12",
            "access_date": "2026-12-24",
            "spatial_precision": "country in the caption, city from the Commons category",
            "confidence_tier": "citizen_reported",
            "license": "CC BY 4.0, checked on Commons by its Flickr review. Pictures are made smaller here.",
            "raw_file": None,
            "notes": 'The caption of the one photo used says Colombia, not which city; Commons files it under Pereira. No street and no cause of collapse is given. A photo shows one place and says nothing about how common such damage was. Files are stored in data/raw/ as media_*; the list is in scripts/media.py.',
        },
        {
            "source_id": "SRC-058",
            "title": 'News videos from Pereira on YouTube (El Tiempo, Noticias Caracol, France 24 Español)',
            "publisher": 'El Tiempo, Noticias Caracol, France 24 Español',
            "url": "https://www.youtube.com/watch?v=J5KdTQ4UGUI",
            "publication_date": "2026-08-10",
            "cutoff_date": "2026-12-24",
            "access_date": "2026-12-24",
            "spatial_precision": "city or building named in the title",
            "confidence_tier": "citizen_reported",
            "license": "All rights reserved. Nothing is copied: the app embeds the channel's own upload after a tap.",
            "raw_file": None,
            "notes": 'Chosen because each one explains something about buildings; clips of collapses as they happen are left out on purpose. Titles and channels were confirmed with the YouTube embed service. We could not play the videos or read their upload dates from here, so the publication date is the day of the earthquake as a placeholder. The facts in the captions come from press reports seen as search excerpts: El Tiempo, Vanguardia and RTVC Noticias on the Invico tower, El Comercio, Blu Radio and RTVC Noticias on the airport. The sources disagree on which floor of the tower gave way (11 or 12) and on the day flights returned (26 or 29 August).',
        },
        {
            "source_id": "SRC-059",
            "title": 'Guía de preparativos ante sismo',
            "publisher": 'Unidad Nacional para la Gestión del Riesgo de Desastres (UNGRD), first edition, ISBN 978-958-5509-35-1',
            "url": 'https://portal.gestiondelriesgo.gov.co/Documents/Guias/Guia-sismos-digital-f%20(5)%20(2).pdf',
            "publication_date": "2024-11-30",
            "cutoff_date": "2024-11-30",
            "access_date": "2026-12-24",
            "spatial_precision": 'advice for the whole country',
            "confidence_tier": "verified_official",
            "license": 'No licence stated. Facts restated in our own words and linked; the document is not stored here.',
            "raw_file": None,
            "notes": 'National guide for before, during and after an earthquake, pages 7 to 54 read. Used for: safe places and myths (pp. 18-19), securing the home (pp. 20-21), kit and family plan (pp. 22-24), protective position and situations (pp. 32-35), leaving, meeting point and return (pp. 38-44), crack widths (pp. 48-53). The guide says November 2024; the day is a placeholder. Its list of phone numbers gives 199 for the fire service; the atlas shows only the general line 123.',
        },
        {
            "source_id": "SRC-060",
            "title": 'Información de preparativos ante un Sismo',
            "publisher": 'Servicio Geológico Colombiano (SGC)',
            "url": 'https://www2.sgc.gov.co/Noticias/Paginas/Informaci%C3%B3n-de-preparativos-ante-un-Sismo.aspx',
            "publication_date": "2019-01-31",
            "cutoff_date": "2019-01-31",
            "access_date": "2026-12-24",
            "spatial_precision": 'advice for the whole country',
            "confidence_tier": "verified_official",
            "license": 'No licence stated. Facts restated in our own words and linked; the document is not stored here.',
            "raw_file": None,
            "notes": 'Older than SRC-059 and different in three points: it advises trying to leave an informal building at once, staying in bed or beside it, and walking carefully to the middle of the street. The atlas follows the newer guide and states the difference.',
        },
        {
            "source_id": "SRC-061",
            "title": 'Manual de construcción, evaluación y rehabilitación sismo resistente de viviendas de mampostería',
            "publisher": 'Asociación Colombiana de Ingeniería Sísmica (AIS), with FOREC and Universidad de los Andes',
            "url": 'https://www.pseau.org/outils/ouvrages/ais_mamposteria_fraccionado_es.pdf',
            "publication_date": "2001-01-01",
            "cutoff_date": "2001-01-01",
            "access_date": "2026-12-24",
            "spatial_precision": 'one and two storey brick houses',
            "confidence_tier": "verified_official",
            "license": 'No licence stated. Facts restated in our own words and linked; the document is not stored here.',
            "raw_file": None,
            "notes": 'Written after the 1999 Eje Cafetero earthquake for laypeople and builders. Chapter 2 rates each part of a house as low, medium or high vulnerability. It follows the 1998 building code, since replaced by NSR-10 (2010), so it is used for what to look at, not for design. The file carries no year; it was written between the code of 1998 and the closing of FOREC, and 2001 is our placeholder. Does not cover apartment blocks.',
        },
        {
            "source_id": "SRC-062",
            "title": 'What should I do DURING an earthquake?',
            "publisher": 'United States Geological Survey (USGS), frequently asked questions',
            "url": 'https://www.usgs.gov/faqs/what-should-i-do-during-earthquake',
            "publication_date": "2026-12-24",
            "cutoff_date": "2026-12-24",
            "access_date": "2026-12-24",
            "spatial_precision": 'general advice, written for the United States',
            "confidence_tier": "verified_official",
            "license": 'U.S. Public Domain',
            "raw_file": None,
            "notes": 'Used only as a second opinion: stay inside, get under a desk or table and hold on, do not rush outside while the building shakes. The page shows no date, so the day we read it is given.',
        },
        {
            "source_id": "SRC-063",
            "title": 'Refugios temporales de emergencia (layer of the land-use plan)',
            "publisher": 'Alcaldía de Pereira, Portal Geográfico de Pereira',
            "url": 'https://mapas-pereira.opendata.arcgis.com/datasets/42240879c56e486da8c48d1bbccad19a_2',
            "publication_date": "2016-11-11",
            "cutoff_date": "2018-03-05",
            "access_date": "2026-12-24",
            "spatial_precision": 'polygons published by the city',
            "confidence_tier": "verified_official",
            "license": 'Public open data portal of the city; no licence text given',
            "raw_file": 'data/raw/pereira_shelters_plan.geojson',
            "notes": '13 polygons with 6 names, tagged POT (land-use plan). The portal has no description of the layer. These are places set aside to house people after a disaster, not meeting points for leaving a building. Last changed in March 2018, so they may be out of date.',
        },
        {
            "source_id": "SRC-064",
            "title": 'Dosquebradas amplía su red de albergues para las familias afectadas por el terremoto',
            "publisher": 'Alcaldía de Dosquebradas',
            "url": 'https://dosquebradas.gov.co/web/dosquebradas/ciudad/sala-de-prensa/noticias/303-vigencia-2026/9980-dosquebradas-amplia-su-red-de-albergues-para-las-familias-afectadas-por-el-terremoto',
            "publication_date": "2026-08-14",
            "cutoff_date": "2026-08-14",
            "access_date": "2026-12-24",
            "spatial_precision": 'named places',
            "confidence_tier": "verified_official",
            "license": 'All rights reserved. Facts restated in our own words and linked.',
            "raw_file": None,
            "notes": 'Three temporary shelters open on 14 August 2026 and a fourth planned in La Graciela. Whether any is still open is not known to us.',
        },
        {
            "source_id": "SRC-065",
            "title": 'Entre albergues y carpas en las calles: así se refugian en Pereira los que perdieron sus casas',
            "publisher": 'El Colombiano',
            "url": 'https://www.elcolombiano.com/colombia/afectados-por-terremoto-en-pereira-colombia-que-perdieron-sus-casas-pasan-la-noche-en-albergues-y-carpas-en-las-calles-AD39901054',
            "publication_date": "2026-08-13",
            "cutoff_date": "2026-08-13",
            "access_date": "2026-12-24",
            "spatial_precision": 'named places',
            "confidence_tier": "citizen_reported",
            "license": 'All rights reserved. Facts restated in our own words and linked; no text or image copied.',
            "raw_file": None,
            "notes": 'Lists four large city shelters in August 2026: Parque El Oso, Parque Olaya, the Mora Mora stadium and the Coliseo Mayor. The article names private people; this atlas does not repeat any name.',
        },
        {
            "source_id": "SRC-066",
            "title": 'Microzonificación Sísmica (layer of the land-use plan)',
            "publisher": 'Alcaldía de Pereira, Portal Geográfico de Pereira',
            "url": 'https://mapas-pereira.opendata.arcgis.com/datasets/bbed923714c8462aac5322862752a9a3_2',
            "publication_date": "2016-11-11",
            "cutoff_date": "2019-11-21",
            "access_date": "2026-12-24",
            "spatial_precision": 'polygons published by the city; survey scale not stated',
            "confidence_tier": "verified_official",
            "license": 'Public open data portal of the city; no licence text given',
            "raw_file": 'data/raw/pereira_microzonation.geojson',
            "notes": 'Seven zones with a legend that gives ash thickness, tagged POT (land-use plan). The portal does not say whether it is Plano 14C of Decree 932. We link the decree\'s values by zone number: the ash thickness agrees for zones 1 to 4 and 7, zone 6 is fill in both, and the places the decree names for zones 2, 3, 5 and 7 lie in the zones of the same number. In zone 5 the wording differs (5 m of ash plus alluvium against 8 to 15 m of alluvium). Zone 6 is drawn over the others on 2.2 km2; there this atlas counts it as fill. Edges are simplified by up to 3 m for display.',
        },
        {
            "source_id": "SRC-067",
            "title": "Colombia 2026 Earthquake Pereira (Extended) — AI damage prediction per building",
            "publisher": "Microsoft AI for Good Lab, via the Humanitarian Data Exchange (HDX)",
            "url": "https://data.humdata.org/dataset/colombia-2026-earthquake-pereira-extended",
            "publication_date": "2026-08-15",
            "cutoff_date": "2026-08-13",
            "access_date": "2026-12-24",
            "spatial_precision": "single roofs in the source; shown here only as 250 m squares",
            "confidence_tier": "satellite_unvalidated",
            "license": "CC BY 4.0",
            "raw_file": "data/raw/msft_damage_roofs.csv.gz",
            "notes": "A computer model marked roofs on one satellite picture of 13 August 2026; the files show that the publisher's team then labelled the marks 'ground_truth', 'confirmed', 'unsure' or 'rejected'. The publisher does not explain these labels, gives no accuracy figure and no check on the ground. We take 'ground_truth' as hand-marked on the picture, not as a field visit. Three versions exist, one per footprint source. The atlas maps the Microsoft footprints (123,924 roofs) and uses Overture (77,589) and Google (152,128) to see how much the footprints matter. Marks labelled 'unsure' are left out: in our own look they rarely showed rubble. Seen from above, only collapsed or badly broken roofs stand out, so the numbers are far below the official count of unusable homes. The files (about 100 MB) are cut down to position, cloud and mark by scripts/fetch_ai_damage.py, which checks their SHA-256. An earlier, smaller release (12 August picture) is not used.",
        },
        {
            "source_id": "SRC-068",
            "title": "Vantor Open Data — satellite picture B110001101025510 of Pereira and Dosquebradas",
            "publisher": "Vantor (formerly Maxar) Open Data Program",
            "url": "https://vantor-opendata.s3.amazonaws.com/events/Colombia-Earthquake-Aug-2026/collection.json",
            "publication_date": "2026-08-13",
            "cutoff_date": "2026-08-13",
            "access_date": "2026-12-24",
            "spatial_precision": "0.42 m pixels",
            "confidence_tier": "satellite_unvalidated",
            "license": "CC BY-NC 4.0. Looked at, not copied here.",
            "raw_file": "data/raw/msft_spotcheck.csv",
            "notes": "Taken on 13 August 2026 at 15:37 UTC. The picture has the same date and time as the one named for SRC-067 on the OpenStreetMap response page. We drew 48 roofs at random outside the Copernicus area and judged them on this picture before looking at the labels: 20 'sure' marks, 12 'unsure' marks and 16 roofs without a mark. The archived table holds our verdicts. This was one look by an AI assistant at one picture, not an engineering check.",
        },
        {
            "source_id": "SRC-069",
            "title": "Territorial deprivation and remotely mapped building damage after the 2026 Colombia earthquake: A multi-city analysis (preprint)",
            "publisher": "Mestre Carrillo, Castro-Rebolledo & Lozano, EGUsphere",
            "url": "https://doi.org/10.5194/egusphere-2026-5015",
            "publication_date": "2026-09-03",
            "cutoff_date": "2026-09-03",
            "access_date": "2026-12-24",
            "spatial_precision": "census blocks inside the Copernicus areas of six cities",
            "confidence_tier": "approximate_digitized",
            "license": "CC BY 4.0",
            "raw_file": None,
            "notes": "Not peer reviewed; full text read. It links the Copernicus damage points to the 2018 census and modelled shaking. In Pereira 1.48% of buildings had mapped damage in the quarter of blocks with the poorest services, 0.75% in the best served and 0.42% in the third quarter (p. 13). After allowing for shaking and other census data the link stays (odds ratio 1.35, 95% interval 1.08 to 1.68). Services in Pereira are good overall, so 'poorest' is relative. It does not look at soil or building height in the model and covers only the Copernicus areas. The authors also stress that no visible damage does not mean undamaged.",
        },
        {
            "source_id": "SRC-070",
            "title": "Plan de Acción Específico para la Recuperación, PAE Nacional: sismo del 10 de agosto de 2026",
            "publisher": "UNGRD and UNDP Colombia, with the housing ministry (MVCT)",
            "url": "https://portal.gestiondelriesgo.gov.co/pae/Documents/PAE-SISMO-2026.pdf",
            "publication_date": "2026-10-16",
            "cutoff_date": "2026-10-03",
            "access_date": "2026-12-24",
            "spatial_precision": "totals per city",
            "confidence_tier": "verified_official",
            "license": "No licence stated. Numbers cited; the document is not stored here.",
            "raw_file": "data/raw/field_surveys.json",
            "notes": "National recovery plan. Table 15 (p. 68) gives damaged and destroyed homes per city from the damage survey EDAN-EDANPRI, version 2, 3 October 2026. 'Averiada' covers light and moderate damage, 'destruida' collapse and homes beyond repair (p. 69). The plan says it cannot yet tell light from severe damage, or give building type, size or year (p. 66). Differs from the register of SRC-008: 1,991 destroyed homes in Dosquebradas here, 609 there on 17 September. The archived file is our transcription.",
        },
        {
            "source_id": "SRC-071",
            "title": "August 10, 2026, Mw 7.4 San José del Palmar Earthquake, Colombia: GEER-SCG reconnaissance report (GEER-089)",
            "publisher": "GEER Association, Sociedad Colombiana de Geotecnia and Servicio Geológico Colombiano",
            "url": "https://www.geerassociation.org/components/com_geer_reports/geerfiles/GEER_Colombia_2026_Final.pdf",
            "publication_date": "2026-11-30",
            "cutoff_date": "2026-09-22",
            "access_date": "2026-12-24",
            "spatial_precision": "city totals by building height; maps too small to read single buildings",
            "confidence_tier": "verified_official",
            "license": "No licence stated. Numbers cited; the document (200 MB) is not stored here.",
            "raw_file": "data/raw/field_surveys.json",
            "notes": "Engineers' field report, not peer reviewed; pages 218 to 224 read. 9,593 inspections by the city of Pereira (platform RiesGeoPereira, read by the authors on 22 September 2026): 33.6% habitable, 36.4% restricted use, 30.1% uninhabitable, by number of storeys (Tables 7.2 and 7.3). The authors warn that the inspections say nothing about buildings that were not inspected, that height cannot be separated from building type, and that tall groups are small. No such data for Dosquebradas. The inspections themselves are public as a map of the city, see SRC-074. Day of publication is a placeholder. The archived file is our transcription.",
        },
        {
            "source_id": "SRC-072",
            "title": "Risaralda, tres meses después del terremoto: vivienda y recuperación económica marcan la hoja de ruta",
            "publisher": "Gobernación de Risaralda",
            "url": "https://www.risaralda.gov.co/publicaciones/164411/risaralda-tres-meses-despues-del-terremoto-vivienda-y-recuperacion-economica-marcan-la-hoja-de-ruta/",
            "publication_date": "2026-11-27",
            "cutoff_date": "2026-11-27",
            "access_date": "2026-12-24",
            "spatial_precision": "department and city totals",
            "confidence_tier": "verified_official",
            "license": "No licence stated. Facts restated in our own words and linked.",
            "raw_file": None,
            "notes": "Reports concern that about 3,000 families in Dosquebradas may be missing from the register of those affected.",
        },
        {
            "source_id": "SRC-073",
            "title": "ZRS: Zonas de Respuesta Sísmica (seismic risk study of Pereira)",
            "publisher": "Alcaldía de Pereira, Portal Geográfico de Pereira",
            "url": "https://services3.arcgis.com/Zdpg0E6lri7EggIc/arcgis/rest/services/ZRS/FeatureServer/1",
            "publication_date": "2026-09-02",
            "cutoff_date": "2026-09-02",
            "access_date": "2026-12-24",
            "spatial_precision": "polygons published by the city; survey scale not stated",
            "confidence_tier": "verified_official",
            "license": "Public open data portal of the city; no licence text given",
            "raw_file": "data/raw/pereira_ground_response_zones.geojson",
            "notes": "Ten zones (1A to 5B) with a short label each, for example 'Volcánico +40 m Blando'. Tagged as part of the city's seismic risk study. Put online after the earthquake; the age of the study is not stated on the layer. Used only to repeat the damage test: zones labelled Blando count as soft, Duro and Firme as firm, and 3B (Firme-Blando) is left out. Neighbouring zones overlap by up to 0.7 km2. The map in the atlas still shows SRC-066, to which the values of Decree 932 belong.",
        },
        {
            "source_id": "SRC-074",
            "title": "Habitabilidad: building inspections after the earthquake (public map layers of 16 September and 25 November 2026)",
            "publisher": "Alcaldía de Pereira, Portal Geográfico de Pereira",
            "url": "https://experience.arcgis.com/experience/b711bf766fd24d5f8374b106b9f6cadc",
            "publication_date": "2026-09-16",
            "cutoff_date": "2026-11-25",
            "access_date": "2026-12-24",
            "spatial_precision": "one point per inspection in the source; rounded to about 11 m here and shown only as 250 m squares",
            "confidence_tier": "verified_official",
            "license": "Public map of the city; no licence text given. Only class, floors and rounded position are kept.",
            "raw_file": "data/raw/inspections_pereira.csv.gz",
            "notes": "12,185 inspections: 4,127 fit to live in, 4,405 restricted, 3,340 unfit, 313 without a result. 1,818 have no usable position, and about 3,000 sit on spots shared by five or more records, one of them 410 times. On such spots the stated district fits the position in at most a third of the cases, against 81% for single points, so the atlas leaves them out. The September layer (10,970 inspections) also gives the number of floors. Inspected buildings are not all buildings: people asked for a visit or inspectors chose where to go. Addresses and building names in the layers are not copied.",
        },
        {
            "source_id": "SRC-075",
            "title": "Afectacion_Dosquebradas (damage seen by the gas company)",
            "publisher": "EFIGAS, Gas Natural del Eje Cafetero",
            "url": "https://www.arcgis.com/home/item.html?id=ffbdda432b6340519a5c0ad835a95915",
            "publication_date": "2026-08-18",
            "cutoff_date": "2026-08-18",
            "access_date": "2026-12-24",
            "spatial_precision": "one point per record in the source; rounded to about 11 m here and shown only as 250 m squares",
            "confidence_tier": "citizen_reported",
            "license": "Public map layer; no licence text given. Only class, building type and rounded position are kept.",
            "raw_file": "data/raw/efigas_dosquebradas.csv",
            "notes": "507 records in the first week, each with one of five levels from 'no visible damage' to 'total collapse', and the building type. The layer has no description: who judged the damage and how the places were chosen is not stated. We read it as what gas crews saw from the outside, not as an engineering check. It is the only damage list with positions we found for Dosquebradas.",
        },
        {
            "source_id": "SRC-076",
            "title": "Áreas afectadas IGAC (affected areas in Pereira and Dosquebradas)",
            "publisher": "Instituto Geográfico Agustín Codazzi (IGAC), copy in a public field map of the consultancy IDOM",
            "url": "https://www.arcgis.com/home/item.html?id=c987823b4edb43f591d78138d2e0049e",
            "publication_date": "2026-12-07",
            "cutoff_date": "2026-12-07",
            "access_date": "2026-12-24",
            "spatial_precision": "small areas of about 2,700 m2 (median), holding about 10 buildings each; only their middle is kept here",
            "confidence_tier": "satellite_unvalidated",
            "license": "No licence text given. Only class, size and rounded middle are kept.",
            "raw_file": "data/raw/igac_affected_areas.csv",
            "notes": "862 areas: 94 destroyed, 599 affected, 169 to be confirmed. By the municipal outline 216 lie in Dosquebradas and 646 in Pereira. A university StoryMap that uses the same number of areas calls them a qualitative classification taken from IGAC's Colombia en Mapas. We found no description of the method, so we do not know if they come from pictures or from visits. The date is that of the copy, not of the survey.",
        },
        {
            "source_id": "SRC-077",
            "title": "Zonificación sísmica - Dosquebradas (map layer)",
            "publisher": "Copy in a public field map of the consultancy IDOM; study by CARDER and Universidad de los Andes",
            "url": "https://services5.arcgis.com/a9zm1mBer1rufOmu/arcgis/rest/services/Pereira_Dosquebradas_Campo_WFL1/FeatureServer/16",
            "publication_date": "2026-12-07",
            "cutoff_date": "2000-04-01",
            "access_date": "2026-12-24",
            "spatial_precision": "60 polygons; probably good to some tens of metres",
            "confidence_tier": "approximate_digitized",
            "license": "No licence text given",
            "raw_file": "data/raw/dosquebradas_microzonation.geojson",
            "notes": "The layer does not name its origin. Three things speak for the CARDER study of 1999-2000 (SRC-012): the five legends fit it, Zone 3 is given as up to 70 m thick in both, and Zone 4 measures 1.50 of 26.14 km2, the 150 ha and 5.73% the study states. The Pereira zones in the same field map lie within about 30 m of the city's own layer (SRC-066), though some outlines differ. A request to CARDER or the city should confirm it. The design values of the study are not included.",
        },
        {
            "source_id": "SRC-078",
            "title": "USGS picture library: wall cracks (Lushan 2013) and a leaning ground floor (Loma Prieta 1989)",
            "publisher": "United States Geological Survey (USGS)",
            "url": "https://www.usgs.gov/media/images/mw66-lushan-china-earthquake-april-20-2013-16",
            "publication_date": "2013-04-20",
            "cutoff_date": "2013-04-20",
            "access_date": "2026-12-24",
            "spatial_precision": "town or city named in the caption, not in Colombia",
            "confidence_tier": "verified_official",
            "license": "Public domain, stated on both picture pages",
            "raw_file": "data/raw/media_wall_cracks.jpg",
            "notes": "Two teaching pictures from other earthquakes, because we found no free picture of cracks in Pereira. They say nothing about the damage there. The second one is at https://www.usgs.gov/media/images/apartment-danger-collapse. What the pictures teach is our wording: the captions only name diagonal shear cracks and an apartment house in danger of collapse. The word 'usually' in the text on thin cracks follows the crack widths in SRC-059.",
        },
        {
            "source_id": "SRC-079",
            "title": "PB2002: an updated digital model of plate boundaries",
            "publisher": "Bird, Geochemistry Geophysics Geosystems 4(3), 1027 (2003); GeoJSON version by H. Ahlenius (Nordpil)",
            "url": "https://doi.org/10.1029/2001GC000252",
            "publication_date": "2003-03-14",
            "cutoff_date": "2003-03-14",
            "access_date": "2026-12-24",
            "spatial_precision": "whole planet, simplified to about 0.15 degrees (17 km) here",
            "confidence_tier": "approximate_digitized",
            "license": "Open Data Commons Attribution License (ODC-By 1.0)",
            "raw_file": "data/raw/plate_boundaries.json",
            "notes": "Edges of 52 plates, drawn as red lines on the globe in the first picture of the story. Taken from the GeoJSON files at github.com/fraxen/tectonicplates. The model also holds small plates such as the North Andes and Panama. Where broad zones deform, as in the northern Andes, a single line is a simplification. The atlas names only the largest plates, and where each name stands is our choice.",
        },
        {
            "source_id": "SRC-080",
            "title": "Geologically current motion of 56 plates relative to the no-net-rotation reference frame (NNR-MORVEL56)",
            "publisher": "Argus, Gordon & DeMets, Geochemistry Geophysics Geosystems 12, Q11001 (2011)",
            "url": "https://doi.org/10.1029/2011GC003751",
            "publication_date": "2011-11-01",
            "cutoff_date": "2011-11-01",
            "access_date": "2026-12-24",
            "spatial_precision": "whole plates, treated as rigid",
            "confidence_tier": "approximate_digitized",
            "license": "Numbers cited from a published table",
            "raw_file": "data/raw/plate_motions.json",
            "notes": "How each plate turns today. We could not open the paper itself. The table was read from the open software MintPy (github.com/insarlab/MintPy, euler_pole.py), which names this paper as its source. The atlas calculates arrows from it at 300 points spread over the Earth, using the plate outlines of SRC-079. Speeds are measured against the average of all plates, so they differ from the speed between two neighbours: the 5 cm a year in the story is the Nazca plate against the northern Andes (SRC-048). Day and month of publication are placeholders.",
        },
        {
            "source_id": "SRC-081",
            "title": "What drives tectonic plates?",
            "publisher": "Coltice, Husson, Faccenna & Arnould, Science Advances 5(10), eaax4295 (2019)",
            "url": "https://pmc.ncbi.nlm.nih.gov/articles/PMC6821462/",
            "publication_date": "2019-10-30",
            "cutoff_date": "2019-10-30",
            "access_date": "2026-12-24",
            "spatial_precision": "computer model of a planet like the Earth, not a map",
            "confidence_tier": "approximate_digitized",
            "license": "CC BY-NC 4.0. Only findings are cited; no figure is copied.",
            "raw_file": None,
            "notes": "Peer reviewed. About the first half of the text was read word for word. Plates and mantle belong to one system that moves by convection, and the plates are its cold upper layer. Earlier work points to the pull of sinking plates as stronger than the drag of the mantle below. In the authors' model, 20 to 40% of the surface is dragged along by the mantle instead. A sinking plate typically carries about ten times the driving weight difference of a hot plume. The edges of plates also feel ridge push and friction. Most sinking plates stall below 660 km before they go deeper.",
        },
    ]

    for s in raw_specs:
        rf = s.get("raw_file")
        s["sha256"] = sha256_file(ROOT / rf) if rf else None

    doc = {
        "schema_version": "1.0.0",
        "generated_at": f"{ACCESS_DATE}T00:00:00Z",
        "sources": raw_specs,
    }
    SOURCES_PATH.write_text(json.dumps(doc, indent=2, ensure_ascii=False), encoding="utf-8")
    return doc


def build_event_summary_and_shakemap() -> tuple[dict, dict, dict, dict]:
    ev = json.loads((RAW / "usgs_us6000tjl2.json").read_text(encoding="utf-8"))
    st_raw = json.loads((RAW / "usgs_shakemap_stationlist.json").read_text(encoding="utf-8"))
    cont_raw = json.loads((RAW / "usgs_shakemap_cont_mmi.json").read_text(encoding="utf-8"))
    dyfi_raw = json.loads((RAW / "usgs_dyfi_1km.geojson").read_text(encoding="utf-8"))

    props = ev["properties"]
    coords = ev["geometry"]["coordinates"]
    prods = props.get("products", {})
    mt = prods.get("moment-tensor", [{}])[0].get("properties", {})
    pg = prods.get("losspager", [{}])[0].get("properties", {})

    # Extract real regional seismic stations within 130 km of Pereira
    stations_features = []
    stations_summary = []
    for f in st_raw.get("features", []):
        p = f.get("properties", {})
        if p.get("station_type") != "seismic":
            continue
        lon, lat = f["geometry"]["coordinates"][:2]
        dist_km = haversine_m(lon, lat, PEREIRA_CENTER[0], PEREIRA_CENTER[1]) / 1000.0
        if dist_km > 130:
            continue

        # Gather peak amplitude per metric across horizontal channels
        metrics: dict[str, list[float]] = {"pga": [], "pgv": [], "sa(0.3)": [], "sa(1.0)": [], "sa(3.0)": []}
        for ch in p.get("channels", []):
            cname = str(ch.get("name", ""))
            if cname.endswith("Z"):  # prefer horizontal
                continue
            for amp in ch.get("amplitudes", []):
                aname = amp.get("name")
                val = amp.get("value")
                if aname in metrics and isinstance(val, (int, float)):
                    metrics[aname].append(float(val))

        def mx(k: str) -> float | None:
            return round(max(metrics[k]), 2) if metrics[k] else None

        rep_pga = p.get("pga")
        # USGS marks each amplitude: "0" = used; "ManuallyFlagged" / "Outlier" = withheld from the ShakeMap by a reviewer or by the outlier test
        flags = sorted({str(a.get("flag")) for ch in p.get("channels", []) for a in ch.get("amplitudes", [])} - {"0", "None", ""})
        is_flagged = rep_pga is None or str(rep_pga).lower() == "null"
        rec = {
            "id": f.get("id"),
            "name": p.get("name") or f.get("id"),
            "lat": round(lat, 5),
            "lon": round(lon, 5),
            "distance_pereira_km": round(dist_km, 1),
            "reported_pga_pct_g": round(float(rep_pga), 2) if isinstance(rep_pga, (int, float)) else None,
            "channel_max_pga_pct_g": mx("pga"),
            "channel_max_pgv_cm_s": mx("pgv"),
            "sa_0p3_pct_g": mx("sa(0.3)"),
            "sa_1p0_pct_g": mx("sa(1.0)"),
            "sa_3p0_pct_g": mx("sa(3.0)"),
            "flagged_in_shakemap": is_flagged,
            "shakemap_flags": flags,
            "hypocentral_km": round(math.hypot(haversine_m(lon, lat, coords[0], coords[1]) / 1000.0, coords[2]), 1),
            "vs30_m_s": p.get("vs30"),
            "network": p.get("network") or "CM",
        }
        stations_summary.append(rec)

        stations_features.append({
            "type": "Feature",
            "geometry": {"type": "Point", "coordinates": [round(lon, 5), round(lat, 5)]},
            "properties": {
                "id": f"STA-{f.get('id', 'UNK').replace('.', '-')}",
                "name": f"Station {rec['id']} ({rec['distance_pereira_km']} km from Pereira)",
                "category": "seismic_station",
                "municipality": "Regional",
                "confidence_tier": "verified_official",
                "geometry_precision": "exact_coords",
                "cutoff_date": "2026-12-23",
                "source_ids": ["SRC-002"],
                "source_notes": (
                    f"USGS ShakeMap / SGC CM-network accelerograph. Horizontal max PGA={rec['channel_max_pga_pct_g']}%g, "
                    f"Sa(0.3s)={rec['sa_0p3_pct_g']}%g, Sa(1.0s)={rec['sa_1p0_pct_g']}%g, PGV={rec['channel_max_pgv_cm_s']} cm/s."
                    + (f" USGS withheld this station from the ShakeMap (flag: {', '.join(flags) or 'not stated'}), so its readings may be faulty." if is_flagged else "")
                ),
                **rec,
            },
        })

    stations_summary.sort(key=lambda x: x["distance_pereira_km"])

    # Local 1 km DYFI macroseismic cells near Pereira & Dosquebradas (within 15 km)
    dyfi_local, dyfi_features = [], []
    for f in dyfi_raw.get("features", []):
        geom = f.get("geometry")
        if not geom:
            continue
        if geom["type"] == "Polygon":
            ring = geom["coordinates"][0]
            clon = sum(c[0] for c in ring) / len(ring)
            clat = sum(c[1] for c in ring) / len(ring)
        else:
            clon, clat = geom["coordinates"][:2]
        if haversine_m(clon, clat, PEREIRA_CENTER[0], PEREIRA_CENTER[1]) <= 15000:
            dyfi_local.append({
                "cdi": f["properties"].get("cdi"),
                "nresp": f["properties"].get("nresp"),
                "lat": round(clat, 4),
                "lon": round(clon, 4),
            })
            cdi, nresp = f["properties"].get("cdi"), int(f["properties"].get("nresp") or 0)
            ring = [[round(x, 5), round(y, 5)] for x, y in geom["coordinates"][0]]
            if ring[0] != ring[-1]:
                ring.append(ring[0])
            dyfi_features.append({
                "type": "Feature",
                "geometry": {"type": "Polygon", "coordinates": [ring]},
                "properties": {
                    "id": f"DYFI-{round(clon * 1e4)}-{round(clat * 1e4)}".replace("--", "-W"),
                    "name": f"Felt intensity {cdi} ({nresp} response{'s' if nresp != 1 else ''})",
                    "category": "felt_intensity", "municipality": "Regional", "confidence_tier": "citizen_reported",
                    "geometry_precision": "exact_coords", "cutoff_date": "2026-12-23", "source_ids": ["SRC-003"],
                    "source_notes": "USGS Did You Feel It? 1 km cell. " + ("Fewer than 3 responses: treat as anecdotal." if nresp < 3 else "Self-selected online responses, not an instrument reading."),
                    "cdi": cdi, "nresp": nresp,
                },
            })

    # ShakeMap MMI contour features cropped to relevant bbox
    mmi_features = []
    for idx, f in enumerate(cont_raw.get("features", [])):
        val = f.get("properties", {}).get("value")
        if val is None or val < 4.5:
            continue
        geom = f.get("geometry")
        if not geom:
            continue
        # Quick simplify: keep every 2nd vertex for MultiLineString/LineString if huge
        mmi_features.append({
            "type": "Feature",
            "geometry": geom,
            "properties": {
                "id": f"MMI-CONTOUR-{idx:03d}",
                "name": f"ShakeMap MMI {val:.1f} Contour",
                "category": "fault_context",
                "municipality": "Regional",
                "confidence_tier": "verified_official",
                "geometry_precision": "digitized_polygon",
                "cutoff_date": "2026-12-23",
                "source_ids": ["SRC-002"],
                "source_notes": f"Interpolated USGS ShakeMap Modified Mercalli Intensity (MMI) contour = {val:.1f}.",
                "mmi": val,
                "color": f["properties"].get("color"),
            },
        })

    epicenter_to_pereira_km = round(haversine_m(coords[0], coords[1], PEREIRA_CENTER[0], PEREIRA_CENTER[1]) / 1000.0, 1)
    hypocenter_to_pereira_km = round(math.hypot(epicenter_to_pereira_km, coords[2]), 1)

    event_summary = {
        "event_id": ev.get("id", "us6000tjl2"),
        "title": props.get("title"),
        "origin_time_utc": "2026-08-10T12:34:28Z",
        "origin_time_local": "2026-08-10 07:34 COT (UTC-5)",
        "magnitude": props.get("mag"),
        "magnitude_type": props.get("magType"),
        "usgs_final": {
            "lat": coords[1],
            "lon": coords[0],
            "depth_km": coords[2],
            "mmi_max": props.get("mmi"),
            "cdi_max": props.get("cdi"),
            "felt_reports": props.get("felt"),
            "pager_alert": pg.get("alertlevel", props.get("alert")),
            "source_ids": ["SRC-001", "SRC-004"],
        },
        "usgs_preliminary": {
            "depth_km": 108.2,
            "lat": 4.8836,
            "lon": -76.2182,
            "source_ids": ["SRC-004"],
        },
        "sgc_reported": {
            "preliminary_mag": 6.7,
            "preliminary_depth_km": 82,
            "revised_mag": 7.4,
            "revised_depth_km_range": "96–103",
            "lat": 4.99,
            "lon": -76.29,
            "source_ids": ["SRC-005"],
        },
        "moment_tensor": {
            "nodal_plane_1": {
                "strike": float(mt.get("nodal-plane-1-strike", 123.99)),
                "dip": float(mt.get("nodal-plane-1-dip", 58.63)),
                "rake": float(mt.get("nodal-plane-1-rake", 158.52)),
            },
            "nodal_plane_2": {
                "strike": float(mt.get("nodal-plane-2-strike", 225.57)),
                "dip": float(mt.get("nodal-plane-2-dip", 71.78)),
                "rake": float(mt.get("nodal-plane-2-rake", 33.24)),
            },
            "scalar_moment_nm": mt.get("scalar-moment", "1.66E+20"),
            "source_duration_s": float(mt.get("sourcetime-duration", 25)),
            "derived_depth_km": float(mt.get("derived-depth", 120.5)),
            "interpretation_en": "Intermediate-depth intraslab rupture within the subducting Nazca slab beneath western Colombia (no tsunami alert).",
            "interpretation_es": "Ruptura intraplaca de profundidad intermedia dentro de la placa de Nazca subducida bajo el occidente colombiano (sin alerta de tsunami).",
            "source_ids": ["SRC-001", "SRC-005"],
        },
        "distance_to_pereira": {
            "epicentral_km": epicenter_to_pereira_km,
            "hypocentral_km": hypocenter_to_pereira_km,
            "dosquebradas_epicentral_km": round(haversine_m(coords[0], coords[1], DOSQUEBRADAS_CENTER[0], DOSQUEBRADAS_CENTER[1]) / 1000.0, 1),
        },
        "regional_stations_130km": stations_summary,
        "dyfi_local_cells": dyfi_local,
        "national_context": {
            "affected_people_wfp_oct27": 778282,
            "affected_departments": 16,
            "rud_municipalities": 409,
            "emsr916_comparison_table": [
                {"aoi": "06 Buenaventura", "population": 320000, "damaged_buildings": 335, "per_10k": 10.47, "pct_of_emsr": 53.9},
                {"aoi": "02 Pereira", "population": 190000, "damaged_buildings": 182, "per_10k": 9.58, "pct_of_emsr": 29.3},
                {"aoi": "04 Quibdó centro", "population": 73000, "damaged_buildings": 74, "per_10k": 10.14, "pct_of_emsr": 11.9},
                {"aoi": "03 Cali centro", "population": 94000, "damaged_buildings": 14, "per_10k": 1.49, "pct_of_emsr": 2.3},
                {"aoi": "05 Istmina", "population": 23000, "damaged_buildings": 10, "per_10k": 4.35, "pct_of_emsr": 1.6},
                {"aoi": "01 Cali norte", "population": 340000, "damaged_buildings": 7, "per_10k": 0.21, "pct_of_emsr": 1.1},
            ],
            "source_ids": ["SRC-013", "SRC-021"],
        },
        "source_ids": ["SRC-001", "SRC-002", "SRC-003", "SRC-004", "SRC-005", "SRC-013", "SRC-021"],
    }

    # Distance and modelled shaking for each satellite AOI city, so damage rates can be read against both
    cities = {c["name"]: c for c in json.loads((RAW / "usgs_pager_cities.json").read_text(encoding="utf-8"))["all_cities"] if c["pop"] > 20000}
    for row in event_summary["national_context"]["emsr916_comparison_table"]:
        c = cities[next(n for n in ("Buenaventura", "Pereira", "Quibdo", "Cali", "Istmina") if n[:5] in row["aoi"])]
        row["hypocentral_km"] = round(math.hypot(haversine_m(c["lon"], c["lat"], coords[0], coords[1]) / 1000.0, coords[2]))
        row["pager_mmi"] = round(c["mmi"], 1)
    event_summary["pager_mmi"] = {n: round(cities[n]["mmi"], 1) for n in ("Pereira", "Dosquebradas")}

    mmi_fc = {
        "type": "FeatureCollection",
        "name": "shakemap_mmi",
        "features": mmi_features,
    }
    sta_fc = {
        "type": "FeatureCollection",
        "name": "shakemap_stations",
        "features": stations_features,
    }
    dyfi_fc = {"type": "FeatureCollection", "name": "felt_intensity", "features": dyfi_features}
    return event_summary, mmi_fc, sta_fc, dyfi_fc


def build_microzonation_layers() -> tuple[dict, dict]:
    """
    Pereira: the city's own polygons (SRC-066). Dosquebradas: hand-placed boxes after CARDER / Uniandes 1999-2000,
    because no public vector map is known.
    Spectral parameters for Pereira come VERBATIM from Tabla 1 (pp. 25-26) of Decreto 932 de 2011.
    """
    d932_table = {
        "Z1": {"To": 0.08, "Tc": 0.40, "TL": 3.5, "Aa": 0.25, "Av": 0.25, "Fa": 1.76, "Fv": 1.47, "plateau_g": 1.10},
        "Z2": {"To": 0.10, "Tc": 0.50, "TL": 4.0, "Aa": 0.25, "Av": 0.25, "Fa": 1.60, "Fv": 1.67, "plateau_g": 1.00},
        "Z3": {"To": 0.17, "Tc": 0.80, "TL": 5.8, "Aa": 0.25, "Av": 0.25, "Fa": 1.44, "Fv": 2.40, "plateau_g": 0.90},
        "Z4": {"To": 0.19, "Tc": 0.90, "TL": 5.8, "Aa": 0.25, "Av": 0.25, "Fa": 1.28, "Fv": 2.40, "plateau_g": 0.80},
        "Z5": {"To": 0.07, "Tc": 0.32, "TL": 2.8, "Aa": 0.25, "Av": 0.25, "Fa": 1.76, "Fv": 1.17, "plateau_g": 1.10},
        "Z6": {"To": 0.17, "Tc": 0.80, "TL": 6.4, "Aa": 0.25, "Av": 0.25, "Fa": 1.60, "Fv": 2.67, "plateau_g": 1.00},
        "Z7": {"To": 0.15, "Tc": 0.70, "TL": 6.2, "Aa": 0.25, "Av": 0.25, "Fa": 1.76, "Fv": 2.57, "plateau_g": 1.10},
    }

    # One entry per zone of the official layer. Ranges join the decree's subzones (2A/2B, 3A/3B/3D, 5A/5B/5C, 7A/7B),
    # which the layer does not tell apart. "t0_est_s" is this atlas's estimate, not a published value.
    pereira_zones = {
        "1": {
            "name": "Zona 1 — San Jorge", "subzone": "San Jorge", "color": "#2E7D6F",
            "soil_summary_en": "Volcanic ash (2–10 m) interlayered with conglomerate lenses over stiff conglomerates (>120 m deep). Moderate slopes.",
            "soil_summary_es": "Cenizas volcánicas (2–10 m) intercaladas con lentes de conglomerado sobre conglomerados rígidos (>120 m). Pendientes moderadas.",
            "vs_note": "Ash/residual >=10 m exhibits Vs < 280 m/s (Art. 3)", "t0_est_s": [0.25, 0.45], "pages": "p. 32",
        },
        "2": {
            "name": "Zona 2 — Aeropuerto / Batallón / Cuba", "subzone": "2A Aeropuerto–Batallón, 2B Cuba", "color": "#3A86A8",
            "soil_summary_en": "10–20 m of volcanic ash. Below it stiff conglomerates with dense rock at 40–70 m (2A, airport) or semi-consolidated river terraces to 20–30 m (2B, Cuba).",
            "soil_summary_es": "10–20 m de cenizas volcánicas. Debajo, conglomerados rígidos con roca densa a 40–70 m (2A, aeropuerto) o terrazas aluviales semiconsolidadas hasta 20–30 m (2B, Cuba).",
            "vs_note": "Vs < 280 m/s where ash >= 10 m", "t0_est_s": [0.35, 0.65], "pages": "p. 32",
        },
        "3": {
            "name": "Zona 3 — Centro / Álamos / El Poblado / Villa Olímpica", "subzone": "3A Centro–Álamos–Parque Industrial, 3B/3D El Poblado y Villa Olímpica–Galicia", "color": "#D97706",
            "soil_summary_en": "20–25 m of volcanic ash on the city's map (10–25 m in some subzones of the decree) over stiff cemented conglomerates, more than 150 m deep.",
            "soil_summary_es": "20–25 m de cenizas volcánicas según el mapa de la ciudad (10–25 m en algunas subzonas del decreto) sobre conglomerados rígidos cementados de más de 150 m.",
            "vs_note": "Deep ash column, Vs < 280 m/s, high Fv = 2.40", "t0_est_s": [0.50, 0.85], "pages": "p. 33",
        },
        "4": {
            "name": "Zona 4 — Perla del Otún / Naranjito", "subzone": "Perla del Otún–Naranjito", "color": "#C83E2B",
            "soil_summary_en": "Thickest mapped volcanic ash deposits in Pereira (25–35 m) over conglomerates (>150 m). Longest soil plateau Tc = 0.90 s.",
            "soil_summary_es": "Depósitos más espesos de cenizas volcánicas en Pereira (25–35 m) sobre conglomerados (>150 m). Meseta más larga Tc = 0.90 s.",
            "vs_note": "25–35 m ash, To = 0.19 s, Tc = 0.90 s, Fv = 2.40", "t0_est_s": [0.70, 1.05], "pages": "p. 33",
        },
        "5": {
            "name": "Zona 5 — Río Otún / Río Consota / Q. El Oso", "subzone": "5A Otún, 5B/5C Consota y El Oso", "color": "#1E847F",
            "soil_summary_en": "River deposits: 8–15 m of semi-consolidated alluvium in the decree, 5 m of ash plus alluvium on the city's map, over stiff conglomerates (>150 m). Swampy layers in places.",
            "soil_summary_es": "Depósitos de río: 8–15 m de aluvión semiconsolidado según el decreto, 5 m de ceniza más aluvial según el mapa de la ciudad, sobre conglomerados rígidos (>150 m). A trechos con capas pantanosas.",
            "vs_note": "Fa = 1.76, Fv = 1.17, Tc = 0.32 s. Marshy layers may soften it locally", "t0_est_s": [0.20, 0.50], "pages": "p. 34",
        },
        "6": {
            "name": "Zona 6 — Llenos (Anthropic Fills)", "subzone": "Llenos antrópicos", "color": "#6D2A56",
            "soil_summary_en": "Soft to very soft man-made fills (6–15 m) placed in depressions over up to 20 m volcanic ash. Highest Fv (2.67) and TL (6.4 s) in Pereira.",
            "soil_summary_es": "Rellenos antrópicos blandos a muy blandos (6–15 m) sobre cenizas volcánicas hasta 20 m. Mayor Fv (2.67) y TL (6.4 s) de Pereira.",
            "vs_note": "HIGHEST amplification factor Fv = 2.67; heterogeneous compaction", "t0_est_s": [0.65, 1.15], "pages": "pp. 34–35",
        },
        "7": {
            "name": "Zona 7 — Canceles / Villa Santana / Q. Erazo", "subzone": "7A/7B Canceles–Villa Santana", "color": "#8A7F6D",
            "soil_summary_en": "Moderate-to-steep slopes: <8 m volcanic ash over clayey residual soil (up to 22 m) on dense rock. Topographic + slope-failure hazard.",
            "soil_summary_es": "Pendientes moderadas a altas: cenizas volcánicas <8 m sobre suelo residual arcilloso (hasta 22 m) y roca densa. Efecto topográfico y deslizamientos.",
            "vs_note": "Fa = 1.76, Fv = 2.57, TL = 6.2 s + slope instability", "t0_est_s": [0.45, 0.75], "pages": "p. 35",
        },
    }

    # Wording follows the legend of the map and the parts of the study we could read (SRC-012)
    dosq_zones = {
        "1": {"name": "Zona 1 — Cenizas volcánicas (10–20 m)", "color": "#2E7D6F", "vs_note": "Ash 10–20 m, as in Pereira's Zone 2", "t0_est_s": None,
              "en": "Volcanic ash, 10 to 20 m thick. The largest zone, mostly the west and southwest of the city.",
              "es": "Cenizas volcánicas de 10 a 20 m. La zona más grande, sobre todo el occidente y suroccidente de la ciudad."},
        "2": {"name": "Zona 2 — Cenizas (8 m) sobre suelo residual", "color": "#3A86A8", "vs_note": "Ash about 8 m over residual soil", "t0_est_s": None,
              "en": "About 8 m of volcanic ash over soil formed from the rock below. Mostly the slopes around the valley.",
              "es": "Unos 8 m de cenizas volcánicas sobre suelo formado por la roca de abajo. Sobre todo las laderas alrededor del valle."},
        "3": {"name": "Zona 3 — Depósitos de río y lago (hasta 70 m)", "color": "#C83E2B", "vs_note": "River and lake deposits up to 70 m", "t0_est_s": None,
              "en": "River and lake deposits up to 70 m thick: the floor of the valley.",
              "es": "Depósitos de río y de lago de hasta 70 m de espesor: el fondo del valle."},
        "4": {"name": "Zona 4 — Cenizas y material de río", "color": "#D97706", "vs_note": "Ash and river deposits, thickness not stated", "t0_est_s": None,
              "en": "Volcanic ash with river deposits. A small zone, 1.5 square kilometres.",
              "es": "Cenizas volcánicas con depósitos de río. Una zona pequeña, de 1,5 kilómetros cuadrados."},
        "5": {"name": "Zona 5 — Llenos antrópicos", "color": "#6D2A56", "vs_note": "Man-made fill, thickness not stated", "t0_est_s": None,
              "en": "Man-made fill, mostly in former stream valleys. Drawn as many narrow strips.",
              "es": "Rellenos hechos por el hombre, sobre todo en antiguos cauces de quebradas. Son muchas franjas angostas."},
    }

    per_fc, per_shapes = official_maps.build_microzonation(RAW, pereira_zones, d932_table)
    dq_fc, dq_shapes = official_maps.build_dosquebradas_zones(RAW, dosq_zones)

    return per_fc, dq_fc, per_shapes, dq_shapes


def main() -> int:
    PROC.mkdir(parents=True, exist_ok=True)

    print("1) Building canonical sources.json ...")
    sources_doc = build_sources()
    write_sources_md(sources_doc)
    print(f"   -> {len(sources_doc['sources'])} sources")

    print("2) Building event summary, ShakeMap MMI contours & CM stations ...")
    event_summary, mmi_fc, sta_fc, dyfi_fc = build_event_summary_and_shakemap()
    print(f"   -> {len(event_summary['regional_stations_130km'])} CM stations within 130 km, {len(mmi_fc['features'])} MMI contours")

    print("3) Building microzonation layers ...")
    per_mz, dq_mz, per_shapes, dq_shapes = build_microzonation_layers()
    ctx = exposure.Context(RAW)

    print("4) Ingesting real Copernicus EMSR916, ICube-SERTIT Charter 1048, ChatMap, and landmark points ...")
    p_ev = json.loads((RAW / "monitor_pereira_evidencia.json").read_text(encoding="utf-8"))
    d_ev = json.loads((RAW / "monitor_dosquebradas_evidencia.json").read_text(encoding="utf-8"))
    landmarks = json.loads((RAW / "nominatim_landmarks.json").read_text(encoding="utf-8")) if (RAW / "nominatim_landmarks.json").exists() else {}

    impacts_features = []
    cop_pts = []
    ser_pts = []

    # Real Copernicus AOI polygon -> satellite_coverage.geojson
    sat_cov_features = []
    for idx, zf in enumerate(p_ev["capas"]["zonas"]["features"]):
        zp = zf.get("properties", {})
        sat_cov_features.append({
            "type": "Feature",
            "geometry": zf["geometry"],
            "properties": {
                "id": f"SAT-AOI-PER-{idx+1:02d}",
                "name": "Copernicus EMSR916 — AOI02 Pereira (Mapped)",
                "category": "satellite_coverage",
                "municipality": "Pereira",
                "confidence_tier": "verified_official",
                "geometry_precision": "exact_coords",
                "cutoff_date": "2026-08-19",
                "source_ids": ["SRC-006", "SRC-013"],
                "source_notes": f"Official AOI boundary from Copernicus EMSR916. Population={zp.get('poblacion')}, affected_buildings={zp.get('edificios_afectados')}, affected_roads_km={zp.get('vias_afectadas_km')}, road_interruptions={zp.get('interrupciones_viales')}.",
                "coverage_status": "mapped",
                "aoi_population": zp.get("poblacion"),
                "affected_buildings": zp.get("edificios_afectados"),
                "vias_afectadas_km": zp.get("vias_afectadas_km"),
                "interrupciones_viales": zp.get("interrupciones_viales"),
            },
        })

    # Dosquebradas outside the Copernicus AOI: municipal boundary minus the area the analysts covered
    aoi = unary_union([shape(f["geometry"]) for f in sat_cov_features])
    dq_boundary = ctx.municipality["Dosquebradas"]
    gap = dq_boundary.difference(aoi)
    gap_buildings = ctx.footprints(gap)
    dq_buildings = ctx.footprints(dq_boundary)
    sat_cov_features.append({
        "type": "Feature",
        "geometry": exposure._geom(gap),
        "properties": {
            "id": "SAT-GAP-DQ-01",
            "name": "Dosquebradas — Outside Satellite Damage Mapping",
            "category": "satellite_coverage",
            "municipality": "Dosquebradas",
            "confidence_tier": "unverified_gap",
            "geometry_precision": "digitized_polygon",
            "cutoff_date": "2026-09-17",
            "source_ids": ["SRC-006", "SRC-007", "SRC-008", "SRC-023"],
            "source_notes": f"Municipal boundary minus the Copernicus area of interest, which only clips the south bank of Dosquebradas along the Río Otún. {gap_buildings:,} of {dq_buildings:,} mapped buildings ({100 * gap_buildings / dq_buildings:.0f}%) lie outside it. Missing expert points here do NOT mean no damage. A computer reading of another picture (SRC-067) covers most of it. RUD reports 609 destroyed and 4,179 uninhabitable homes.",
            "coverage_status": "unmapped_gap",
            "buildings_not_assessed": gap_buildings,
            "buildings_total": dq_buildings,
            "rud_destroyed": 609,
            "rud_uninhabitable": 4179,
        },
    })
    sat_cov_fc = {"type": "FeatureCollection", "name": "satellite_coverage", "features": sat_cov_features}

    # Copernicus EMSR916 points (193)
    for idx, f in enumerate(p_ev["capas"]["copernicus"]["features"]):
        geom = f.get("geometry")
        if not geom:
            continue
        lon, lat = geom["coordinates"][:2]
        pr = f.get("properties", {})
        obj_type = pr.get("obj_type") or "Damaged Structure"
        obj_desc = pr.get("obj_desc") or obj_type
        severity = "Road interruption" if "Barrier" in obj_type or "road" in obj_desc.lower() else (pr.get("notation") or "Damaged")
        cop_pts.append((lon, lat, severity, obj_desc))
        impacts_features.append({
            "type": "Feature",
            "geometry": {"type": "Point", "coordinates": [round(lon, 6), round(lat, 6)]},
            "properties": {
                "id": f"COP-PER-{idx+1:03d}",
                "name": f"Copernicus EMSR916: {obj_desc}",
                "category": "impact_point",
                "municipality": "Pereira",
                "confidence_tier": "satellite_unvalidated",
                "geometry_precision": "exact_coords",
                "cutoff_date": "2026-08-19",
                "source_ids": ["SRC-006"],
                "source_notes": f"AOI={pr.get('aoi')}, layer={pr.get('layer')}, method={pr.get('det_method')}, notation={pr.get('notation')}. Satellite photo-interpretation; not field-verified.",
                "dataset": "copernicus_emsr916",
                "severity": severity,
                "object_type": obj_type,
                "microzone_id": None,
                "north_of_boundary": bool(dq_boundary.contains(shape(geom))),
            },
        })

    # ICube-SERTIT Charter 1048 points (252)
    for idx, f in enumerate(p_ev["capas"]["sertit"]["features"]):
        geom = f.get("geometry")
        if not geom:
            continue
        lon, lat = geom["coordinates"][:2]
        pr = f.get("properties", {})
        dano = pr.get("dano") or "Unknown"
        ser_pts.append((lon, lat, dano))
        impacts_features.append({
            "type": "Feature",
            "geometry": {"type": "Point", "coordinates": [round(lon, 6), round(lat, 6)]},
            "properties": {
                "id": f"SER-PER-{idx+1:03d}",
                "name": f"ICube-SERTIT: {dano} ({pr.get('tipo', 'Urban')})",
                "category": "impact_point",
                "municipality": "Pereira",
                "confidence_tier": "satellite_unvalidated",
                "geometry_precision": "exact_coords",
                "cutoff_date": "2026-08-19",
                "source_ids": ["SRC-007"],
                "source_notes": f"Sensor={pr.get('sensor')} ({pr.get('sensor_date')}), method={pr.get('metodo')}, product_id={pr.get('producto_id')}. {pr.get('copyright')}.",
                "dataset": "icube_sertit_1048",
                "severity": dano,
                "object_type": pr.get("tipo") or "UrbanP",
                "microzone_id": None,
            },
        })

    # Programmatic Copernicus vs. SERTIT 20 m spatial overlap & severity disagreement
    overlap_pairs = 0
    disagreements = 0
    for slon, slat, sdano in ser_pts:
        matched = None
        best_d = 9999.0
        for clon, clat, csev, cdesc in cop_pts:
            if "road" in cdesc.lower():
                continue
            d = haversine_m(slon, slat, clon, clat)
            if d <= 20.0 and d < best_d:
                best_d = d
                matched = (csev, cdesc)
        if matched:
            overlap_pairs += 1
            if sdano == "Destroyed" and matched[0] not in ("Destroyed", "Very High"):
                disagreements += 1
            elif sdano == "Possibly damaged" and matched[0] in ("Destroyed", "Damaged"):
                disagreements += 1

    # Deduplicated ChatMap citizen reports (532 union)
    seen_chat: set[str] = set()
    chat_per_count = 0
    chat_dq_count = 0
    chat_other_count = 0
    for src in (p_ev["capas"]["ciudadanos"]["features"], d_ev["capas"]["ciudadanos"]["features"]):
        for f in src:
            geom = f.get("geometry")
            if not geom:
                continue
            pr = f.get("properties", {})
            cid = str(pr.get("id") or "")
            if cid in seen_chat:
                continue
            seen_chat.add(cid)
            lon, lat = geom["coordinates"][:2]
            muni = ctx.municipality_at(lon, lat)
            if muni == "Dosquebradas":
                chat_dq_count += 1
            elif muni == "Regional":
                chat_other_count += 1
            else:
                chat_per_count += 1
            msg = str(pr.get("mensaje") or "").strip()
            msg_clean = msg[:160] + ("…" if len(msg) > 160 else "")
            impacts_features.append({
                "type": "Feature",
                "geometry": {"type": "Point", "coordinates": [round(lon, 6), round(lat, 6)]},
                "properties": {
                    "id": f"CHAT-{len(seen_chat):04d}",
                    "name": f"ChatMap Report ({muni})",
                    "category": "impact_point",
                    "municipality": muni,
                    "confidence_tier": "citizen_reported",
                    "geometry_precision": "exact_coords",
                    "cutoff_date": "2026-12-21",
                    "source_ids": ["SRC-009"],
                    "source_notes": f"Crowdsourced WhatsApp/ChatMap pin ({pr.get('time', 'date n/a')}, score={pr.get('score')}, estado={pr.get('estado')}, est_mmi={pr.get('mmi')}). Municipality assigned from the geoBoundaries municipal boundary. NOT manually validated.",
                    "dataset": "chatmap_osm",
                    "severity": f"Citizen MMI {pr.get('mmi')}" if pr.get("mmi") else "Unclassified",
                    "timestamp": pr.get("time"),
                    "message_excerpt": msg_clean,
                    "score": pr.get("score"),
                    "microzone_id": None,
                },
            })

    # Assign microzone_id & accumulate counts (only zones of the municipality the point lies in)
    # Counts use the city's full outline; the file for the map holds a thinned copy.
    all_mz = per_mz["features"] + dq_mz["features"]
    zones = {**per_shapes, **{z["properties"]["id"]: shape(z["geometry"]) for z in dq_mz["features"]}}
    for feat in impacts_features:
        lon, lat = feat["geometry"]["coordinates"][:2]
        ds = feat["properties"].get("dataset")
        ds_key = "copernicus" if ds == "copernicus_emsr916" else ("sertit" if ds == "icube_sertit_1048" else "ciudadanos")
        for mz in all_mz:
            if mz["properties"]["municipality"] == feat["properties"]["municipality"] and zones[mz["properties"]["id"]].contains(Point(lon, lat)):
                feat["properties"]["microzone_id"] = mz["properties"]["id"]
                mz["properties"]["damage_counts"][ds_key] += 1
                mz["properties"]["damage_counts"]["total"] += 1
                break

    sets = exposure.point_sets(impacts_features)
    sector_features, comuna_table = exposure.build_sectors(ctx, sets, aoi)
    comunas_fc = {"type": "FeatureCollection", "name": "comunas_approx", "features": sector_features}
    grid_fc = {"type": "FeatureCollection", "name": "damage_grid", "features": exposure.build_grid(ctx, sets, aoi)}
    exposure_analysis = {
        "source_ids": ["SRC-006", "SRC-023", "SRC-066"],
        "coverage": exposure.coverage_summary(ctx, sets, aoi),
        "comunas": comuna_table,
        **exposure.soil_rates(ctx, {i[-1]: g for i, g in per_shapes.items()}, sets, aoi),
    }
    roofs = wide_damage.Roofs(RAW)
    wide_fc = wide_damage.build_grid(roofs, grid_fc["features"])

    # Verified Landmark Collapses added to impacts_points (landmark_centroid)
    # Position rules: a building we can place from its street address is "address_interpolated"; a barrio-level
    # report gets the barrio centroid ("comuna_approx", drawn hollow); anything else keeps geometry null.
    def at(key):
        ll = landmarks.get(key)
        return (ll["lon"], ll["lat"]) if ll else None

    dibeni = ctx.address("Carrera 8", "Calle 15", 55, "Calle 16")
    c21a, c21b = ctx.address("Carrera 7", "Calle 21", 0, "Calle 16"), ctx.address("Carrera 8", "Calle 21", 0, "Calle 16")
    calle21 = (round((c21a[0] + c21b[0]) / 2, 6), round((c21a[1] + c21b[1]) / 2, 6))
    olaya = next(g for n, m, g in ctx.barrio if n == "Olaya Herrera" and m == "Pereira").representative_point()
    landmark_incidents = [
        ("INC-PER-DIBENI", "Hotel Dibeni Collapse (Cra 8 #15-55)", "Pereira", dibeni, "address_interpolated", "Collapse", "citizen_reported", ["SRC-017", "SRC-023"], "Building of about five storeys that collapsed completely. Position interpolated from the street address: 55 m along Carrera 8 from Calle 15."),
        ("INC-PER-CLL21", "Collapsed Building — Calle 21 between Cras 7 and 8", "Pereira", calle21, "address_interpolated", "Collapse", "citizen_reported", ["SRC-017", "SRC-023"], "Rescue teams reported voices from the debris (press compilation P-087). Placed at the middle of the block; the exact building is not stated."),
        ("INC-PER-OLAYA", "4-Storey Building — Olaya Herrera (6 families)", "Pereira", (round(olaya.x, 6), round(olaya.y, 6)), "comuna_approx", "Severe / Imminent Collapse", "citizen_reported", ["SRC-017", "SRC-023"], "Risk of progressive collapse reported (press P-2401). The source gives only the barrio, so the pin marks Olaya Herrera and not the building."),
        ("INC-PER-CUBA-CJ", "Casa de Justicia de Cuba — Collapse", "Pereira", at("Parque de Cuba Pereira"), "comuna_approx", "Collapse", "verified_official", ["SRC-016", "SRC-019"], "The Ministry of Justice confirms the collapse of the Cuba building but gives no address for it. The pin marks the Cuba neighbourhood park as an area reference. The temporary offices are at the Cuba fire station (Cra 21 bis / Cll 77)."),
        ("INC-DQ-SMONICA", "Barrio Santa Mónica — Multi-Building Structural Damage", "Dosquebradas", at("Santa Mónica Dosquebradas"), "comuna_approx", "Severe Damage (Cluster)", "citizen_reported", ["SRC-017", "SRC-019"], "La Patria reported dozens of structurally compromised buildings (grouped with Cámbulos, Guadalupe and El Japón). The pin marks the barrio, not a building."),
    ]
    for fid, name, muni, pos, precision, sev, tier, sids, note in landmark_incidents:
        impacts_features.append({
            "type": "Feature",
            "geometry": {"type": "Point", "coordinates": list(pos)} if pos else None,
            "properties": {
                "id": fid,
                "name": name,
                "category": "impact_point",
                "municipality": muni,
                "confidence_tier": tier,
                "geometry_precision": precision if pos else "missing_geometry",
                "cutoff_date": "2026-12-16" if "SRC-016" in sids else "2026-08-26",
                "source_ids": sids,
                "source_notes": note,
                "dataset": "landmark_incident",
                "severity": sev,
            },
        })

    impacts_fc = {
        "type": "FeatureCollection",
        "name": "impacts_points",
        "metadata": {
            "copernicus_count": len(cop_pts),
            "sertit_count": len(ser_pts),
            "chatmap_unique_count": len(seen_chat),
            "chatmap_pereira": chat_per_count,
            "chatmap_dosquebradas": chat_dq_count,
            "chatmap_other_municipality": chat_other_count,
            "cop_sertit_20m_overlap_estimate": overlap_pairs,
            "cop_sertit_severity_disagreements": disagreements,
        },
        "features": impacts_features,
    }

    # Infrastructure nodes (schools, hospitals, airport, viaduct, stadium, UTP)
    infra_features = []
    unlocated_records = []

    def add_infra(fid, name, muni, lkey, kind, status, sids, cutoff, notes, extra=None):
        ll = landmarks[lkey]  # a missing landmark must fail the build, not silently drop a record
        infra_features.append({
            "type": "Feature",
            "geometry": {"type": "Point", "coordinates": [ll["lon"], ll["lat"]]},
            "properties": {
                "id": fid,
                "name": name,
                "category": "infrastructure",
                "municipality": muni,
                "confidence_tier": "verified_official",
                "geometry_precision": "landmark_centroid",
                "cutoff_date": cutoff,
                "source_ids": sids,
                "source_notes": notes,
                "infra_type": kind,
                "damage_status": status,
                **(extra or {}),
            },
        })

    add_infra("INF-PER-HUSJ", "Hospital Universitario San Jorge", "Pereira", "Hospital Universitario San Jorge Pereira", "hospital", "Major Damage (~COP $32B)", ["SRC-015", "SRC-019"], "2026-08-14", "Built 1948 (78 yrs old, 560 beds). 5th floor (60 beds), 4th floor (20 beds), 7 adult ICU & pediatric ICU closed; ~80% operational.")
    add_infra("INF-PER-MATECANA", "Aeropuerto Internacional Matecaña", "Pereira", "Aeropuerto Internacional Matecaña", "airport", "Temporary Closure / Ceiling Damage", ["SRC-019", "SRC-021"], "2026-08-11", "Operations suspended after Aug 10 ceiling collapses and terminal structural checks.")
    add_infra("INF-REG-VIADUCTO", "Viaducto César Gaviria Trujillo", "Regional", "Viaducto César Gaviria Trujillo", "bridge", "Post-Quake Inspection (Critical Link)", ["SRC-017", "SRC-019"], "2026-08-22", "Primary lifeline cable-stayed bridge linking Pereira & Dosquebradas; listed in La Patria inspection review (P-817).")
    add_infra("INF-PER-UTP", "Universidad Tecnológica de Pereira (UTP)", "Pereira", "UTP Pereira", "university", "Building Collapse (Fac. Ambiental)", ["SRC-017", "SRC-019"], "2026-08-26", "Facultad de Ciencias Ambientales building collapsed; campus temporarily closed (press P-814).")
    add_infra("INF-PER-ESTADIO", "Estadio Hernán Ramírez Villegas", "Pereira", "Estadio Hernán Ramírez Villegas", "stadium", "Severe Wall Damage", ["SRC-017", "SRC-019"], "2026-08-11", "Municipal alert: perimeter walls, west grandstand & medical room at collapse risk (press P-1364).")
    add_infra("INF-DQ-HSM", "Hospital Santa Mónica (Dosquebradas)", "Dosquebradas", "Hospital Santa Mónica Dosquebradas", "hospital", "Affected / Inspection", ["SRC-017", "SRC-019"], "2026-08-22", "Part of Dosquebradas health network reporting post-quake operational/structural inspections.")

    # Real MEN/SISE Dosquebradas schools (NEVER fabricate missing coords!)
    for f in d_ev["capas"]["sedes_men"]["features"]:
        pr = f.get("properties", {})
        geom = f.get("geometry")
        dane_code = pr.get("cod_dane", "UNK")
        sname = pr.get("nombre_sede", "Unnamed School")
        status = pr.get("estado_fisico", "Damaged")
        students = int(pr.get("total_matricula") or 0)
        if geom is None:
            unlocated_records.append({
                "id": f"MEN-DQ-{dane_code}",
                "name": f"IE {sname}",
                "municipality": "Dosquebradas",
                "cod_dane": dane_code,
                "damage_status": status,
                "enrolled_students": students,
                "location_hint": "Vía Turín–La Popa, sector La Badea (press SRC-017)",
                "reason": "Missing coordinates in official MEN/SISE dataset (confianza_geo: 3 - BAJA). Excluded from point map to uphold Zero Silent Fabrication.",
                "source_ids": ["SRC-010"],
                "cutoff_date": "2026-09-17",
            })
            # Also store with null geometry in infrastructure_nodes.geojson for audit table visibility
            infra_features.append({
                "type": "Feature",
                "geometry": None,
                "properties": {
                    "id": f"INF-DQ-SCHOOL-{dane_code}",
                    "name": f"IE {sname} (Unlocated)",
                    "category": "infrastructure",
                    "municipality": "Dosquebradas",
                    "confidence_tier": "unverified_gap",
                    "geometry_precision": "missing_geometry",
                    "cutoff_date": "2026-09-17",
                    "source_ids": ["SRC-010"],
                    "source_notes": f"MEN/SISE code {dane_code}. {status}; {students} enrolled students. Missing official coordinates — NOT fabricated on map.",
                    "infra_type": "school",
                    "damage_status": status,
                    "enrolled_students": students,
                },
            })
        else:
            lon, lat = geom["coordinates"][:2]
            infra_features.append({
                "type": "Feature",
                "geometry": {"type": "Point", "coordinates": [round(lon, 6), round(lat, 6)]},
                "properties": {
                    "id": f"INF-DQ-SCHOOL-{dane_code}",
                    "name": f"IE {sname}",
                    "category": "infrastructure",
                    "municipality": "Dosquebradas",
                    "confidence_tier": "verified_official",
                    "geometry_precision": "exact_coords" if str(pr.get("confianza_geo")).startswith("1") else "reported_coords",
                    "cutoff_date": "2026-09-17",
                    "source_ids": ["SRC-010", "SRC-017"],
                    "source_notes": f"MEN/SISE code {dane_code}. {status}; {students} enrolled students. The ministry rates this location '{pr.get('confianza_geo')}', so the pin may be off." + (" Sources disagree on severity: the press inventory (P-2341) says the municipal education secretariat declared the main site a total loss." if "LOPEZ PEREZ" in sname.upper() else ""),
                    "infra_type": "school",
                    "damage_status": status,
                    "enrolled_students": students,
                },
            })

    infra_fc = {"type": "FeatureCollection", "name": "infrastructure_nodes", "features": infra_features}

    # Build municipal comparison JSON with FULL 32-day RUD time series + Fasecolda insurance gap
    rud = json.loads((RAW / "monitor_rud.json").read_text(encoding="utf-8"))
    rud_mpio = {m["municipio"]: m for m in rud.get("municipios", []) if m.get("departamento") == "RISARALDA"}
    daily_series = []
    for dt in sorted(rud.get("detalle_diario", {}).keys()):
        rows = rud["detalle_diario"][dt]
        per_r = next((r for r in rows if r.get("departamento") == "RISARALDA" and r.get("municipio") == "PEREIRA"), None)
        dq_r = next((r for r in rows if r.get("departamento") == "RISARALDA" and r.get("municipio") == "DOSQUEBRADAS"), None)
        daily_series.append({
            "date": dt,
            "pereira_familias": int(per_r["familias"]) if per_r else None,
            "pereira_personas": int(per_r["personas"]) if per_r else None,
            "pereira_destruidas": int(per_r["viv_destruidas"]) if per_r else None,
            "pereira_nohabitables": int(per_r["nohabitables"]) if per_r else None,
            "dosq_familias": int(dq_r["familias"]) if dq_r else None,
            "dosq_personas": int(dq_r["personas"]) if dq_r else None,
            "dosq_destruidas": int(dq_r["viv_destruidas"]) if dq_r else None,
            "dosq_nohabitables": int(dq_r["nohabitables"]) if dq_r else None,
        })

    per_rud = rud_mpio.get("PEREIRA", {})
    dq_rud = rud_mpio.get("DOSQUEBRADAS", {})
    municipal_comparison = {
        "cutoff_date": "2026-09-17",
        "rud_capture_note": rud.get("captura_cerrada", {}),
        "municipalities": {
            "Pereira": {
                "dane_code": "66001",
                "population_2026_dane": int(per_rud.get("poblacion_2026", 487820)),
                "rud_familias": int(per_rud.get("familias", 47211)),
                "rud_personas": int(per_rud.get("personas", 110882)),
                "rud_pct_population": round(float(per_rud.get("tasa_pct", 22.73)), 2),
                "rud_viv_destruidas": int(per_rud.get("viv_destruidas", 4341)),
                "rud_viv_averiadas": int(per_rud.get("viv_averiadas", 0)),
                "rud_nohabitables": int(per_rud.get("nohabitables", 23873)),
                "rud_habitables": int(per_rud.get("habitables", 18798)),
                "rud_anomaly_note_en": "viv_averiadas = 0 while nohabitables = 23,873 — municipal coding difference, not zero damaged homes.",
                "rud_anomaly_note_es": "viv_averiadas = 0 mientras nohabitables = 23.873 — diferencia de codificación municipal, no ausencia de daños.",
                "satellite_copernicus": len(cop_pts),
                "satellite_copernicus_buildings": 182,
                "satellite_copernicus_roads": 11,
                "satellite_sertit": len(ser_pts),
                "satellite_sertit_destroyed": sum(1 for _, _, d in ser_pts if d == "Destroyed"),
                "satellite_sertit_damaged": sum(1 for _, _, d in ser_pts if d == "Damaged"),
                "satellite_sertit_possible": sum(1 for _, _, d in ser_pts if d == "Possibly damaged"),
                "satellite_unosat": 0,
                "satellite_unique_monitor_note": 337,
                "satellite_overlap_monitor_note": 108,
                "satellite_disagreement_monitor_note": 48,
                "chatmap_reports_raw_radius": 532,
                "chatmap_reports_in_boundary": chat_per_count,
                "press_points_mapadelterremoto": 286,
                "fasecolda_payouts_cop_billions": 841.4,
                "fasecolda_weekly_delta_cop_billions": 169.7,
                "fasecolda_rank_colombia": 1,
                "source_ids": ["SRC-006", "SRC-007", "SRC-008", "SRC-009", "SRC-014", "SRC-017"],
            },
            "Dosquebradas": {
                "dane_code": "66170",
                "population_2026_dane": int(dq_rud.get("poblacion_2026", 246388)),
                "rud_familias": int(dq_rud.get("familias", 8116)),
                "rud_personas": int(dq_rud.get("personas", 17742)),
                "rud_pct_population": round(float(dq_rud.get("tasa_pct", 7.20)), 2),
                "rud_viv_destruidas": int(dq_rud.get("viv_destruidas", 609)),
                "rud_viv_averiadas": int(dq_rud.get("viv_averiadas", 99)),
                "rud_nohabitables": int(dq_rud.get("nohabitables", 4179)),
                "rud_habitables": int(dq_rud.get("habitables", 2288)),
                "rud_unusable_total": 4788,
                "satellite_copernicus": 0,
                "satellite_sertit": 0,
                "satellite_unosat": 0,
                "satellite_status": "UNMAPPED_BLIND_SPOT",
                "copernicus_points_on_river_edge": sum(1 for f in impacts_features if f["properties"].get("north_of_boundary")),
                "chatmap_reports_raw_radius": 521,
                "chatmap_reports_in_boundary": chat_dq_count,
                "men_schools_affected": 3,
                "men_students_enrolled": 2425,
                "press_points_mapadelterremoto": 70,
                "press_schools_damaged": 18,
                "press_health_damaged": 3,
                "fasecolda_payouts_cop_billions": 219.7,
                "fasecolda_weekly_delta_cop_billions": 48.8,
                "fasecolda_rank_colombia": 3,
                "pot_adjustment_decree": "Decreto Legislativo 1422 de 2026",
                "rent_subsidy_cop_monthly": 1050000,
                "source_ids": ["SRC-008", "SRC-009", "SRC-010", "SRC-014", "SRC-017", "SRC-018"],
            },
        },
        "fasecolda_national_dec2_2026": {
            "cutoff_date": "2026-12-02",
            "total_payouts_cop_trillions": 2.50,
            "risaralda_payouts_cop_trillions": 1.09,
            "risaralda_share_pct": 43.6,
            "top_cities_cop_billions": [
                {"city": "Pereira", "amount": 841.4, "weekly": 169.7},
                {"city": "Cali", "amount": 608.2, "weekly": 124.9},
                {"city": "Dosquebradas", "amount": 219.7, "weekly": 48.8},
                {"city": "Armenia", "amount": 194.8, "weekly": 30.9},
                {"city": "Manizales", "amount": 163.1, "weekly": 29.1},
                {"city": "Yumbo", "amount": 72.1, "weekly": 2.6},
                {"city": "Bogotá, D.C.", "amount": 58.8, "weekly": 7.0},
            ],
            "by_asset_type_cop_billions": {
                "copropiedades": 709.4,
                "vivienda_incl_hipotecario": 528.9,
                "servicios_esenciales": 274.9,
            },
            "note_en": "Press updates Dec 17–23, 2026 reported national totals rose to COP $2.87T–$3.11T; city breakdown reflects official COM-16B cutoff Dec 2, 2026.",
            "note_es": "Reportes de prensa del 17–23 dic. 2026 elevaron el total nacional a $2,87–$3,11 billones COP; el desglose municipal corresponde al corte oficial COM-16B del 2 dic. 2026.",
            "source_ids": ["SRC-014"],
        },
        "cross_correlations": {
            "chatmap_overlap_between_query_radii": 521,
            "chatmap_unique_union": len(seen_chat),
            "cop_sertit_20m_matches_computed": overlap_pairs,
            "cop_sertit_severity_disagreements_computed": disagreements,
            "note": "Computed directly from raw GeoJSON geometries inside data/raw/. Official datosdelterremoto.org monitor uses 108 matches / 48–49 disagreements with polygon-building centroid snapping.",
        },
        "exposure_analysis": exposure_analysis,
        "rud_daily_series": daily_series,
        "unlocated_records": unlocated_records,
    }

    # 5) Informed Scientific Speculation / Hypotheses layer (STRICTLY SEPARATED)
    hypotheses_list = [
        {
            "id": "HYP-001",
            "title_en": "Volcanic Ash Spectral Focusing of an Intermediate-Depth Intraslab Rupture",
            "title_es": "Focalización espectral de las cenizas volcánicas ante un sismo intraplaca intermedio",
            "confidence_level": "exploratory_hypothesis",
            "municipality": "Pereira",
            "summary_en": "Pereira's satellite-mapped damage rate (9.58 buildings per 10,000 people) is about twice Istmina's (4.35) at nearly the same distance from the hypocentre (132 vs. 130 km), so distance alone does not set the pattern. We hypothesize that Pereira's 10–35 m volcanic ash layers (Vs < 280 m/s; Zones 2B, 3A, 4) amplified shaking at 0.3–1.0 s. Two damage maps can be compared with the city's official soil map. In central Pereira, which experts surveyed, deep ash (Zone 3) has 6.5 damaged buildings per 1,000 and man-made fill (Zone 6) 4.0, against 1.1 on all other ground there. A computer reading of a satellite picture covers nearly the whole built-up area. In it, ground that the decree treats as soft (Zones 3, 4, 6 and 7) has 2.3 times the rate of firmer ground, or 1.0 to 3.1 times if the outlines are moved by up to 300 m. The difference rests on the four hardest-hit districts (Boston, El Rocío, San Nicolás and Centro). Without them the two kinds of ground are alike (2.7 and 2.6 per 1,000). The thickest ash (Zone 4) has one of the lowest rates (1.5). A finer official map of 2026 gives the same answer: 1.4 times on soft ground, 0.9 without those districts. So soil alone does not explain where buildings collapsed. Building type may matter too: in 9,593 city inspections, four-storey buildings were most often unfit to live in (43.7%), buildings of twelve or more storeys least often (13.1%). The city's own inspections, which also see damage from inside, count 2.5 times as many unfit buildings per building on soft ground, 1.7 times without those districts. But inspectors went there 2.3 times as often, and the share found unfit among inspected buildings is about the same (29.9% and 27.0%).",
            "summary_es": "La tasa de daño satelital de Pereira (9,58 edificios por 10.000 hab.) es cerca del doble de la de Istmina (4,35) a casi la misma distancia del hipocentro (132 y 130 km), así que la distancia por sí sola no explica el patrón. Hipotetizamos que los 10–35 m de cenizas volcánicas de Pereira (Vs < 280 m/s; Zonas 2B, 3A, 4) amplificaron la sacudida entre 0,3 y 1,0 s. Hay dos mapas de daño que se pueden comparar con el mapa oficial de suelos. En el centro de Pereira, que revisaron expertos, la ceniza profunda (Zona 3) tiene 6,5 edificios dañados por cada 1.000 y los llenos (Zona 6) 4,0, frente a 1,1 en el resto del suelo de esa área. Una lectura por computador de una imagen satelital cubre casi toda el área construida. En ella, el suelo que el decreto trata como blando (Zonas 3, 4, 6 y 7) tiene 2,3 veces la tasa del suelo más firme, o entre 1,0 y 3,1 veces si los contornos se mueven hasta 300 m. La diferencia depende de las cuatro comunas más golpeadas (Boston, El Rocío, San Nicolás y Centro). Sin ellas, los dos tipos de suelo son parecidos (2,7 y 2,6 por cada 1.000). La ceniza más gruesa (Zona 4) tiene una de las tasas más bajas (1,5). Un mapa oficial más fino, de 2026, da la misma respuesta: 1,4 veces en suelo blando, 0,9 sin esas comunas. Así que el suelo por sí solo no explica dónde colapsaron los edificios. El tipo de edificio también puede contar: en 9.593 inspecciones de la ciudad, los edificios de cuatro pisos fueron los que más quedaron inhabitables (43,7%) y los de doce pisos o más los que menos (13,1%). Las inspecciones de la ciudad, que también ven el daño por dentro, cuentan por edificio 2,5 veces más edificios inhabitables en suelo blando, 1,7 veces sin esas comunas. Pero los inspectores fueron allí 2,3 veces más, y la proporción de inhabitables entre los inspeccionados es casi igual (29,9% y 27,0%).",
            "causal_mechanism_en": "Stations at similar distances from the hypocentre (137–147 km) recorded very different shaking: CM.FLND reached 0.98 g at 0.3 s and CM.SLNT 0.73 g at 1.0 s, against 0.09 g and 0.06 g at CM.NIZA. That points to strong local effects. It does not yet point to ash: USGS lists similar Vs30 values for all three (467–570 m/s), and this atlas holds no site geology for them. A preprint adds three recordings on soft ground inside Pereira. They peak between 0.15 and 0.75 s and reach 0.6 to 1.1 g, which fits the idea. It is not proof, because the only rock station to compare them with is disputed.",
            "causal_mechanism_es": "Estaciones a distancias parecidas del hipocentro (137–147 km) registraron sacudidas muy distintas: CM.FLND alcanzó 0,98 g en 0,3 s y CM.SLNT 0,73 g en 1,0 s, frente a 0,09 g y 0,06 g en CM.NIZA. Eso apunta a efectos locales fuertes, pero todavía no a la ceniza: el USGS asigna valores de Vs30 similares a las tres (467–570 m/s) y este atlas no tiene la geología de esos sitios. Un estudio preliminar suma tres registros sobre suelo blando dentro de Pereira. Sus picos están entre 0,15 y 0,75 s y llegan a entre 0,6 y 1,1 g, lo que encaja con la idea. No es una prueba, porque la única estación en roca para comparar está en disputa.",
            "verification_test_en": "Retrieve raw SGC accelerogram waveforms (HVSR / SSR spectral ratios) for Pereira urban stations and compare against Decree 932 Zones 2B, 3A, 4 soil columns.",
            "verification_test_es": "Obtener los registros crudos de acelerógrafos urbanos del SGC en Pereira (cocientes HVSR / SSR) y contrastarlos con las columnas de suelo de las Zonas 2B, 3A y 4 del Decreto 932.",
            "source_ids": ["SRC-001", "SRC-002", "SRC-004", "SRC-006", "SRC-011", "SRC-013", "SRC-020", "SRC-022", "SRC-023", "SRC-031", "SRC-066", "SRC-067", "SRC-071", "SRC-073", "SRC-074"],
            "coords": [[[-75.748, 4.812], [-75.680, 4.818], [-75.676, 4.792], [-75.748, 4.792], [-75.748, 4.812]]],
        },
        {
            "id": "HYP-002",
            "title_en": "Dosquebradas' 'Silent Basin': 70 m Fluvio-Lacustrine Trap + Anthropic Fills",
            "title_es": "La «cuenca silenciosa» de Dosquebradas: trampa fluvio-lacustre de 70 m y llenos",
            "confidence_level": "exploratory_hypothesis",
            "municipality": "Dosquebradas",
            "summary_en": "The expert satellite survey left out about 97% of Dosquebradas' mapped buildings, so its near-empty map there does not mean weak shaking. The official damage survey counts 17,102 damaged or destroyed homes, 18.6% of the city, against 14.1% in Pereira. Records also list 3 collapsed or partially collapsed schools (2,425 students). We hypothesize long-period wave trapping (~0.7–1.2 s) in the ~70 m fluvio-lacustrine valley centre (Zone 3), plus differential settlement on uncompacted fills (Zone 5). The higher share fits the idea but does not prove it, because the survey does not say where in the city the homes stand. Tests of the place disagree. On the valley floor (Zone 3) the gas company noted heavy damage at 1.2 of every 1,000 buildings, half as often as on the ash hills (Zone 1, 2.4). Areas marked by the geographic institute are equally common on both (4.0 and 3.9 per 1,000), and so nearly are roofs marked by a computer (2.7 and 3.3). The fills have low rates in all three. So the public data does not show that the basin was hit harder. All three lists are small, and nobody states how the places were chosen.",
            "summary_es": "El estudio satelital de expertos dejó por fuera cerca del 97% de los edificios mapeados de Dosquebradas, así que su mapa casi vacío no significa baja sacudida. El censo oficial de daños cuenta 17.102 viviendas averiadas o destruidas, el 18,6% de la ciudad, frente al 14,1% de Pereira. Los registros suman además 3 colegios con colapso total o parcial (2.425 estudiantes). Hipotetizamos atrapamiento de ondas de periodo largo (~0,7–1,2 s) en el centro fluvio-lacustre de ~70 m (Zona 3), más asentamientos diferenciales en llenos sin compactar (Zona 5). El porcentaje más alto encaja con la idea, pero no la demuestra, porque el censo no dice en qué parte de la ciudad están las viviendas. Las pruebas por lugar no coinciden. En el fondo del valle (Zona 3) la empresa de gas anotó daño grave en 1,2 de cada 1.000 edificios, la mitad que en las lomas de ceniza (Zona 1, 2,4). Las áreas marcadas por el instituto geográfico son igual de frecuentes en ambas (4,0 y 3,9 por 1.000), y casi también los techos marcados por un computador (2,7 y 3,3). Los llenos tienen tasas bajas en las tres. Así que los datos públicos no muestran que la cuenca sufriera más. Las tres listas son pequeñas y nadie explica cómo se eligieron los lugares.",
            "causal_mechanism_en": "A contrast in stiffness between saturated lacustrine silts and bedrock can reflect shear waves back into the valley and lengthen shaking. No accelerograph record from inside the basin is available here, so the effect is inferred from the described geology, not observed.",
            "causal_mechanism_es": "El contraste de rigidez entre limos lacustres saturados y la roca puede reflejar ondas S hacia el valle y alargar la sacudida. Aquí no hay ningún registro acelerográfico dentro de la cuenca, así que el efecto se infiere de la geología descrita y no se ha observado.",
            "verification_test_en": "Compare building-by-building inspection results from the city (not public so far) with the CARDER zones, have experts map the post-event pictures of Dosquebradas, and deploy ambient-noise HVSR arrays across Santa Mónica, La Pradera, Romelia, and Acuarela.",
            "verification_test_es": "Comparar los resultados de las inspecciones de la ciudad, edificio por edificio (hoy no son públicos), con las zonas de la CARDER, pedir a expertos que mapeen las imágenes posteriores al sismo en Dosquebradas y desplegar arreglos HVSR de ruido ambiental en Santa Mónica, La Pradera, Romelia y Acuarela.",
            "source_ids": ["SRC-006", "SRC-008", "SRC-010", "SRC-012", "SRC-022", "SRC-023", "SRC-067", "SRC-070", "SRC-075", "SRC-076", "SRC-077"],
            "coords": [[[-75.688, 4.862], [-75.654, 4.862], [-75.654, 4.820], [-75.688, 4.820], [-75.688, 4.862]]],
        },
        {
            "id": "HYP-003",
            "title_en": "27-Year Repeat Amplification & Cumulative Structural Fatigue (1999 → 2026)",
            "title_es": "Amplificación recurrente y fatiga estructural acumulada a 27 años (1999 → 2026)",
            "confidence_level": "exploratory_hypothesis",
            "municipality": "Pereira",
            "summary_en": "Post-quake curfews and collapses concentrated in Centro, Comuna Universidad, and Cuba — echoing 1999 Quindío earthquake damage belts. We speculate that pre-NSR-98 unreinforced masonry and 1948–1984 concrete buildings (e.g., 78-year-old Hospital San Jorge) entered Aug 2026 with latent cyclic micro-cracking from 1999 and intervening tremors.",
            "summary_es": "Los toques de queda y colapsos se concentraron en Centro, Universidad y Cuba — repitiendo patrones del sismo de 1999. Especulamos que la mampostería no reforzada pre-NSR-98 y edificios de 1948–1984 (como el Hospital San Jorge) entraron al 2026 con microfisuración acumulada.",
            "causal_mechanism_en": "Cyclic degradation reduces masonry tensile capacity and drifts structural periods toward the soft-soil peak (~0.4–0.9 s), creating nonlinear 'tuning into resonance' during sustained 25 s shaking.",
            "causal_mechanism_es": "La degradación cíclica reduce la capacidad a tracción y desplaza el periodo estructural hacia el pico del suelo blando (~0,4–0,9 s), induciendo resonancia no lineal durante 25 s de sacudida.",
            "verification_test_en": "Overlay 1999 municipal damage census (Campos & Jaramillo / CARDER) against 2026 SERTIT Destroyed points and building construction-year cadastre.",
            "verification_test_es": "Superponer el censo de daños de 1999 (CARDER / Campos y Jaramillo) con los puntos Destroyed de SERTIT 2026 y el catastro por año de construcción.",
            "source_ids": ["SRC-007", "SRC-015", "SRC-017", "SRC-020", "SRC-021", "SRC-022"],
            "coords": [[[-75.706, 4.819], [-75.680, 4.819], [-75.680, 4.794], [-75.706, 4.794], [-75.706, 4.819]]],
        },
        {
            "id": "HYP-004",
            "title_en": "The Urban Strong-Motion Gap: No Reviewed Record Inside Pereira–Dosquebradas",
            "title_es": "Vacío acelerográfico urbano: sin registro revisado dentro de Pereira–Dosquebradas",
            "confidence_level": "moderate_hypothesis",
            "municipality": "Regional",
            "summary_en": "The nearest accelerograph (CM.CBOCA, 6.5 km away) recorded a peak of only 1.83%g, while CM.FLND, 16.6 km away, recorded 43%g. USGS marked every CBOCA amplitude 'ManuallyFlagged' and left the station out of the ShakeMap, which suggests a suspected instrument or metadata fault. Felt reports do not fill the gap: 15 of the 23 cells within 15 km rest on a single response, and the 8 cells with three or more agree on intensity 7.5–8.2. A preprint of September 2026 shows three recordings from inside Pereira that differ clearly from one another, and it uses CBOCA as a sound rock reference, against the USGS decision. We hypothesize that real shaking varied across the city in ways the ShakeMap cannot show.",
            "summary_es": "El acelerógrafo más cercano (CM.CBOCA, a 6,5 km) registró un pico de solo 1,83%g, mientras CM.FLND, a 16,6 km, registró 43%g. El USGS marcó todas las amplitudes de CBOCA como 'ManuallyFlagged' y excluyó la estación del ShakeMap, lo que sugiere una posible falla del instrumento o de sus metadatos. Los reportes ciudadanos no llenan el vacío: 15 de las 23 celdas a menos de 15 km dependen de una sola respuesta, y las 8 con tres o más coinciden en intensidad 7,5–8,2. Un estudio preliminar de septiembre de 2026 muestra tres registros dentro de Pereira que difieren claramente entre sí, y usa CBOCA como referencia válida en roca, en contra de la decisión del USGS. Hipotetizamos que la sacudida real varió dentro de la ciudad de formas que el ShakeMap no puede mostrar.",
            "causal_mechanism_en": "Without a record it accepted in the city, the ShakeMap estimate leans on more distant stations, felt reports and a generic Vs30 grid, which smooths over narrow valleys and ash pockets.",
            "causal_mechanism_es": "Sin un registro confiable en la ciudad, el ShakeMap se apoya en estaciones más lejanas, reportes ciudadanos y una malla genérica de Vs30, que suaviza valles angostos y bolsillos de ceniza.",
            "verification_test_en": "Ask SGC why CM.CBOCA was flagged (gain, orientation or site metadata) and request the coordinates and waveforms of CPER4, CPER5, CPER6 and the fourth Pereira recording.",
            "verification_test_es": "Preguntar al SGC por qué se marcó CM.CBOCA (ganancia, orientación o metadatos del sitio) y pedir las coordenadas y los registros de CPER4, CPER5, CPER6 y el cuarto registro de Pereira.",
            "source_ids": ["SRC-002", "SRC-003", "SRC-022", "SRC-031"],
            "coords": [[[-75.665, 4.805], [-75.625, 4.805], [-75.625, 4.765], [-75.665, 4.765], [-75.665, 4.805]]],
        },
        {
            "id": "HYP-005",
            "title_en": "The Dual Recovery Gap: Insured Assets vs. Uninsured RUD Households",
            "title_es": "Brecha dual de recuperación: activos asegurados vs. hogares RUD no asegurados",
            "confidence_level": "exploratory_hypothesis",
            "municipality": "Regional",
            "summary_en": "Pereira ($841.4B COP) and Dosquebradas ($219.7B COP) rank #1 and #3 nationwide in Fasecolda private insurance payouts ($1.06T combined), yet 55,327 families (128,624 people) are registered in the public RUD safety net. We hypothesize rapid recovery in formal/insured copropiedades ($709.4B nationally) alongside protracted displacement for uninsured informal & hillside households.",
            "summary_es": "Pereira ($841,4 mil M) y Dosquebradas ($219,7 mil M) lideran (#1 y #3) los pagos de aseguradoras privadas en Colombia ($1,06 B combinados), mientras 55.327 familias (128.624 personas) dependen del RUD. Hipotetizamos una recuperación rápida en copropiedades aseguradas frente a desplazamiento prolongado en hogares informales sin póliza.",
            "causal_mechanism_en": "Formal properties hold mortgage-mandated earthquake policies and access structural engineers rapidly, whereas informal settlements rely on temporary COP $1.05M/mo rent subsidies and slow exceptional POT legalization (Decree 1422/2026).",
            "causal_mechanism_es": "Las propiedades formales cuentan con pólizas hipotecarias obligatorias, mientras los asentamientos informales dependen de subsidios temporales ($1,05 M/mes) y la legalización excepcional del POT (Decreto 1422/2026).",
            "verification_test_en": "Cross-tabulate Fasecolda/Superfinanciera payout zip/stratum distributions against municipal RUD household strata and rental-subsidy disbursement lags.",
            "verification_test_es": "Cruzar la distribución por estrato de pagos de Fasecolda/Superfinanciera con el estrato RUD y los tiempos de giro de subsidios de arriendo.",
            "source_ids": ["SRC-008", "SRC-014", "SRC-018", "SRC-022"],
            "coords": [[[-75.755, 4.865], [-75.645, 4.865], [-75.645, 4.788], [-75.755, 4.788], [-75.755, 4.865]]],
        },
    ]

    hyp_fc = {
        "type": "FeatureCollection",
        "name": "hypotheses",
        "features": [
            {
                "type": "Feature",
                "geometry": {"type": "Polygon", "coordinates": h["coords"]},
                "properties": {
                    "id": h["id"],
                    "name": h["title_en"],
                    "name_es": h["title_es"],
                    "category": "scientific_hypothesis",
                    "municipality": h["municipality"],
                    "confidence_tier": "scientific_hypothesis",
                    "geometry_precision": "digitized_polygon",
                    "cutoff_date": "2026-12-23",
                    "source_ids": h["source_ids"],
                    "source_notes": f"INFORMED SCIENTIFIC SPECULATION ({h['confidence_level']}): {h['summary_en']} Verification test: {h['verification_test_en']}",
                    "is_speculative": True,
                    "confidence_level": h["confidence_level"],
                    "summary_en": h["summary_en"],
                    "summary_es": h["summary_es"],
                    "causal_mechanism_en": h["causal_mechanism_en"],
                    "causal_mechanism_es": h["causal_mechanism_es"],
                    "verification_test_en": h["verification_test_en"],
                    "verification_test_es": h["verification_test_es"],
                },
            }
            for h in hypotheses_list
        ],
    }

    transect = json.loads((RAW / "terrain_transect.json").read_text(encoding="utf-8"))

    usgs_event = json.loads((RAW / "usgs_us6000tjl2.json").read_text(encoding="utf-8"))

    # Shaking recorded inside Pereira, read off a published chart
    spectra = json.loads((RAW / "pereira_spectra_digitized.json").read_text(encoding="utf-8"))
    cboca = json.loads((RAW / "usgs_shakemap_stationlist.json").read_text(encoding="utf-8"))["features"]
    cboca = next(f for f in cboca if f["id"] == "CM.CBOCA")["properties"]["predictions"]
    records = {
        "source_ids": ["SRC-031", "SRC-002"],
        "confidence_tier": "approximate_digitized",
        "peer_reviewed": False,
        "locations_published": False,
        "quantity": spectra["quantity"],
        "periods_s": spectra["periods_s"],
        "usgs_expected_rock_pga_g": round(next(q for q in cboca if q["name"] == "pga")["value_rock"] / 100, 2),
        "stations": [
            {"id": sid, "ground": ground, "sa_g": spectra["sa_g"][sid]}
            for sid, ground in (("CPER4", "volcanic"), ("CPER5", "volcanic"), ("CPER6", "fill"), ("CBOCA", "rock"))
        ],
    }

    press = exposure.build_press_inventory(RAW)
    news_fc, news_list = news_reports.build(RAW, press)
    severity = {k: np.array([f["geometry"]["coordinates"][:2] for f in impacts_features if f["properties"].get("dataset") == "icube_sertit_1048" and f["properties"]["severity"] == k]) for k in ("Destroyed", "Damaged")}
    municipal_comparison["field_survey"] = json.loads((RAW / "field_surveys.json").read_text(encoding="utf-8"))
    municipal_comparison["wide_damage"] = wide_damage.analyse(
        roofs, RAW, ctx, wide_fc, [f["properties"]["assessed"] for f in grid_fc["features"]], sets, severity, {i[-1]: g for i, g in per_shapes.items()},
        {z["properties"]["zone_code"][-1]: z["properties"]["spectral"]["Fv"] for z in per_mz["features"]},
        dq_shapes,
        exposure.COMUNA_TITLES, news_fc["features"], aoi,
    )

    ground = ground_checks.Ground(RAW)
    all_fc = ground_checks.build_grid(ground, grid_fc["features"], wide_fc["features"], impacts_features)
    municipal_comparison["ground_checks"] = ground_checks.analyse(
        ground, ctx, all_fc, {i[-1]: g for i, g in per_shapes.items()}, {z["properties"]["zone_code"][-1]: z["properties"]["spectral"]["Fv"] for z in per_mz["features"]}, dq_shapes, roofs,
    )

    # Write all processed files
    outputs: dict[str, Any] = {
        "event_summary.json": event_summary,
        "municipal_comparison.json": municipal_comparison,
        "impacts_points.geojson": impacts_fc,
        "infrastructure_nodes.geojson": infra_fc,
        "satellite_coverage.geojson": sat_cov_fc,
        "shakemap_mmi.geojson": mmi_fc,
        "shakemap_stations.geojson": sta_fc,
        "microzonation_pereira.geojson": per_mz,
        "microzonation_dosquebradas.geojson": dq_mz,
        "comunas_approx.geojson": comunas_fc,
        "hypotheses.geojson": hyp_fc,
        "damage_grid.geojson": grid_fc,
        "wide_damage_grid.geojson": wide_fc,
        "all_damage_grid.geojson": all_fc,
        "felt_intensity.geojson": dyfi_fc,
        "active_faults.geojson": underground.build_faults(RAW, tuple(usgs_event["geometry"]["coordinates"])),
        "geology_units.geojson": underground.build_units(RAW),
        "underground.json": underground.build_underground(RAW, usgs_event),
        "tectonics.json": underground.build_tectonics(RAW, usgs_event),
        "relief.json": underground.build_relief(RAW),
        "media.json": media.build_media(RAW),
        "pereira_records.json": records,
        "press_inventory.json": press,
        "news_reports.geojson": news_fc,
        "shelters_planned.geojson": official_maps.build_shelters(RAW),
        "news_reports.json": news_list,
        "terrain_transect.json": {**{k: transect[k] for k in ("columns", "waypoints", "points")}, "source_ids": ["SRC-024"]},
        "hypotheses.json": {"disclaimer": "Informed scientific speculation — NOT verified official facts.", "hypotheses": hypotheses_list},
    }

    for fname, obj in outputs.items():
        (PROC / fname).write_text(json.dumps(obj, indent=None if fname in ("damage_grid.geojson", "wide_damage_grid.geojson", "all_damage_grid.geojson", "terrain_transect.json", "geology_units.geojson", "underground.json", "tectonics.json", "relief.json", "active_faults.geojson") else 2, ensure_ascii=False), encoding="utf-8")
        print(f"   Wrote data/processed/{fname}")

    # Refresh checksums for all raw files (including nominatim_landmarks.json)
    raw_files = sorted(p for p in RAW.iterdir() if p.is_file() and p.name != "fetch_manifest.json")
    CHECKSUM_PATH.write_text("\n".join(f"{sha256_file(p)}  data/raw/{p.name}" for p in raw_files) + "\n", encoding="utf-8")

    # Inline schema validation
    imp_val = Draft202012Validator(json.loads((SCHEMA / "impacts.schema.json").read_text(encoding="utf-8")))
    lay_val = Draft202012Validator(json.loads((SCHEMA / "layers.schema.json").read_text(encoding="utf-8")))
    for fname in ("impacts_points.geojson", "infrastructure_nodes.geojson"):
        errs = list(imp_val.iter_errors(outputs[fname]))
        if errs:
            print(f"SCHEMA ERROR in {fname}: {errs[0].message}", file=sys.stderr)
            return 1
    for fname in ("satellite_coverage.geojson", "shakemap_mmi.geojson", "shakemap_stations.geojson", "microzonation_pereira.geojson", "microzonation_dosquebradas.geojson", "comunas_approx.geojson", "hypotheses.geojson", "damage_grid.geojson", "wide_damage_grid.geojson", "all_damage_grid.geojson", "felt_intensity.geojson", "active_faults.geojson", "geology_units.geojson", "news_reports.geojson", "shelters_planned.geojson"):
        errs = list(lay_val.iter_errors(outputs[fname]))
        if errs:
            print(f"SCHEMA ERROR in {fname}: {errs[0].message}", file=sys.stderr)
            return 1

    print("\nSummary Cross-Correlations:")
    print(f"  Copernicus EMSR916 pts : {len(cop_pts)}")
    print(f"  ICube-SERTIT 1048 pts  : {len(ser_pts)}")
    print(f"  20m overlap / disagree : {overlap_pairs} / {disagreements}")
    print(f"  ChatMap unique union   : {len(seen_chat)} (Pereira={chat_per_count}, Dosquebradas={chat_dq_count}, other={chat_other_count})")
    print("  Damage by soil zone    :", {z["zone"]: z["per_1000"] for z in exposure_analysis["soil_zones"]}, exposure_analysis["soil_tests"])
    print("  Coverage               :", exposure_analysis["coverage"])
    print(f"  Unlocated MEN schools  : {len(unlocated_records)}")
    print("  Pereira microzone point counts:", {z['properties']['zone_code']: z['properties']['damage_counts']['total'] for z in per_mz['features']})
    print("  Dosq microzone point counts   :", {z['properties']['zone_code']: z['properties']['damage_counts']['total'] for z in dq_mz['features']})
    print("\nNORMALIZE & VALIDATE: PASS")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
