"""
Photos and videos shown in the story.

Photos and the hosted clip: only files under a free licence, stored in data/raw/ and copied to app/public/media/.
Videos: never copied. The app embeds the newsroom's own YouTube upload after a tap and names the channel.
Nobody in this list may be a recognisable victim or a named private person.
"""

from __future__ import annotations

import struct
from pathlib import Path

WCK = "World Central Kitchen"
CC_BY = {"licence": "CC BY 4.0", "licence_url": "https://creativecommons.org/licenses/by/4.0/"}
FILE_PAGE = "https://commons.wikimedia.org/wiki/File:"
UPLOADED = {
    "en": "World Central Kitchen names Pereira, not the street.",
    "es": "World Central Kitchen nombra Pereira, pero no la calle.",
}
CHANNEL = {
    "en": "We confirmed the title and the channel. We did not check the exact place or the day of filming ourselves.",
    "es": "Confirmamos el título y el canal. No verificamos el lugar exacto ni el día de grabación.",
}

# raw file name -> title on Wikimedia Commons, used by scripts/fetch_media.py
COMMONS: dict[str, str] = {}
PHOTOS: list[dict] = []

VIDEOS = [
    {
        "id": "MED-V1", "youtube": "1ZlHBNd3RjQ", "credit": "BBC News Mundo", "upright": True,
        "title": {"en": "The moment a building collapses", "es": "El momento en el que colapsa un edificio"},
        "text": {"en": "A building in Pereira comes down. This can be hard to watch.", "es": "Un edificio de Pereira se viene abajo. Puede ser difícil de ver."},
    },
    {
        "id": "MED-V2", "youtube": "J5KdTQ4UGUI", "credit": "El Tiempo",
        "title": {"en": "The tower that lost a whole floor", "es": "La torre que perdió un piso entero"},
        "text": {
            "en": "The Invico tower in the centre. Newspapers report that the columns of one floor gave way and the floors above dropped onto it. It was blown up on 29 November 2026.",
            "es": "La torre Invico, en el centro. Los periódicos cuentan que cedieron las columnas de un piso y los de arriba cayeron encima. La derribaron con explosivos el 29 de noviembre de 2026.",
        },
    },
    {
        "id": "MED-V3", "youtube": "Pkpt9Kjg8mA", "credit": "Noticias Caracol",
        "title": {"en": "Damage at Matecaña airport", "es": "Daños en el aeropuerto Matecaña"},
        "text": {"en": "Ceilings and wall panels came down in the terminal. Airlines could not use the airport for more than two weeks.", "es": "En la terminal cayeron techos y paneles. Las aerolíneas no pudieron usar el aeropuerto durante más de dos semanas."},
    },
    {
        "id": "MED-V4", "youtube": "cQrthiYfGxI", "credit": "France 24 Español",
        "title": {"en": "The demolitions begin", "es": "Empiezan las demoliciones"},
        "text": {"en": "Buildings that could still fall are taken down in Pereira.", "es": "En Pereira derriban edificios que aún podían caerse."},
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
        item = {**p, **CC_BY, "credit": WCK, "source": "SRC-057", "basis": UPLOADED, "page": FILE_PAGE + COMMONS[p["file"]].replace(" ", "_")}
        if p["kind"] == "photo":
            item["width"], item["height"] = jpeg_size(raw / p["file"])
        items.append(item)
    for v in VIDEOS:
        items.append({**v, "kind": "video", "chapter": "buildings", "basis": CHANNEL, "source": "SRC-058", "page": f"https://www.youtube.com/watch?v={v['youtube']}"})
    return {"source_ids": ["SRC-057", "SRC-058"], "items": items}
