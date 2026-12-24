import React, { useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { useAtlas } from '../context/AppContext';
import { UI_TEXT } from '../i18n/translations';
import { More } from './Plain';
import { HowSureWide } from './SoilDamage';

type View = 'computer' | 'experts';

/** Damage per building by district: the computer's marks for both cities, or the experts' for central Pereira. */
export const DamageRateCard: React.FC = () => {
  const { data, lang, openVerifySources, applyPreset, setActiveTab } = useAtlas();
  const [view, setView] = useState<View>('computer');
  if (!data) return null;
  const en = lang === 'en';
  const n = (v: number) => v.toLocaleString(en ? 'en-US' : 'es-CO');
  const d1 = (v: number) => v.toLocaleString(en ? 'en-US' : 'es-CO', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const { comunas, source_ids } = data.municipalComparison.exposure_analysis;
  const wide = data.municipalComparison.wide_damage;
  const unrated = comunas.filter((c) => c.copernicus_per_1000 === null);
  const whole = wide.cities.Dosquebradas;
  const rows =
    view === 'computer'
      ? [...wide.districts, { ...whole, name: en ? 'All of Dosquebradas' : 'Todo Dosquebradas' }]
          .sort((a, b) => b.per_1000 - a.per_1000)
          .map((c) => ({ name: c.name, rate: c.per_1000, note: en ? `${n(c.marked)} of ${n(c.roofs_clear)} roofs` : `${n(c.marked)} de ${n(c.roofs_clear)} techos` }))
      : comunas
          .filter((c) => c.copernicus_per_1000 !== null)
          .sort((a, b) => b.copernicus_per_1000! - a.copernicus_per_1000!)
          .map((c) => ({
            name: c.name,
            rate: c.copernicus_per_1000!,
            note: en
              ? `${c.copernicus} of ${n(c.copernicus_footprints_assessed)} buildings${c.copernicus_aoi_pct < 90 ? `, ${c.copernicus_aoi_pct}% of the comuna covered` : ''}`
              : `${c.copernicus} de ${n(c.copernicus_footprints_assessed)} edificios${c.copernicus_aoi_pct < 90 ? `, ${c.copernicus_aoi_pct}% de la comuna cubierta` : ''}`,
          }));
  const max = Math.max(1, ...rows.map((r) => r.rate));

  return (
    <div className="card" id="damage-rate-card">
      <div className="card-header">
        <div>
          <h2 className="card-title">{en ? 'Damage per 1,000 Buildings, by District' : 'Daño por cada 1.000 edificios, por comuna'}</h2>
          <p className="card-subtitle">
            {en
              ? 'Counted from satellite photos, not checked on the ground.'
              : 'Contado en fotos satelitales, sin verificar en el terreno.'}
            <More>
              {en
                ? 'The computer view divides roofs marked by Microsoft\'s model by the roofs visible on 13 August. The expert view divides damaged buildings marked by Copernicus by the buildings in its area. The two do not count the same thing, so compare districts within one view. Not adjusted for building height, age or material.'
                : 'La vista del computador divide los techos marcados por el modelo de Microsoft entre los techos visibles el 13 de agosto. La de expertos divide los edificios dañados que marcó Copernicus entre los edificios de su área. No cuentan lo mismo, así que compara comunas dentro de una misma vista. Sin ajuste por altura, edad o material.'}
            </More>
          </p>
        </div>
        <button type="button" className="verify-btn" onClick={() => openVerifySources(view === 'computer' ? wide.source_ids : source_ids)}>
          <ShieldCheck size={12} /> {UI_TEXT[lang].verifySource}
        </button>
      </div>
      <div className="seg" role="group" aria-label={en ? 'Who marked the damage' : 'Quién marcó el daño'} style={{ marginBottom: 10 }}>
        {([['computer', en ? 'Computer, both cities' : 'Computador, dos ciudades'], ['experts', en ? 'Experts, centre only' : 'Expertos, solo el centro']] as const).map(([id, label]) => (
          <button key={id} type="button" className={view === id ? 'active' : ''} aria-pressed={view === id} onClick={() => setView(id)}>{label}</button>
        ))}
      </div>
      <ul className="rate-list">
        {rows.map((r) => (
          <li key={r.name}>
            <span className="rate-name">{r.name}</span>
            <span className="rate-track">
              <i style={{ width: `${(r.rate / max) * 100}%` }} />
            </span>
            <span className="mono rate-value">{d1(r.rate)}</span>
            <span className="rate-meta">{r.note}</span>
          </li>
        ))}
      </ul>
      {view === 'computer' && <HowSureWide />}
      {view === 'experts' && (
      <p className="gap-box" style={{ marginTop: 12 }}>
        <strong>{en ? 'Not assessed by Copernicus: ' : 'Sin evaluar por Copernicus: '}</strong>
        {unrated.map((c) => c.name).join(', ')}.{' '}
        {en
          ? `Together they hold ${n(unrated.reduce((s, c) => s + c.footprints, 0))} buildings. A missing point there does not mean an undamaged building.`
          : `Juntas suman ${n(unrated.reduce((s, c) => s + c.footprints, 0))} edificios. Que no haya un punto allí no significa que el edificio esté intacto.`}
      </p>
      )}
      <button
        type="button"
        className="btn-outline"
        style={{ marginTop: 10 }}
        onClick={() => {
          applyPreset(view === 'computer' ? 'rate' : 'experts');
          setActiveTab('map');
        }}
      >
        {en ? 'See it on the map' : 'Ver en el mapa'}
      </button>
    </div>
  );
};
