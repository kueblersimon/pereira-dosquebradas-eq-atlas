import React, { useState } from 'react';
import { AlertTriangle, ExternalLink, MapPinOff, ShieldCheck, Sparkles, X } from 'lucide-react';
import { useAtlas } from '../context/AppContext';
import { explain } from '../lib/explain';
import { NewsItem, PressCounts } from './NewsReportsCard';
import { PRECISION_LABELS, TIER_LABELS, TIER_MEANING, UI_TEXT } from '../i18n/translations';

const LOOKED: Record<string, { en: string; es: string }> = {
  ground: { en: 'people on the ground', es: 'personas en el lugar' },
  igac: { en: 'geographic institute', es: 'instituto geográfico' },
  computer: { en: 'computer, from space', es: 'computador, desde el espacio' },
  experts: { en: 'experts, from space', es: 'expertos, desde el espacio' },
};

export const ProvenanceDrawer: React.FC = () => {
  const { selectedFeature, setSelectedFeature, lang, sourceMap, openVerifySources, data } = useAtlas();
  const [expanded, setExpanded] = useState(false);

  if (!selectedFeature) return null;
  const p = selectedFeature.properties;
  const t = UI_TEXT[lang];
  const plain = explain(selectedFeature, lang, data);
  const displayName = lang === 'es' && p.name_es ? p.name_es : p.name;

  // Lookup correlated microzone if impact point carries microzone_id
  const microzoneId = typeof p.microzone_id === 'string' ? p.microzone_id : null;
  const microzone = microzoneId
    ? [...(data?.microzonationPereira.features ?? []), ...(data?.microzonationDosquebradas.features ?? [])].find(
        (f) => f.properties.id === microzoneId
      )
    : null;

  // A joined square can hold visits, areas of unknown method and pictures from space: say which
  const lookers = p.category === 'all_damage' && Array.isArray(p.looked_by) ? (p.looked_by as string[]) : [];
  const pick = (en: [string, string], es: [string, string]) => (lang === 'en' ? en : es);
  const joined = lookers.every((k) => k === 'computer' || k === 'experts') ? null
    : !lookers.includes('ground') ? pick(['Method not stated', 'The geographic institute does not say how it marked these areas.'], ['Método no indicado', 'El instituto geográfico no dice cómo marcó estas áreas.'])
      : lookers.length > 1 ? pick(['Several sources', 'Somebody went there. Other sources add what they recorded.'], ['Varias fuentes', 'Alguien estuvo allí. Otras fuentes suman lo que registraron.'])
        : pick(['Seen on site', 'Seen by city inspectors or the gas company. No other source covers this square.'], ['Visto en el lugar', 'Visto por inspectores de la ciudad o la empresa de gas. Ninguna otra fuente cubre este cuadro.']);
  const isHyp = p.confidence_tier === 'scientific_hypothesis';
  const isGap = p.confidence_tier === 'unverified_gap';

  const coords =
    selectedFeature.geometry && selectedFeature.geometry.type === 'Point'
      ? (selectedFeature.geometry.coordinates as number[])
      : null;

  const damageCounts = p.damage_counts as { copernicus?: number; sertit?: number; ciudadanos?: number; total?: number } | undefined;
  const spectral = p.spectral as { To?: number; Tc?: number; TL?: number; Fa?: number; Fv?: number; plateau_g?: number; note?: string } | null | undefined;

  return (
    <>
      <div className="provenance-backdrop" onClick={() => setSelectedFeature(null)} />
      <aside
        id="provenance-drawer"
        className={`provenance-drawer ${expanded ? 'expanded' : ''}`}
        role="dialog"
        aria-label={displayName}
      >
        <button
          type="button"
          className="drawer-handle-area"
          onClick={() => setExpanded((e) => !e)}
          aria-label={expanded ? 'Collapse drawer' : 'Expand drawer'}
        >
          <span className="drawer-handle-bar" />
        </button>

        <div className="drawer-header">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6, minWidth: 0 }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
              <span className={`badge badge-${joined ? 'neutral' : p.confidence_tier}`}>
                {isHyp && <Sparkles size={10} />}
                {isGap && <AlertTriangle size={10} />}
                {!isHyp && !isGap && p.confidence_tier === 'verified_official' && <ShieldCheck size={10} />}
                {joined ? joined[0] : TIER_LABELS[p.confidence_tier]?.[lang] ?? p.confidence_tier}
              </span>
            </div>
            <h3 style={{ fontSize: '1.16rem', lineHeight: 1.22 }}>{plain?.title ?? displayName}</h3>
          </div>

          <button
            id="close-provenance-drawer"
            type="button"
            className="icon-btn"
            onClick={() => setSelectedFeature(null)}
            aria-label={t.close}
          >
            <X size={16} />
          </button>
        </div>

        <div className="drawer-body">
          {plain && <p className="drawer-plain">{plain.text}</p>}
          <p className="drawer-trust">{joined ? joined[1] : TIER_MEANING[p.confidence_tier]?.[lang]}</p>
          {p.category === 'news_report' && data && (
            <>
              <ul className="news-list">
                {data.newsList.reports.filter((r) => (p.reports as string[]).includes(r.id)).map((r) => (
                  <NewsItem key={r.id} report={r} url={sourceMap[r.source]?.url} lang={lang} />
                ))}
              </ul>
              <PressCounts items={data.pressInventory.items.filter((i) => (p.press_codes as string[]).includes(i.code))} url={sourceMap['SRC-017']?.url} lang={lang} />
            </>
          )}
          {isHyp && (
            <div className="banner-hypothesis" style={{ padding: '10px 12px' }}>
              <strong style={{ fontSize: '0.78rem', color: 'var(--tier-hypothesis)' }}>
                {lang === 'en' ? 'Speculative Scientific Hypothesis — Not Official Fact' : 'Hipótesis científica especulativa — No es hecho oficial'}
              </strong>
              <p style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                {lang === 'en' ? String(p.summary_en ?? '') : String(p.summary_es ?? '')}
              </p>
              {Boolean(p.verification_test_en) && (
                <p style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', marginTop: 4 }}>
                  <strong>{lang === 'en' ? 'How to test/falsify:' : 'Cómo probar/falsificar:'}</strong>{' '}
                  {lang === 'en' ? String(p.verification_test_en) : String(p.verification_test_es)}
                </p>
              )}
            </div>
          )}

          {p.geometry_precision === 'missing_geometry' && (
            <div className="gap-box" style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
              <MapPinOff size={16} style={{ flexShrink: 0, marginTop: 2 }} />
              <span>{t.noCoordinatesNotice}</span>
            </div>
          )}

          <details className="tech-details">
            <summary>{lang === 'en' ? 'Technical details and limits' : 'Detalles técnicos y límites'}</summary>
            <div className="tech-body">
          <div className="mono" style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
            {displayName}
            <br />
            {p.id} · {p.municipality}
            {coords ? ` · ${coords[1].toFixed(5)}°, ${coords[0].toFixed(5)}°` : ''}
            <br />
            {t.geometryPrecision}: {PRECISION_LABELS[p.geometry_precision]?.[lang] ?? p.geometry_precision}
          </div>

          <div className="drawer-kv-grid">
            <div className="drawer-kv">
              <div className="drawer-kv-label">{t.cutoffDate}</div>
              <div className="drawer-kv-val mono">{p.cutoff_date}</div>
            </div>
            <div className="drawer-kv">
              <div className="drawer-kv-label">{lang === 'en' ? 'Category' : 'Categoría'}</div>
              <div className="drawer-kv-val mono">{p.category}</div>
            </div>
            {Boolean(p.severity) && (
              <div className="drawer-kv">
                <div className="drawer-kv-label">{lang === 'en' ? 'Severity / Status' : 'Severidad / Estado'}</div>
                <div className="drawer-kv-val">{String(p.severity)}</div>
              </div>
            )}
            {Boolean(p.damage_status) && (
              <div className="drawer-kv">
                <div className="drawer-kv-label">{lang === 'en' ? 'Damage Status' : 'Estado físico'}</div>
                <div className="drawer-kv-val">{String(p.damage_status)}</div>
              </div>
            )}
            {Boolean(p.enrolled_students) && (
              <div className="drawer-kv">
                <div className="drawer-kv-label">{lang === 'en' ? 'Enrolled Students' : 'Matrícula'}</div>
                <div className="drawer-kv-val mono">{Number(p.enrolled_students).toLocaleString()}</div>
              </div>
            )}
            {p.category === 'comuna' && Boolean(p.building_footprints) && (
              <div className="drawer-kv">
                <div className="drawer-kv-label">{lang === 'en' ? 'Buildings (footprints)' : 'Edificios (huellas)'}</div>
                <div className="drawer-kv-val mono">{Number(p.building_footprints).toLocaleString()}</div>
              </div>
            )}
            {p.category === 'comuna' && (
              <div className="drawer-kv">
                <div className="drawer-kv-label">{lang === 'en' ? 'Damage per 1,000' : 'Daño por 1.000'}</div>
                <div className="drawer-kv-val mono">{typeof p.copernicus_per_1000 === 'number' ? p.copernicus_per_1000 : lang === 'en' ? 'not assessed' : 'sin evaluar'}</div>
              </div>
            )}
            {(p.category === 'exposure_grid' || p.category === 'wide_damage') && (
              <div className="drawer-kv">
                <div className="drawer-kv-label">{lang === 'en' ? 'Damage per 1,000' : 'Daño por 1.000'}</div>
                <div className="drawer-kv-val mono">{typeof p.per_1000 === 'number' ? p.per_1000 : lang === 'en' ? 'not assessed' : 'sin evaluar'}</div>
              </div>
            )}
            {p.category === 'all_damage' && (
              <>
                <div className="drawer-kv">
                  <div className="drawer-kv-label">{lang === 'en' ? 'Buildings in this square' : 'Edificios en este cuadro'}</div>
                  <div className="drawer-kv-val mono">{Number(p.buildings ?? 0).toLocaleString()}</div>
                </div>
                <div className="drawer-kv">
                  <div className="drawer-kv-label">{lang === 'en' ? 'Sources that looked here' : 'Fuentes que miraron aquí'}</div>
                  <div className="drawer-kv-val">{(Array.isArray(p.looked_by) ? p.looked_by as string[] : []).map((k) => LOOKED[k]?.[lang] ?? k).join(', ') || '—'}</div>
                </div>
              </>
            )}
            {typeof p.buildings_not_assessed === 'number' && (
              <div className="drawer-kv">
                <div className="drawer-kv-label">{lang === 'en' ? 'Buildings not assessed' : 'Edificios sin evaluar'}</div>
                <div className="drawer-kv-val mono">{Number(p.buildings_not_assessed).toLocaleString()} / {Number(p.buildings_total).toLocaleString()}</div>
              </div>
            )}
            {p.catalog === 'gem_active' && (
              <>
                <div className="drawer-kv">
                  <div className="drawer-kv-label">{lang === 'en' ? 'Movement / rate' : 'Movimiento / tasa'}</div>
                  <div className="drawer-kv-val mono">{String(p.slip_type ?? '—')} / {p.slip_rate_mm_yr == null ? '—' : `${p.slip_rate_mm_yr} mm/yr`}</div>
                </div>
                <div className="drawer-kv">
                  <div className="drawer-kv-label">{lang === 'en' ? 'Tilt / lower end' : 'Inclinación / base'}</div>
                  <div className="drawer-kv-val mono">{p.dip_deg == null ? '—' : `${p.dip_deg}° ${p.dip_dir}`} / {p.lower_depth_km == null ? '—' : `${p.lower_depth_km} km`}</div>
                </div>
                <div className="drawer-kv">
                  <div className="drawer-kv-label">{lang === 'en' ? 'Tilt in the USGS report of 2000' : 'Inclinación en el informe del USGS de 2000'}</div>
                  <div className="drawer-kv-val">{String(lang === 'en' ? p.report_tilt_en : p.report_tilt_es)}</div>
                </div>
              </>
            )}
            {Boolean(p.fault_type) && (
              <div className="drawer-kv">
                <div className="drawer-kv-label">{lang === 'en' ? 'Type in the atlas' : 'Tipo en el atlas'}</div>
                <div className="drawer-kv-val">{String(p.fault_type)}</div>
              </div>
            )}
            {p.category === 'geology' && (
              <>
                <div className="drawer-kv">
                  <div className="drawer-kv-label">{lang === 'en' ? 'Symbol / age' : 'Símbolo / edad'}</div>
                  <div className="drawer-kv-val">{String(p.symbol)} / {String(p.age ?? '—')}</div>
                </div>
                <div className="drawer-kv">
                  <div className="drawer-kv-label">{lang === 'en' ? 'Unit' : 'Unidad'}</div>
                  <div className="drawer-kv-val">{String(p.unit ?? '—')}</div>
                </div>
                <div className="drawer-kv" style={{ gridColumn: '1 / -1' }}>
                  <div className="drawer-kv-label">{lang === 'en' ? 'Description (original)' : 'Descripción'}</div>
                  <div className="drawer-kv-val">{String(p.description)}</div>
                </div>
              </>
            )}
            {p.category === 'felt_intensity' && (
              <div className="drawer-kv">
                <div className="drawer-kv-label">{lang === 'en' ? 'Responses' : 'Respuestas'}</div>
                <div className="drawer-kv-val mono">{String(p.nresp)}</div>
              </div>
            )}
            {Array.isArray(p.shakemap_flags) && p.shakemap_flags.length > 0 && (
              <div className="drawer-kv">
                <div className="drawer-kv-label">{lang === 'en' ? 'USGS flag' : 'Marca del USGS'}</div>
                <div className="drawer-kv-val mono">{(p.shakemap_flags as string[]).join(', ')}</div>
              </div>
            )}
            {Boolean(p.channel_max_pga_pct_g) && (
              <div className="drawer-kv">
                <div className="drawer-kv-label">Peak PGA / Sa(0.3s)</div>
                <div className="drawer-kv-val mono">
                  {String(p.channel_max_pga_pct_g)}%g / {String(p.sa_0p3_pct_g ?? '—')}%g
                </div>
              </div>
            )}
            {Boolean(p.sa_1p0_pct_g) && (
              <div className="drawer-kv">
                <div className="drawer-kv-label">Sa(1.0s) / PGV</div>
                <div className="drawer-kv-val mono">
                  {String(p.sa_1p0_pct_g)}%g / {String(p.channel_max_pgv_cm_s ?? '—')} cm/s
                </div>
              </div>
            )}
            {Boolean(p.dataset) && (
              <div className="drawer-kv">
                <div className="drawer-kv-label">Dataset</div>
                <div className="drawer-kv-val mono">{String(p.dataset)}</div>
              </div>
            )}
          </div>

          {damageCounts && (
            <div className="card" style={{ padding: 11, background: 'var(--bg-elevated)' }}>
              <div className="mono" style={{ fontSize: '0.66rem', color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: 6 }}>
                {lang === 'en' ? 'Cross-Correlated Points Inside Polygon' : 'Puntos cruzados dentro del polígono'}
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem' }}>
                <span>Copernicus: <strong className="mono">{damageCounts.copernicus ?? 0}</strong></span>
                <span>SERTIT: <strong className="mono">{damageCounts.sertit ?? 0}</strong></span>
                <span>ChatMap: <strong className="mono">{damageCounts.ciudadanos ?? 0}</strong></span>
              </div>
            </div>
          )}

          {spectral && (
            <div className="card" style={{ padding: 11, background: 'var(--accent-geo-soft)', borderColor: 'rgba(14,107,168,0.25)' }}>
              <div className="mono" style={{ fontSize: '0.66rem', color: 'var(--accent-geo)', textTransform: 'uppercase', marginBottom: 5 }}>
                {lang === 'en' ? 'Spectral Design Parameters (β = 5%)' : 'Parámetros espectrales de diseño (β = 5%)'}
              </div>
              <div className="mono" style={{ fontSize: '0.78rem', display: 'flex', flexWrap: 'wrap', gap: '6px 14px' }}>
                <span>T₀={spectral.To}s</span>
                <span>Tc={spectral.Tc}s</span>
                <span>TL={spectral.TL}s</span>
                <span>Fa={spectral.Fa}</span>
                <span>Fv={spectral.Fv}</span>
                <span>Sa_max={spectral.plateau_g}g</span>
              </div>
              {spectral.note && <p style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', marginTop: 4 }}>{spectral.note}</p>}
            </div>
          )}

          {Boolean(p.soil_summary_en) && (
            <p style={{ fontSize: '0.83rem', color: 'var(--text-secondary)' }}>
              {lang === 'en' ? String(p.soil_summary_en) : String(p.soil_summary_es)}
            </p>
          )}

          {microzone && (
            <div className="card" style={{ padding: 10, background: 'var(--bg-elevated)' }}>
              <div className="mono" style={{ fontSize: '0.64rem', color: 'var(--text-muted)', textTransform: 'uppercase' }}>
                {t.microzoneCorrelation}
              </div>
              <div style={{ fontSize: '0.84rem', fontWeight: 600, marginTop: 2 }}>{microzone.properties.name}</div>
              <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', marginTop: 2 }}>
                {String(microzone.properties.vs_note ?? '')}
              </div>
            </div>
          )}

          <div className="caveat-box">
            <strong style={{ display: 'block', fontSize: '0.72rem', textTransform: 'uppercase', marginBottom: 3 }}>
              {t.caveatLabel}
            </strong>
            {p.source_notes}
          </div>
            </div>
          </details>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span className="mono" style={{ fontSize: '0.68rem', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
                {t.provenanceSources} ({p.source_ids.length})
              </span>
              <button type="button" className="verify-btn" onClick={() => openVerifySources(p.source_ids)}>
                <ShieldCheck size={12} />
                {t.verifySource}
              </button>
            </div>

            {p.source_ids.map((sid) => {
              const s = sourceMap[sid];
              if (!s) return null;
              return (
                <div key={sid} className="source-cite-card">
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                    <span className="mono" style={{ fontSize: '0.68rem', fontWeight: 600, color: 'var(--accent-geo)' }}>
                      {sid}
                    </span>
                    <span className="mono" style={{ fontSize: '0.64rem', color: 'var(--text-muted)' }}>
                      {s.cutoff_date}
                    </span>
                  </div>
                  <h4>{s.title}</h4>
                  <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>{s.publisher}</div>
                  {s.sha256 && (
                    <div className="mono" style={{ fontSize: '0.62rem', color: 'var(--text-muted)' }}>
                      sha256: {s.sha256.slice(0, 16)}…
                    </div>
                  )}
                  <a
                    href={s.url}
                    target="_blank"
                    rel="noreferrer"
                    style={{ fontSize: '0.72rem', display: 'inline-flex', alignItems: 'center', gap: 4, marginTop: 2 }}
                  >
                    {t.openOriginal} <ExternalLink size={11} />
                  </a>
                </div>
              );
            })}
          </div>
        </div>
      </aside>
    </>
  );
};
