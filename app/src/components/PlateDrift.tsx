import React, { useMemo } from 'react';
import { Pause, Play, ShieldCheck } from 'lucide-react';
import { useAtlas } from '../context/AppContext';
import { UI_TEXT } from '../i18n/translations';
import { prefersReducedMotion, useClock, useWidth } from '../lib/hooks';
import type { Tectonics } from '../types/atlas';
import { Answer, HowSure, TechDetails } from './Plain';

/** Millions of years: the clock runs from FIRST to LAST, today is 0. */
const FIRST = -25;
const LAST = 10;
const SPEED = 1.8;
const MAP = { w: -82.4, e: -72, s: -1, n: 9.4 };
const SIDE = { w: -230, e: 500, deep: 245 };
const SKY = 46;
const DOT_KM = 110;
const RAD = Math.PI / 180;

type Pt = [number, number];
type Curve = { s: number[]; p: Pt[] };

const curve = (p: Pt[]): Curve => {
  const s = [0];
  for (let i = 1; i < p.length; i++) s.push(s[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]));
  return { s, p };
};
/** Point after `s` km along a curve. Before the trench the sea floor is flat, past the last point it goes straight on. */
const along = (c: Curve, s: number): Pt => {
  if (s <= 0) return [s, c.p[0][1] - 4 * Math.min(1, -s / 60)];
  let i = c.s.findIndex((v) => v >= s);
  if (i < 1) i = c.s.length - 1;
  const k = (s - c.s[i - 1]) / (c.s[i] - c.s[i - 1]);
  const [a, b] = [c.p[i - 1], c.p[i]];
  return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
};

/** 0 = sinks as steeply as today, 1 = as flat as the northern part is today. The dates come from volcano ages. */
const flatness = (T: number) => (T < -9 || T > -2 ? 0 : T < -6 ? (T + 9) / 3 : T < -4 ? 1 : (-2 - T) / 2);

/** Where a line of volcanoes ran before the plate flattened. The study gives its reach (to 7° N), not its exact course. */
const OLD_ARC: Pt[] = [[-77.4, 1.2], [-76.6, 2.3], [-76.1, 3.5], [-75.8, 4.7], [-75.7, 5.8], [-75.8, 6.8]];

/** How far the plate is from where it is today, in km east and north. Negative in the past. */
const travelled = (t: Tectonics, T: number): Pt => {
  const go = t.speed_mm_yr * T;
  if (T >= 0) return [go * Math.sin(t.bearing_deg * RAD), go * Math.cos(t.bearing_deg * RAD)];
  let [e, n] = [0, 0];
  for (const h of t.history) {
    const years = Math.min(-T, h.to_ma) - h.from_ma;
    if (years <= 0) break;
    e -= h.east * years;
    n -= h.north * years;
  }
  return [e, n];
};
/** Speed at a time, in cm a year. */
const speedAt = (t: Tectonics, T: number) => {
  const h = T < -0.05 && t.history.find((s) => -T <= s.to_ma);
  return (h ? Math.hypot(h.east, h.north) : t.speed_mm_yr) / 10;
};

const trenchLon = (t: Tectonics, lat: number) => {
  const i = Math.max(1, t.trench.findIndex((p) => p[1] >= lat));
  const [a, b] = [t.trench[i - 1], t.trench[i]];
  return a[0] + ((b[0] - a[0]) * (lat - a[1])) / (b[1] - a[1]);
};

export const PlateDrift: React.FC = () => {
  const { data, lang, openVerifySources } = useAtlas();
  const [box, W] = useWidth<HTMLDivElement>(560);
  const clock = useClock(LAST - FIRST, SPEED, { initial: prefersReducedMotion() ? -FIRST : 0 });
  const en = lang === 'en';
  const raw = data?.tectonics;
  // North of 7° the USGS model follows another plate, so the trench line ends there
  const x = useMemo(() => raw && { ...raw, trench: raw.trench.filter((p) => p[1] <= 7) }, [raw]);
  const T = clock.t + FIRST;
  const curves = useMemo(() => (x ? { here: curve(x.cuts.here), north: curve(x.cuts.north) } : null), [x]);

  // Map: a plain grid of degrees, narrowed so that distances are right in the middle
  const mk = W / (MAP.e - MAP.w);
  const mh = ((MAP.n - MAP.s) * mk) / Math.cos(4.5 * RAD);
  const X = (lon: number) => (lon - MAP.w) * mk;
  const Y = (lat: number) => ((MAP.n - lat) * mk) / Math.cos(4.5 * RAD);
  const land = useMemo(() => {
    if (!x) return '';
    return x.land.map((r) => `M${r.map(([a, b]) => `${X(a).toFixed(1)} ${Y(b).toFixed(1)}`).join('L')}Z`).join('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [x, W]);

  if (!data || !x || !curves) return null;
  const d = x.derived;
  const thick = data.underground.plate.at_start.thickness_km;
  const f = flatness(T);
  const top = (s: number): Pt => {
    const [a, b] = [along(curves.here, s), along(curves.north, s)];
    return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
  };
  /** A point `depth` km inside the plate, measured straight into it. */
  const inside = (s: number, depth: number): Pt => {
    const [a, b, p] = [top(s - 12), top(s + 12), top(s)];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return [p[0] - ((b[1] - a[1]) / l) * depth, p[1] + ((b[0] - a[0]) / l) * depth];
  };

  // Side view, same scale across and down
  const k = W / (SIDE.e - SIDE.w);
  const sh = SKY + SIDE.deep * k;
  const sx = (km: number) => (km - SIDE.w) * k;
  const sy = (km: number) => SKY + km * k;
  const P = ([a, b]: Pt) => `${sx(a).toFixed(1)} ${sy(b).toFixed(1)}`;
  const steps = Array.from({ length: 58 }, (_, i) => -250 + i * 17);
  const slab = `M${steps.map((s) => P(top(s))).join('L')}L${[...steps].reverse().map((s) => P(inside(s, thick))).join('L')}Z`;
  const [ride, northward] = travelled(x, T); // km the plate has moved east compared with today
  const phaseOf = (v: number, gap: number) => ((v % gap) + gap) % gap;
  const beads = Array.from({ length: 24 }, (_, i) => -270 + phaseOf(ride, 40) + i * 40).map((s) => inside(s, 5));

  // The rock that broke in 2026, fixed to the plate
  const rockS = d.sunk_km + ride;
  const rock = T === 0 ? ([x.start.x_km, x.start.depth_km] as Pt) : inside(rockS, d.inside_km);
  const kx = 111.32 * Math.cos(4.85 * RAD);
  const o = data.underground.origin;
  const rockLL: Pt = [o.lon + (rock[0] - x.start.x_km) / kx, o.lat + northward / 110.57];
  const malpelo: Pt = [x.malpelo[0] + ride / kx, x.malpelo[1] + northward / 110.57];
  const malpeloSunk = T >= d.malpelo_in_ma;

  // Marks painted on the plate. East of the trench they are under the continent, so they fade
  const marks: Array<{ x: number; y: number; o: number }> = [];
  for (let i = -8; i < 16; i++)
    for (let j = -3; j < 14; j++) {
      const lon = -78 + (phaseOf(ride, DOT_KM) + i * DOT_KM) / kx;
      const lat = (phaseOf(northward, DOT_KM) + j * DOT_KM) / 110.57 - 1;
      if (lat < -1.4 || lat > 6.7) continue;
      const past = (lon - trenchLon(x, lat)) * kx;
      const at = past > 0 ? top(past)[0] - past : 0;
      if (past < 620) marks.push({ x: X(lon + at / kx), y: Y(lat), o: past <= 0 ? 0.95 : 0.5 * (1 - past / 620) });
    }

  // From 9 million years ago the line of volcanoes gets shorter from the north, before it stops
  const oldArc = T >= -14 && T < -9 ? OLD_ARC : T >= -9 && T < -6 ? OLD_ARC.slice(0, 5) : T >= -6 && T < -2 ? OLD_ARC.slice(0, 2) : [];
  const newArc = T >= -2;
  const age = Math.abs(T);
  const num = (v: number, digits = 0) => v.toLocaleString(en ? 'en-US' : 'es-CO', { maximumFractionDigits: digits });
  const when = age < 0.05 ? (en ? 'Today' : 'Hoy') : T < 0 ? (en ? `${num(age, age < 10 ? 1 : 0)} million years ago` : `Hace ${num(age, age < 10 ? 1 : 0)} millones de años`) : en ? `In ${num(age, 1)} million years` : `En ${num(age, 1)} millones de años`;
  const tag = age < 0.05
    ? { c: '#0F766E', t: en ? 'From measurements and models' : 'Con mediciones y modelos' }
    : T < 0
      ? { c: '#8A5A2B', t: en ? 'Simplified reconstruction' : 'Reconstrucción simplificada' }
      : { c: '#4F46E5', t: en ? 'Extrapolation: if nothing changes' : 'Extrapolación: si nada cambia' };

  const life = (x.speed_mm_yr * 75) / 1000;
  const chapters: Array<[number, number, string, string]> = en
    ? [
        [-25, -23, 'A new plate is born', 'About 23 million years ago a giant ocean plate splits. One piece becomes the Nazca plate.'],
        [-14, -12, 'Volcanoes line the mountains', 'The plate sinks steeply. In the north, a block with Panamá joins South America.'],
        [-9, -6, 'The plate slides in flat', 'It stays close under the continent. About 6 million years ago the volcanoes here fall silent and the plate slows down.'],
        [-4, -3.8, 'The plate tears', 'South of the tear it starts to sink steeply again. The first volcanoes return.'],
        [-3.5, -d.rock_in_trench_ma, 'The rock of 2026 goes under', 'About 3 to 4 million years ago, the rock that later broke slips into the trench.'],
        [-2, -1.5, 'Volcanoes build the land', 'Their mudflows pile up and form the ground under Pereira.'],
        [0, 0, '10 August 2026', `The rock is now ${x.start.depth_km} km down. It breaks.`],
        [0.1, LAST, 'If it goes on like this', `In about ${Math.round(d.malpelo_in_ma)} million years Malpelo island reaches the trench. More earthquakes will come. Nobody can say when.`],
      ]
    : [
        [-25, -23, 'Nace una nueva placa', 'Hace unos 23 millones de años se parte una placa oceánica gigante. Un pedazo pasa a ser la placa de Nazca.'],
        [-14, -12, 'Volcanes a lo largo de la cordillera', 'La placa se hunde con fuerza. En el norte, un bloque con Panamá se une a Suramérica.'],
        [-9, -6, 'La placa entra casi plana', 'Se queda pegada bajo el continente. Hace unos 6 millones de años los volcanes de aquí se apagan y la placa frena.'],
        [-4, -3.8, 'La placa se rasga', 'Al sur del desgarre empieza a hundirse con fuerza otra vez. Regresan los primeros volcanes.'],
        [-3.5, -d.rock_in_trench_ma, 'La roca de 2026 entra', 'Hace unos 3 a 4 millones de años, la roca que después se rompió entra en la fosa.'],
        [-2, -1.5, 'Los volcanes forman el terreno', 'Sus flujos de lodo se acumulan y forman el suelo bajo Pereira.'],
        [0, 0, '10 de agosto de 2026', `La roca está ahora a ${x.start.depth_km} km de profundidad. Se rompe.`],
        [0.1, LAST, 'Si todo sigue igual', `En unos ${Math.round(d.malpelo_in_ma)} millones de años la isla Malpelo llega a la fosa. Vendrán más sismos. Nadie puede decir cuándo.`],
      ];
  const [today, future] = [6, 7];
  const now = age < 0.05 ? today : T > 0 ? future : T < -14 ? 0 : T < -9 ? 1 : T < -4 ? 2 : T < -3.6 ? 3 : T < -2 ? 4 : 5;

  const halo = { paintOrder: 'stroke' as const, stroke: 'rgba(255,255,255,0.9)', strokeWidth: 3.5, strokeLinejoin: 'round' as const };
  const tri = (a: number, b: number, r: number) => `M${a} ${b - r}L${a + r} ${b + r * 0.8}H${a - r}Z`;
  const star = (a: number, b: number) => <circle cx={a} cy={b} r="6" fill="#FFD166" stroke="#741A10" strokeWidth="2" />;
  const burst = age < 0.35;
  const cone = (km: number, active: boolean, label?: string) => (
    <g>
      <path d={`M${sx(km) - 13} ${SKY}L${sx(km) - 3} ${SKY - 17}h6L${sx(km) + 13} ${SKY}Z`} fill={active ? '#8C5B4C' : '#B9B2A3'} />
      {active && <path d={`M${sx(km)} ${SKY - 19}q-7 -7 1 -13q8 -5 1 -11`} fill="none" stroke="#8A94A0" strokeWidth="3" strokeLinecap="round" />}
      {label && <text x={sx(km) + 15} y={SKY - 14} fontSize="12" fill="#3E4A59">{label}</text>}
    </g>
  );

  return (
    <section className="card illo" id="plate-drift" ref={clock.ref}>
      <div className="card-header">
        <div>
          <h2 className="card-title">{en ? 'The slow collision behind it' : 'El choque lento que hay detrás'}</h2>
          <p className="card-subtitle">{en ? '35 million years in 20 seconds, from the past into a possible future.' : '35 millones de años en 20 segundos, del pasado a un futuro posible.'}</p>
        </div>
        <button type="button" className="verify-btn" onClick={() => openVerifySources(x.source_ids)}>
          <ShieldCheck size={12} /> {UI_TEXT[lang].verifySource}
        </button>
      </div>

      <div className="illo-split drift">
        <div className="drift-maps" ref={box}>
          <figure>
            <figcaption>{en ? 'From the side: the sea floor sinks under Colombia' : 'De lado: el fondo del mar se hunde bajo Colombia'}</figcaption>
            <svg viewBox={`0 0 ${W} ${sh}`} role="img" aria-label={en ? `Side view, ${when}: the Nazca plate slides east and sinks under South America` : `Vista lateral, ${when}: la placa de Nazca se mueve al este y se hunde bajo Suramérica`}>
              <rect width={W} height={sh} fill="#F3E3D3" />
              <rect width={W} height={SKY} fill="#E8EEF2" />
              <path d={`M${sx(0)} ${sy(0)}H${W}V${sy(41)}H${sx(110)}L${sx(0)} ${sy(8)}Z`} fill="#CDBE9F" />
              <path d={`M0 ${sy(0)}H${sx(x.coast_x_km)}L${sx(0)} ${sy(8)}L0 ${sy(4)}Z`} fill="#7FB4D6" />
              <path d={slab} fill="#4E7F9E" fillOpacity={T < -14 ? 0.45 : 0.88} stroke="#24506B" strokeWidth="1.6" strokeDasharray={age < 0.05 ? undefined : '6 4'} />
              {beads.map((p, i) => <circle key={i} cx={sx(p[0])} cy={sy(p[1])} r={Math.max(1.6, 2.6 * Math.min(1, k * 1.6))} fill="#fff" opacity="0.9" />)}
              <line x1={sx(x.coast_x_km)} x2={W} y1={SKY} y2={SKY} stroke="#5C5140" strokeWidth="2.5" />
              {oldArc.length > 2 && cone(x.pereira_x_km, true)}
              {newArc && cone(x.ruiz_x_km, true, W > 480 ? 'Nevado del Ruiz' : undefined)}
              {T >= -2 && (
                <g>
                  <circle cx={sx(x.pereira_x_km)} cy={SKY} r="4.5" fill="#131A22" stroke="#fff" strokeWidth="1.5" />
                  <text x={sx(x.pereira_x_km) - 7} y={SKY - 9} textAnchor="end" fontSize="13" fontWeight="700" fill="#131A22">Pereira</text>
                </g>
              )}
              <text x="8" y={SKY - 10} fontSize="12.5" fill="#24506B" fontWeight="600">{en ? 'Pacific' : 'Pacífico'}</text>
              <text x={W - 8} y={sy(24) + 4} textAnchor="end" fontSize="12.5" fill="#5C4A26" fontWeight="600">{en ? 'South America' : 'Suramérica'}</text>
              <text x="8" y={sy(thick + 4) + 16} fontSize="12.5" fill="#24506B" fontWeight="600" {...halo}>{T < -23 ? (en ? 'Farallon plate' : 'Placa Farallón') : en ? 'Nazca plate' : 'Placa de Nazca'} →</text>
              {rock[0] > SIDE.w && rock[1] < SIDE.deep && (
                <g>
                  {burst && [16, 26].map((r) => <circle key={r} cx={sx(rock[0])} cy={sy(rock[1])} r={r} fill="none" stroke="#C83E2B" strokeWidth="2.5" opacity={26 / r / 2} />)}
                  {/* Near the sea floor the name goes up into the sky, where no other name is in the way */}
                  {rock[0] < 120 && <line x1={sx(rock[0])} x2={sx(rock[0])} y1={24} y2={sy(rock[1])} stroke="#741A10" strokeWidth="1.2" />}
                  {star(sx(rock[0]), sy(rock[1]))}
                  <text x={Math.min(rock[0] < 120 ? Math.max(4, sx(rock[0]) - 8) : sx(rock[0]) + 12, W - 130)} y={rock[0] < 120 ? 19 : sy(rock[1]) + 20} fontSize="12.5" fontWeight="700" fill="#741A10" {...halo}>{en ? 'the rock of 2026' : 'la roca de 2026'}</text>
                </g>
              )}
              {f > 0.4 && <text x={sx(300)} y={sy(118)} textAnchor="middle" fontSize="12.5" fontWeight="600" fill="#8A5A2B" {...halo}>{en ? 'flat: no volcanoes' : 'plana: sin volcanes'}</text>}
            </svg>
          </figure>
          <figure>
            <figcaption>{en ? 'From above: the dots ride on the sea floor' : 'Desde arriba: los puntos viajan sobre el fondo del mar'}</figcaption>
            <svg viewBox={`0 0 ${W} ${mh}`} role="img" aria-label={en ? `Map, ${when}: the sea floor moves east and disappears at the trench off Colombia` : `Mapa, ${when}: el fondo del mar se mueve al este y desaparece en la fosa frente a Colombia`}>
              <rect width={W} height={mh} fill="#BFD9E8" />
              <path d={land} fill="#EDE4D0" stroke="#A99C80" strokeWidth="1" />
              {marks.map((m, i) => <circle key={i} cx={m.x} cy={m.y} r="3.4" fill="#24506B" opacity={Math.max(0, m.o)} />)}
              <path d={`M${x.trench.map(([a, b]) => `${X(a).toFixed(1)} ${Y(b).toFixed(1)}`).join('L')}`} fill="none" stroke="#24506B" strokeWidth="3.5" strokeLinejoin="round" />
              {T >= -14 && T < 0.05 && (
                <g fill="none" stroke="#8A5A2B" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round">
                  <path d={`M${X(-79.1)} ${Y(8.55)}L${X(-77.7)} ${Y(7.9)}M${X(-78.2)} ${Y(7.86)}L${X(-77.7)} ${Y(7.9)}L${X(-77.99)} ${Y(8.31)}`} />
                </g>
              )}
              {oldArc.map(([a, b]) => <path key={b} d={tri(X(a), Y(b), 8)} fill="#fff" stroke="#8C5B4C" strokeWidth="2" strokeDasharray="4 2" />)}
              {newArc && x.volcanoes.map((v) => <path key={v.name} d={tri(X(v.lon), Y(v.lat), 7)} fill="#C2432F" stroke="#fff" strokeWidth="1.2"><title>{v.name}</title></path>)}
              {T > -8 && !malpeloSunk && (
                <g>
                  <circle cx={X(malpelo[0])} cy={Y(malpelo[1])} r="5" fill="#0F9D76" stroke="#fff" strokeWidth="1.6" />
                  <text x={Math.max(6, X(malpelo[0]) - 14)} y={Y(malpelo[1]) + 20} fontSize="12.5" fontWeight="600" fill="#0B5E47" {...halo}>Malpelo</text>
                </g>
              )}
              {burst && [14, 24].map((r) => <circle key={r} cx={X(rockLL[0])} cy={Y(rockLL[1])} r={r} fill="none" stroke="#C83E2B" strokeWidth="2.5" opacity={24 / r / 2} />)}
              {rockLL[0] > MAP.w && star(X(rockLL[0]), Y(rockLL[1]))}
              <circle cx={X(-75.6946)} cy={Y(4.8144)} r="4.5" fill="#131A22" stroke="#fff" strokeWidth="1.5" />
              <text x={X(-75.6946) + 9} y={Y(4.8144) + 18} fontSize="13" fontWeight="700" fill="#131A22" {...halo}>Pereira</text>
              <text x={X(-79.9)} y={Y(9.05)} textAnchor="middle" fontSize="12.5" fontWeight="600" fill="#5C4A26" {...halo}>Panamá</text>
              <text x={X(-73.6)} y={Y(1.6)} textAnchor="middle" fontSize="12.5" fontWeight="600" fill="#5C4A26" {...halo}>{en ? 'South America' : 'Suramérica'}</text>
              <text x={X(-79.35)} y={Y(5.35)} textAnchor="middle" fontSize="12.5" fontWeight="600" fill="#24506B" {...halo}>{en ? 'trench' : 'fosa'}</text>
            </svg>
          </figure>
        </div>

        <div className="illo-side">
          <div className="drift-when" aria-live="off">{when}</div>
          <span className="drift-tag" style={{ color: tag.c }}>{tag.t}</span>
          <p className="drift-speed">{en ? 'Plate speed' : 'Velocidad de la placa'}: <strong>{num(speedAt(x, T), 0)} {en ? 'cm a year' : 'cm por año'}</strong></p>
          <div className="illo-controls">
            <button type="button" className="btn-primary" onClick={clock.toggle}>
              {clock.playing ? <Pause size={15} /> : <Play size={15} />}
              {clock.playing ? (en ? 'Pause' : 'Pausa') : clock.t >= LAST - FIRST ? (en ? 'Play again' : 'Repetir') : en ? 'Play' : 'Reproducir'}
            </button>
            <input type="range" min={0} max={LAST - FIRST} step={0.1} value={clock.t} onChange={(e) => clock.seek(Number(e.target.value))} aria-label={en ? 'Millions of years' : 'Millones de años'} aria-valuetext={when} />
          </div>
          <ol className="illo-steps">
            {chapters.map(([from, at, title, text], i) => (
              <li key={title} className={i === now ? 'on' : ''}>
                <button type="button" onClick={() => clock.seek((i === 0 ? from + 0.5 : i === future ? d.malpelo_in_ma - 0.4 : at) - FIRST)}>
                  <i style={{ background: i === today ? '#C83E2B' : i === future ? '#4F46E5' : '#8A5A2B' }} />
                  <span>
                    <strong>{title}</strong>
                    {i === now && <span>{text}</span>}
                  </span>
                </button>
              </li>
            ))}
          </ol>
        </div>
      </div>

      <div className="facts">
        <div><strong>{en ? '5 cm a year' : '5 cm por año'}</strong>{en ? 'Speed of the sea floor today. A little faster than fingernails grow.' : 'Velocidad del fondo del mar hoy. Un poco más rápido de lo que crecen las uñas.'}</div>
        <div><strong>{en ? `${num(life)} metres in 75 years` : `${num(life)} metros en 75 años`}</strong>{en ? `In the earthquake, rock slid up to ${data.underground.model.max_slip_m} metres in seconds.` : `En el sismo, la roca se deslizó hasta ${num(data.underground.model.max_slip_m, 1)} metros en segundos.`}</div>
        <div><strong>{en ? `${Math.round(d.sunk_km / 10) * 10} km underway` : `${Math.round(d.sunk_km / 10) * 10} km de viaje`}</strong>{en ? 'How far the rock of 2026 had slid down since it left the sea floor.' : 'Lo que la roca de 2026 había bajado desde que dejó el fondo del mar.'}</div>
      </div>

      <div className="answers">
        <Answer title={en ? 'Why does slow movement cause sudden earthquakes?' : '¿Por qué un movimiento lento causa sismos repentinos?'} lead={en ? 'The plate keeps moving, but rock does not flow like honey. It holds, strains, and then snaps.' : 'La placa no para, pero la roca no fluye como la miel. Aguanta, se tensa y de pronto se quiebra.'}>
          <p>
            {en
              ? 'There are three kinds here. Where the plates rub at the coast, as in Tumaco in 1979. In the crust near the surface, as in Armenia in 1999. And inside the sinking plate itself, as on 10 August 2026. The deep kind is felt over a wide area.'
              : 'Aquí hay tres tipos. Donde las placas se rozan en la costa, como en Tumaco en 1979. En la corteza, cerca de la superficie, como en Armenia en 1999. Y dentro de la propia placa que se hunde, como el 10 de agosto de 2026. Los profundos se sienten en una zona amplia.'}
          </p>
        </Answer>
        <Answer title={en ? 'Does this tell us when the next one comes?' : '¿Nos dice esto cuándo viene el próximo?'} lead={en ? 'No. It shows the direction of travel, not a date.' : 'No. Muestra hacia dónde va todo, no una fecha.'}>
          <p>
            {en
              ? 'The push has gone on for millions of years and will go on, so more earthquakes are certain. Nobody can predict the day, the place or the size. What does help is known: sturdy buildings, good soil studies and practised emergency plans.'
              : 'El empuje lleva millones de años y va a seguir, así que es seguro que habrá más sismos. Nadie puede predecir el día, el lugar ni el tamaño. Sí se sabe qué ayuda: edificios firmes, buenos estudios de suelo y planes de emergencia practicados.'}
          </p>
        </Answer>
      </div>

      <HowSure
        title={en ? 'How sure is this animation?' : '¿Qué tan segura es esta animación?'}
        items={en
          ? [
              ['#0F766E', 'Measured: the speed today', `GPS stations give about ${num(x.speed_mm_yr)} mm a year here. Other models give up to ${num(x.speed_range_mm_yr[1])}.`],
              ['#0E6BA8', "Model: today's shape of the plate", 'From a USGS model built on many earthquakes. It can be off by about 20 km.'],
              ['#D97706', 'Good evidence: when the volcanoes stopped and returned', 'Rocks were dated in laboratories. The silence began about 6 million years ago. One study finds the first new volcanoes at 3.8 and 3.5 million years ago, a newer one at 2.1. We let the plate drop between 4 and 2. Few rocks from just south of Pereira have been dated, so details there are less certain.'],
              ['#9B2819', 'Disputed: when Panamá joined', 'The studies we follow say before 12 million years ago. Others date the last closing of the sea between the Americas to about 3 million years ago.'],
              ['#8A5A2B', 'Simplified: the past', 'The past speeds come from magnetic stripes on the sea floor. They are averages over long steps, so the jumps look sharper than they were. The coast is drawn as it is today, because it is only there to help you find your way. For the flat plate we use the shape it has farther north today.'],
              ['#4F46E5', 'Extrapolated: the future', 'We simply let today\'s movement run on. Over millions of years the speed, the direction and the shape can all change.'],
            ]
          : [
              ['#0F766E', 'Medido: la velocidad de hoy', `Las estaciones GPS dan aquí unos ${num(x.speed_mm_yr)} mm por año. Otros modelos dan hasta ${num(x.speed_range_mm_yr[1])}.`],
              ['#0E6BA8', 'Modelo: la forma actual de la placa', 'Viene de un modelo del USGS hecho con muchos sismos. Puede variar unos 20 km.'],
              ['#D97706', 'Buena evidencia: cuándo se apagaron y volvieron los volcanes', 'Las rocas se fecharon en laboratorio. El silencio empezó hace unos 6 millones de años. Un estudio encuentra los primeros volcanes nuevos hace 3,8 y 3,5 millones de años; uno más reciente, hace 2,1. Hacemos caer la placa entre hace 4 y 2. Se han fechado pocas rocas justo al sur de Pereira, así que allí los detalles son menos seguros.'],
              ['#9B2819', 'En discusión: cuándo se unió Panamá', 'Los estudios que seguimos dicen que antes de hace 12 millones de años. Otros ubican el último cierre del mar entre las Américas hace unos 3 millones de años.'],
              ['#8A5A2B', 'Simplificado: el pasado', 'Las velocidades del pasado vienen de franjas magnéticas del fondo del mar. Son promedios de etapas largas, así que los saltos parecen más bruscos de lo que fueron. La costa se dibuja como es hoy, porque solo sirve para ubicarse. Para la placa plana usamos la forma que hoy tiene más al norte.'],
              ['#4F46E5', 'Extrapolado: el futuro', 'Solo dejamos correr el movimiento de hoy. En millones de años pueden cambiar la velocidad, la dirección y la forma.'],
            ]}
      />

      <TechDetails title={en ? 'Technical details and studies' : 'Detalles técnicos y estudios'}>
        <p>
          {en
            ? `Past speed: Nazca against South America at ${x.cut_lat.here}° N on the trench, calculated from the stage rotations in Table 2 of Wilson & DeMets (2025). They find that the plate slowed by about 30 mm/yr in the north 5.9 million years ago and link this to the flat plate under northern Colombia. Speed today and in the future: ${num(x.speed_mm_yr, 1)} mm/yr towards N${x.bearing_deg}°E, Nazca against the North Andean Block at 4° N, 78° W (Mora-Páez et al. 2019, in Sagiya & Mora-Páez 2020). Eastward part ${num(x.east_mm_yr, 1)} mm/yr. Side view: top of Slab2 at ${x.cut_lat.here}° N, true scale, plate drawn ${Math.round(thick)} km thick. The flat stage uses the Slab2 profile at ${x.cut_lat.north}° N as a stand-in, blended in from 9 to 6 and out from 4 to 2 million years ago.`
            : `Velocidad en el pasado: Nazca respecto a Suramérica en la fosa a ${num(x.cut_lat.here, 2)}° N, calculada con las rotaciones por etapas de la Tabla 2 de Wilson y DeMets (2025). Ellos encuentran que la placa frenó unos 30 mm/año en el norte hace 5,9 millones de años y lo relacionan con la placa plana bajo el norte de Colombia. Velocidad de hoy y del futuro: ${num(x.speed_mm_yr, 1)} mm/año hacia N${x.bearing_deg}°E, Nazca respecto al Bloque Norandino en 4° N, 78° O (Mora-Páez et al. 2019, en Sagiya y Mora-Páez 2020). Parte hacia el este: ${num(x.east_mm_yr, 1)} mm/año. Vista lateral: techo de Slab2 a ${num(x.cut_lat.here, 2)}° N, a escala real, con la placa dibujada de ${Math.round(thick)} km de espesor. La etapa plana usa el perfil de Slab2 a ${num(x.cut_lat.north, 1)}° N como sustituto, mezclado entre 9 y 6 y retirado entre 4 y 2 millones de años.`}
        </p>
        <p>
          {en
            ? `The rock of 2026: the USGS starting point lies ${num(d.inside_km)} km inside the plate, ${num(d.sunk_km)} km along it from the trench. With the past speeds that took ${num(d.rock_in_trench_ma, 1)} million years, or ${num(d.rock_in_trench_late_ma, 1)} if the northern Andes always drifted away as they do today (SRC-047). At today's slower speed it would have been ${num(d.sunk_km / x.east_mm_yr, 1)}. Malpelo: ${num(d.malpelo_km)} km to the trench along the direction of travel.`
            : `La roca de 2026: el punto de inicio del USGS está ${num(d.inside_km)} km dentro de la placa y a ${num(d.sunk_km)} km de la fosa a lo largo de ella. Con las velocidades del pasado tardó ${num(d.rock_in_trench_ma, 1)} millones de años, o ${num(d.rock_in_trench_late_ma, 1)} si los Andes del norte siempre se alejaron como hoy (SRC-047). A la velocidad de hoy, más lenta, serían ${num(d.sunk_km / x.east_mm_yr, 1)}. Malpelo: ${num(d.malpelo_km)} km hasta la fosa en la dirección del movimiento.`}
        </p>
        <p>
          {en
            ? 'Volcanoes: Wagner et al. (2017) compiled about 125 rock ages. They find a nearly continuous arc from 1.5° to 7° N between 14 and 9 million years ago, a shorter and weaker one until 6, none north of 3° N from 5.9 to 4, first returns at 3.8 and 3.5, and the whole modern arc from 3. Between 3° and 4.5° N the gap before 6 may only reflect missing samples. They propose that the plate tore along the Sandra Ridge, an extinct spreading ridge on the sea floor. Ishimwe et al. (2024, conference abstract) date the silence from 6.4 to 2.1. The dashed triangles show how far the old arc reached, not where each volcano stood. First Ruiz volcano: from about 1.8 million years ago. The Quindío-Risaralda fan under Pereira grew during most of the Pleistocene, which began 2.6 million years ago. Plate split: Lonsdale (2005).'
            : 'Volcanes: Wagner et al. (2017) reunieron unas 125 edades de rocas. Encuentran un arco casi continuo de 1,5° a 7° N entre hace 14 y 9 millones de años, uno más corto y débil hasta los 6, ninguno al norte de 3° N entre 5,9 y 4, los primeros regresos a los 3,8 y 3,5 y todo el arco moderno desde los 3. Entre 3° y 4,5° N, el vacío anterior a los 6 puede deberse solo a falta de muestras. Proponen que la placa se rasgó por la dorsal de Sandra, una dorsal extinta del fondo del mar. Ishimwe et al. (2024, resumen de congreso) fechan el silencio entre 6,4 y 2,1. Los triángulos discontinuos muestran hasta dónde llegaba el arco antiguo, no dónde estaba cada volcán. Primer volcán Ruiz: desde hace unos 1,8 millones de años. El abanico Quindío-Risaralda bajo Pereira creció durante casi todo el Pleistoceno, que empezó hace 2,6 millones de años. División de la placa: Lonsdale (2005).'}
        </p>
      </TechDetails>
    </section>
  );
};
