import React from 'react';
import { AlertTriangle, ShieldCheck } from 'lucide-react';
import { useAtlas } from '../context/AppContext';
import { UI_TEXT } from '../i18n/translations';
import { CrossSectionCard } from './CrossSectionCard';
import { ResonanceChart } from './ResonanceChart';
import { TerrainProfileCard } from './TerrainProfileCard';

const FLAG_LABEL: Record<string, { en: string; es: string }> = {
  ManuallyFlagged: { en: 'Withheld by USGS reviewer', es: 'Excluida por revisor del USGS' },
  Outlier: { en: 'Excluded as outlier', es: 'Excluida por atípica' },
};

export const WaveAndResonanceLab: React.FC = () => {
  const { data, lang, openVerifySources } = useAtlas();
  const t = UI_TEXT[lang];
  if (!data) return null;

  const ev = data.eventSummary;
  const stations = ev.regional_stations_130km.slice(0, 10);

  return (
    <div className="panel-scroll-view" id="physics-panel">
      <div className="panel-inner">
        <div className="section-hero">
          <h1>
            {lang === 'en'
              ? 'Why Did the Ground Shake So Hard Here?'
              : '¿Por qué sacudió con tanta fuerza el suelo?'}
          </h1>
          <p>
            {lang === 'en'
              ? `The August 10, 2026 Mww ${ev.magnitude} rupture struck ${ev.distance_to_pereira.epicentral_km} km away at ${ev.usgs_final.depth_km.toFixed(0)} km depth (intraslab Nazca plate) — yet Pereira shows about twice the mapped damage rate of Istmina (9.58 against 4.35 buildings per 10,000 people), which lies equally far from the source. Soft ground is a leading explanation, but it has not been proven.`
              : `La ruptura Mww ${ev.magnitude} del 10 de agosto de 2026 ocurrió a ${ev.distance_to_pereira.epicentral_km} km y ${ev.usgs_final.depth_km.toFixed(0)} km de profundidad (placa de Nazca), pero Pereira muestra cerca del doble de daño mapeado que Istmina (9,58 frente a 4,35 edificios por 10.000 hab.), que está igual de lejos de la fuente. El suelo blando es una explicación probable, pero no está demostrada.`}
          </p>
        </div>

        {/* Multi-agency Event Parameters */}
        <div className="grid-4">
          <div className="kpi-card">
            <span className="kpi-label">USGS Final (us6000tjl2)</span>
            <span className="kpi-value mono">M {ev.magnitude}</span>
            <span className="kpi-note">{ev.usgs_final.depth_km.toFixed(1)} km · PAGER {ev.usgs_final.pager_alert.toUpperCase()}</span>
          </div>
          <div className="kpi-card">
            <span className="kpi-label">SGC Colombia</span>
            <span className="kpi-value mono">M {ev.sgc_reported.revised_mag}</span>
            <span className="kpi-note">{ev.sgc_reported.revised_depth_km_range} km ({lang === 'en' ? 'init.' : 'inic.'} M {ev.sgc_reported.preliminary_mag} / 82 km)</span>
          </div>
          <div className="kpi-card">
            <span className="kpi-label">{lang === 'en' ? 'Source Duration' : 'Duración de fuente'}</span>
            <span className="kpi-value mono">{ev.moment_tensor.source_duration_s} s</span>
            <span className="kpi-note">M₀ = {ev.moment_tensor.scalar_moment_nm} N·m</span>
          </div>
          <div className="kpi-card">
            <span className="kpi-label">{lang === 'en' ? 'Hypocentral Distance' : 'Distancia hipocentral'}</span>
            <span className="kpi-value mono">{ev.distance_to_pereira.hypocentral_km} km</span>
            <span className="kpi-note">{ev.distance_to_pereira.epicentral_km} km {lang === 'en' ? 'epicentral' : 'epicentral'}</span>
          </div>
        </div>

        {/* Interactive Wave Trapping Profile */}
        <CrossSectionCard />

        <TerrainProfileCard />

        {/* Interactive Building Resonance & Real Accelerographs */}
        <ResonanceChart />

        {/* Regional Accelerograph Evidence Table */}
        <div className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">
                {lang === 'en'
                  ? 'Real Regional Accelerographs (SGC CM Network ≤ 130 km)'
                  : 'Acelerógrafos regionales reales (Red CM del SGC ≤ 130 km)'}
              </h2>
              <p className="card-subtitle">
                {lang === 'en'
                  ? 'From the USGS ShakeMap station list. USGS withheld the nearest station, CM.CBOCA, so its low readings may come from a faulty instrument and should not be read as weak shaking.'
                  : 'De la lista de estaciones del ShakeMap (USGS). El USGS excluyó la estación más cercana, CM.CBOCA: sus lecturas bajas pueden venir de un instrumento defectuoso y no deben leerse como sacudida débil.'}
              </p>
            </div>
            <button type="button" className="verify-btn" onClick={() => openVerifySources(['SRC-002'])}>
              <ShieldCheck size={12} /> {t.verifySource}
            </button>
          </div>
          <div className="table-scroll">
            <table className="audit-table">
              <thead>
                <tr>
                  <th>{lang === 'en' ? 'Station' : 'Estación'}</th>
                  <th>Dist (km)</th>
                  <th>Max PGA (%g)</th>
                  <th>Sa(0.3s) (%g)</th>
                  <th>Sa(1.0s) (%g)</th>
                  <th>PGV (cm/s)</th>
                  <th>Vs30 (m/s)</th>
                  <th>{lang === 'en' ? 'ShakeMap status' : 'Estado en ShakeMap'}</th>
                </tr>
              </thead>
              <tbody>
                {stations.map((s) => (
                  <tr key={s.id} className={s.flagged_in_shakemap ? 'is-flagged' : ''}>
                    <td className="mono" style={{ fontWeight: 600 }}>{s.id}</td>
                    <td className="mono">{s.distance_pereira_km}</td>
                    <td className="mono">{s.channel_max_pga_pct_g ?? '—'}</td>
                    <td className="mono" style={{ fontWeight: (s.sa_0p3_pct_g ?? 0) > 70 ? 700 : 400, color: (s.sa_0p3_pct_g ?? 0) > 70 ? '#9B2819' : undefined }}>
                      {s.sa_0p3_pct_g ?? '—'}
                    </td>
                    <td className="mono" style={{ fontWeight: (s.sa_1p0_pct_g ?? 0) > 60 ? 700 : 400, color: (s.sa_1p0_pct_g ?? 0) > 60 ? '#0F766E' : undefined }}>
                      {s.sa_1p0_pct_g ?? '—'}
                    </td>
                    <td className="mono">{s.channel_max_pgv_cm_s ?? '—'}</td>
                    <td className="mono">{s.vs30_m_s === null ? '—' : Math.round(s.vs30_m_s)}</td>
                    <td>
                      {s.flagged_in_shakemap ? (
                        <span className="badge badge-approximate_digitized">
                          <AlertTriangle size={10} /> {s.shakemap_flags.map((x) => FLAG_LABEL[x]?.[lang] ?? x).join(', ') || (lang === 'en' ? 'Not used' : 'No usada')}
                        </span>
                      ) : (
                        <span className="badge badge-verified_official">{lang === 'en' ? 'Used' : 'Usada'}</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};
