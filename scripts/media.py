"""
Photos and videos shown in the story.

Photos and the hosted clip: only files under a free licence, stored in data/raw/ and copied to app/public/media/.
Videos: never copied. The app embeds the newsroom's own YouTube upload after a tap and names the channel.
Nobody in this list may be a recognisable victim or a named private person.
Educational, not sensational: every item explains one thing about buildings. No footage of collapses as they happen.
"""

from __future__ import annotations

import struct
from pathlib import Path

WCK = "World Central Kitchen"
CC_BY = {"licence": "CC BY 4.0", "licence_url": "https://creativecommons.org/licenses/by/4.0/"}
FILE_PAGE = "https://commons.wikimedia.org/wiki/File:"
FILED = {
    "en": "The photographer's caption says Colombia, not which city. Wikimedia Commons files the picture under Pereira.",
    "es": "La descripción original dice Colombia, no qué ciudad. Wikimedia Commons archiva la foto en Pereira.",
}
CHANNEL = {
    "en": "We confirmed the title and the channel. We did not check the exact place or the day of filming ourselves.",
    "es": "Confirmamos el título y el canal. No verificamos el lugar exacto ni el día de grabación.",
}

# raw file name -> title on Wikimedia Commons, used by scripts/fetch_media.py
COMMONS: dict[str, str] = {"media_street_rubble.jpg": "Colombia after the earthquake - WCK.jpg"}
PHOTOS: list[dict] = [
    {
        "id": "MED-P1", "kind": "photo", "file": "media_street_rubble.jpg", "chapter": "buildings", "date": "2026-08-12",
        "title": {"en": "Why to keep away from walls outside", "es": "Por qué alejarse de las fachadas"},
        "text": {
            "en": "Parts of the building on the left fell outwards. Look at how far the rubble reaches into the street, while the houses opposite still stand. That is why the national guide says to move away from façades, poles and signs.",
            "es": "Partes del edificio de la izquierda cayeron hacia afuera. Mira hasta dónde llegan los escombros en la calle, mientras las casas de enfrente siguen en pie. Por eso la guía nacional pide alejarse de fachadas, postes y vallas.",
        },
    },
]

VIDEOS = [
    {
        "id": "MED-V1", "youtube": "J5KdTQ4UGUI", "credit": "El Tiempo",
        "title": {"en": "When one floor gives way", "es": "Cuando cede un solo piso"},
        "text": {
            "en": "If one floor is weaker than the others, the bending gathers there. Newspapers report that columns on one floor of the Invico tower gave way while the rest stayed up. Why that floor failed is not explained. The tower was taken down on 29 November 2026.",
            "es": "Si un piso es más débil que los demás, la deformación se concentra ahí. Los periódicos cuentan que cedieron columnas de un piso de la torre Invico, mientras el resto quedó en pie. No explican por qué falló ese piso. La torre fue demolida el 29 de noviembre de 2026.",
        },
    },
    {
        "id": "MED-V2", "youtube": "Pkpt9Kjg8mA", "credit": "Noticias Caracol",
        "title": {"en": "Ceilings and panels can fall while the building stands", "es": "Techos y paneles pueden caer aunque el edificio resista"},
        "text": {
            "en": "In the airport terminal, ceilings and wall panels came down. Parts that carry no weight can still injure people and close a building. Airlines could not use the airport for more than two weeks.",
            "es": "En la terminal del aeropuerto cayeron techos y paneles. Las partes que no sostienen peso también pueden herir y obligar a cerrar un edificio. Las aerolíneas no pudieron usar el aeropuerto durante más de dos semanas.",
        },
    },
    {
        "id": "MED-V3", "youtube": "cQrthiYfGxI", "credit": "France 24 Español",
        "title": {"en": "Still standing does not mean safe", "es": "Seguir en pie no significa ser seguro"},
        "text": {
            "en": "Some buildings survived the shaking but were too damaged to repair or could still fall. That is why demolitions went on for months.",
            "es": "Algunos edificios resistieron la sacudida, pero quedaron demasiado dañados para repararlos o aún podían caer. Por eso las demoliciones siguieron durante meses.",
        },
    },
]


def jpeg_size(path: Path) -> tuple[int, int]:
    """Width and height from the JPEG header, so the pipeline needs no image library."""
    b = path.read_bytes()
    i = 2
    while i < len(b):
        marker, length = b[i + 1], struct.unpack(">H", b[i + 2:i + 4])[0]
        if marker in (0xC0, 0xC1, 0xC2):
            h, w = struct.unpack(">HH", b[i + 5:i + 9])
            return w, h
        i += 2 + length
    raise ValueError(f"no size found in {path}")


def build_media(raw: Path) -> dict:
    items = []
    for p in PHOTOS:
        item = {**p, **CC_BY, "credit": WCK, "source": "SRC-057", "basis": FILED, "page": FILE_PAGE + COMMONS[p["file"]].replace(" ", "_")}
        if p["kind"] == "photo":
            item["width"], item["height"] = jpeg_size(raw / p["file"])
        items.append(item)
    for v in VIDEOS:
        items.append({**v, "kind": "video", "chapter": "buildings", "basis": CHANNEL, "source": "SRC-058", "page": f"https://www.youtube.com/watch?v={v['youtube']}"})
    return {"source_ids": ["SRC-057", "SRC-058"], "items": items}
