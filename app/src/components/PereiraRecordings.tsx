import React, { useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { useAtlas } from '../context/AppContext';
import { UI_TEXT } from '../i18n/translations';
import { useWidth } from '../lib/hooks';
import type { PereiraRecords } from '../types/atlas';
import { HOUSES } from '../lib/shake';
import { Answer, HowSure, More, TechDetails } from './Plain';

type Station = PereiraRecords['stations'][number];
const BUILDINGS = HOUSES.slice(1); // both low houses share one rhythm

const LOOK: Record<string, { color: string; short: string; en: string; es: string }> = {
  CPER4: { color: '#0E6BA8', short: '4', en: 'Station 4, soft volcanic ground', es: 'Estación 4, suelo volcánico blando' },
  CPER5: { color: '#C2410C', short: '5', en: 'Station 5, soft volcanic ground', es: 'Estación 5, suelo volcánico blando' },
  CPER6: { color: '#0F9D7A', short: '6', en: 'Station 6, filled-in ground', es: 'Estación 6, terreno rellenado' },
  CBOCA: { color: '#526071', short: '', en: 'Station on rock (reading in dispute)', es: 'Estación en roca (lectura en disputa)' },
};
const T_MAX = 2;
const Y_MAX = 120;
const PAD = { l: 50, r: 16, t: 30, b: 74 };

/** Push at a given pace, in % of the building's own weight. Straight line between the published points. */
function pushAt(periods: number[], s: Station, T: number): number {
  const pts = periods.map((p, i) => [p, s.sa_g[i]] as const).filter((p): p is readonly [number, number] => p[1] !== null);
  const k = Math.max(1, pts.findIndex((p) => p[0] >= T));
  const [[t0, a0], [t1, a1]] = [pts[k - 1], pts[k]];
  return 100 * (a0 + ((a1 - a0) * (T - t0)) / (t1 - t0));
}
const near5 = (v: number) => Math.round(v / 5) * 5;

export const PereiraRecordings: React.FC = () => {
  const { data, lang, openVerifySources } = useAtlas();
  const [box, W] = useWidth<HTMLDivElement>(680);
  const [T, setT] = useState(BUILDINGS[1].T);
  const en = lang === 'en';
  const rec = data?.pereiraRecords;
  if (!rec) return null;

  const H = 340;
  const x = (t: number) => PAD.l + (t / T_MAX) * (W - PAD.l - PAD.r);
  const y = (v: number) => H - PAD.b - (v / Y_MAX) * (H - PAD.t - PAD.b);
  const num = (v: number, digits = 0) => v.toLocaleString(en ? 'en-US' : 'es-CO', { maximumFractionDigits: digits });
  const now = rec.stations.map((s) => ({ s, v: pushAt(rec.periods_s, s, T) }));
  const soft = now.filter((n) => n.s.ground !== 'rock');
  const rock = now.find((n) => n.s.ground === 'rock')!;
  const [lo, hi] = [Math.min(...soft.map((n) => n.v)), Math.max(...soft.map((n) => n.v))];
  const top = soft.find((n) => n.v === hi)!;
  const building = BUILDINGS.find((b) => Math.abs(b.T - T) < 0.005);
  const jolt = rec.stations.map((s) => ({ s, g: s.sa_g[0]! }));
  const softJolt = jolt.filter((j) => j.s.ground !== 'rock').map((j) => j.g);
  const rockJolt = jolt.find((j) => j.s.ground === 'rock')!.g;
  const gap = [Math.min(...softJolt) / rockJolt, Math.max(...softJolt) / rockJolt].map(Math.round);
  const pick = (e: React.PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const t = ((((e.clientX - r.left) * W) / r.width - PAD.l) / (W - PAD.l - PAD.r)) * T_MAX;
    setT(Math.max(0.05, Math.min(T_MAX, t)));
  };

  const sure: Array<[string, string, string]> = en
    ? [
        ['#0F766E', 'Measured: strong shaking on soft ground', 'All three instruments on soft ground recorded strong shaking, and each one a different kind.'],
        ['#D97706', 'Our reading of a chart', 'We could not get the original numbers, so we measured the printed curves. Expect small errors of a few percent.'],
        ['#D97706', 'Not yet reviewed by other scientists', 'Other scientists have not formally checked the study.'],
        ['#9B2819', 'A contradiction inside the study', 'The text of the study describes stations 4 and 5 the other way round from its own chart. The two names may be swapped.'],
        ['#526071', 'Missing: where the stations stood', 'The study does not say where the three stations stand, so they are not on our map. It mentions a fourth recording in Pereira but does not show it. There is none from Dosquebradas.'],
      ]
    : [
        ['#0F766E', 'Medido: sacudida fuerte sobre suelo blando', 'Los tres instrumentos sobre suelo blando registraron una sacudida fuerte, y cada uno de un tipo distinto.'],
        ['#D97706', 'Lectura nuestra de una gráfica', 'No pudimos obtener los números originales, así que medimos las curvas impresas. Puede haber errores pequeños, de unos pocos puntos por ciento.'],
        ['#D97706', 'Aún sin revisar por otros científicos', 'Otros científicos no han revisado formalmente el estudio.'],
        ['#9B2819', 'Una contradicción dentro del estudio', 'El texto del estudio describe las estaciones 4 y 5 al revés de su propia gráfica. Puede que los dos nombres estén cambiados.'],
        ['#526071', 'Falta: dónde estaban las estaciones', 'El estudio no dice dónde están las tres estaciones, así que no aparecen en nuestro mapa. Menciona un cuarto registro en Pereira, pero no lo muestra. De Dosquebradas no hay ninguno.'],
      ];

  return (
    <section className="card illo" id="pereira-recordings">
      <div className="card-header">
        <div>
          <h2 className="card-title">{en ? 'What the instruments inside Pereira recorded' : 'Lo que registraron los instrumentos dentro de Pereira'}</h2>
          <p className="card-subtitle">
            {en
              ? 'The higher the line, the harder buildings of that height were pushed. Tap a building or the chart.'
              : 'Cuanto más alta la línea, más fuerte fue el empujón para edificios de esa altura. Toca un edificio o la gráfica.'}
          </p>
        </div>
        <button type="button" className="verify-btn" onClick={() => openVerifySources(rec.source_ids)}>
          <ShieldCheck size={12} /> {UI_TEXT[lang].verifySource}
        </button>
      </div>

      <div ref={box}>
        <svg viewBox={`0 0 ${W} ${H}`} width="100%" height={H} role="img" onPointerDown={pick} onPointerMove={(e) => e.pointerType === 'mouse' && pick(e)}
          style={{ cursor: 'crosshair', touchAction: 'pan-y' }}
          aria-label={en ? 'Line chart. Three stations on soft ground in Pereira show pushes many times higher than the station on rock, highest for buildings of about 4 to 8 floors at two of them.' : 'Gráfica de líneas. Tres estaciones sobre suelo blando en Pereira muestran empujones muchas veces mayores que la estación en roca, los más altos para edificios de unos 4 a 8 pisos en dos de ellas.'}>
          {[0, 25, 50, 75, 100].map((v) => (
            <g key={v}>
              <line x1={PAD.l} x2={W - PAD.r} y1={y(v)} y2={y(v)} stroke={v ? '#E2DDD3' : '#8D8475'} />
              <text x={PAD.l - 8} y={y(v) + 4} textAnchor="end" fontSize="12.5" fill="#526071">{v}%</text>
            </g>
          ))}
          <text x={PAD.l} y={14} fontSize="12.5" fill="#526071">{en ? "Sideways push, in % of the building's weight" : 'Empujón lateral, en % del peso del edificio'}</text>
          <line x1={x(T)} x2={x(T)} y1={PAD.t} y2={y(0)} stroke="#131A22" strokeWidth="1.2" strokeDasharray="4 4" />
          {rec.stations.map((s) => (
            <path key={s.id} fill="none" stroke={LOOK[s.id].color} strokeWidth="2.4" strokeLinejoin="round" strokeDasharray={s.ground === 'rock' ? '6 4' : undefined}
              d={rec.periods_s.flatMap((t, i) => (t <= T_MAX && s.sa_g[i] !== null ? [`${x(t).toFixed(1)} ${y(100 * s.sa_g[i]!).toFixed(1)}`] : [])).map((p, i) => (i ? 'L' : 'M') + p).join('')} />
          ))}
          {now.map(({ s, v }) => <circle key={s.id} cx={x(T)} cy={y(v)} r="5" fill={LOOK[s.id].color} stroke="#fff" strokeWidth="2" />)}
          {BUILDINGS.map((b) => {
            const h = 6 + b.floors * 2.4;
            const on = building?.floors === b.floors;
            return (
              <g key={b.floors} fill={on ? '#131A22' : '#8A94A0'}>
                <rect x={x(b.T) - 7} y={H - 30 - h} width="14" height={h} rx="1.5" />
                <text x={x(b.T)} y={H - 13} textAnchor="middle" fontSize="12.5" fontWeight={on ? 700 : 500} fill="#3E4A59">{b.floors} {en ? 'floors' : 'pisos'}</text>
              </g>
            );
          })}
        </svg>
      </div>

      <ul className="block3d-key">
        {now.map(({ s, v }) => (
          <li key={s.id}><i style={{ background: LOOK[s.id].color }} />{LOOK[s.id][lang]}: <strong>{num(v)}%</strong></li>
        ))}
      </ul>

      <div className="chip-row">
        {BUILDINGS.map((b) => (
          <button key={b.floors} type="button" className={`chip-btn ${building?.floors === b.floors ? 'active' : ''}`} aria-pressed={building?.floors === b.floors} onClick={() => setT(b.T)}>
            {b.floors} {en ? 'floors' : 'pisos'}
          </button>
        ))}
      </div>

      <div className="illo-answer" aria-live="polite">
        <strong>
          {building
            ? en ? `A building of about ${building.floors} floors` : `Un edificio de unos ${building.floors} pisos`
            : en ? `A building that sways once every ${num(T, 1)} seconds` : `Un edificio que se mece una vez cada ${num(T, 1)} segundos`}
        </strong>
        <p>
          {en
            ? `On soft ground: a sideways push of about ${near5(lo)} to ${near5(hi)}% of its own weight. On rock: about ${num(rock.v)}%.`
            : `Sobre suelo blando: un empujón lateral de cerca del ${near5(lo)} al ${near5(hi)}% de su propio peso. Sobre roca: cerca del ${num(rock.v)}%.`}
          <More>
            {en
              ? `The push was strongest at station ${LOOK[top.s.id].short}. This is for a simple, undamaged building. A real one bends and cracks, so the push it carries is lower.`
              : `El empujón fue más fuerte en la estación ${LOOK[top.s.id].short}. Esto vale para un edificio simple y sin daños. Uno real se deforma y se agrieta, así que el empujón que soporta es menor.`}
          </More>
        </p>
      </div>

      <Answer
        id="soft-ground-question"
        title={en ? 'Does this prove the soft ground made it worse?' : '¿Prueba esto que el suelo blando lo empeoró?'}
        lead={en ? 'It fits the idea, but it does not prove it. The rock reading we would compare with is in dispute.' : 'Encaja con la idea, pero no la prueba. La lectura en roca con la que se compara está en disputa.'}
      >
        <p>
          {en
            ? `The strongest jolt on soft ground was ${gap[0]} to ${gap[1]} times stronger than at the rock station. That gap is suspiciously large. The US Geological Survey (USGS) expected about ${num(rec.usgs_expected_rock_pga_g * 100)}% of gravity on rock at that spot. The instrument showed under 2%.`
            : `La sacudida máxima del suelo blando fue de ${gap[0]} a ${gap[1]} veces la de la estación en roca. Esa diferencia es sospechosamente grande. El Servicio Geológico de EE. UU. (USGS) esperaba en roca, en ese punto, cerca del ${num(rec.usgs_expected_rock_pga_g * 100)}% de la gravedad. El instrumento mostró menos del 2%.`}
        </p>
        <p>
          {en
            ? 'USGS left that station out of its map. The new study treats it as sound. We do not know who is right, so please do not read the whole gap as the effect of the soil. The authors warn about that too.'
            : 'El USGS dejó esa estación fuera de su mapa. El nuevo estudio la trata como válida. No sabemos quién tiene razón, así que no conviene leer toda la diferencia como efecto del suelo. Los autores también lo advierten.'}
        </p>
      </Answer>

      <HowSure title={en ? 'How sure is this?' : '¿Qué tan seguro es esto?'} items={sure} />

      <TechDetails title={en ? 'Technical details: spectra and comparison with the building rules' : 'Detalles técnicos: espectros y comparación con la norma'}>
        <p>
          {en
            ? 'RotD50 spectral acceleration, 5% damping, read off Figure 15(b) of Macedo & Liu (preprint, CC BY 4.0). At CBOCA our reading gives 0.040 g at 0.3 s and 0.029 g at 1.0 s; the USGS station list gives 0.041 and 0.037 g for the larger single channel, which is always equal or higher. The text says CPER5 has the pronounced short-period response and CPER4 the stronger long-period one. In the chart CPER4 peaks at 0.15–0.3 s and CPER5 at 0.5 s.'
            : 'Aceleración espectral RotD50, 5% de amortiguamiento, leída de la Figura 15(b) de Macedo y Liu (preliminar, CC BY 4.0). En CBOCA nuestra lectura da 0,040 g en 0,3 s y 0,029 g en 1,0 s; la lista del USGS da 0,041 y 0,037 g para el canal mayor, que siempre es igual o más alto. El texto dice que CPER5 tiene la respuesta marcada de periodo corto y CPER4 la mayor de periodo largo. En la gráfica, CPER4 tiene su pico en 0,15–0,3 s y CPER5 en 0,5 s.'}
        </p>
        <p>
          {en
            ? 'For scale: the design level in Decree 932 is 0.90 g for Zone 3 and 0.80 g for Zone 4 at 0.5 s. CPER5 reached 1.08 g there. The study places its stations in "Zone 4" and "Zone 5" of a 2021 numbering. We could not confirm that it matches the zones of the decree, so this is not a check of any particular site. Building periods are assumptions: 0.22, 0.62 and 1.15 s.'
            : 'Como referencia: el nivel de diseño del Decreto 932 en 0,5 s es 0,90 g para la Zona 3 y 0,80 g para la Zona 4. CPER5 alcanzó allí 1,08 g. El estudio ubica sus estaciones en la «Zona 4» y la «Zona 5» de una numeración de 2021. No pudimos confirmar que coincida con las zonas del decreto, así que esto no evalúa ningún sitio en particular. Los periodos de los edificios son supuestos: 0,22, 0,62 y 1,15 s.'}
        </p>
        <div className="table-scroll">
          <table className="audit-table">
            <thead>
              <tr><th>T (s)</th>{rec.stations.map((s) => <th key={s.id}>{s.id} (g)</th>)}</tr>
            </thead>
            <tbody>
              {rec.periods_s.map((t, i) => (
                <tr key={t}>
                  <td className="mono">{t}</td>
                  {rec.stations.map((s) => <td key={s.id} className="mono">{s.sa_g[i] ?? (en ? 'hidden in chart' : 'oculto en la gráfica')}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </TechDetails>
    </section>
  );
};
