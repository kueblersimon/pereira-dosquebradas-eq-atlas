import React, { useMemo, useState } from 'react';
import { Download, ExternalLink, MapPin, ShieldCheck } from 'lucide-react';
import { EvidenceSwitch } from './EvidenceSwitch';
import { useAtlas } from '../context/AppContext';
import { TIER_LABELS, UI_TEXT } from '../i18n/translations';
import type { GeoFeature } from '../types/atlas';

function downloadBlob(content: string, filename: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export const AuditTablePanel: React.FC = () => {
  const { data, lang, openVerifySources, setSelectedFeature, flyToOnMap } = useAtlas();
  const t = UI_TEXT[lang];
  const [view, setView] = useState<'features' | 'sources'>('features');
  const [query, setQuery] = useState('');
  const [muniFilter, setMuniFilter] = useState('all');
  const [tierFilter, setTierFilter] = useState('all');

  const allFeatures = useMemo<GeoFeature[]>(() => {
    if (!data) return [];
    return [
      ...data.infrastructureNodes.features,
      ...data.satelliteCoverage.features,
      ...data.microzonationPereira.features,
      ...data.microzonationDosquebradas.features,
      ...data.comunasApprox.features,
      ...data.hypothesesGeo.features,
      ...data.shakemapStations.features,
      ...data.impactsPoints.features,
      ...data.activeFaults.features,
      ...data.geologyUnits.features,
      ...data.newsReports.features,
      ...data.sheltersPlanned.features,
      ...data.feltIntensity.features,
      ...data.allDamage.features,
      ...data.wideDamage.features,
      ...data.damageGrid.features,
    ];
  }, [data]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return allFeatures.filter((f) => {
      const p = f.properties;
      if (muniFilter !== 'all' && p.municipality !== muniFilter) return false;
      if (tierFilter !== 'all' && p.confidence_tier !== tierFilter) return false;
      if (!q) return true;
      return (
        p.id.toLowerCase().includes(q) ||
        p.name.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        p.source_ids.join(' ').toLowerCase().includes(q) ||
        p.source_notes.toLowerCase().includes(q)
      );
    });
  }, [allFeatures, query, muniFilter, tierFilter]);

  if (!data) return null;

  const handleExportCsv = () => {
    const headers = ['id', 'name', 'category', 'municipality', 'confidence_tier', 'geometry_precision', 'cutoff_date', 'source_ids', 'source_notes'];
    const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const rows = filtered.map((f) => {
      const p = f.properties;
      return [
        p.id,
        p.name,
        p.category,
        p.municipality,
        p.confidence_tier,
        p.geometry_precision,
        p.cutoff_date,
        p.source_ids.join('|'),
        p.source_notes,
      ]
        .map(esc)
        .join(',');
    });
    downloadBlob([headers.join(','), ...rows].join('\n'), 'pereira-dosquebradas-audit-export.csv', 'text/csv;charset=utf-8');
  };

  const handleExportGeoJson = () => {
    const fc = { type: 'FeatureCollection', name: 'filtered_atlas_export', features: filtered };
    downloadBlob(JSON.stringify(fc, null, 2), 'pereira-dosquebradas-audit-export.geojson', 'application/geo+json');
  };

  const tierCounts = allFeatures.reduce<Record<string, number>>((acc, f) => {
    acc[f.properties.confidence_tier] = (acc[f.properties.confidence_tier] ?? 0) + 1;
    return acc;
  }, {});

  return (
    <div className="panel-scroll-view" id="audit-panel">
      <div className="panel-inner">
        <EvidenceSwitch />
        <div className="section-hero">
          <h1>
            {lang === 'en' ? 'Provenance Audit Table & Source Registry' : 'Tabla de auditoría y registro de fuentes'}
          </h1>
          <p>
            {lang === 'en'
              ? `Inspect, filter, and export all ${allFeatures.length.toLocaleString()} provenance-linked records and ${data.sources.sources.length} canonical sources with intact source_ids, cutoff_dates, and SHA-256 checksums.`
              : `Inspecciona, filtra y exporta los ${allFeatures.length.toLocaleString()} registros con trazabilidad y ${data.sources.sources.length} fuentes canónicas con source_ids, fechas de corte y sumas SHA-256.`}
          </p>
        </div>

        {/* Confidence Tier Distribution */}
        <div className="chip-row">
          {Object.entries(tierCounts).map(([tier, cnt]) => (
            <button
              key={tier}
              type="button"
              className={`badge badge-${tier}`}
              style={{ cursor: 'pointer', padding: '5px 9px', outline: tierFilter === tier ? '2px solid #131A22' : 'none' }}
              onClick={() => setTierFilter((cur) => (cur === tier ? 'all' : tier))}
            >
              {TIER_LABELS[tier as keyof typeof TIER_LABELS]?.[lang] ?? tier}: {cnt}
            </button>
          ))}
        </div>

        {/* Sub-view switcher */}
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
          <div className="chip-row">
            <button type="button" className={`chip-btn ${view === 'features' ? 'active' : ''}`} onClick={() => setView('features')}>
              {lang === 'en' ? `Records (${filtered.length})` : `Registros (${filtered.length})`}
            </button>
            <button type="button" className={`chip-btn ${view === 'sources' ? 'active' : ''}`} onClick={() => setView('sources')}>
              {lang === 'en' ? `Canonical Sources (${data.sources.sources.length})` : `Fuentes canónicas (${data.sources.sources.length})`}
            </button>
          </div>
          {view === 'features' && (
            <div style={{ display: 'flex', gap: 8 }}>
              <button type="button" className="btn-outline" onClick={handleExportCsv}>
                <Download size={14} /> {t.downloadCsv}
              </button>
              <button type="button" className="btn-primary" onClick={handleExportGeoJson}>
                <Download size={14} /> {t.downloadGeoJson}
              </button>
            </div>
          )}
        </div>

        {view === 'features' ? (
          <>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              <input
                type="search"
                className="search-input"
                placeholder={t.searchPlaceholder}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
              <select className="filter-select" value={muniFilter} onChange={(e) => setMuniFilter(e.target.value)} aria-label="Filter municipality">
                <option value="all">{t.allMunicipalities}</option>
                <option value="Pereira">Pereira</option>
                <option value="Dosquebradas">Dosquebradas</option>
                <option value="Regional">Regional</option>
              </select>
              <select className="filter-select" value={tierFilter} onChange={(e) => setTierFilter(e.target.value)} aria-label="Filter confidence tier">
                <option value="all">{t.allTiers}</option>
                <option value="verified_official">verified_official</option>
                <option value="satellite_unvalidated">satellite_unvalidated</option>
                <option value="citizen_reported">citizen_reported</option>
                <option value="approximate_digitized">approximate_digitized</option>
                <option value="unverified_gap">unverified_gap</option>
                <option value="scientific_hypothesis">scientific_hypothesis</option>
              </select>
            </div>

            <div className="table-scroll">
              <table className="audit-table">
                <thead>
                  <tr>
                    <th>ID</th>
                    <th>Name</th>
                    <th>Muni</th>
                    <th>Confidence</th>
                    <th>Precision</th>
                    <th>Cutoff</th>
                    <th>Sources</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.slice(0, 120).map((f) => {
                    const p = f.properties;
                    const flagged = ['approximate_digitized', 'unverified_gap', 'scientific_hypothesis'].includes(p.confidence_tier);
                    const isPoint = f.geometry && f.geometry.type === 'Point';
                    const pt = isPoint ? (f.geometry!.coordinates as number[]) : null;
                    return (
                      <tr key={p.id} className={flagged ? 'is-flagged' : ''}>
                        <td className="mono" style={{ fontSize: '0.72rem', whiteSpace: 'nowrap' }}>{p.id}</td>
                        <td style={{ fontWeight: 500, maxWidth: 260 }}>{p.name}</td>
                        <td>{p.municipality}</td>
                        <td>
                          <span className={`badge badge-${p.confidence_tier}`}>
                            {p.confidence_tier}
                          </span>
                        </td>
                        <td className="mono" style={{ fontSize: '0.72rem' }}>{p.geometry_precision}</td>
                        <td className="mono" style={{ fontSize: '0.72rem', whiteSpace: 'nowrap' }}>{p.cutoff_date}</td>
                        <td className="mono" style={{ fontSize: '0.72rem' }}>{p.source_ids.join(', ')}</td>
                        <td style={{ whiteSpace: 'nowrap' }}>
                          <div style={{ display: 'flex', gap: 5 }}>
                            <button type="button" className="verify-btn" onClick={() => setSelectedFeature(f)}>
                              <ShieldCheck size={11} />
                            </button>
                            {pt && (
                              <button
                                type="button"
                                className="verify-btn"
                                onClick={() => flyToOnMap(pt[0], pt[1], 14.2, p.confidence_tier === 'scientific_hypothesis')}
                                title={t.locateOnMap}
                              >
                                <MapPin size={11} />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {filtered.length > 120 && (
              <p style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                {lang === 'en'
                  ? `Showing first 120 of ${filtered.length} matching records. CSV/GeoJSON export includes ALL ${filtered.length} filtered records.`
                  : `Mostrando los primeros 120 de ${filtered.length} registros. La exportación CSV/GeoJSON incluye TODOS los ${filtered.length}.`}
              </p>
            )}
          </>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {data.sources.sources.map((s) => (
              <div key={s.source_id} className="card" style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 5 }}>
                <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: 6, alignItems: 'center' }}>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
                    <span className="mono" style={{ fontWeight: 700, color: 'var(--accent-geo)', fontSize: '0.8rem' }}>{s.source_id}</span>
                    <span className={`badge badge-${s.confidence_tier}`}>{s.confidence_tier}</span>
                  </div>
                  <span className="mono" style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
                    {t.cutoffDate}: {s.cutoff_date}
                  </span>
                </div>
                <strong style={{ fontSize: '0.92rem' }}>{s.title}</strong>
                <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                  {s.publisher} · {s.license} · {s.spatial_precision}
                </div>
                <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>{s.notes}</p>
                {s.sha256 && (
                  <div className="mono" style={{ fontSize: '0.66rem', color: 'var(--text-muted)', wordBreak: 'break-all' }}>
                    SHA-256: {s.sha256}
                  </div>
                )}
                <div>
                  <a href={s.url} target="_blank" rel="noreferrer" style={{ fontSize: '0.76rem', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    {t.openOriginal} <ExternalLink size={11} />
                  </a>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
