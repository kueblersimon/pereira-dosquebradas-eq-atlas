import React, { useEffect, useState } from 'react';
import { MapPinOff, Pause, Play, ShieldCheck } from 'lucide-react';
import { useAtlas } from '../context/AppContext';
import { UI_TEXT } from '../i18n/translations';
import { DamageRateCard } from './DamageRateCard';
import { CitySurvey } from './FieldSurvey';
import { DataAsymmetryBanner } from './DataAsymmetryBanner';
import { More, TechDetails } from './Plain';
import { PeoplePictogram } from './PeoplePictogram';
import { useWidth } from '../lib/hooks';
import { NewsReportsCard } from './NewsReportsCard';
import { PressInventoryCard } from './PressInventoryCard';
import type { RudDay } from '../types/atlas';

const DAY_MS = 86_400_000;


/** Keeps the page short: a question to tap, the full card inside. Content mounts on first opening. */
const Fold: React.FC<{ id: string; title: string; children: React.ReactNode }> = ({ id, title, children }) => {
  const [seen, setSeen] = useState(false);
  return (
    <details className="ask fold" id={id} onToggle={(e) => e.currentTarget.open && setSeen(true)}>
      <summary>{title}</summary>
      {seen && children}
    </details>
  );
};

export const ImpactAndWhoPanel: React.FC = () => {
  const { data, lang, openVerifySources } = useAtlas();
  const t = UI_TEXT[lang];
  const num = (v: number | null) => (v === null ? '—' : v.toLocaleString(lang === 'en' ? 'en-US' : 'es-CO'));
  const [dayIdx, setDayIdx] = useState(999);
  const [playing, setPlaying] = useState(false);
  const [box, W] = useWidth<HTMLDivElement>(680);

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
  const emsrTable = [...data.eventSummary.national_context.emsr916_comparison_table].sort((a, b) => b.per_10k - a.per_10k);

  // RUD chart geometry
  const H = 220;
  const pad = { l: 54, r: 20, t: 18, b: 34 };
  const pw = W - pad.l - pad.r;
  const ph = H - pad.t - pad.b;
  const day0 = Date.parse(series[0]?.date ?? '');
  const span = Math.max(DAY_MS, Date.parse(series[maxIdx]?.date ?? '') - day0);
  const maxFam = Math.max(1, ...series.map((d) => d.pereira_familias ?? 0));
  const idx = Math.min(dayIdx, maxIdx);
  const rx = (i: number) => pad.l + ((Date.parse(series[i].date) - day0) / span) * pw;
  const ry = (v: number) => pad.t + ph - (v / maxFam) * ph;

  // Lines break wherever a day has no published figure; nothing is interpolated.
  const linePath = (key: 'pereira_familias' | 'dosq_familias', upto: number) => {
    let prev: RudDay | null = null;
    let d = '';
    series.slice(0, upto + 1).forEach((row, i) => {
      const v = row[key];
      if (v === null) {
        prev = null;
        return;
      }
      const joined = prev !== null && Date.parse(row.date) - Date.parse(prev.date) <= DAY_MS;
      d += `${joined ? 'L' : 'M'} ${rx(i).toFixed(1)} ${ry(v).toFixed(1)} `;
      prev = row;
    });
    return d;
  };

  return (
    <div className="panel-scroll-view" id="impact-panel">
      <div className="panel-inner">
        <div className="section-hero">
          <h1>
            {lang === 'en'
              ? 'Who was affected?'
              : '¿A quiénes afectó?'}
          </h1>
          <p>
            {lang === 'en'
              ? 'Behind each number is a household. Every source has gaps, and we point them out.'
              : 'Detrás de cada número hay un hogar. Todas las fuentes tienen vacíos, y los señalamos.'}
          </p>
        </div>

        <PeoplePictogram />

        {/* Satellite Asymmetry Banner */}
        <DataAsymmetryBanner />
        <CitySurvey />

        <Fold id="fold-rud" title={lang === 'en' ? 'How fast did the number of registered people grow?' : '¿Qué tan rápido creció el número de personas registradas?'}>
        {/* Animated 32-Day RUD Surge Scrubber */}
        <div className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">
                {lang === 'en'
                  ? 'How the official count of families grew'
                  : 'Cómo creció el conteo oficial de familias'}
              </h2>
              <p className="card-subtitle">
                {lang === 'en'
                  ? 'The jumps look like lists entered in batches, not new damage.'
                  : 'Los saltos parecen listas cargadas por lotes, no daño nuevo.'}
                <More>
                  {lang === 'en'
                    ? 'Families in the RUD, 16 Aug to 17 Sep 2026. Pereira has no figure before Aug 20 and rises from 1 family to 20,770 on Aug 24. Aug 26 was not published. Figures stop changing after Sep 13.'
                    : 'Familias en el RUD, 16 ago a 17 sep 2026. Pereira no tiene cifra antes del 20 ago y pasa de 1 familia a 20.770 el 24 ago. El 26 ago no se publicó. Las cifras dejan de cambiar desde el 13 sep.'}
                </More>
              </p>
            </div>
            <button type="button" className="verify-btn" onClick={() => openVerifySources(['SRC-008'])}>
              <ShieldCheck size={12} /> {t.verifySource}
            </button>
          </div>

          <div ref={box}>
          <svg
            viewBox={`0 0 ${W} ${H}`}
            style={{ width: '100%', height: 'auto', display: 'block', background: '#FAF9F6', borderRadius: 8, border: '1px solid var(--border-light)' }}
            role="img"
            aria-label="RUD daily registered families time series"
          >
            {[0, 15000, 30000, 45000].map((v) => (
              <g key={v}>
                <line x1={pad.l} y1={ry(v)} x2={W - pad.r} y2={ry(v)} stroke="#E2DDD3" strokeWidth="1" />
                <text x={pad.l - 7} y={ry(v) + 3.5} textAnchor="end" fontSize="12" fontFamily="IBM Plex Mono" fill="#64748B">
                  {(v / 1000).toFixed(0)}k
                </text>
              </g>
            ))}

            {/* Date ticks */}
            {[0, Math.floor(maxIdx / 2), maxIdx].map((i) => (
              <text key={i} x={rx(i)} y={H - 10} textAnchor={i === 0 ? 'start' : i === maxIdx ? 'end' : 'middle'} fontSize="12" fontFamily="IBM Plex Mono" fill="#64748B">
                {series[i]?.date.slice(5)}
              </text>
            ))}

            {/* Faded full reference */}
            <path d={linePath('pereira_familias', maxIdx)} fill="none" stroke="#C83E2B" strokeWidth="1.2" opacity="0.25" />
            <path d={linePath('dosq_familias', maxIdx)} fill="none" stroke="#0E6BA8" strokeWidth="1.2" opacity="0.25" />
            <text x={W - pad.r - 12} y={ry(series[maxIdx]?.pereira_familias ?? 0) + 15} textAnchor="end" fontSize="12" fontWeight="600" fill="#3E4A59">Pereira</text>
            <text x={W - pad.r - 12} y={ry(series[maxIdx]?.dosq_familias ?? 0) - 8} textAnchor="end" fontSize="12" fontWeight="600" fill="#3E4A59">Dosquebradas</text>

            {/* Animated active curves */}
            <path d={linePath('pereira_familias', idx)} fill="none" stroke="#C83E2B" strokeWidth="2.4" strokeLinejoin="round" />
            <path d={linePath('dosq_familias', idx)} fill="none" stroke="#0E6BA8" strokeWidth="2.4" strokeLinejoin="round" />

            {/* Active cursor */}
            {curDay && (
              <g>
                <line x1={rx(idx)} y1={pad.t} x2={rx(idx)} y2={H - pad.b} stroke="#131A22" strokeWidth="1" strokeDasharray="3 3" />
                {curDay.pereira_familias !== null && <circle cx={rx(idx)} cy={ry(curDay.pereira_familias)} r="5" fill="#C83E2B" stroke="#fff" strokeWidth="2" />}
                {curDay.dosq_familias !== null && <circle cx={rx(idx)} cy={ry(curDay.dosq_familias)} r="5" fill="#0E6BA8" stroke="#fff" strokeWidth="2" />}
              </g>
            )}
          </svg>
          </div>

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
              {playing ? (lang === 'en' ? 'Pause' : 'Pausa') : (lang === 'en' ? 'Play' : 'Reproducir')}
            </button>
            <input
              type="range"
              min={0}
              max={maxIdx}
              value={idx}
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
                  {num(curDay.pereira_familias)} {lang === 'en' ? 'families' : 'familias'} · {num(curDay.pereira_personas)} {lang === 'en' ? 'people' : 'personas'}
                </div>
                <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                  {num(curDay.pereira_destruidas)} {lang === 'en' ? 'destroyed' : 'destruidas'} · {num(curDay.pereira_nohabitables)} {lang === 'en' ? 'uninhabitable' : 'no habitables'}
                </div>
              </div>
              <div className="drawer-kv" style={{ borderLeft: '3px solid #0E6BA8' }}>
                <div className="drawer-kv-label">Dosquebradas · {curDay.date}</div>
                <div className="drawer-kv-val mono">
                  {num(curDay.dosq_familias)} {lang === 'en' ? 'families' : 'familias'} · {num(curDay.dosq_personas)} {lang === 'en' ? 'people' : 'personas'}
                </div>
                <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                  {num(curDay.dosq_destruidas)} {lang === 'en' ? 'destroyed' : 'destruidas'} · {num(curDay.dosq_nohabitables)} {lang === 'en' ? 'uninhabitable' : 'no habitables'}
                </div>
              </div>
            </div>
          )}
        </div>
        </Fold>

        <Fold id="fold-money" title={lang === 'en' ? 'What did insurers pay, and how do other cities compare?' : '¿Cuánto pagaron las aseguradoras y cómo se compara con otras ciudades?'}>
        {/* Two-column: Fasecolda Insurance Gap + Javeriana Damage Density */}
        <div className="grid-2">
          <div className="card">
            <div className="card-header">
              <div>
                <h2 className="card-title">
                  {lang === 'en' ? 'What insurers have paid out' : 'Lo que han pagado las aseguradoras'}
                </h2>
                <p className="card-subtitle">
                  {lang === 'en'
                    ? `Fasecolda COM-16B (Dec 2, 2026): the Risaralda department received $${fas.risaralda_payouts_cop_trillions} trillion pesos, ${fas.risaralda_share_pct}% of all payouts in Colombia.`
                    : `Fasecolda COM-16B (2 dic 2026): Risaralda recibió ${fas.risaralda_payouts_cop_trillions.toLocaleString('es-CO')} billones de pesos, el ${fas.risaralda_share_pct.toLocaleString('es-CO')}% de lo pagado en el país.`}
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
                        {lang === 'en' ? `$${c.amount.toFixed(1)} billion` : `$${c.amount.toLocaleString('es-CO')} mil M`} <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>(+{c.weekly.toLocaleString(lang === 'en' ? 'en-US' : 'es-CO')} {lang === 'en' ? 'in a week' : 'en una semana'})</span>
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
                  {lang === 'en' ? 'Damaged buildings for every 10,000 people' : 'Edificios dañados por cada 10.000 personas'}
                </h2>
                <p className="card-subtitle">
                  {lang === 'en'
                    ? 'Pereira and Istmina are equally far from the start, yet Pereira has about twice the rate.'
                    : 'Pereira e Istmina están igual de lejos del inicio, pero Pereira tiene cerca del doble de tasa.'}
                  <More>
                    {lang === 'en'
                      ? 'Pereira also shook harder. The rates depend on how tightly each area was drawn. Source: Javeriana Cali, Table 2, with distance to the starting point and USGS intensity (MMI) added.'
                      : 'Pereira también se sacudió más. Las tasas dependen de cómo se trazó cada área. Fuente: Javeriana Cali, Tabla 2, con distancia al punto de inicio e intensidad USGS (MMI) añadidas.'}
                  </More>
                </p>
              </div>
              <button type="button" className="verify-btn" onClick={() => openVerifySources(['SRC-013', 'SRC-004'])}>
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
                        {row.per_10k.toFixed(2)} <span style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>· {row.hypocentral_km} km · MMI {row.pager_mmi.toFixed(1)}</span>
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
                {lang === 'en' ? 'not in this table, because no satellite area was drawn for it.' : 'no figura en la tabla, porque no se trazó un área satelital para el municipio.'}
              </div>
            </div>
          </div>
        </div>
        </Fold>

        <Fold id="fold-rate" title={lang === 'en' ? 'Which districts had the most damage per building?' : '¿Qué comunas tuvieron más daño por edificio?'}>
        <DamageRateCard />
        </Fold>

        <Fold id="fold-press" title={lang === 'en' ? 'Which places did the press name?' : '¿Qué lugares nombró la prensa?'}>
        <PressInventoryCard />
        </Fold>

        <Fold id="fold-news" title={lang === 'en' ? 'What did news and social media report?' : '¿Qué contaron las noticias y las redes?'}>
        <NewsReportsCard />
        </Fold>

        {/* Unlocated Records — Zero Silent Fabrication Showcase */}
        {data.municipalComparison.unlocated_records.length > 0 && (
          <div className="card" style={{ borderStyle: 'dashed', borderColor: 'var(--tier-gap)' }}>
            <div className="card-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <MapPinOff size={18} color="var(--tier-gap)" />
                <div>
                  <h2 className="card-title">
                    {lang === 'en'
                      ? 'The school we cannot place on the map'
                      : 'El colegio que no podemos ubicar en el mapa'}
                  </h2>
                  <p className="card-subtitle">
                    {lang === 'en'
                      ? 'No official source gives its location, so we list it here instead of guessing.'
                      : 'Ninguna fuente oficial da su ubicación, así que lo mostramos aquí en lugar de adivinar.'}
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
                  <span className="badge badge-unverified_gap">{lang === 'en' ? 'no location' : 'sin ubicación'} · DANE {rec.cod_dane}</span>
                </div>
                <div>
                  <strong>{rec.damage_status}</strong> · {rec.enrolled_students.toLocaleString()}{' '}
                  {lang === 'en' ? 'enrolled students affected' : 'estudiantes matriculados'}
                </div>
                <div style={{ fontSize: '0.76rem', marginTop: 3 }}>
                  {lang === 'en' ? 'Textual hint (press):' : 'Referencia textual (prensa):'} {rec.location_hint}
                </div>
                <div style={{ fontSize: '0.74rem', marginTop: 3, color: 'var(--text-muted)' }}>{lang === 'en' ? rec.reason : 'El conjunto oficial del MEN/SISE no trae coordenadas confiables para este colegio (confianza geográfica 3, baja).'}</div>
              </div>
            ))}
          </div>
        )}

        <TechDetails title={lang === 'en' ? 'Exact figures and cutoff dates' : 'Cifras exactas y fechas de corte'}>
          <p>
            {lang === 'en'
              ? 'RUD registrations through 17 Sep 2026 (UNGRD), DANE 2026 population projections, school damage from MEN/SISE, insurance payouts from Fasecolda through 2 Dec 2026.'
              : 'Registros RUD hasta el 17 sep. 2026 (UNGRD), proyecciones de población DANE 2026, daños en colegios MEN/SISE, pagos de seguros Fasecolda hasta el 2 dic. 2026.'}
          </p>
        {/* Exact registry figures */}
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
        </TechDetails>
      </div>
    </div>
  );
};
