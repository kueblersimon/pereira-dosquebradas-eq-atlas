import React, { useMemo, useState } from 'react';
import { Pause, Play, ShieldCheck } from 'lucide-react';
import { useAtlas } from '../context/AppContext';
import { UI_TEXT } from '../i18n/translations';
import { useClock, useWidth } from '../lib/hooks';
import { CURVES, evalSa } from '../lib/spectra';
import { TechDetails, Term } from './Plain';
import { TerrainProfileCard } from './TerrainProfileCard';

type Soil = 'ash' | 'fill' | 'river' | 'mud';
const SOIL_COLOR: Record<Soil, string> = { ash: '#E0A458', fill: '#A63D2B', river: '#7FA8A3', mud: '#C98A7D' };

interface Place {
  id: string;
  from: number;
  to: number;
  soil: Soil;
  /** Metres of soft ground used in the drawing: the middle of the published range, or its maximum for the valley. */
  thick: number;
  curve: string | null;
  name: { en: string; es: string };
  plain: { en: string; es: string };
  tech: { en: string; es: string };
  sources: string[];
}

/** Kilometre ranges are where the profile crosses each hand-drawn soil zone. Uncovered stretches stay blank. */
const PLACES: Place[] = [
  {
    id: 'cuba', from: 0, to: 0.84, soil: 'ash', thick: 15, curve: 'Z2',
    name: { en: 'Cuba', es: 'Cuba' },
    plain: { en: 'A flat plain with 10 to 20 metres of soft volcanic ash. Waves slow down in it and grow.', es: 'Una planicie con 10 a 20 metros de ceniza volcánica blanda. Las ondas se frenan en ella y crecen.' },
    tech: { en: 'Zone 2B: 10–20 m ash over terraces 20–30 m deep, Vs below 280 m/s. Fa 1.60, Fv 1.67. The Casa de Justicia collapsed in this sector.', es: 'Zona 2B: 10–20 m de ceniza sobre terrazas hasta 20–30 m, Vs menor de 280 m/s. Fa 1,60, Fv 1,67. La Casa de Justicia colapsó en este sector.' },
    sources: ['SRC-011', 'SRC-016'],
  },
  {
    id: 'fill', from: 2.63, to: 3.77, soil: 'fill', thick: 10, curve: 'Z6',
    name: { en: 'Filled-in land', es: 'Rellenos' },
    plain: { en: 'Old hollows filled in by people to build on. Loose fill can sink unevenly, and slow shaking grows most here under the building rules.', es: 'Hondonadas que la gente rellenó para construir. El relleno suelto puede hundirse de forma desigual y, según las normas, aquí es donde más crece la sacudida lenta.' },
    tech: { en: 'Zone 6: 6–15 m of fill over up to 20 m of ash. Highest long-period factor in Decree 932: Fv 2.67, TL 6.4 s.', es: 'Zona 6: 6–15 m de relleno sobre hasta 20 m de ceniza. Mayor factor de periodo largo del Decreto 932: Fv 2,67, TL 6,4 s.' },
    sources: ['SRC-011', 'SRC-012'],
  },
  {
    id: 'centro', from: 3.83, to: 5.39, soil: 'ash', thick: 22.5, curve: 'Z3',
    name: { en: 'City centre', es: 'Centro' },
    plain: { en: 'The most built-up part of Pereira stands on 20 to 25 metres of volcanic ash. Satellites show more damage per building here than in the rest of the area they checked.', es: 'La parte más construida de Pereira está sobre 20 a 25 metros de ceniza volcánica. Los satélites muestran aquí más daño por edificio que en el resto del área que revisaron.' },
    tech: { en: 'Zone 3A: 20–25 m ash over more than 150 m of conglomerate, Vs below 280 m/s. Fa 1.44, Fv 2.40.', es: 'Zona 3A: 20–25 m de ceniza sobre más de 150 m de conglomerado, Vs menor de 280 m/s. Fa 1,44, Fv 2,40.' },
    sources: ['SRC-011', 'SRC-006', 'SRC-023'],
  },
  {
    id: 'otun', from: 5.42, to: 6.14, soil: 'river', thick: 11.5, curve: null,
    name: { en: 'Otún river', es: 'Río Otún' },
    plain: { en: 'River gravel, 8 to 15 metres thick. It is firmer than ash, so slow shaking grows less here.', es: 'Grava de río, de 8 a 15 metros. Es más firme que la ceniza, así que la sacudida lenta crece menos aquí.' },
    tech: { en: 'Zone 5A: 8–15 m of semi-consolidated alluvium. Fa 1.76, Fv 1.17, Tc 0.32 s.', es: 'Zona 5A: 8–15 m de aluvión semiconsolidado. Fa 1,76, Fv 1,17, Tc 0,32 s.' },
    sources: ['SRC-011'],
  },
  {
    id: 'valley', from: 7.01, to: 10.48, soil: 'mud', thick: 70, curve: 'DQ3',
    name: { en: 'Dosquebradas valley', es: 'Valle de Dosquebradas' },
    plain: { en: 'An old lake and swamp filled this valley with up to about 70 metres of mud and sand. A deep, soft bowl like this can keep waves bouncing inside. No instrument here recorded it, so it remains an idea.', es: 'Un antiguo lago y pantano rellenó este valle con hasta unos 70 metros de lodo y arena. Un cuenco hondo y blando puede mantener las ondas rebotando adentro. Ningún instrumento lo registró aquí, así que sigue siendo una idea.' },
    tech: { en: 'Zone 3: up to ~70 m of fluvio-lacustrine and marshy deposits. Fv 2.65 and Tc 0.95 s are our estimates because CARDER Table 5-2 is not public. The bowl shape in the drawing is illustrative; only the maximum depth is published. Resonance would matter mostly for structures with periods of 0.7–1.2 s.', es: 'Zona 3: hasta ~70 m de depósitos fluvio-lacustres y pantanosos. Fv 2,65 y Tc 0,95 s son estimaciones nuestras porque la Tabla 5-2 de CARDER no es pública. La forma del cuenco es ilustrativa; solo se publicó la profundidad máxima. La resonancia afectaría sobre todo a estructuras con periodos de 0,7–1,2 s.' },
    sources: ['SRC-012', 'SRC-008', 'SRC-010'],
  },
];

const TOP = 66;
const PLOT = 250;
/** Fv for zone 5A is not one of the six plotted curves, so its slow-shaking level is computed directly. */
const slowShaking = (p: Place) => {
  const c = CURVES.find((v) => v.id === p.curve);
  return c ? evalSa(c, 1) : 1.2 * 0.25 * 1.17;
};

export const GroundSection: React.FC = () => {
  const { data, lang, openVerifySources } = useAtlas();
  const [box, W] = useWidth<HTMLDivElement>(700);
  const [picked, setPicked] = useState('centro');
  const { ref, t, playing, toggle } = useClock(600, 1, { loop: true });
  const en = lang === 'en';
  const tr = data?.terrainTransect;

  const g = useMemo(() => {
    if (!tr) return null;
    const km = tr.points[tr.points.length - 1][0];
    const el = tr.points.map((p) => p[3]);
    const hi = Math.max(...el);
    const lo = Math.min(...el) - 95;
    const X = (v: number) => (v / km) * W;
    const Y = (m: number) => TOP + ((hi - m) / (hi - lo)) * PLOT;
    const at = (v: number) => tr.points.reduce((a, b) => (Math.abs(b[0] - v) < Math.abs(a[0] - v) ? b : a))[3];
    const soft = (p: Place, v: number) => p.thick * (p.id === 'valley' ? Math.sin((Math.PI * (v - p.from)) / (p.to - p.from)) ** 0.7 : 1);
    const line = tr.points.map((p) => `${X(p[0]).toFixed(1)} ${Y(p[3]).toFixed(1)}`).join(' L');
    const bands = PLACES.map((p) => {
      const pts = tr.points.filter((q) => q[0] >= p.from && q[0] <= p.to);
      const top = pts.map((q) => `${X(q[0]).toFixed(1)} ${Y(q[3]).toFixed(1)}`);
      const bot = [...pts].reverse().map((q) => `${X(q[0]).toFixed(1)} ${Y(q[3] - soft(p, q[0])).toFixed(1)}`);
      return { p, d: `M${[...top, ...bot].join(' L')} Z` };
    });
    // grains of ground that move sideways as the wave climbs
    const dots: Array<{ x: number; y: number; amp: number; lag: number }> = [];
    const pxPerM = PLOT / (hi - lo);
    for (let x = 6; x < W; x += Math.max(13, W / 60)) {
      const v = (x / W) * km;
      const ground = at(v);
      const p = PLACES.find((q) => v >= q.from && v <= q.to);
      const h = p ? Math.max(0.1, soft(p, v)) : 0;
      const gain = p ? slowShaking(p) / 0.3 : 1;
      for (let m = 5; ground - m > lo; m += 11 / pxPerM / 1.0) {
        const inSoft = p && m < h;
        dots.push({ x, y: Y(ground - m), amp: inSoft ? 2.4 + 2.6 * gain * (1 - m / h) : 1.9, lag: inSoft ? h * 0.012 + (m / h - 1) * 1.6 : m * 0.012 });
      }
    }
    return { km, X, Y, at, line, bands, dots, exaggeration: Math.round(pxPerM / (W / (km * 1000))) };
  }, [tr, W]);

  if (!data || !tr || !g) return null;
  const active = PLACES.find((p) => p.id === picked) ?? PLACES[2];
  const H = TOP + PLOT;
  const beat = t * 4.2;
  const grains = g.dots.map((d) => `M${(d.x + d.amp * Math.sin(beat + d.lag)).toFixed(1)} ${d.y.toFixed(1)}h0`).join('');
  const z = data.municipalComparison.exposure_analysis.zone_3a_test;

  return (
    <section className="card illo" id="ground-section" ref={ref}>
      <div className="card-header">
        <div>
          <h2 className="card-title">{en ? 'What lies under your feet' : 'Qué hay bajo tus pies'}</h2>
          <p className="card-subtitle">
            {en ? 'A cut through the ground from Cuba to La Romelia. Tap a number. The dots are grains of ground, swinging as the waves climb.' : 'Un corte del terreno desde Cuba hasta La Romelia. Toca un número. Los puntos son granos de suelo que se mecen cuando suben las ondas.'}
          </p>
        </div>
        <button type="button" className="verify-btn" onClick={() => openVerifySources(['SRC-011', 'SRC-012', ...tr.source_ids])}>
          <ShieldCheck size={12} /> {UI_TEXT[lang].verifySource}
        </button>
      </div>

      <div ref={box}>
        <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={en ? 'Cut through the ground showing soft layers under five places' : 'Corte del terreno con las capas blandas bajo cinco lugares'}>
          <rect width={W} height={H} fill="#E8EEF2" />
          <path d={`M${g.line} L${W} ${H} L0 ${H} Z`} fill="#8D8475" />
          {g.bands.map(({ p, d }) => (
            <path key={p.id} d={d} fill={SOIL_COLOR[p.soil]} stroke={p.id === picked ? '#131A22' : 'none'} strokeWidth="2.5" style={{ cursor: 'pointer' }} onClick={() => setPicked(p.id)} />
          ))}
          <path d={grains} stroke="#2B2620" strokeWidth="2.6" strokeLinecap="round" opacity="0.5" pointerEvents="none" />
          <path d={`M${g.line}`} fill="none" stroke="#4A4235" strokeWidth="2.5" />
          {[1.18, 2.3, 6.6].map((v) => (
            <text key={v} x={g.X(v)} y={g.Y(g.at(v)) + 26} textAnchor="middle" fontSize="15" fontWeight="700" fill="#fff" stroke="#5C5140" strokeWidth="3" paintOrder="stroke">?</text>
          ))}
          {PLACES.map((p, i) => {
            const cx = g.X((p.from + p.to) / 2);
            const y = g.Y(g.at((p.from + p.to) / 2));
            const sway = Math.sin(beat) * slowShaking(p) * 11;
            const on = p.id === picked;
            return (
              <g key={p.id} style={{ cursor: 'pointer' }} onClick={() => setPicked(p.id)}>
                {p.id !== 'otun' && (
                  <path d={`M${cx - 7} ${y} L${cx - 7 + sway} ${y - 30} h14 L${cx + 7} ${y} Z`} fill={on ? '#131A22' : '#56616E'} stroke="#fff" strokeWidth="1" />
                )}
                <circle cx={cx} cy={y - 46} r="12" fill={on ? '#131A22' : '#fff'} stroke="#131A22" strokeWidth="1.5" />
                <text x={cx} y={y - 41.5} textAnchor="middle" fontSize="13" fontWeight="700" fill={on ? '#fff' : '#131A22'}>{i + 1}</text>
              </g>
            );
          })}
          <text x="10" y={H - 12} fontSize="13" fontWeight="600" fill="#fff">{en ? 'Firm gravel and rock' : 'Grava firme y roca'}</text>
        </svg>
      </div>

      <div className="soil-key">
        {([['ash', en ? 'volcanic ash' : 'ceniza volcánica'], ['fill', en ? 'man-made fill' : 'relleno'], ['river', en ? 'river gravel' : 'grava de río'], ['mud', en ? 'lake mud and sand' : 'lodo y arena de lago']] as Array<[Soil, string]>).map(([s, label]) => (
          <span key={s}><i style={{ background: SOIL_COLOR[s] }} />{label}</span>
        ))}
        <span><b>?</b>{en ? 'depth not known to us' : 'profundidad que no conocemos'}</span>
      </div>

      <div className="chip-row">
        <button type="button" className="btn-outline" onClick={toggle}>
          {playing ? <Pause size={15} /> : <Play size={15} />} {playing ? (en ? 'Stop shaking' : 'Detener') : en ? 'Shake the ground' : 'Mover el suelo'}
        </button>
        {PLACES.map((p, i) => (
          <button key={p.id} type="button" className={`chip-btn ${p.id === picked ? 'active' : ''}`} onClick={() => setPicked(p.id)}>
            {i + 1}. {p.name[lang]}
          </button>
        ))}
      </div>

      <div className="illo-answer" aria-live="polite">
        <strong>{active.name[lang]}</strong>
        <p>{active.plain[lang]}</p>
      </div>
      <p className="illo-aside">
        {en ? 'Why does soft ground matter? Soils such as ' : '¿Por qué importa el suelo blando? Suelos como la '}
        <Term id="ash" />
        {en ? ' and mud slow the waves down. The energy piles up, so the ground swings wider.' : ' y el lodo frenan las ondas. La energía se acumula y el suelo se mece más.'}
      </p>

      <TechDetails title={en ? `Technical details: ${active.name.en} and the profile` : `Detalles técnicos: ${active.name.es} y el perfil`}>
        <p>{active.tech[lang]}</p>
        {active.id === 'centro' && (
          <p>
            {en
              ? `Counted per building, mapped damage inside this zone is ${z.ratio.toFixed(1)} times the rest of the mapped area (${z.inside.per_1000} against ${z.rest_of_aoi.per_1000} per 1,000). Moving the approximate outline ${z.shift_m} m gives ${z.ratio_min.toFixed(1)} to ${z.ratio_max.toFixed(1)} times. Taller and older buildings in the centre could explain part of it.`
              : `Por edificio, el daño mapeado en esta zona es ${z.ratio.toFixed(1)} veces el del resto del área mapeada (${z.inside.per_1000} frente a ${z.rest_of_aoi.per_1000} por 1.000). Al mover ${z.shift_m} m el contorno aproximado da entre ${z.ratio_min.toFixed(1)} y ${z.ratio_max.toFixed(1)} veces. Los edificios más altos y antiguos del centro podrían explicar una parte.`}
          </p>
        )}
        <p>
          {en
            ? `The surface is measured, with heights stretched about ${g.exaggeration} times. Layers use the same stretch and the middle of each published thickness range. Building sway is exaggerated and proportional to the design spectrum at 1 second (${slowShaking(active).toFixed(2)} g here), which is a rule for engineers, not a recording of this earthquake.`
            : `La superficie es medida, con alturas exageradas unas ${g.exaggeration} veces. Las capas usan la misma escala y el punto medio de cada rango de espesor publicado. El balanceo está exagerado y es proporcional al espectro de diseño a 1 segundo (${slowShaking(active).toFixed(2)} g aquí), que es una norma para ingenieros y no un registro de este sismo.`}
        </p>
        <button type="button" className="verify-btn" style={{ alignSelf: 'flex-start' }} onClick={() => openVerifySources(active.sources)}>
          <ShieldCheck size={12} /> {active.sources.join(', ')}
        </button>
        <TerrainProfileCard />
      </TechDetails>
    </section>
  );
};
