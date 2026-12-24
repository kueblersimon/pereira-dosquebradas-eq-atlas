import React from 'react';
import { ShieldCheck } from 'lucide-react';
import { useAtlas } from '../context/AppContext';
import { UI_TEXT } from '../i18n/translations';
import { More } from './Plain';

/** Copernicus damage divided by building footprints, for every Pereira comuna with an outline. */
export const DamageRateCard: React.FC = () => {
  const { data, lang, openVerifySources, applyPreset, setActiveTab } = useAtlas();
  if (!data) return null;
  const en = lang === 'en';
  const n = (v: number) => v.toLocaleString(en ? 'en-US' : 'es-CO');
  const d1 = (v: number) => v.toLocaleString(en ? 'en-US' : 'es-CO', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const { comunas, source_ids } = data.municipalComparison.exposure_analysis;
  const rated = comunas.filter((c) => c.copernicus_per_1000 !== null).sort((a, b) => b.copernicus_per_1000! - a.copernicus_per_1000!);
  const unrated = comunas.filter((c) => c.copernicus_per_1000 === null);
  const max = Math.max(1, ...rated.map((c) => c.copernicus_per_1000!));

  return (
    <div className="card" id="damage-rate-card">
      <div className="card-header">
        <div>
          <h2 className="card-title">{en ? 'Mapped Damage per 1,000 Buildings, by Comuna' : 'Daño mapeado por cada 1.000 edificios, por comuna'}</h2>
          <p className="card-subtitle">
            {en
              ? 'Counted from satellite photos, not checked on the ground.'
              : 'Contado en fotos satelitales, sin verificar en el terreno.'}
            <More>
              {en
                ? 'Copernicus damaged buildings divided by the building footprints it could see. Not adjusted for building height, age or material.'
                : 'Edificios dañados según Copernicus divididos por las huellas de edificios que pudo observar. Sin ajuste por altura, edad o material.'}
            </More>
          </p>
        </div>
        <button type="button" className="verify-btn" onClick={() => openVerifySources(source_ids)}>
          <ShieldCheck size={12} /> {UI_TEXT[lang].verifySource}
        </button>
      </div>
      <ul className="rate-list">
        {rated.map((c) => (
          <li key={c.id}>
            <span className="rate-name">{c.name}</span>
            <span className="rate-track">
              <i style={{ width: `${(c.copernicus_per_1000! / max) * 100}%` }} />
            </span>
            <span className="mono rate-value">{d1(c.copernicus_per_1000!)}</span>
            <span className="rate-meta">
              {en
                ? `${c.copernicus} of ${n(c.copernicus_footprints_assessed)} buildings${c.copernicus_aoi_pct < 90 ? `, ${c.copernicus_aoi_pct}% of the comuna covered` : ''}`
                : `${c.copernicus} de ${n(c.copernicus_footprints_assessed)} edificios${c.copernicus_aoi_pct < 90 ? `, ${c.copernicus_aoi_pct}% de la comuna cubierta` : ''}`}
            </span>
          </li>
        ))}
      </ul>
      <p className="gap-box" style={{ marginTop: 12 }}>
        <strong>{en ? 'Not assessed by Copernicus: ' : 'Sin evaluar por Copernicus: '}</strong>
        {unrated.map((c) => c.name).join(', ')}.{' '}
        {en
          ? `Together they hold ${n(unrated.reduce((s, c) => s + c.footprints, 0))} buildings. A missing point there does not mean an undamaged building.`
          : `Juntas suman ${n(unrated.reduce((s, c) => s + c.footprints, 0))} edificios. Que no haya un punto allí no significa que el edificio esté intacto.`}
      </p>
      <button
        type="button"
        className="btn-outline"
        style={{ marginTop: 10 }}
        onClick={() => {
          applyPreset('rate');
          setActiveTab('map');
        }}
      >
        {en ? 'See it on the map' : 'Ver en el mapa'}
      </button>
    </div>
  );
};
