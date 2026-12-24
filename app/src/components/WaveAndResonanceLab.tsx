import React from 'react';
import { AlertTriangle, ShieldCheck } from 'lucide-react';
import { useAtlas } from '../context/AppContext';
import { UI_TEXT } from '../i18n/translations';
import { BuildingRhythm } from './BuildingRhythm';
import { CrossSection } from './CrossSection';
import { GroundSection } from './GroundSection';
import { More, TechDetails } from './Plain';
import { PlateDrift } from './PlateDrift';
import { PereiraRecordings } from './PereiraRecordings';
import { UndergroundView } from './UndergroundView';
import { QuakeJourney } from './QuakeJourney';
import { ShakeBlock } from './ShakeBlock';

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
              ? 'It started far away. Why did it hit so hard here?'
              : 'Empezó lejos. ¿Por qué golpeó tan fuerte aquí?'}
          </h1>
          <p>
            {lang === 'en'
              ? 'Soft ground is the leading explanation. It has not been proven.'
              : 'El suelo blando es la explicación principal. No está demostrada.'}
            <More>
              {lang === 'en'
                ? 'The town of Istmina is just as far from the source as Pereira. Yet for its population, Pereira shows about twice as many damaged buildings on satellite photos.'
                : 'El municipio de Istmina está igual de lejos del origen que Pereira. Sin embargo, para su población, Pereira muestra cerca del doble de edificios dañados en las fotos satelitales.'}
            </More>
          </p>
        </div>

        <QuakeJourney />
        <UndergroundView />
        <PlateDrift />
        <CrossSection />
        <ShakeBlock />
        <TechDetails id="closer-ground" title={lang === 'en' ? 'Closer look: which ground lies where, from Cuba to La Romelia' : 'Más de cerca: qué suelo hay en cada lugar, de Cuba a La Romelia'}>
          <GroundSection />
        </TechDetails>
        <TechDetails id="closer-rhythm" title={lang === 'en' ? 'Closer look: set the rhythm of the shaking yourself' : 'Más de cerca: elige tú el ritmo de la sacudida'}>
          <BuildingRhythm />
        </TechDetails>
        <PereiraRecordings />

        <TechDetails id="station-table" title={lang === 'en' ? 'Technical details: the instruments that recorded it' : 'Detalles técnicos: los instrumentos que lo registraron'}>
          <p>
            {lang === 'en'
              ? 'Damage rate behind the comparison above: 9.58 mapped buildings per 10,000 people in Pereira, 4.35 in Istmina (Javeriana Cali, Table 2).'
              : 'Tasa de daño detrás de la comparación: 9,58 edificios mapeados por 10.000 habitantes en Pereira y 4,35 en Istmina (Javeriana Cali, Tabla 2).'}
          </p>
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
                  ? 'From the USGS ShakeMap station list. USGS withheld the nearest station, CM.CBOCA, so its low readings may come from a faulty instrument and should not be read as weak shaking. A preprint of September 2026 disagrees and uses it as a rock reference.'
                  : 'De la lista de estaciones del ShakeMap (USGS). El USGS excluyó la estación más cercana, CM.CBOCA: sus lecturas bajas pueden venir de un instrumento defectuoso y no deben leerse como sacudida débil. Un estudio preliminar de septiembre de 2026 no está de acuerdo y la usa como referencia en roca.'}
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
        </TechDetails>
      </div>
    </div>
  );
};
