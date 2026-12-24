import React, { useState } from 'react';
import { Check, ChevronDown, Columns2, Layers } from 'lucide-react';
import { useAtlas, type LayerPreset } from '../context/AppContext';
import { UI_TEXT } from '../i18n/translations';
import type { LayerVisibility } from '../types/atlas';

/** One switch: the everyday name first, the technical name and counts underneath. */
interface LayerItem {
  key: keyof LayerVisibility;
  en: string;
  es: string;
  techEn: string;
  techEs: string;
  swatch?: string;
  style?: React.CSSProperties;
}

const PRESET_ORDER: Array<{ id: LayerPreset; label: string; swatch: string }> = [
  { id: 'rate', label: 'presetRate', swatch: 'linear-gradient(90deg,#F2C3B6,#C2432F,#741A10)' },
  { id: 'damage', label: 'presetDamage', swatch: '#C83E2B' },
  { id: 'felt', label: 'presetFelt', swatch: 'linear-gradient(90deg,#D9D3F0,#7462C2,#43319A)' },
  { id: 'why', label: 'presetWhy', swatch: '#D97706' },
  { id: 'rocks', label: 'presetRocks', swatch: 'linear-gradient(135deg,#E7B04C 50%,#7FA58C 50%)' },
  { id: 'faults', label: 'presetFaults', swatch: '#4A2C17' },
  { id: 'gaps', label: 'presetGaps', swatch: '#526071' },
  { id: 'hypotheses', label: 'presetHyp', swatch: '#4F46E5' },
];

export const LayerControlPanel: React.FC<{ onCompare?: () => void }> = ({ onCompare }) => {
  const { data, lang, visibleLayers, toggleLayer, applyPreset } = useAtlas();
  const [open, setOpen] = useState(false);
  const t = UI_TEXT[lang];
  const en = lang === 'en';

  const count = (fc?: { features: unknown[] }) => fc?.features.length ?? 0;
  const impacts = data?.impactsPoints.features ?? [];
  const satPts = impacts.filter((f) => f.properties.confidence_tier === 'satellite_unvalidated').length;
  const citizenPts = impacts.filter((f) => f.properties.dataset === 'chatmap_osm').length;
  const sites = [...(data?.infrastructureNodes.features ?? []), ...impacts.filter((f) => f.properties.dataset === 'landmark_incident')];
  const gem = (data?.activeFaults.features ?? []).filter((f) => f.properties.catalog === 'gem_active').length;
  const located = sites.filter((f) => f.geometry).length;
  const dqCov = data?.municipalComparison.exposure_analysis.coverage.Dosquebradas;
  const gapPct = dqCov ? Math.round((100 * dqCov.footprints_unassessed) / dqCov.footprints) : 0;

  const wideSquares = data?.municipalComparison.wide_damage.squares.computer ?? 0;

  const checks = data?.municipalComparison.ground_checks;
  const num = (v?: number) => (v ?? 0).toLocaleString(en ? 'en-US' : 'es-CO');

  const groups: Array<{ en: string; es: string; items: LayerItem[] }> = [
    {
      en: 'Damage: all together, or one source at a time',
      es: 'Daños: todo junto, o una fuente a la vez',
      items: [
        { key: 'allDamage', en: 'All sources together', es: 'Todas las fuentes juntas', techEn: 'Worst thing any source recorded in each 250 m square, never added up', techEs: 'Lo peor que registró alguna fuente en cada cuadro de 250 m, nunca sumado', style: { background: 'linear-gradient(90deg, #EDB9A6, #CC523C, #741A10)' } },
        { key: 'inspections', en: 'Seen on the ground', es: 'Visto en el lugar', techEn: `Pereira: ${num(checks?.inspections.on_map)} city inspections. Dosquebradas: ${num(checks?.gas.on_map)} notes of the gas company`, techEs: `Pereira: ${num(checks?.inspections.on_map)} inspecciones de la ciudad. Dosquebradas: ${num(checks?.gas.on_map)} notas de la empresa de gas`, style: { background: 'linear-gradient(90deg, #EDB9A6, #B93D2B, #741A10)' } },
        { key: 'igacAreas', en: 'Areas marked by the geographic institute', es: 'Áreas marcadas por el instituto geográfico', techEn: 'IGAC, both cities, method not described', techEs: 'IGAC, las dos ciudades, método sin describir', style: { background: 'linear-gradient(90deg, #EDB9A6, #CC523C, #741A10)' } },
      ],
    },
    {
      en: 'Damage seen from space, and more',
      es: 'Daños vistos desde el espacio y más',
      items: [
        { key: 'wideDamage', en: 'Damage in both cities, marked by a computer', es: 'Daño en las dos ciudades, marcado por un computador', techEn: `Microsoft AI, rate per 1,000 roofs in ${wideSquares} squares, not checked on site`, techEs: `IA de Microsoft, tasa por 1.000 techos en ${wideSquares} cuadros, sin verificar en sitio`, style: { background: 'linear-gradient(90deg, #F2C3B6, #C2432F, #741A10)' } },
        { key: 'damageGrid', en: 'Damage in central Pereira, marked by experts', es: 'Daño en el centro de Pereira, marcado por expertos', techEn: 'Copernicus, rate per 1,000 buildings, 250 m squares', techEs: 'Copernicus, tasa por 1.000 edificios, cuadros de 250 m', style: { background: 'linear-gradient(90deg, #F2C3B6, #C2432F, #741A10)' } },
        { key: 'satelliteDamage', en: 'Each damaged building seen by satellite', es: 'Cada edificio dañado visto por satélite', techEn: `Copernicus + SERTIT, ${satPts} points, not checked on site`, techEs: `Copernicus + SERTIT, ${satPts} puntos, sin verificar en sitio`, swatch: 'circle', style: { background: '#C83E2B' } },
        { key: 'citizenReports', en: 'Reports sent by residents', es: 'Reportes de habitantes', techEn: `ChatMap, ${citizenPts} reports, not checked`, techEs: `ChatMap, ${citizenPts} reportes, sin verificar`, swatch: 'circle', style: { background: '#D97706' } },
        { key: 'infrastructure', en: 'Hospitals, schools and known collapses', es: 'Hospitales, colegios y colapsos conocidos', techEn: `${located} on the map, ${sites.length - located} without a location`, techEs: `${located} en el mapa, ${sites.length - located} sin ubicación`, swatch: 'circle', style: { background: '#0F766E' } },
        { key: 'coverageAndGaps', en: 'Outside the experts\' satellite survey', es: 'Fuera del estudio satelital de los expertos', techEn: `Copernicus area; ${gapPct}% of Dosquebradas outside`, techEs: `Área Copernicus; ${gapPct}% de Dosquebradas por fuera`, swatch: 'gap' },
      ],
    },
    {
      en: 'Ground and shaking',
      es: 'Suelo y sacudida',
      items: [
        { key: 'feltIntensity', en: 'How strong people felt it', es: 'Qué tan fuerte lo sintió la gente', techEn: `USGS "Did You Feel It?", ${count(data?.feltIntensity)} squares`, techEs: `USGS "Did You Feel It?", ${count(data?.feltIntensity)} cuadros`, style: { background: 'linear-gradient(90deg, #D9D3F0, #7462C2, #43319A)' } },
        { key: 'microzonationPereira', en: 'Types of ground in Pereira', es: 'Tipos de suelo en Pereira', techEn: 'Official microzonation, city map portal, 2019', techEs: 'Microzonificación oficial, portal de mapas de la ciudad, 2019', style: { background: '#D9770699', border: '1.5px solid #D97706' } },
        { key: 'microzonationDosquebradas', en: 'Types of ground in Dosquebradas', es: 'Tipos de suelo en Dosquebradas', techEn: 'Microzonation, copy of the CARDER study of 1999 to 2000', techEs: 'Microzonificación, copia del estudio CARDER de 1999 a 2000', swatch: 'hatched', style: { borderColor: '#C83E2B' } },
        { key: 'geologyUnits', en: 'Rock and soil at the surface', es: 'Roca y suelo en la superficie', techEn: 'National geological atlas 2023, 1:500,000', techEs: 'Atlas Geológico de Colombia 2023, 1:500.000', style: { background: 'linear-gradient(135deg, #E7B04C 50%, #7FA58C 50%)' } },
        { key: 'activeFaults', en: 'Faults: cracks in the rock', es: 'Fallas: grietas en la roca', techEn: `${gem} known active (GEM), ${count(data?.activeFaults) - gem} mapped by the national survey (SGC)`, techEs: `${gem} activas conocidas (GEM), ${count(data?.activeFaults) - gem} del mapa nacional (SGC)`, style: { background: 'transparent', border: '2px solid #4A2C17' } },
        { key: 'seismicStations', en: 'Instruments that measured the shaking', es: 'Instrumentos que midieron la sacudida', techEn: `SGC accelerographs, ${count(data?.shakemapStations)} within 130 km`, techEs: `Acelerógrafos del SGC, ${count(data?.shakemapStations)} a menos de 130 km`, swatch: 'circle', style: { background: '#4A3AA7' } },
        { key: 'mmiContours', en: 'Calculated shaking across the region', es: 'Sacudida calculada en la región', techEn: 'USGS ShakeMap MMI contours 4.5–8.0', techEs: 'Contornos MMI 4,5–8,0 del ShakeMap (USGS)', style: { background: 'transparent', border: '2px solid #D97706' } },
        { key: 'hypotheses', en: 'Ideas still being tested', es: 'Ideas aún por comprobar', techEn: '5 scientific hypotheses, speculative', techEs: '5 hipótesis científicas, especulativas', swatch: 'hypothesis' },
      ],
    },
    {
      en: 'Be ready',
      es: 'Prepárate',
      items: [
        { key: 'plannedShelters', en: 'Planned emergency shelters in Pereira', es: 'Refugios temporales previstos en Pereira', techEn: `${count(data?.sheltersPlanned)} places in the city's land-use plan, 2018. Not meeting points`, techEs: `${count(data?.sheltersPlanned)} lugares del plan de ordenamiento, 2018. No son puntos de encuentro`, swatch: 'circle', style: { background: '#1F6F43' } },
      ],
    },
    {
      en: 'Less certain: news and social media',
      es: 'Menos seguro: noticias y redes sociales',
      items: [
        { key: 'newsReports', en: 'Neighbourhoods named in the news', es: 'Barrios nombrados en las noticias', techEn: `${count(data?.newsReports)} areas from newspapers and city notices, not checked by us`, techEs: `${count(data?.newsReports)} zonas según prensa y comunicados, sin verificar por nosotros`, swatch: 'circle', style: { background: '#fff', border: '2.5px solid #8A2F6B' } },
      ],
    },
    {
      en: 'Background',
      es: 'Fondo',
      items: [
        { key: 'comunas', en: 'Districts and night curfews', es: 'Comunas y toques de queda', techEn: `${count(data?.comunasApprox)} outlines from OpenStreetMap`, techEs: `${count(data?.comunasApprox)} contornos de OpenStreetMap`, style: { background: 'rgba(14, 107, 168, 0.14)', border: '1.5px solid #0E6BA8' } },
        { key: 'hillshade', en: 'Hills and valleys', es: 'Montañas y valles', techEn: 'Shaded relief from open elevation data', techEs: 'Relieve sombreado con datos abiertos de elevación', style: { background: 'linear-gradient(135deg, #c7c4bc, #7b7a74)' } },
        { key: 'streetMap', en: 'Normal street map', es: 'Mapa de calles normal', techEn: 'OpenStreetMap', techEs: 'OpenStreetMap', style: { background: 'linear-gradient(135deg, #f2efe9 40%, #f7c97b 40% 60%, #aad3df 60%)' } },
        { key: 'satellitePhoto', en: 'Satellite photo', es: 'Foto satelital', techEn: 'Esri World Imagery; photo dates vary', techEs: 'Esri World Imagery; fechas variables', style: { background: 'linear-gradient(135deg, #6f7d57, #3f5638)' } },
      ],
    },
  ];

  return (
    <div style={{ position: 'relative' }}>
      <button
        id="layer-panel-toggle"
        type="button"
        className={`map-pill-btn ${open ? 'active' : ''}`}
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
      >
        <Layers size={15} />
        <span>{t.layers}</span>
        <ChevronDown size={14} style={{ transform: open ? 'rotate(180deg)' : 'none', transition: 'transform 0.15s' }} />
      </button>

      {open && (
        <div className="layer-panel" id="layer-control-panel" role="region" aria-label={t.layers}>
          <strong className="layer-group-title">{en ? 'What do you want to know?' : '¿Qué quieres saber?'}</strong>
          <div className="preset-row">
            {PRESET_ORDER.map((p) => (
              <button
                key={p.id}
                type="button"
                className="preset-btn"
                onClick={() => {
                  applyPreset(p.id);
                  if (window.innerWidth < 720) setOpen(false);
                }}
              >
                <i style={{ background: p.swatch }} />
                {t[p.label]}
              </button>
            ))}
          </div>
          {onCompare && (
            <button
              type="button"
              id="split-toggle-btn"
              className="btn-outline"
              onClick={() => {
                setOpen(false);
                onCompare();
              }}
            >
              <Columns2 size={15} /> {en ? 'Compare damage and ground side by side' : 'Comparar daño y suelo lado a lado'}
            </button>
          )}
          {groups.map((g) => (
            <div key={g.en} className="layer-list">
              <strong className="layer-group-title">{en ? g.en : g.es}</strong>
              {g.items.map((item) => {
                const on = visibleLayers[item.key];
                return (
                  <button
                    key={item.key}
                    id={`toggle-layer-${item.key}`}
                    type="button"
                    className={`layer-row ${on ? 'on' : ''}`}
                    aria-pressed={on}
                    onClick={() => toggleLayer(item.key)}
                  >
                    <span className={`layer-swatch ${item.swatch ?? ''}`} style={item.style} />
                    <span style={{ minWidth: 0, flex: 1 }}>
                      <span className="layer-name">{en ? item.en : item.es}</span>
                      <span className="layer-meta">{en ? item.techEn : item.techEs}</span>
                    </span>
                    <span className="layer-check">{on && <Check size={12} strokeWidth={3} />}</span>
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
