"""
News and social-media reports, grouped by neighbourhood. Kept apart from every checked layer and off by default.

Each entry was written by hand after reading the page it cites. Nothing is copied from the articles, no private
person is named, and a report whose place is unclear stays without a pin.
"""

from __future__ import annotations

import json
import re
from collections import defaultdict
from pathlib import Path

# Name used in the reports -> (municipality, name in the open map). Neighbourhood names repeat, so the city is part of the key.
PLACES = {
    ("Pereira", "Centro"): "Centro", ("Pereira", "Cuba"): "Cuba", ("Pereira", "Corocito"): "Corocito", ("Pereira", "Tokio"): "Ciudadela Tokio",
    ("Pereira", "Primero de Febrero"): "Primero de Febrero", ("Pereira", "Álamos"): "Los Alamos", ("Pereira", "San Nicolás"): "San Nicolás",
    ("Pereira", "Rincón de la Villa"): "Rincon de La Villa", ("Pereira", "Mejía Robledo"): "Mejia Robledo", ("Pereira", "Villa Santana"): "Villasantana",
    ("Pereira", "Arabia"): "Arabia", ("Pereira", "La Lorena"): "La Lorena", ("Pereira", "Bella Vista"): "Bellavista", ("Pereira", "Providencia"): "Providencia",
    ("Pereira", "Altagracia"): "Altagracia", ("Pereira", "Olaya Herrera"): "Olaya Herrera", ("Pereira", "Belalcázar"): "Belalcázar", ("Pereira", "Boston"): "Boston",
    ("Pereira", "Maraya"): "Maraya", ("Pereira", "Parque La Libertad"): "Sector Parque La Libertad", ("Pereira", "Kennedy"): "Kennedy",
    ("Pereira", "Villavicencio"): "Villavicencio", ("Pereira", "Berlín"): "Berlin", ("Pereira", "El Rocío Alto"): "Rocio Alto",
    ("Pereira", "Pinares"): "Pinares de San Martín", ("Pereira", "Universidad"): "Universidad", ("Pereira", "Perla del Otún"): "Perla del Otún",
    ("Dosquebradas", "La Pradera"): "La Pradera", ("Dosquebradas", "Valher"): "Valher", ("Dosquebradas", "La Popa"): "La Popa",
    ("Dosquebradas", "Olaya Herrera"): "Olaya Herrera", ("Dosquebradas", "La Capilla"): "La Capilla", ("Dosquebradas", "El Crucero"): "El Crucero",
    ("Dosquebradas", "La Graciela"): "La Graciela", ("Dosquebradas", "Guadalupe"): "Guadalupe", ("Dosquebradas", "Santa Mónica"): "Santa Monica",
    ("Dosquebradas", "El Japón"): "El Japón", ("Dosquebradas", "Santa Teresita"): "Santa Teresita", ("Dosquebradas", "Los Molinos"): "Los Molinos",
    ("Dosquebradas", "Camilo Torres"): "Camilo Torres", ("Dosquebradas", "San Diego"): "San Diego", ("Dosquebradas", "Los Pinos"): "Los Pinos",
    ("Dosquebradas", "Santa Isabel"): "Santa Isabel I Etapa",
}

P, D = "Pereira", "Dosquebradas"
# kind: press | authority | social (seen on social media, place checked by fact-checkers)
REPORTS = [
    {"id": "NR-01", "source": "SRC-034", "outlet": "La Patria", "date": "2026-08-19", "kind": "press",
     "places": [(P, "Centro"), (P, "La Lorena"), (P, "Providencia"), (P, "Álamos"), (P, "El Rocío Alto"), (P, "Arabia"), (P, "Villa Santana")],
     "en": "Named among the areas hit hardest in Pereira. The article does not say how many buildings.",
     "es": "Figura entre las zonas más golpeadas de Pereira. El artículo no dice cuántos edificios."},
    {"id": "NR-02", "source": "SRC-036", "outlet": "La República", "date": "2026-08-13", "kind": "press",
     "places": [(P, "Centro"), (P, "Pinares"), (P, "Álamos"), (P, "Universidad"), (P, "Cuba"), (P, "Perla del Otún")],
     "en": "Named among the areas hit hardest, in a summary that draws on the association of capital cities.",
     "es": "Figura entre las zonas más golpeadas, en un resumen basado en la asociación de ciudades capitales."},
    {"id": "NR-03", "source": "SRC-037", "outlet": "El Colombiano", "date": "2026-08-11", "kind": "press", "places": [(P, "Centro")],
     "en": "Hit hardest of all, the newspaper wrote on the day after. Several buildings had collapsed completely and others had deep cracks.",
     "es": "La más golpeada, escribió el diario al día siguiente. Varios edificios habían colapsado por completo y otros tenían grietas graves."},
    {"id": "NR-04", "source": "SRC-037", "outlet": "El Colombiano", "date": "2026-08-11", "kind": "press", "places": [(P, "Primero de Febrero")],
     "en": "Homes in a residential complex came down. A building next to it collapsed completely and blocked the road.",
     "es": "Se vinieron abajo viviendas de un conjunto residencial. Un edificio vecino colapsó por completo y bloqueó la vía."},
    {"id": "NR-05", "source": "SRC-038", "outlet": "La Opinión", "date": "2026-11-28", "kind": "press", "places": [],
     "where_en": "Calle 14 with Avenida Circunvalar, Pereira", "where_es": "Calle 14 con avenida Circunvalar, Pereira",
     "en": "The 15-storey Invico building was so badly damaged that its demolition was ordered. Everyone inside had got out alive. Demolition with explosives was announced for 29 November. We have not confirmed that it took place.",
     "es": "El edificio Invico, de 15 pisos, quedó tan dañado que se ordenó demolerlo. Todos sus habitantes salieron con vida. La demolición con explosivos se anunció para el 29 de noviembre. No hemos confirmado que ocurriera."},
    {"id": "NR-06", "source": "SRC-035", "outlet": "La Patria", "date": "2026-08-11", "kind": "press", "places": [(D, "La Popa")], "disputed": True,
     "en": "A courier company's building and the flats of Portal del Parque were left destroyed.",
     "es": "El edificio de una empresa de mensajería y los apartamentos de Portal del Parque quedaron destruidos."},
    {"id": "NR-07", "source": "SRC-039", "outlet": "Risaralda Hoy", "date": "2026-08-13", "kind": "authority", "places": [(D, "La Popa")], "disputed": True,
     "en": "The city's risk office found many people inside Portal del Parque. It described towers with structural damage and a possible risk of collapse, not a collapse.",
     "es": "La oficina de riesgo del municipio encontró a muchas personas dentro de Portal del Parque. Describió torres con daños estructurales y posible riesgo de colapso, no un colapso."},
    {"id": "NR-08", "source": "SRC-035", "outlet": "La Patria", "date": "2026-08-11", "kind": "press", "places": [],
     "where_en": "Avenida Simón Bolívar, Dosquebradas", "where_es": "Avenida Simón Bolívar, Dosquebradas",
     "en": "Several buildings collapsed along the main avenue. The El Progreso shopping centre and the town hall were damaged.",
     "es": "Varios edificios colapsaron a lo largo de la avenida principal. El centro comercial El Progreso y la sede de la Alcaldía sufrieron daños."},
    {"id": "NR-09", "source": "SRC-040", "outlet": "Alcaldía de Dosquebradas", "date": "2026-08-17", "kind": "authority", "places": [(D, "La Graciela")],
     "en": "A slope gave way between La Graciela and Miraflores, and families were moved out. The notice gives two figures: about 47 homes affected, and about 27 already emptied. It does not say that the earthquake caused it.",
     "es": "Falló un talud entre La Graciela y Miraflores, y se evacuó a las familias. El comunicado da dos cifras: unas 47 viviendas afectadas y unas 27 ya evacuadas. No dice que el terremoto lo causara."},
    {"id": "NR-10", "source": "SRC-041", "outlet": "Alcaldía de Dosquebradas", "date": "2026-08-13", "kind": "authority",
     "places": [(D, "Santa Teresita"), (D, "La Pradera"), (D, "Los Molinos"), (D, "Camilo Torres"), (D, "Santa Mónica"), (D, "San Diego"), (D, "Los Pinos"), (D, "Santa Isabel"), (D, "Olaya Herrera"), (D, "La Graciela")],
     "en": "One of the places where the city concentrated its building inspections. The notice does not say how bad the damage was.",
     "es": "Uno de los lugares donde el municipio concentró las revisiones de edificios. El comunicado no dice qué tan grave fue el daño."},
    {"id": "NR-11", "source": "SRC-042", "outlet": "Alcaldía de Dosquebradas", "date": "2026-08-11", "kind": "authority", "places": [(D, "Santa Mónica")],
     "en": "Water supply was interrupted by a damaged pipe, which had already been repaired. The main network had no major damage.",
     "es": "Hubo cortes de agua por un daño que ya estaba reparado. La red principal no tuvo daños de magnitud."},
    {"id": "NR-12", "source": "SRC-043", "outlet": "Chequeado", "date": "2026-08-21", "kind": "social", "places": [],
     "where_en": "Pereira, street not given", "where_es": "Pereira, sin calle indicada",
     "en": "A widely shared video of a collapsing building was said to show Peru. Fact-checkers recognised a pharmacy in the picture: it is Pereira, on 10 August.",
     "es": "Un video muy compartido de un edificio que se derrumba se atribuyó a Perú. Los verificadores reconocieron una droguería en la imagen: es Pereira, el 10 de agosto."},
    {"id": "NR-13", "source": "SRC-044", "outlet": "Maldita.es", "date": "2026-08-13", "kind": "social", "places": [],
     "where_en": "Near Avenida 30 de Agosto and Calle 33A, Pereira", "where_es": "Cerca de la avenida 30 de Agosto y la calle 33A, Pereira",
     "en": "A video of builders holding on to steel bars was said to show Bogotá. It shows a tower under construction in Pereira. The fact-checkers first called it false and later corrected themselves.",
     "es": "Un video de obreros aferrados a las varillas se atribuyó a Bogotá. Muestra una torre en construcción en Pereira. Los verificadores primero lo calificaron de falso y luego se corrigieron."},
]
SECTOR_ALIASES = {"Corosito": "Corocito", "Comuna Villa Santana": "Villa Santana", "Corregimiento de Arabia": "Arabia", "La Pradera parte alta": "La Pradera",
                  "Barrio La Pradera parte alta": "La Pradera", "Sector Guadalupe": "Guadalupe", "Sector La Libertad": "Parque La Libertad"}


def places_in(municipality: str, sector: str | None) -> list[str]:
    """Neighbourhoods named in the sector text of the press compilation. Anything not recognised is left out."""
    found = []
    for part in re.split(r" · |, | y ", sector or ""):
        name = SECTOR_ALIASES.get(part.strip(), part.strip())
        if (municipality, name) in PLACES and name not in found:
            found.append(name)
    return found


def build(raw: Path, press: dict) -> tuple[dict, dict]:
    spots = {(r["municipality"], r["name"]): r for r in json.loads((raw / "overture_places.json").read_text(encoding="utf-8"))["places"]}
    at: dict[tuple, dict] = defaultdict(lambda: {"reports": [], "press": []})
    for r in REPORTS:
        for p in r["places"]:
            at[p]["reports"].append(r)
    for i in press["items"]:
        if not i["withheld"]:  # the list keeps the sector of private homes to itself, and so does the map
            for name in places_in(i["municipality"], i["sector"]):
                at[(i["municipality"], name)]["press"].append(i)
    feats = []
    for n, ((muni, name), v) in enumerate(sorted(at.items()), 1):
        s = spots[(muni, PLACES[(muni, name)])]
        srcs = sorted({r["source"] for r in v["reports"]} | ({"SRC-017"} if v["press"] else set()) | {"SRC-023"})
        dates = [r["date"] for r in v["reports"]] + [i["cutoff_date"] for i in v["press"]]
        feats.append({
            "type": "Feature", "geometry": {"type": "Point", "coordinates": [s["lon"], s["lat"]]},
            "properties": {
                "id": f"NEWS-{n:03d}", "name": name, "category": "news_report", "municipality": muni, "confidence_tier": "citizen_reported",
                "geometry_precision": "comuna_approx", "cutoff_date": max(dates), "source_ids": srcs,
                "source_notes": "Grouped by neighbourhood. The pin marks the middle of the neighbourhood in OpenStreetMap, not a building. Different reports can describe the same damage. A neighbourhood without a pin was not named in what we read, which does not mean that it was spared.",
                "reports": [r["id"] for r in v["reports"]],
                "press_codes": [i["code"] for i in v["press"]],
                "disputed": any(r.get("disputed") for r in v["reports"]),
            },
        })
    pinned = {r["id"] for r in REPORTS if r["places"]}
    listing = {
        "source_ids": sorted({r["source"] for r in REPORTS}), "confidence_tier": "citizen_reported",
        "reports": [{**{k: x for k, x in r.items() if k != "places"}, "disputed": bool(r.get("disputed")), "pinned": r["id"] in pinned,
                     "places": [{"municipality": m, "name": n} for m, n in r["places"]]} for r in REPORTS],
    }
    return {"type": "FeatureCollection", "name": "news_reports", "features": feats}, listing
