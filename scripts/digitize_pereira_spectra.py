#!/usr/bin/env python3
"""
Read the Pereira response spectra off Figure 15(b) of Macedo & Liu (2026, preprint, CC BY 4.0).

The study's data files are not public here, so the chart itself is measured: axis ticks give the scale,
line colours give the curves. A value hidden behind another line stays null. Run by hand (needs numpy, pillow):
    python3 scripts/digitize_pereira_spectra.py
"""

from __future__ import annotations

import hashlib
import json
import math
from pathlib import Path

import numpy as np
from PIL import Image

RAW = Path(__file__).resolve().parent.parent / "data" / "raw"
FIGURE = RAW / "preprint_fig15b_pereira.png"
PERIODS = [0.02, 0.03, 0.05, 0.075, 0.1, 0.15, 0.2, 0.25, 0.3, 0.4, 0.5, 0.75, 1, 1.5, 2, 3, 4, 5, 7.5, 10]
COLOURS = {"CBOCA": (0, 0, 0), "CPER4": (0, 114, 178), "CPER5": (213, 94, 0), "CPER6": (0, 158, 115)}


def centres(mask: np.ndarray) -> list[float]:
    idx = np.where(mask)[0]
    return [float(g.mean()) for g in np.split(idx, np.where(np.diff(idx) > 1)[0] + 1)]


def main() -> int:
    a = np.asarray(Image.open(FIGURE).convert("RGB")).astype(int)
    dark = a.sum(2) < 120
    rows = centres(dark[:, 268:290].all(1))  # major ticks: 1, 0.1, 0.01, 0.001 g
    cols = centres(dark[1355:1378, :].all(0))  # major ticks: 0.1, 1, 10 s
    if len(rows) != 4 or len(cols) != 3:
        raise SystemExit(f"axis ticks not found: {rows} {cols}")
    y0, dy, x1, dx = rows[0], (rows[3] - rows[0]) / 3, cols[0], (cols[2] - cols[0]) / 2

    curves: dict[str, list[float | None]] = {}
    for name, rgb in COLOURS.items():
        m = np.abs(a - np.array(rgb)).sum(2) < 40
        m[960:1290, 340:1000] = False  # legend
        m[:55] = m[1340:] = False  # frame
        curves[name] = []
        for t in PERIODS:
            x = round(x1 + dx * (math.log10(t) + 1))
            xs = [min(max(x, 306), 2008)] if name == "CBOCA" else [min(max(x + d, 304), 2010) for d in (-1, 0, 1)]
            ys = np.concatenate([np.where(m[:, q])[0] for q in xs])
            curves[name].append(float(f"{10 ** (-(ys.mean() - y0) / dy):.3g}") if len(ys) else None)

    doc = {
        "source_doi": "10.21203/rs.3.rs-11130668/v1",
        "figure": "Figure 15(b), page 23 of the manuscript",
        "figure_sha256": hashlib.sha256(FIGURE.read_bytes()).hexdigest(),
        "quantity": "RotD50 spectral acceleration, 5% damping, in g",
        "method": "digitised from the published chart; null where a curve is hidden behind another",
        "periods_s": PERIODS,
        "sa_g": curves,
    }
    (RAW / "pereira_spectra_digitized.json").write_text(json.dumps(doc, indent=1), encoding="utf-8")
    print(json.dumps(curves))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
