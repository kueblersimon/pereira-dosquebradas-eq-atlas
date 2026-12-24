import React, { useMemo, useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { useAtlas } from '../context/AppContext';
import { UI_TEXT } from '../i18n/translations';
import { useWidth } from '../lib/hooks';
import { Answer, More, TechDetails } from './Plain';

const TOP_M = 1900;
const FADE = 9;
/** How far the drawing fades where the source gives no lower limit. A drawing choice, not a measurement. */
const OPEN_M = 420;
const ROCK = '#8FA398';
const INTRUSION = '#C48AA6';

type Text = { en: string; es: string };
const SPOTS: Array<{ id: string; at: number; name: Text; how: Text; found: Text; more?: Text }> = [
  {
    id: 'cerritos', at: -75.845,
    name: { en: 'Cerritos area', es: 'Zona de Cerritos' },
    how: { en: 'Measured from the surface', es: 'Medido desde la superficie' },
    found: { en: 'The old volcanic debris is up to 300 m thick here, and up to 750 m at the deepest place in the model.', es: 'Los antiguos escombros volcánicos tienen aquí hasta 300 m de espesor, y hasta 750 m en el punto más hondo del modelo.' },
    more: {
      en: 'Scientists sent sound-like waves into the ground, similar to an ultrasound, and also measured gravity, magnetism and electricity. The exact line was not published, so its place here is approximate.',
      es: 'Un equipo envió ondas al suelo, de forma parecida a una ecografía, y también midió gravedad, magnetismo y electricidad. No se publicó la línea exacta, así que aquí su lugar es aproximado.',
    },
  },
  {
    id: 'airport', at: -75.736,
    name: { en: 'Airport', es: 'Aeropuerto' },
    how: { en: 'City soil study', es: 'Estudio de suelos de la ciudad' },
    found: { en: 'Hard rock is only 40 to 70 m down. A hidden ridge of rock seems to rise here.', es: 'La roca dura está a solo 40 a 70 m. Aquí parece subir una cresta de roca oculta.' },
  },
  {
    id: 'centro', at: -75.694,
    name: { en: 'Centre', es: 'Centro' },
    how: { en: 'City soil study', es: 'Estudio de suelos de la ciudad' },
    found: { en: '20 to 25 m of soft ash, then more than 150 m of firm old debris. The study does not say where the bottom is.', es: '20 a 25 m de ceniza blanda y luego más de 150 m de escombros antiguos y firmes. El estudio no dice dónde está el fondo.' },
  },
  {
    id: 'santana', at: -75.6655,
    name: { en: 'Villa Santana', es: 'Villa Santana' },
    how: { en: 'City soil study', es: 'Estudio de suelos de la ciudad' },
    found: { en: 'Hard rock lies within about 22 m. A little farther east it comes out at the surface, as the national map shows.', es: 'La roca dura está a no más de unos 22 m. Un poco más al este sale a la superficie, como muestra el mapa nacional.' },
  },
];

export const CrossSection: React.FC = () => {
  const { data, lang, openVerifySources } = useAtlas();
  const [box, W] = useWidth<HTMLDivElement>(900);
  const [spot, setSpot] = useState('centro');
  const en = lang === 'en';
  const u = data?.underground;
  const small = W < 560;
  const H = small ? 330 : 400;
  const PAD = { l: small ? 44 : 54, r: 10, t: 40, b: 26 };

  const geo = useMemo(() => {
    if (!u) return null;
    const { points: pts, anchors, rock_from, lat } = u.section;
    const [w, e] = [pts[0][0], pts[pts.length - 1][0]];
    const kmPerDeg = 111.32 * Math.cos((lat * Math.PI) / 180);
    const km = (e - w) * kmPerDeg;
    const x = (lon: number) => PAD.l + ((lon - w) / (e - w)) * (W - PAD.l - PAD.r);
    const y = (m: number) => H - PAD.b - (m / TOP_M) * (H - PAD.t - PAD.b);
    // Range for the base of the debris: from the sources at the anchors, straight lines in between
    const nodes = [
      ...anchors.flatMap((a) => [a.from, a.to].map((lon) => ({ lon, low: a.low, high: a.high ?? OPEN_M }))),
      { lon: rock_from, low: 0, high: 0 },
    ];
    const base = (lon: number, k: number) => {
      const i = Math.max(1, nodes.findIndex((n) => n.lon >= lon));
      const [p, q] = [nodes[i - 1], nodes[i]];
      const f = Math.max(0, Math.min(1, (lon - p.lon) / (q.lon - p.lon || 1)));
      const at = (n: typeof p) => n.low + (n.high - n.low) * k;
      return at(p) + (at(q) - at(p)) * f;
    };
    const cover = pts.filter((p) => p[0] < rock_from);
    const ring = (list: Array<[number, number]>, low: (p: [number, number]) => number) =>
      `M${list.map((p) => `${x(p[0]).toFixed(1)} ${y(p[1]).toFixed(1)}`).join('L')}L${[...list].reverse().map((p) => `${x(p[0]).toFixed(1)} ${y(low(p)).toFixed(1)}`).join('L')}Z`;
    const height = (lon: number) => pts.reduce((p, q) => (Math.abs(q[0] - lon) < Math.abs(p[0] - lon) ? q : p))[1];
    return {
      x, y, km, height,
      all: ring(pts, () => 0),
      intrusion: ring(pts.filter((p) => p[0] >= rock_from), () => 0),
      layers: Array.from({ length: FADE + 1 }, (_, k) => ring(cover, (p) => p[1] - base(p[0], k / FADE))),
      strips: u.section.strips.map((s) => ({ ...s, d: pts.filter((p) => p[0] >= s.from - 0.001 && p[0] <= s.to + 0.001).map((p, i) => `${i ? 'L' : 'M'}${x(p[0]).toFixed(1)} ${(y(p[1]) - 2).toFixed(1)}`).join('') })),
      stretch: Math.round((H - PAD.t - PAD.b) / (TOP_M / 1000) / ((W - PAD.l - PAD.r) / km)),
    };
  }, [u, W, H]);

  if (!u || !geo) return null;
  const { x, y } = geo;
  const s = u.section;
  const color = (g: string) => u.groups.find((q) => q.id === g)?.color ?? '#999';
  const flow = color('flow');
  const picked = SPOTS.find((p) => p.id === spot)!;
  const text = (k: Text) => k[lang];
  const halo = { paintOrder: 'stroke' as const, stroke: 'rgba(255,255,255,0.9)', strokeWidth: 3.5, strokeLinejoin: 'round' as const };

  return (
    <section className="card illo" id="cross-section">
      <div className="card-header">
        <div>
          <h2 className="card-title">{en ? 'A slice through the ground under Pereira' : 'Un corte del suelo bajo Pereira'}</h2>
          <p className="card-subtitle">
            {en
              ? `From west to east, about ${Math.round(geo.km)} km long. Heights are stretched about ${geo.stretch} times. Tap a place.`
              : `De oeste a este, unos ${Math.round(geo.km)} km. Las alturas están exageradas unas ${geo.stretch} veces. Toca un lugar.`}
          </p>
        </div>
        <button type="button" className="verify-btn" onClick={() => openVerifySources(s.source_ids)}>
          <ShieldCheck size={12} /> {UI_TEXT[lang].verifySource}
        </button>
      </div>

      <div ref={box}>
        <svg viewBox={`0 0 ${W} ${H}`} width="100%" height={H} role="img" style={{ display: 'block' }}
          aria-label={en ? 'Cross-section from Cerritos through the airport and the centre to the hills east of Pereira. Old volcanic debris lies on older rock. The boundary is blurred where it is not known.' : 'Corte desde Cerritos por el aeropuerto y el centro hasta los cerros al este de Pereira. Antiguos escombros volcánicos reposan sobre roca más antigua. El límite se ve borroso donde no se conoce.'}>
          <path d={geo.all} fill={ROCK} />
          <path d={geo.intrusion} fill={INTRUSION} />
          <rect x={x(s.rock_from) - 5} y={y(1100)} width={10} height={y(0) - y(1100)} fill="url(#cs-edge)" />
          <defs>
            <linearGradient id="cs-edge"><stop offset="0" stopColor={ROCK} /><stop offset="1" stopColor={INTRUSION} /></linearGradient>
          </defs>
          {geo.layers.map((d, i) => <path key={i} d={d} fill={flow} fillOpacity={i === 0 ? 1 : 0.2} />)}
          {geo.strips.map((k) => k.d && <path key={k.from} d={k.d} fill="none" stroke={color(k.group)} strokeWidth="5" />)}
          <path d={s.points.map((p, i) => `${i ? 'L' : 'M'}${x(p[0]).toFixed(1)} ${(y(p[1]) - 4.5).toFixed(1)}`).join('')} fill="none" stroke="#3B3226" strokeWidth="1.2" />
          {[0, 500, 1000, 1500].map((v) => (
            <g key={v}>
              <line x1={PAD.l - 5} x2={PAD.l} y1={y(v)} y2={y(v)} stroke="#64748B" />
              <text x={PAD.l - 8} y={y(v) + 4} textAnchor="end" fontSize="12" fill="#526071">{v === 0 ? '0 m' : en ? v.toLocaleString('en-US') : v.toLocaleString('es-CO')}</text>
            </g>
          ))}
          <text x={PAD.l} y={H - 8} fontSize="12" fill="#526071">{en ? 'West' : 'Oeste'}</text>
          <text x={W - PAD.r} y={H - 8} textAnchor="end" fontSize="12" fill="#526071">{en ? 'East' : 'Este'}</text>
          <text x={(PAD.l + W - PAD.r) / 2} y={H - 8} textAnchor="middle" fontSize="12" fill="#526071">{en ? '0 m = sea level' : '0 m = nivel del mar'}</text>
          <text x={x(-75.86)} y={y(870)} fontSize="13" fontWeight="600" fill="#4A3510" {...halo}>{en ? 'Old volcanic debris' : 'Escombros volcánicos'}</text>
          <text x={x(-75.86)} y={y(190)} fontSize="13" fontWeight="600" fill="#24332C" {...halo}>{en ? 'Older, harder rock' : 'Roca más antigua y dura'}</text>
          <text x={x(-75.694)} y={y(1010)} textAnchor="middle" fontSize="19" fontWeight="700" fill="#131A22" {...halo}>?</text>
          <text x={x(-75.782)} y={y(720)} textAnchor="middle" fontSize="19" fontWeight="700" fill="#131A22" {...halo}>?</text>
          {SPOTS.map((p, i) => {
            const on = p.id === spot;
            const top = y(geo.height(p.at)) - 9;
            const ly = small && i % 2 ? 14 : 30;
            return (
              <g key={p.id} onClick={() => setSpot(p.id)} style={{ cursor: 'pointer' }}>
                <line x1={x(p.at)} x2={x(p.at)} y1={ly + 5} y2={top} stroke={on ? '#131A22' : '#94A3B8'} strokeWidth={on ? 1.8 : 1.1} />
                <circle cx={x(p.at)} cy={top} r={on ? 5.5 : 4} fill={on ? '#0E6BA8' : '#fff'} stroke={on ? '#fff' : '#526071'} strokeWidth="1.8" />
                <text x={small && p.id === 'santana' ? W : Math.min(x(p.at), W - 46)} y={ly} textAnchor={small && p.id === 'santana' ? 'end' : 'middle'} fontSize="12.5" fontWeight={on ? 700 : 500} fill="#131A22">{text(p.name)}</text>
              </g>
            );
          })}
        </svg>
      </div>

      <div className="chip-row">
        {SPOTS.map((p) => (
          <button key={p.id} type="button" className={`chip-btn ${p.id === spot ? 'active' : ''}`} aria-pressed={p.id === spot} onClick={() => setSpot(p.id)}>{text(p.name)}</button>
        ))}
      </div>
      <div className="illo-answer" aria-live="polite">
        <strong>{text(picked.name)} · {text(picked.how)}</strong>
        <p>
          {text(picked.found)}
          {picked.more && <More key={picked.id}>{text(picked.more)}</More>}
        </p>
      </div>

      <ul className="block3d-key">
        <li><i style={{ background: flow }} />{en ? 'Old volcanic mudflows and debris' : 'Antiguos flujos de lodo y escombros volcánicos'}</li>
        <li><i style={{ background: `linear-gradient(${flow}, ${ROCK})` }} />{en ? 'Blurred: the boundary is somewhere in here' : 'Borroso: el límite está en algún punto de aquí'}</li>
        <li><i style={{ background: ROCK }} />{en ? 'Older rock' : 'Roca más antigua'}</li>
        <li><i style={{ background: INTRUSION }} />{en ? 'Magma that cooled underground (gabbro)' : 'Magma que se enfrió bajo tierra (gabro)'}</li>
      </ul>

      <Answer
        title={en ? 'How sure is this slice?' : '¿Qué tan seguro es este corte?'}
        lead={en ? 'The ground height is measured. Depths are known only at the marked places, as ranges.' : 'La altura del terreno está medida. Las profundidades solo se conocen en los lugares marcados, como rangos.'}
      >
        <p>
          {en
            ? 'Between those places the drawing simply connects the values, so do not read it as a measurement. The coloured strip on top comes from the national map and can be off by a few hundred metres. Faults are left out, because we found no measured tilt for them that we could use.'
            : 'Entre esos lugares el dibujo solo une los valores, así que no es una medición. La franja de color de arriba viene del mapa nacional y puede variar unos cientos de metros. No se dibujan fallas, porque no encontramos una inclinación medida que pudiéramos usar.'}
        </p>
      </Answer>

      <TechDetails title={en ? 'Technical details and the original survey' : 'Detalles técnicos y el estudio original'}>
        <p>
          {en
            ? `Section at ${s.lat}° N. City depths: Decree 932 of 2011, zones 2A (dense rock at 40 to 70 m), 3A (conglomerate to more than 150 m), 3D (to 220 m, used between Cerritos and the airport) and 7A (ash under 8 m, residual soil to 22 m). The soil zones lie next to this line, not exactly on it. The ash is too thin to see at this scale.`
            : `Corte a ${String(s.lat).replace('.', ',')}° N. Profundidades en la ciudad: Decreto 932 de 2011, zonas 2A (roca densa a 40 a 70 m), 3A (conglomerado a más de 150 m), 3D (hasta 220 m, usada entre Cerritos y el aeropuerto) y 7A (ceniza de menos de 8 m, suelo residual hasta 22 m). Las zonas de suelo están junto a esta línea, no exactamente sobre ella. La ceniza es muy delgada para verse a esta escala.`}
        </p>
        <p>
          {en
            ? 'West of the city, CARDER and Universidad Nacional (2007) ran five gravity and magnetic profiles, ten electrical tomographies and a seismic line longer than 2 km. The older rock there is the Cartago Formation (clay-rich layers) over the Barroso Formation (Cretaceous sea-floor lava), whose top lies as deep as 991 m. Their seismic picture and block model are figures 3 and 4 of '
            : 'Al oeste de la ciudad, la CARDER y la Universidad Nacional (2007) hicieron cinco perfiles de gravedad y magnetismo, diez tomografías eléctricas y una línea sísmica de más de 2 km. Allí la roca más antigua es la Formación Cartago (capas arcillosas) sobre la Formación Barroso (lava cretácica del fondo marino), cuyo techo llega a 991 m de profundidad. Su imagen sísmica y su bloque modelo son las figuras 3 y 4 de '}
          <a href="https://repositorio.catie.ac.cr/handle/11554/6887" target="_blank" rel="noreferrer">{en ? 'this paper (in Spanish)' : 'este artículo'}</a>.
        </p>
      </TechDetails>
    </section>
  );
};
