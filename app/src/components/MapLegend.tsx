import React, { useState } from 'react';
import { ChevronDown, Info } from 'lucide-react';
import { SQUARES, useAtlas } from '../context/AppContext';
import type { Language, LayerVisibility, Underground } from '../types/atlas';
import { PinIcon, type IconKind } from '../lib/mapIcons';
import { FELT_STEPS, GROUND_STEPS, LEVELS, LEVEL_NONE, RATE_STEPS, UNASSESSED_COLOR, type Step } from './mapScales';

const Ramp: React.FC<{ title: string; steps: Step[]; extra?: string; note: string }> = ({ title, steps, extra, note }) => (
  <div className="legend-ramp">
    <strong>{title}</strong>
    <div className="ramp-steps">
      {steps.map((s) => (
        <span key={s.min}>
          <i style={{ background: s.color }} />
          {s.label}
        </span>
      ))}
      {extra && (
        <span>
          <i style={{ background: UNASSESSED_COLOR, opacity: 0.45 }} />
          {extra}
        </span>
      )}
    </div>
    <small>{note}</small>
  </div>
);

/** All damage sources together, or one at a time. */
const SourceSwitch: React.FC = () => {
  const { lang, visibleLayers: v, toggleLayer } = useAtlas();
  const names: Record<(typeof SQUARES)[number], [string, string]> = {
    allDamage: ['All sources', 'Todas las fuentes'], inspections: ['On the ground', 'En el lugar'], igacAreas: ['Geographic institute', 'Instituto geográfico'], wideDamage: ['Computer', 'Computador'], damageGrid: ['Experts', 'Expertos'],
  };
  if (!SQUARES.some((k) => v[k])) return null;
  return (
    <div className="source-switch" role="group" aria-label={lang === 'en' ? 'Damage from' : 'Daños según'}>
      {SQUARES.map((k) => <button key={k} id={`source-${k}`} type="button" className={v[k] ? 'active' : ''} aria-pressed={v[k]} onClick={() => !v[k] && toggleLayer(k)}>{names[k][lang === 'en' ? 0 : 1]}</button>)}
    </div>
  );
};

/** Explains only what is on the map right now, in everyday words. */
export const MapLegend: React.FC<{ layers: LayerVisibility; lang: Language; compact?: boolean; groups?: Underground['groups'] }> = ({ layers: v, lang, compact = false, groups = [] }) => {
  const [open, setOpen] = useState(() => typeof window === 'undefined' || window.innerWidth >= 720);
  const en = lang === 'en';
  const dot = (color: string, size = 11) => <i className="legend-dot" style={{ background: color, width: size, height: size }} />;
  const pin = (kind: IconKind, hollow = false) => <PinIcon kind={kind} hollow={hollow} size={20} />;
  const box = (cls: string) => <span className={`layer-swatch ${cls}`} style={{ width: 18, height: 13 }} />;
  const rows: Array<[React.ReactNode, string]> = [];

  const square = (c: string) => <span className="layer-swatch" style={{ width: 18, height: 13, background: c }} />;
  if (v.allDamage) {
    for (const l of [...LEVELS].reverse()) rows.push([square(l.color), l[lang][0].toUpperCase() + l[lang].slice(1)]);
    rows.push([square(LEVEL_NONE), en ? 'Nobody looked here' : 'Nadie miró aquí']);
  }
  if (v.igacAreas) {
    rows.push([square(LEVELS[3].color), en ? 'Holds an area marked as destroyed' : 'Contiene un área marcada como destruida']);
    rows.push([square(LEVELS[2].color), en ? 'Holds an area marked as affected' : 'Contiene un área marcada como afectada']);
    rows.push([square(LEVELS[1].color), en ? 'Only areas still to be confirmed' : 'Solo áreas por confirmar']);
  }
  if (v.satelliteDamage) {
    rows.push([dot('#9B2819', 12), en ? 'Destroyed, seen by satellite' : 'Destruido, visto por satélite']);
    rows.push([dot('#C83E2B', 9), en ? 'Damaged, seen by satellite' : 'Dañado, visto por satélite']);
  }
  if (v.citizenReports) rows.push([dot('#D97706'), en ? 'Report sent by a resident' : 'Reporte de un habitante']);
  if (v.infrastructure) {
    rows.push([pin('hospital'), 'Hospital']);
    rows.push([pin('school'), en ? 'School or university' : 'Colegio o universidad']);
    rows.push([pin('collapse'), en ? 'Collapse or severe damage' : 'Colapso o daño grave']);
    rows.push([pin('collapse', true), en ? 'Same, exact building unknown' : 'Igual, edificio exacto desconocido']);
  }
  if (v.coverageAndGaps) rows.push([box('gap'), en ? 'Outside the experts\' satellite survey' : 'Fuera del estudio satelital de los expertos']);
  if (v.microzonationPereira || v.microzonationDosquebradas) {
    const soil = (c: string) => <span className="layer-swatch" style={{ width: 18, height: 13, background: `${c}55`, border: `1.5px solid ${c}` }} />;
    rows.push([soil('#2E7D6F'), en ? 'Firm ground' : 'Suelo firme']);
    rows.push([soil('#3A86A8'), en ? 'Fairly firm ground' : 'Suelo medianamente firme']);
    rows.push([soil('#D97706'), en ? 'Soft ground' : 'Suelo blando']);
    rows.push([soil('#C83E2B'), en ? 'Very deep soft ground' : 'Suelo blando muy hondo']);
    rows.push([soil('#6D2A56'), en ? 'Man-made fill, loose' : 'Relleno hecho por personas, suelto']);
    if (v.microzonationPereira) rows.push([soil('#8A7F6D'), en ? 'Thinner soft soil on slopes' : 'Suelo blando más delgado, en laderas']);
    if (v.microzonationDosquebradas) rows.push([<span key="b" style={{ width: 18, borderTop: '2px dashed #526071' }} />, en ? 'Dashed edge (Dosquebradas): from a copy of the study' : 'Borde discontinuo (Dosquebradas): de una copia del estudio']);
  }
  if (v.comunas) {
    rows.push([<span key="c" className="layer-swatch" style={{ width: 18, height: 13, background: 'rgba(200,62,43,.16)', border: '1.5px solid #9B2819' }} />, en ? 'District with a curfew' : 'Comuna con toque de queda']);
    rows.push([<span key="d" className="layer-swatch" style={{ width: 18, height: 13, background: 'rgba(14,107,168,.14)', border: '1.5px solid #0E6BA8' }} />, en ? 'Other district' : 'Otra comuna o sector']);
  }
  if (v.seismicStations) {
    rows.push([pin('station'), en ? 'Shaking sensor' : 'Sensor de sacudida']);
    rows.push([pin('station', true), en ? 'Sensor with a discarded reading' : 'Sensor con lectura descartada']);
  }
  if (v.geologyUnits) {
    for (const g of groups) rows.push([<span key={g.id} className="layer-swatch" style={{ width: 18, height: 13, background: g.color }} />, en ? g.en : g.es]);
  }
  if (v.activeFaults) {
    rows.push([<span key="s" style={{ width: 18, borderTop: '1.5px solid #4A2C17' }} />, en ? 'Mapped fault, activity not stated' : 'Falla del mapa, actividad no indicada']);
    rows.push([<span key="h" style={{ width: 18, borderTop: '2px dotted #4A2C17' }} />, en ? 'Same, hidden under younger ground' : 'Igual, oculta bajo suelo más joven']);
    rows.push([<span key="f" style={{ width: 18, borderTop: '3px solid #4A2C17' }} />, en ? 'Known active fault' : 'Falla activa conocida']);
    rows.push([dot('#C83E2B', 13), en ? 'Here, 116 km down, it started' : 'Aquí empezó, a 116 km de profundidad']);
  }
  if (v.newsReports) rows.push([pin('news', true), en ? 'Neighbourhood named in the news, not checked' : 'Barrio nombrado en las noticias, sin verificar']);
  if (v.plannedShelters) rows.push([pin('shelter'), en ? 'Planned emergency shelter, city plan' : 'Refugio temporal previsto, plan de la ciudad']);
  if (v.mmiContours) rows.push([<span key="m" style={{ width: 18, borderTop: '2.5px solid #D97706' }} />, en ? 'Lines of equal calculated shaking' : 'Líneas de igual sacudida calculada']);
  if (v.hypotheses) rows.push([box('hypothesis'), en ? 'Idea being tested, not a fact' : 'Idea por comprobar, no un hecho']);

  if (rows.length === 0 && !v.damageGrid && !v.wideDamage && !v.feltIntensity && !v.inspections) return null;

  return (
    <div className={`map-key ${open ? 'open' : ''} ${compact ? 'compact' : ''}`} id="map-key">
      <button type="button" className="map-key-toggle" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <Info size={15} /> {en ? 'What am I seeing?' : '¿Qué estoy viendo?'}
        <ChevronDown size={14} style={{ transform: open ? 'none' : 'rotate(180deg)' }} />
      </button>
      {open && (
        <div className="map-key-body">
          {!compact && <SourceSwitch />}
          {v.allDamage && <small>{en ? 'Four kinds of sources, side by side. A square takes the worst thing any of them recorded. Pereira has more sources than Dosquebradas. Pale does not mean undamaged. Tap a square to see who saw what.' : 'Cuatro tipos de fuentes, una al lado de la otra. Cada cuadro toma lo peor que registró alguna. Pereira tiene más fuentes que Dosquebradas. Claro no significa sin daño. Toca un cuadro para ver quién vio qué.'}</small>}
          {v.igacAreas && <small>{en ? 'Marked by the geographic institute IGAC. We found no description of how. No colour: nothing marked there.' : 'Marcadas por el instituto geográfico IGAC. No encontramos una descripción de cómo. Sin color: nada marcado allí.'}</small>}
          {v.inspections && (
            <Ramp
              title={en ? 'Buildings found unfit or badly damaged on the ground, in every 1,000' : 'Edificios encontrados inhabitables o con daño grave en el lugar, por cada 1.000'}
              steps={GROUND_STEPS}
              note={en ? 'Pereira: city inspections. Dosquebradas: notes of the gas company from the first week. They judged differently, so do not compare the two cities here. No colour: no visit that we can place.' : 'Pereira: inspecciones de la ciudad. Dosquebradas: notas de la empresa de gas de la primera semana. Juzgaron de forma distinta, así que no compares aquí las dos ciudades. Sin color: ninguna visita que podamos ubicar.'}
            />
          )}
          {v.wideDamage && (
            <Ramp
              title={en ? 'Roofs that look broken, in every 1,000' : 'Techos que se ven rotos, por cada 1.000'}
              steps={RATE_STEPS}
              extra={en ? 'no clear view' : 'sin vista clara'}
              note={en ? 'Marked by a computer on a satellite picture of 13 August, not checked on the ground. Each square is 250 m wide. Where there are few roofs, a single mark can turn a square dark. Pale does not mean safe: cracked walls do not show from above.' : 'Marcados por un computador en una imagen satelital del 13 de agosto, sin verificar en el lugar. Cada cuadro mide 250 m. Donde hay pocos techos, una sola marca puede oscurecer un cuadro. Un color claro no significa a salvo: los muros agrietados no se ven desde arriba.'}
            />
          )}
          {v.damageGrid && (
            <Ramp
              title={en ? 'Damaged buildings in every 1,000, marked by experts' : 'Edificios dañados por cada 1.000, marcados por expertos'}
              steps={RATE_STEPS}
              extra={en ? 'not checked' : 'sin revisar'}
              note={en ? 'We count per 250 m square. Zoom in to see each damaged building as a dot.' : 'Contamos por cuadros de 250 m. Acércate para ver cada edificio dañado como un punto.'}
            />
          )}
          {v.feltIntensity && (
            <Ramp
              title={en ? 'How strong it felt, out of 10' : 'Qué tan fuerte se sintió, de 10'}
              steps={FELT_STEPS}
              note={en ? 'The US Geological Survey groups answers in 1 km squares. Faint and dashed: fewer than 3 answers.' : 'El Servicio Geológico de EE. UU. agrupa las respuestas en cuadros de 1 km. Tenue y punteado: menos de 3 respuestas.'}
            />
          )}
          {rows.length > 0 && (
            <ul>
              {rows.map(([icon, label]) => (
                <li key={label}>
                  <span className="legend-icon">{icon}</span>
                  {label}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
};
