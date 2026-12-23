# Claude Code Instructions (`CLAUDE.md`)

@AGENTS.md
@docs/PROJECT_BRIEF.md
@PROVENANCE_REPORT.md
@SOURCES.md

## Quick Checklist Before Finishing Any Change
1. **Data / GeoJSON edits:** Run:
   ```bash
   python3 scripts/normalize_and_validate.py && python3 scripts/build_tiles_or_bundles.py && python3 tests/verify_provenance.py
   ```
   `verify_provenance.py` MUST exit `0` (enforces JSON Schema, WGS84 bounds, valid `source_ids`, `cutoff_date`, hypothesis separation, checksums, and `geometry: null` for unlocated `IE Popular Diocesano`).
2. **Frontend edits (`app/`):** Keep Vanilla CSS (no Tailwind), bilingual `EN`/`ES` parity (`app/src/i18n/translations.ts`), Esri Light Gray basemap (never CARTO), `ErrorBoundary.tsx`, and `FallbackCanvasMap.tsx`. Run:
   ```bash
   npm --prefix app run build && python3 scripts/build_standalone_html.py
   ```
3. **Deployment:** Source commits go to `main`; compiled `app/dist/` (+ `.nojekyll`) deploys to `gh-pages` for `https://kueblersimon.github.io/pereira-dosquebradas-eq-atlas/`. Keep hosting on free GitHub Pages (do not create billed Google Cloud resources).
