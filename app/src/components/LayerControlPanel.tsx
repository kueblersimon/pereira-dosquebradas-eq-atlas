import React, { useState } from 'react';
import { Check, ChevronDown, Layers, Sparkles } from 'lucide-react';
import { useAtlas } from '../context/AppContext';
import { UI_TEXT } from '../i18n/translations';
import type { LayerVisibility } from '../types/atlas';

interface LayerItem {
  key: keyof LayerVisibility;
  labelEn: string;
  labelEs: string;
  metaEn: string;
  metaEs: string;
  swatchClass: string;
  swatchStyle?: React.CSSProperties;
}

export const LayerControlPanel: React.FC = () => {
  const { data, lang, visibleLayers, toggleLayer, applyPreset } = useAtlas();
  const [open, setOpen] = useState(false);
  const t = UI_TEXT[lang];

  const count = (fc?: { features: unknown[] }) => fc?.features.length ?? 0;
  const impacts = data?.impactsPoints.features ?? [];
  const satPts = impacts.filter((f) => f.properties.confidence_tier === 'satellite_unvalidated').length;
  const citizenPts = impacts.filter((f) => f.properties.dataset === 'chatmap_osm').length;
  const sites = [...(data?.infrastructureNodes.features ?? []), ...impacts.filter((f) => f.properties.dataset === 'landmark_incident')];
  const located = sites.filter((f) => f.geometry).length;

  const dqCov = data?.municipalComparison.exposure_analysis.coverage.Dosquebradas;
  const gapPct = dqCov ? Math.round((100 * dqCov.footprints_unassessed) / dqCov.footprints) : 0;

  const items: LayerItem[] = [
    {
      key: 'satelliteDamage',
      labelEn: 'Satellite Damage (Copernicus + SERTIT)',
      labelEs: 'Daño satelital (Copernicus + SERTIT)',
      metaEn: `${satPts} pts · unvalidated`,
      metaEs: `${satPts} pts · sin validar`,
      swatchClass: 'layer-swatch circle',
      swatchStyle: { background: '#C83E2B', border: '1.5px solid #fff' },
    },
    {
      key: 'damageGrid',
      labelEn: 'Damage per 1,000 Buildings',
      labelEs: 'Daño por cada 1.000 edificios',
      metaEn: '250 m cells · grey = not assessed',
      metaEs: 'celdas de 250 m · gris = sin evaluar',
      swatchClass: 'layer-swatch',
      swatchStyle: { background: 'linear-gradient(90deg, #F2C3B6, #C2432F, #741A10)' },
    },
    {
      key: 'citizenReports',
      labelEn: 'ChatMap Citizen Reports',
      labelEs: 'Reportes ciudadanos ChatMap',
      metaEn: `${citizenPts} unique · crowd`,
      metaEs: `${citizenPts} únicos · comunidad`,
      swatchClass: 'layer-swatch circle',
      swatchStyle: { background: '#D97706', border: '1.5px solid #fff' },
    },
    {
      key: 'infrastructure',
      labelEn: 'Hospitals, Schools, Collapses & Lifelines',
      labelEs: 'Hospitales, colegios, colapsos y líneas vitales',
      metaEn: `${located} located · ${sites.length - located} missing`,
      metaEs: `${located} ubic. · ${sites.length - located} sin coord.`,
      swatchClass: 'layer-swatch circle',
      swatchStyle: { background: '#131A22', border: '2px solid #0F766E' },
    },
    {
      key: 'coverageAndGaps',
      labelEn: 'Satellite AOI vs. Blind Spot',
      labelEs: 'AOI satelital vs. Punto ciego',
      metaEn: `${gapPct}% of Dosquebradas not assessed`,
      metaEs: `${gapPct}% de Dosquebradas sin evaluar`,
      swatchClass: 'layer-swatch gap',
    },
    {
      key: 'microzonationPereira',
      labelEn: 'Microzonation — Pereira (Dec. 932)',
      labelEs: 'Microzonificación — Pereira (Dec. 932)',
      metaEn: '10 zones · approx. hatched',
      metaEs: '10 zonas · aprox. rayado',
      swatchClass: 'layer-swatch hatched',
    },
    {
      key: 'microzonationDosquebradas',
      labelEn: 'Microzonation — Dosquebradas (CARDER)',
      labelEs: 'Microzonificación — Dosquebradas',
      metaEn: '5 zones · 70m basin',
      metaEs: '5 zonas · cuenca 70 m',
      swatchClass: 'layer-swatch hatched',
      swatchStyle: { borderColor: '#C83E2B' },
    },
    {
      key: 'comunas',
      labelEn: 'Comunas, Sectors & Curfew Zones',
      labelEs: 'Comunas, sectores y toques de queda',
      metaEn: `${count(data?.comunasApprox)} outlines · OpenStreetMap`,
      metaEs: `${count(data?.comunasApprox)} contornos · OpenStreetMap`,
      swatchClass: 'layer-swatch',
      swatchStyle: { background: 'rgba(14, 107, 168, 0.14)', border: '1.5px solid #0E6BA8' },
    },
    {
      key: 'feltIntensity',
      labelEn: 'Felt Intensity (USGS reports)',
      labelEs: 'Intensidad sentida (reportes USGS)',
      metaEn: `${count(data?.feltIntensity)} cells · faint = few responses`,
      metaEs: `${count(data?.feltIntensity)} celdas · tenue = pocas respuestas`,
      swatchClass: 'layer-swatch',
      swatchStyle: { background: 'linear-gradient(90deg, #D9D3F0, #7462C2, #43319A)' },
    },
    {
      key: 'seismicStations',
      labelEn: 'SGC Accelerograph Stations',
      labelEs: 'Acelerógrafos SGC (red CM)',
      metaEn: `${count(data?.shakemapStations)} stations ≤ 130 km`,
      metaEs: `${count(data?.shakemapStations)} estaciones ≤ 130 km`,
      swatchClass: 'layer-swatch circle',
      swatchStyle: { background: '#0F766E', border: '1.5px solid #fff' },
    },
    {
      key: 'mmiContours',
      labelEn: 'USGS ShakeMap MMI Contours',
      labelEs: 'Contornos MMI (USGS ShakeMap)',
      metaEn: 'MMI 4.5–8.0 regional',
      metaEs: 'MMI 4,5–8,0 regional',
      swatchClass: 'layer-swatch',
      swatchStyle: { background: 'transparent', border: '2px solid #D97706' },
    },
    {
      key: 'hillshade',
      labelEn: 'DEM Relief Hillshade',
      labelEs: 'Sombreado de relieve (DEM)',
      metaEn: 'AWS Terrarium open DEM',
      metaEs: 'DEM abierto AWS Terrarium',
      swatchClass: 'layer-swatch',
      swatchStyle: { background: 'linear-gradient(135deg, #c7c4bc, #7b7a74)' },
    },
    {
      key: 'hypotheses',
      labelEn: 'Scientific Hypotheses (Speculative)',
      labelEs: 'Hipótesis científicas (Especulativo)',
      metaEn: '5 corridors · clearly dashed',
      metaEs: '5 corredores · punteado',
      swatchClass: 'layer-swatch hypothesis',
    },
  ];

  const activeCount = Object.values(visibleLayers).filter(Boolean).length;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      <button
        id="layer-panel-toggle"
        type="button"
        className={`map-pill-btn ${open ? 'active' : ''}`}
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
      >
        <Layers size={15} />
        <span>{t.layers}</span>
        <span className="mono" style={{ fontSize: '0.68rem', opacity: 0.78 }}>
          ({activeCount})
        </span>
        <ChevronDown size={14} style={{ transform: open ? 'rotate(180deg)' : 'none', transition: 'transform 0.15s' }} />
      </button>

      {open && (
        <div className="layer-panel" id="layer-control-panel" role="region" aria-label={t.layers}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span className="mono" style={{ fontSize: '0.66rem', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
              {lang === 'en' ? 'Quick Views' : 'Vistas rápidas'}
            </span>
          </div>
          <div className="preset-row">
            <button type="button" className="preset-btn" onClick={() => applyPreset('damage')}>
              {t.presetDamage}
            </button>
            <button type="button" className="preset-btn" onClick={() => applyPreset('rate')}>
              {t.presetRate}
            </button>
            <button type="button" className="preset-btn" onClick={() => applyPreset('felt')}>
              {t.presetFelt}
            </button>
            <button type="button" className="preset-btn" onClick={() => applyPreset('why')}>
              {t.presetWhy}
            </button>
            <button type="button" className="preset-btn" onClick={() => applyPreset('gaps')}>
              {t.presetGaps}
            </button>
            <button
              type="button"
              className="preset-btn"
              onClick={() => applyPreset('hypotheses')}
              style={{ borderColor: 'rgba(79,70,229,0.45)', color: 'var(--tier-hypothesis)' }}
            >
              <Sparkles size={11} style={{ verticalAlign: -1, marginRight: 3 }} />
              {t.presetHyp}
            </button>
          </div>

          <div style={{ borderTop: '1px solid var(--border-light)', paddingTop: 8 }} className="layer-list">
            {items.map((item) => {
              const on = visibleLayers[item.key];
              return (
                <button
                  key={item.key}
                  id={`toggle-layer-${item.key}`}
                  type="button"
                  className={`layer-row ${on ? 'on' : ''}`}
                  onClick={() => toggleLayer(item.key)}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 9, minWidth: 0 }}>
                    <span className={item.swatchClass} style={item.swatchStyle} />
                    <div style={{ minWidth: 0 }}>
                      <div className="layer-name">{lang === 'en' ? item.labelEn : item.labelEs}</div>
                      <div className="layer-meta">{lang === 'en' ? item.metaEn : item.metaEs}</div>
                    </div>
                  </div>
                  <span className="layer-check">{on && <Check size={12} strokeWidth={3} />}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
