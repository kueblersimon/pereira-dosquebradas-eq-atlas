import React, { useMemo, useState } from 'react';
import { useAtlas } from '../context/AppContext';
import { GEO_LIMITS, SLICE, buildGeo, cityHome, drawGeo, geoHome, pickPin, sliceHome, type Paint } from '../lib/geo3d';
import { GROUND, SOILS, type GroundPlace, type Soil } from '../lib/ground';
import { prefersReducedMotion, useClock, useGlide, useWidth } from '../lib/hooks';
import { LEVELS, LEVEL_NONE } from './mapScales';
import { ChapterFold, HowSure, TechDetails, Term } from './Plain';
import { Key, Stage3D } from './Stage3D';

type Look = 'hills' | 'cut' | 'slice';
const HEIGHTS = [1, 2, 4];

const Heights: React.FC<{ value: number; onChange: (v: number) => void }> = ({ value, onChange }) => {
  const en = useAtlas().lang === 'en';
  return (
    <div className="seg" role="group" aria-label={en ? 'Height of the hills' : 'Altura de las colinas'}>
      <span>{en ? 'Height' : 'Altura'}</span>
      {HEIGHTS.map((k) => (
        <button key={k} type="button" className={value === k ? 'active' : ''} aria-pressed={value === k} onClick={() => onChange(k)}>{k === 1 ? (en ? 'true' : 'real') : `× ${k}`}</button>
      ))}
    </div>
  );
};

/** The real hills of the two cities. They can be stretched, cut open, turned, and painted with rocks or damage. */
const GeologyStage: React.FC<{ stretch: number; look: Look; paint: Paint; picked: string | null; onPick?: (id: string) => void; legend: React.ReactNode; dock: React.ReactNode }> = ({ stretch, look, paint, picked, onPick, legend, dock }) => {
  const { data, lang } = useAtlas();
  const scene = useMemo(() => (data ? buildGeo(data) : null), [data]);
  const tall = useGlide(stretch, 1.4);
  const cut = useGlide(look === 'hills' ? 0 : 1, 1.3);
  const en = lang === 'en';
  if (!scene) return null;
  return (
    <Stage3D
      className="story-stage"
      home={picked === null ? cityHome : look === 'slice' ? sliceHome : geoHome}
      homeKey={look === 'slice' ? 'slice' : 'block'}
      limits={GEO_LIMITS}
      label={en ? `3D block of the hills around Pereira and Dosquebradas, heights ${stretch === 1 ? 'as they are' : `stretched ${stretch} times`}${look === 'hills' ? '' : ', cut open from west to east'}.` : `Bloque 3D de las colinas de Pereira y Dosquebradas, con alturas ${stretch === 1 ? 'reales' : `estiradas ${stretch} veces`}${look === 'hills' ? '' : ' y cortado de oeste a este'}.`}
      onTap={(x, y, f) => {
        const id = picked === null ? null : pickPin(scene, f.view, f.W, f.H, tall, x, y);
        if (id) onPick?.(id);
      }}
      draw={(ctx, f) => drawGeo(ctx, scene, { ...f, stretch: tall, paint, open: cut, picked, en })}
      legend={legend}
      dock={dock}
    />
  );
};

/** All damage sources side by side, draped over the hills. */
export const DamageHills: React.FC = () => {
  const { lang } = useAtlas();
  const [stretch, setStretch] = useState(2);
  return (
    <GeologyStage
      stretch={stretch} look="hills" paint="damage" picked={null}
      legend={<>{[...LEVELS].reverse().map((l) => <Key key={l.color} look={l.color}>{l[lang]}</Key>)}<Key look={LEVEL_NONE}>{lang === 'en' ? 'nobody looked' : 'nadie miró'}</Key></>}
      dock={<div className="stage-options"><Heights value={stretch} onChange={setStretch} /></div>}
    />
  );
};

const DEEPEST = 80;
/** Eight columns on one depth scale. Where the source gives a range, the boundary is blurred across that range. */
export const GroundColumns: React.FC<{ picked: string; onPick: (id: string) => void }> = ({ picked, onPick }) => {
  const { lang } = useAtlas();
  const [box, W] = useWidth<HTMLDivElement>(860);
  const en = lang === 'en';
  const LEFT = 40;
  const TOP = 30;
  const DEEP = 170;
  const H = TOP + DEEP + 8;
  const w = (W - LEFT) / GROUND.length;
  const y = (m: number) => TOP + (Math.min(m, DEEPEST) / DEEPEST) * DEEP;
  const column = (p: GroundPlace) => {
    const bar = Math.min(w - 6, 74);
    const x = LEFT + w * GROUND.indexOf(p) + (w - bar) / 2;
    let top = 0;
    const parts: React.ReactNode[] = [];
    p.layers.forEach((l, i) => {
      const [low, high] = l.to ?? [DEEPEST, DEEPEST];
      parts.push(<rect key={`l${i}`} x={x} y={y(top)} width={bar} height={Math.max(0, y(high) - y(top))} fill={SOILS[l.soil].color} />);
      top = low;
    });
    // boundaries last: each one fades from the shallowest to the deepest published value
    p.layers.forEach((l, i) => {
      if (!l.to || l.to[0] === l.to[1]) return;
      const next = p.layers[i + 1];
      const below = next ? SOILS[next.soil].color : '#E9E5DB';
      const id = `gc-${p.id}-${i}`;
      parts.push(
        <g key={`b${i}`}>
          <defs><linearGradient id={id} x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor={SOILS[l.soil].color} /><stop offset="1" stopColor={below} /></linearGradient></defs>
          <rect x={x} y={y(l.to[0])} width={bar} height={y(l.to[1]) - y(l.to[0])} fill={`url(#${id})`} />
        </g>
      );
    });
    const last = p.layers[p.layers.length - 1];
    if (last.to) {
      parts.push(<rect key="unknown" x={x} y={y(last.to[1])} width={bar} height={y(DEEPEST) - y(last.to[1])} fill="#E9E5DB" />);
      if (last.to[1] < DEEPEST - 6) parts.push(<text key="q" x={x + bar / 2} y={(y(last.to[1]) + y(DEEPEST)) / 2 + 6} textAnchor="middle" fontSize="16" fontWeight="700" fill="#64748B">?</text>);
    }
    return { x, bar, parts };
  };
  const used = [...new Set(GROUND.flatMap((p) => p.layers.map((l) => l.soil)))] as Soil[];
  const order = (Object.keys(SOILS) as Soil[]).filter((s) => used.includes(s));
  return (
    <div>
      <h3 className="block3d-h">{en ? 'The first 80 metres, place by place' : 'Los primeros 80 metros, lugar por lugar'}</h3>
      <div ref={box}>
        <svg viewBox={`0 0 ${W} ${H}`} width="100%" height={H} style={{ display: 'block' }} role="group" aria-label={en ? 'Eight columns of ground layers on the same depth scale' : 'Ocho columnas de capas del suelo en la misma escala de profundidad'}>
          {[0, 20, 40, 60, 80].map((m) => (
            <g key={m}>
              <line x1={LEFT - 4} x2={W} y1={y(m)} y2={y(m)} stroke="#E2DDD3" />
              <text x={LEFT - 8} y={y(m) + 4} textAnchor="end" fontSize="12" fill="#526071">{m} m</text>
            </g>
          ))}
          {GROUND.map((p, i) => {
            const { x, bar, parts } = column(p);
            const on = p.id === picked;
            return (
              <g key={p.id} role="button" tabIndex={0} aria-pressed={on} aria-label={`${i + 1}. ${p.name[lang]}: ${p.short[lang]}`} style={{ cursor: 'pointer' }}
                onClick={() => onPick(p.id)} onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), onPick(p.id))}>
                <rect x={LEFT + w * i} y={0} width={w} height={H} fill="transparent" />
                {parts}
                <rect x={x} y={TOP} width={bar} height={DEEP} fill="none" stroke={on ? '#131A22' : 'none'} strokeWidth="2.5" />
                <circle cx={x + bar / 2} cy={14} r="11" fill={on ? '#131A22' : '#fff'} stroke="#131A22" strokeWidth="1.4" />
                <text x={x + bar / 2} y={18.5} textAnchor="middle" fontSize="13" fontWeight="700" fill={on ? '#fff' : '#131A22'}>{i + 1}</text>
              </g>
            );
          })}
        </svg>
      </div>
      <div className="soil-key">
        {order.map((s) => <span key={s}><i style={{ background: SOILS[s].color }} />{SOILS[s].name[lang]}</span>)}
        <span><b>?</b>{en ? 'not known to us' : 'no lo sabemos'}</span>
      </div>
    </div>
  );
};

/** The ground under the two cities. It starts with the true hills, stretches them and cuts them open. */
export const GeologyBlock: React.FC = () => {
  const { data, lang, openVerifySources } = useAtlas();
  const clock = useClock(3.4, 0.45, { initial: prefersReducedMotion() ? 3.4 : 0 });
  const [own, setOwn] = useState<{ stretch: number; look: Look } | null>(null);
  const [picked, setPicked] = useState('centro');
  const en = lang === 'en';
  if (!data) return null;
  const { stretch, look } = own ?? { stretch: clock.t < 0.7 ? 1 : 2, look: clock.t < 1.8 ? 'hills' as Look : 'cut' as Look };
  const s = data.underground.section;
  const { soil_zones: soils, soil_tests: { deep_ash: ash, deep_ash_and_fill: soft } } = data.municipalComparison.exposure_analysis;
  const dec = (v: number) => (en ? v.toFixed(1) : v.toFixed(1).replace('.', ','));
  const rate = (zone: string) => dec(soils.find((k) => k.zone === zone)?.per_1000 ?? 0);
  const place = GROUND.find((p) => p.id === picked)!;
  const n = GROUND.indexOf(place) + 1;
  const seen = [...new Set(data.relief.city.group)].filter((g) => g >= 0).map((g) => data.underground.groups[g]);
  const looks: Array<[Look, string]> = [['hills', en ? 'The hills' : 'Las colinas'], ['cut', en ? 'Cut open' : 'Cortadas'], ['slice', en ? 'Straight at the cut' : 'El corte de frente']];

  return (
    <div className="illo" ref={clock.ref}>
      <GeologyStage
        stretch={stretch} look={look} paint="rock" picked={picked} onPick={setPicked}
        legend={look === 'hills' ? (
          <>{seen.map((g) => <Key key={g.id} look={g.color}>{g[lang]}</Key>)}</>
        ) : (
          <>
            {seen.filter((g) => ['loose', 'reshaped'].includes(g.id)).map((g) => <Key key={g.id} look={g.color}>{g[lang]}</Key>)}
            <Key look={{ background: SLICE.ash, height: 5 }}>{en ? 'volcanic ash, 10 to 25 m' : 'ceniza volcánica, 10 a 25 m'}</Key>
            <Key look={SLICE.debris}>{en ? 'old volcanic debris' : 'antiguos escombros volcánicos'}</Key>
            <Key look={SLICE.layers}>{en ? 'layers of clay and sandstone' : 'capas de arcilla y arenisca'}</Key>
            <Key look={SLICE.seafloor}>{en ? 'old sea-floor lava' : 'lava antigua del fondo del mar'}</Key>
            <Key look={SLICE.magma}>{en ? 'cooled magma' : 'magma enfriado'}</Key>
            <Key look={{ background: SLICE.fault, height: 3 }}>{en ? 'fault, its way down is a guess' : 'falla, su camino hacia abajo es supuesto'}</Key>
            <Key look={{ height: 0, borderRadius: 0, borderTop: `2px dashed ${SLICE.edge}` }}>{en ? 'edge not measured' : 'borde sin medir'}</Key>
          </>
        )}
        dock={(
          <>
            <div className="stage-options">
              <div className="seg" role="group" aria-label={en ? 'View' : 'Vista'}>
                {looks.map(([id, name]) => (
                  <button key={id} type="button" className={look === id ? 'active' : ''} aria-pressed={look === id} onClick={() => setOwn({ look: id, stretch: id === 'slice' ? 4 : own?.look === 'slice' ? 2 : stretch })}>{name}</button>
                ))}
              </div>
              <Heights value={stretch} onChange={(v) => setOwn({ look, stretch: v })} />
            </div>
            <div className="stage-say" aria-live="polite">
              <strong>{look === 'slice' ? '' : `${n}. `}{place.name[lang]}</strong>
              <p>{place.plain[lang]}</p>
            </div>
          </>
        )}
      />

      <ChapterFold id="ground" title={en ? 'More about the ground: place by place, how sure we are' : 'Más sobre el suelo: lugar por lugar y qué tan seguro es'}>
      <GroundColumns picked={picked} onPick={setPicked} />
      <div className="stage-say"><strong>{n}. {place.name[lang]}</strong><p>{place.plain[lang]}</p></div>
      <p className="illo-aside">
        {en ? 'Why does soft ground matter? Soils such as ' : '¿Por qué importa el suelo blando? Suelos como la '}
        <Term id="ash" />
        {en ? ' and mud slow the waves down. The energy piles up, so the ground swings wider.' : ' y el lodo frenan las ondas. La energía se acumula y el suelo se mece más.'}
      </p>

      <HowSure
        title={en ? 'How sure is this picture?' : '¿Qué tan segura es esta imagen?'}
        items={en ? [
          ['#0F766E', 'Measured: the shape of the hills', 'Heights come from open elevation data, one point about every 110 metres. "True" shows them as they are. The other settings make them taller, never wider.'],
          ['#8A5A2B', 'From the national map: colours on top', 'Drawn at 1:500,000, so an edge can be off by a few hundred metres. The thin volcanic ash on the hills is not on that map. That is why you see it only in the columns.'],
          ['#B45309', 'Known in a few places: the cut', 'Depths are published only at some places, as ranges. The black bars show those ranges. Between them the drawing simply connects the values, with a dashed line. How the magma and the sea-floor lava meet below is our guess.'],
          ['#B3261E', 'Position known, tilt guessed: the faults', 'The national map shows where four covered faults cross this line. Nobody measured how they go down here. We draw them steep and leaning slightly west, as in a published sketch of the region (SRC-049). The question marks mean: unknown.'],
          ['#B45309', 'Not drill holes: the columns', 'Each column shows the range that a city study gives for a whole zone. The ground under one house can differ.'],
          ['#64748B', 'Not known: grey sides and question marks', 'The outer sides of the block are plain because we have no information about them.'],
        ] : [
          ['#0F766E', 'Medido: la forma de las colinas', 'Las alturas vienen de datos abiertos de elevación, un punto cada 110 metros aproximadamente. "Real" las muestra como son. Las otras opciones las hacen más altas, nunca más anchas.'],
          ['#8A5A2B', 'Del mapa nacional: los colores de arriba', 'Está dibujado a escala 1:500.000, así que un borde puede variar unos cientos de metros. La capa delgada de ceniza de las colinas no aparece en ese mapa. Por eso solo se ve en las columnas.'],
          ['#B45309', 'Conocido en pocos lugares: el corte', 'Las profundidades solo se publicaron en algunos lugares, como rangos. Las barras negras muestran esos rangos. Entre ellos el dibujo solo une los valores, con línea discontinua. Cómo se encuentran abajo el magma y la lava del fondo del mar es una suposición nuestra.'],
          ['#B3261E', 'Posición conocida, inclinación supuesta: las fallas', 'El mapa nacional muestra dónde cuatro fallas cubiertas cruzan esta línea. Nadie midió cómo bajan aquí. Las dibujamos empinadas y un poco inclinadas al oeste, como en un esquema publicado de la región (SRC-049). Los signos de pregunta significan: no se sabe.'],
          ['#B45309', 'No son perforaciones: las columnas', 'Cada columna muestra el rango que un estudio da para toda una zona. El suelo bajo una casa puede ser distinto.'],
          ['#64748B', 'No se sabe: lados grises y signos de pregunta', 'Los lados exteriores del bloque están sin color porque no tenemos información sobre ellos.'],
        ]}
      />
      <TechDetails title={en ? 'Technical details and the original survey' : 'Detalles técnicos y el estudio original'}>
        <p><strong>{place.name[lang]}.</strong> {place.tech[lang]}</p>
        {place.id === 'centro' && (
          <p>
            {en
              ? `Damaged buildings per 1,000 in the smaller area that Copernicus experts mapped, on the city's soil map: deep ash (zone 3) ${rate('3')}, man-made fill (zone 6) ${rate('6')}, thin ash (zone 1) ${rate('1')}, river deposits (zone 5) ${rate('5')}. Zones 2 and 4 lie outside that survey. Deep ash and fill together have ${soft.ratio.toFixed(1)} times the rate of all other ground. Moving the outlines by up to ${soft.shift_m} m gives ${soft.ratio_min.toFixed(1)} to ${soft.ratio_max.toFixed(1)} times. The other ground holds only ${soft.rest_of_aoi.copernicus_buildings} damaged buildings, so this is rough. Deep ash alone, against everything else, gives ${ash.ratio.toFixed(1)} times, but ${ash.ratio_min.toFixed(1)} to ${ash.ratio_max.toFixed(1)} if moved. Taller and older buildings in the centre could explain part of it.`
              : `Edificios dañados por cada 1.000 en el área más pequeña que mapearon los expertos de Copernicus, sobre el mapa de suelos de la ciudad: ceniza profunda (zona 3) ${rate('3')}, llenos (zona 6) ${rate('6')}, ceniza delgada (zona 1) ${rate('1')}, depósitos de río (zona 5) ${rate('5')}. Las zonas 2 y 4 quedan fuera de ese estudio. La ceniza profunda y los llenos juntos tienen ${dec(soft.ratio)} veces la tasa del resto del suelo. Al mover los contornos hasta ${soft.shift_m} m da entre ${dec(soft.ratio_min)} y ${dec(soft.ratio_max)} veces. En el resto del suelo hay solo ${soft.rest_of_aoi.copernicus_buildings} edificios dañados, así que es un cálculo burdo. La ceniza profunda sola, frente a todo lo demás, da ${dec(ash.ratio)} veces, pero entre ${dec(ash.ratio_min)} y ${dec(ash.ratio_max)} si se mueve. Los edificios más altos y antiguos del centro podrían explicar una parte.`}
          </p>
        )}
        <p>
          {en
            ? `Section at ${s.lat}° N. City depths: Decree 932 of 2011, zones 2A (dense rock at 40 to 70 m), 3A (conglomerate to more than 150 m), 3D (to 220 m, used between Cerritos and the airport) and 7A (ash under 8 m, residual soil to 22 m). On the city's soil map this line crosses zones 2, 3, 5 and 6. Zone 7 begins about 900 m south of the point for Villa Santana. Where the source gives no lower limit, the bar ends in a question mark. The base of the sea-floor lava in the picture is only where the drawing stops.`
            : `Corte a ${String(s.lat).replace('.', ',')}° N. Profundidades en la ciudad: Decreto 932 de 2011, zonas 2A (roca densa a 40 a 70 m), 3A (conglomerado a más de 150 m), 3D (hasta 220 m, usada entre Cerritos y el aeropuerto) y 7A (ceniza de menos de 8 m, suelo residual hasta 22 m). En el mapa de suelos de la ciudad, esta línea cruza las zonas 2, 3, 5 y 6. La zona 7 empieza unos 900 m al sur del punto de Villa Santana. Donde la fuente no da un límite inferior, la barra termina en un signo de pregunta. Abajo, el dibujo simplemente termina.`}
        </p>
        <p>
          {en
            ? 'West of the city, CARDER and Universidad Nacional (2007) ran five gravity and magnetic profiles, ten electrical tomographies and a seismic line longer than 2 km. The older rock there is the Cartago Formation (clay-rich layers) over the Barroso Formation (Cretaceous sea-floor lava), whose top lies as deep as 991 m. Their seismic picture and block model are figures 3 and 4 of '
            : 'Al oeste de la ciudad, la CARDER y la Universidad Nacional (2007) hicieron cinco perfiles de gravedad y magnetismo, diez tomografías eléctricas y una línea sísmica de más de 2 km. Allí la roca más antigua es la Formación Cartago (capas arcillosas) sobre la Formación Barroso (lava cretácica del fondo marino), cuyo techo llega a 991 m de profundidad. Su imagen sísmica y su bloque modelo son las figuras 3 y 4 de '}
          <a href="https://repositorio.catie.ac.cr/handle/11554/6887" target="_blank" rel="noreferrer">{en ? 'this paper (in Spanish)' : 'este artículo'}</a>.
        </p>
        <button type="button" className="verify-btn" style={{ alignSelf: 'flex-start' }} onClick={() => openVerifySources(place.sources)}>{place.sources.join(', ')}</button>
      </TechDetails>
      </ChapterFold>
    </div>
  );
};
