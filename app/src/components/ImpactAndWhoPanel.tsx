import React, { useEffect, useState } from 'react';
import { MapPinOff, Pause, Play, ShieldCheck } from 'lucide-react';
import { useAtlas } from '../context/AppContext';
import { UI_TEXT } from '../i18n/translations';
import { DataAsymmetryBanner } from './DataAsymmetryBanner';

export const ImpactAndWhoPanel: React.FC = () => {
  const { data, lang, openVerifySources } = useAtlas();
  const t = UI_TEXT[lang];
  const [dayIdx, setDayIdx] = useState(31);
  const [playing, setPlaying] = useState(false);

  const series = data?.municipalComparison.rud_daily_series ?? [];
  const maxIdx = Math.max(0, series.length - 1);

  useEffect(() => {
    if (!playing || series.length === 0) return;
    const timer = window.setInterval(() => {
      setDayIdx((i) => {
        if (i >= maxIdx) {
          setPlaying(false);
          return maxIdx;
        }
        return i + 1;
      });
    }, 180);
    return () => window.clearInterval(timer);
  }, [playing, maxIdx, series.length]);

  if (!data) return null;
  const per = data.municipalComparison.municipalities.Pereira;
  const dq = data.municipalComparison.municipalities.Dosquebradas;
  const fas = data.municipalComparison.fasecolda_national_dec2_2026;
  const curDay = series[Math.min(dayIdx, maxIdx)];
  const emsrTable = data.eventSummary.national_context.emsr916_comparison_table;

  // RUD chart geometry
  const W = 680;
  const H = 220;
  const pad = { l: 54, r: 20, t: 18, b: 34 };
  const pw = W - pad.l - pad.r;
  const ph = H - pad.t - pad.b;
  const maxFam = Math.max(1, ...series.map((d) => d.pereira_familias));
  const rx = (i: number) => pad.l + (i / Math.max(1, maxIdx)) * pw;
  const ry = (v: number) => pad.t + ph - (v / maxFam) * ph;

  const perPath = series
    .slice(0, dayIdx + 1)
    .map((d, i) => `${i === 0 ? 'M' : 'L'} ${rx(i).toFixed(1)} ${ry(d.pereira_familias).toFixed(1)}`)
    .join(' ');
  const dqPath = series
    .slice(0, dayIdx + 1)
    .map((d, i) => `${i === 0 ? 'M' : 'L'} ${rx(i).toFixed(1)} ${ry(d.dosq_familias).toFixed(1)}`)
    .join(' ');

  return (
    <div className="panel-scroll-view" id="impact-panel">
      <div className="panel-inner">
        <div className="section-hero">
          <h1>
            {lang === 'en'
              ? 'Who Is Affected — And Where Data Leaves Gaps'
              : 'Quiénes fueron afectados — y dónde faltan datos'}
          </h1>
          <p>
            {lang === 'en'
              ? 'Cross-referencing UNGRD/RUD household registrations (through Sept 17, 2026), DANE 2026 populations, MEN/SISE school collapses, and Fasecolda private insurance payouts (cutoff Dec 2, 2026).'
              : 'Cruce entre registros familiares RUD/UNGRD (corte 17 sep. 2026), proyecciones DANE 2026, colegios MEN/SISE y desembolsos de aseguradoras Fasecolda (corte 2 dic. 2026).'}
          </p>
        </div>

        {/* KPI strip */}
        <div className="grid-4">
          <div className="kpi-card">
            <span className="kpi-label">Pereira RUD ({per.rud_pct_population}%)</span>
            <span className="kpi-value mono">{per.rud_personas.toLocaleString()}</span>
            <span className="kpi-note">{per.rud_familias.toLocaleString()} {lang === 'en' ? 'families' : 'familias'} / {per.population_2026_dane.toLocaleString()} hab.</span>
          </div>
          <div className="kpi-card">
            <span className="kpi-label">Dosquebradas RUD ({dq.rud_pct_population}%)</span>
            <span className="kpi-value mono">{dq.rud_personas.toLocaleString()}</span>
            <span className="kpi-note">{dq.rud_familias.toLocaleString()} {lang === 'en' ? 'families' : 'familias'} / {dq.population_2026_dane.toLocaleString()} hab.</span>
          </div>
          <div className="kpi-card">
            <span className="kpi-label">Fasecolda #1 &amp; #3</span>
            <span className="kpi-value mono">$1.06T</span>
            <span className="kpi-note">COP · Pereira $841.4B + Dosq $219.7B</span>
          </div>
          <div className="kpi-card">
            <span className="kpi-label">{lang === 'en' ? 'RUD Unusable Homes' : 'Viviendas no habitables/dest.'}</span>
            <span className="kpi-value mono">{(per.rud_viv_destruidas + per.rud_nohabitables + dq.rud_unusable_total).toLocaleString()}</span>
            <span className="kpi-note">Pereira {(per.rud_viv_destruidas + per.rud_nohabitables).toLocaleString()} · Dosq {dq.rud_unusable_total.toLocaleString()}</span>
          </div>
        </div>

        {/* Satellite Asymmetry Banner */}
        <DataAsymmetryBanner />

        {/* Animated 32-Day RUD Surge Scrubber */}
        <div className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">
                {lang === 'en'
                  ? '32-Day Official Registry Surge (UNGRD RUD: Aug 16 – Sep 17, 2026)'
                  : 'Evolución en 32 días del registro oficial (RUD: 16 ago – 17 sep 2026)'}
              </h2>
              <p className="card-subtitle">
                {lang === 'en'
                  ? 'RUD measures administrative intake speed, NOT instantaneous damage. Play or drag to watch registrations climb.'
                  : 'El RUD mide velocidad de inscripción administrativa, NO daño instantáneo. Reproduce o desliza para ver el avance.'}
              </p>
            </div>
            <button type="button" className="verify-btn" onClick={() => openVerifySources(['SRC-008'])}>
              <ShieldCheck size={12} /> {t.verifySource}
            </button>
          </div>

          <svg
            viewBox={`0 0 ${W} ${H}`}
            style={{ width: '100%', height: 'auto', display: 'block', background: '#FAF9F6', borderRadius: 8, border: '1px solid var(--border-light)' }}
            role="img"
            aria-label="RUD daily registered families time series"
          >
            {[0, 15000, 30000, 45000].map((v) => (
              <g key={v}>
                <line x1={pad.l} y1={ry(v)} x2={W - pad.r} y2={ry(v)} stroke="#E2DDD3" strokeWidth="1" />
                <text x={pad.l - 7} y={ry(v) + 3.5} textAnchor="end" fontSize="9.5" fontFamily="IBM Plex Mono" fill="#64748B">
                  {(v / 1000).toFixed(0)}k
                </text>
              </g>
            ))}

            {/* Date ticks */}
            {[0, Math.floor(maxIdx / 2), maxIdx].map((i) => (
              <text key={i} x={rx(i)} y={H - 10} textAnchor={i === 0 ? 'start' : i === maxIdx ? 'end' : 'middle'} fontSize="9" fontFamily="IBM Plex Mono" fill="#64748B">
                {series[i]?.date.slice(5)}
              </text>
            ))}

            {/* Faded full reference */}
            <path d={series.map((d, i) => `${i === 0 ? 'M' : 'L'} ${rx(i).toFixed(1)} ${ry(d.pereira_familias).toFixed(1)}`).join(' ')} fill="none" stroke="#C83E2B" strokeWidth="1.2" opacity="0.2" />
            <path d={series.map((d, i) => `${i === 0 ? 'M' : 'L'} ${rx(i).toFixed(1)} ${ry(d.dosq_familias).toFixed(1)}`).join(' ')} fill="none" stroke="#0E6BA8" strokeWidth="1.2" opacity="0.2" />

            {/* Animated active curves */}
            {perPath && <path d={perPath} fill="none" stroke="#C83E2B" strokeWidth="2.8" />}
            {dqPath && <path d={dqPath} fill="none" stroke="#0E6BA8" strokeWidth="2.8" />}

            {/* Active cursor */}
            {curDay && (
              <g>
                <line x1={rx(dayIdx)} y1={pad.t} x2={rx(dayIdx)} y2={H - pad.b} stroke="#131A22" strokeWidth="1" strokeDasharray="3 3" />
                <circle cx={rx(dayIdx)} cy={ry(curDay.pereira_familias)} r="5" fill="#C83E2B" stroke="#fff" strokeWidth="1.5" />
                <circle cx={rx(dayIdx)} cy={ry(curDay.dosq_familias)} r="5" fill="#0E6BA8" stroke="#fff" strokeWidth="1.5" />
              </g>
            )}
          </svg>

          <div className="playback-bar" style={{ marginTop: 10 }}>
            <button
              type="button"
              className="btn-primary"
              style={{ minHeight: 34, padding: '4px 12px', fontSize: '0.75rem' }}
              onClick={() => {
                if (dayIdx >= maxIdx) setDayIdx(0);
                setPlaying((p) => !p);
              }}
            >
              {playing ? <Pause size={13} /> : <Play size={13} />}
              {playing ? (lang === 'en' ? 'Pause' : 'Pausa') : (lang === 'en' ? 'Play Surge' : 'Reproducir')}
            </button>
            <input
              type="range"
              min={0}
              max={maxIdx}
              value={dayIdx}
              onChange={(e) => {
                setPlaying(false);
                setDayIdx(Number(e.target.value));
              }}
              aria-label="RUD date scrubber"
            />
            <span className="mono" style={{ fontSize: '0.72rem', fontWeight: 600 }}>
              {curDay?.date}
            </span>
          </div>

          {curDay && (
            <div className="grid-2" style={{ marginTop: 10 }}>
              <div className="drawer-kv" style={{ borderLeft: '3px solid #C83E2B' }}>
                <div className="drawer-kv-label">Pereira · {curDay.date}</div>
                <div className="drawer-kv-val mono">
                  {curDay.pereira_familias.toLocaleString()} fam · {curDay.pereira_personas.toLocaleString()} pers
                </div>
                <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                  {curDay.pereira_destruidas.toLocaleString()} destroyed · {curDay.pereira_nohabitables.toLocaleString()} uninhabitable
                </div>
              </div>
              <div className="drawer-kv" style={{ borderLeft: '3px solid #0E6BA8' }}>
                <div className="drawer-kv-label">Dosquebradas · {curDay.date}</div>
                <div className="drawer-kv-val mono">
                  {curDay.dosq_familias.toLocaleString()} fam · {curDay.dosq_personas.toLocaleString()} pers
                </div>
                <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                  {curDay.dosq_destruidas.toLocaleString()} destroyed · {curDay.dosq_nohabitables.toLocaleString()} uninhabitable
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Two-column: Fasecolda Insurance Gap + Javeriana Damage Density */}
        <div className="grid-2">
          <div className="card">
            <div className="card-header">
              <div>
                <h2 className="card-title">
                  {lang === 'en' ? 'Private Insurance Payouts (Top Cities, COP)' : 'Pagos de aseguradoras (ciudades líder, COP)'}
                </h2>
                <p className="card-subtitle">
                  {lang === 'en'
                    ? `Fasecolda COM-16B (Dec 2, 2026): Risaralda = $${fas.risaralda_payouts_cop_trillions}T (${fas.risaralda_share_pct}% of Colombia).`
                    : `Fasecolda COM-16B (2 dic 2026): Risaralda = $${fas.risaralda_payouts_cop_trillions} B (${fas.risaralda_share_pct}% del país).`}
                </p>
              </div>
              <button type="button" className="verify-btn" onClick={() => openVerifySources(['SRC-014'])}>
                <ShieldCheck size={12} /> {t.verifySource}
              </button>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
              {fas.top_cities_cop_billions.map((c) => {
                const isFocus = c.city === 'Pereira' || c.city === 'Dosquebradas';
                const pct = (c.amount / 850) * 100;
                return (
                  <div key={c.city} style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem' }}>
                      <span style={{ fontWeight: isFocus ? 700 : 500, color: isFocus ? 'var(--text-primary)' : 'var(--text-secondary)' }}>
                        {c.city}
                      </span>
                      <span className="mono" style={{ fontWeight: isFocus ? 700 : 500 }}>
                        ${c.amount.toFixed(1)}B <span style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>(+${c.weekly.toFixed(1)}B/wk)</span>
                      </span>
                    </div>
                    <div style={{ height: 8, background: 'var(--bg-subtle)', borderRadius: 99, overflow: 'hidden' }}>
                      <div
                        style={{
                          width: `${pct}%`,
                          height: '100%',
                          background: c.city === 'Pereira' ? '#C83E2B' : c.city === 'Dosquebradas' ? '#0E6BA8' : '#94A3B8',
                          borderRadius: 99,
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
            <p style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: 10 }}>
              {lang === 'en' ? fas.note_en : fas.note_es}
            </p>
          </div>

          <div className="card">
            <div className="card-header">
              <div>
                <h2 className="card-title">
                  {lang === 'en' ? 'Satellite Damage Rate (per 10,000 hab.)' : 'Tasa de daño satelital (por 10.000 hab.)'}
                </h2>
                <p className="card-subtitle">
                  {lang === 'en'
                    ? 'Javeriana Cali Table 2 (Copernicus EMSR916) — why distance fails to explain Pereira.'
                    : 'Tabla 2 Javeriana Cali (EMSR916) — por qué la distancia no explica Pereira.'}
                </p>
              </div>
              <button type="button" className="verify-btn" onClick={() => openVerifySources(['SRC-013'])}>
                <ShieldCheck size={12} /> {t.verifySource}
              </button>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
              {emsrTable.map((row) => {
                const isPer = row.aoi.includes('Pereira');
                const pct = (row.per_10k / 11) * 100;
                return (
                  <div key={row.aoi} style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem' }}>
                      <span style={{ fontWeight: isPer ? 700 : 500 }}>{row.aoi}</span>
                      <span className="mono" style={{ fontWeight: isPer ? 700 : 500 }}>
                        {row.per_10k.toFixed(2)} <span style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>({row.damaged_buildings} bldgs)</span>
                      </span>
                    </div>
                    <div style={{ height: 8, background: 'var(--bg-subtle)', borderRadius: 99, overflow: 'hidden' }}>
                      <div
                        style={{
                          width: `${pct}%`,
                          height: '100%',
                          background: isPer ? '#C83E2B' : '#64748B',
                          borderRadius: 99,
                        }}
                      />
                    </div>
                  </div>
                );
              })}
              <div style={{ borderTop: '1px dashed var(--border-medium)', paddingTop: 7, fontSize: '0.76rem', color: 'var(--tier-gap)' }}>
                <strong>Dosquebradas:</strong>{' '}
                {lang === 'en' ? 'NOT IN TABLE — Zero Copernicus AOI coverage.' : 'FUERA DE TABLA — Sin cobertura AOI de Copernicus.'}
              </div>
            </div>
          </div>
        </div>

        {/* Unlocated Records — Zero Silent Fabrication Showcase */}
        {data.municipalComparison.unlocated_records.length > 0 && (
          <div className="card" style={{ borderStyle: 'dashed', borderColor: 'var(--tier-gap)' }}>
            <div className="card-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <MapPinOff size={18} color="var(--tier-gap)" />
                <div>
                  <h2 className="card-title">
                    {lang === 'en'
                      ? 'Unlocated Official Records (Excluded From Map Pins)'
                      : 'Registros oficiales sin coordenadas (excluidos del mapa)'}
                  </h2>
                  <p className="card-subtitle">
                    {lang === 'en'
                      ? 'Displayed transparently here rather than inventing fake coordinates.'
                      : 'Mostrados aquí con transparencia para no inventar coordenadas falsas.'}
                  </p>
                </div>
              </div>
              <button type="button" className="verify-btn" onClick={() => openVerifySources(['SRC-010'])}>
                <ShieldCheck size={12} /> {t.verifySource}
              </button>
            </div>

            {data.municipalComparison.unlocated_records.map((rec) => (
              <div key={rec.id} className="gap-box">
                <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: 6, marginBottom: 4 }}>
                  <strong style={{ color: 'var(--text-primary)' }}>{rec.name} ({rec.municipality})</strong>
                  <span className="badge badge-unverified_gap">missing_geometry · DANE {rec.cod_dane}</span>
                </div>
                <div>
                  <strong>{rec.damage_status}</strong> · {rec.enrolled_students.toLocaleString()}{' '}
                  {lang === 'en' ? 'enrolled students affected' : 'estudiantes matriculados'}
                </div>
                <div style={{ fontSize: '0.76rem', marginTop: 3 }}>
                  {lang === 'en' ? 'Textual hint (press):' : 'Referencia textual (prensa):'} {rec.location_hint}
                </div>
                <div style={{ fontSize: '0.74rem', marginTop: 3, color: 'var(--text-muted)' }}>{rec.reason}</div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
