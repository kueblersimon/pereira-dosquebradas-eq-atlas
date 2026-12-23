import React from 'react';
import { AlertTriangle, Satellite, ShieldCheck } from 'lucide-react';
import { useAtlas } from '../context/AppContext';
import { UI_TEXT } from '../i18n/translations';

export const DataAsymmetryBanner: React.FC = () => {
  const { data, lang, openVerifySources } = useAtlas();
  const t = UI_TEXT[lang];
  if (!data) return null;

  const per = data.municipalComparison.municipalities.Pereira;
  const dq = data.municipalComparison.municipalities.Dosquebradas;
  const cc = data.municipalComparison.cross_correlations;

  return (
    <div className="banner-asymmetry" id="data-asymmetry-banner">
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <AlertTriangle size={18} color="var(--tier-approx)" />
          <strong style={{ fontSize: '0.94rem', color: '#5A3400' }}>
            {lang === 'en'
              ? 'Observation Blind Spot: A City Without Satellite Mapping Is NOT a City Without Damage'
              : 'Punto ciego: Un municipio sin satélite NO es un municipio sin daño'}
          </strong>
        </div>
        <button type="button" className="verify-btn" onClick={() => openVerifySources(['SRC-006', 'SRC-007', 'SRC-008'])}>
          <ShieldCheck size={12} /> {t.verifySource}
        </button>
      </div>

      <div className="grid-2" style={{ marginTop: 4 }}>
        <div style={{ background: '#fff', border: '1px solid #E9C484', borderRadius: 8, padding: 11 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
            <span style={{ fontWeight: 700, fontSize: '0.88rem' }}>Pereira (DANE {per.dane_code})</span>
            <span className="badge badge-satellite_unvalidated">
              <Satellite size={10} /> 2 Services
            </span>
          </div>
          <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginTop: 6, display: 'grid', gap: 3 }}>
            <div>Copernicus EMSR916: <strong className="mono">{per.satellite_copernicus}</strong> pts ({per.satellite_copernicus_buildings} bldgs + {per.satellite_copernicus_roads} roads)</div>
            <div>ICube-SERTIT (Charter 1048): <strong className="mono">{per.satellite_sertit}</strong> pts ({per.satellite_sertit_destroyed} destroyed)</div>
            <div>Cross-match (≤20 m): <strong className="mono">{cc.cop_sertit_20m_matches_computed}</strong> overlapping pts, <strong className="mono">{cc.cop_sertit_severity_disagreements_computed}</strong> severity disagreements*</div>
            <div>RUD Anomaly: <strong className="mono">viv_averiadas = {per.rud_viv_averiadas}</strong> vs. <strong className="mono">{per.rud_nohabitables.toLocaleString()}</strong> uninhabitable</div>
          </div>
        </div>

        <div style={{ background: '#EDF0F3', border: '1.5px dashed #526071', borderRadius: 8, padding: 11 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
            <span style={{ fontWeight: 700, fontSize: '0.88rem' }}>Dosquebradas (DANE {dq.dane_code})</span>
            <span className="badge badge-unverified_gap">0 Satellites</span>
          </div>
          <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginTop: 6, display: 'grid', gap: 3 }}>
            <div>Copernicus / SERTIT / UNOSAT: <strong className="mono">0</strong> buildings analyzed</div>
            <div>RUD Destroyed + Uninhabitable: <strong className="mono">{dq.rud_unusable_total.toLocaleString()}</strong> homes ({dq.rud_viv_destruidas} destroyed)</div>
            <div>MEN/SISE Schools Affected: <strong className="mono">{dq.men_schools_affected}</strong> schools (<strong className="mono">{dq.men_students_enrolled.toLocaleString()}</strong> students)</div>
            <div>ChatMap (Río Otún split): <strong className="mono">{dq.chatmap_reports_otun_split}</strong> pins north of river ({dq.chatmap_reports_raw_radius} raw radius)</div>
          </div>
        </div>
      </div>

      <p style={{ fontSize: '0.7rem', color: '#7C4700' }}>
        {lang === 'en'
          ? '*Computed directly from archived raw GeoJSON coordinates (≤20 m). Official datosdelterremoto.org monitor uses building-footprint snapping (108 overlaps / 48–49 severity disagreements).'
          : '*Calculado directamente desde los GeoJSON originales (≤20 m). El monitor oficial datosdelterremoto.org usa polígonos de tejado (108 solapes / 48–49 desacuerdos).'}
      </p>
    </div>
  );
};
