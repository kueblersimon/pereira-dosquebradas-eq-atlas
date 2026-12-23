import React from 'react';
import { Pause, Play, ShieldCheck } from 'lucide-react';
import { useAtlas } from '../context/AppContext';
import { UI_TEXT } from '../i18n/translations';
import { useClock, useWidth } from '../lib/hooks';
import { P_SPEED_KM_S, S_SPEED_KM_S, arrival } from '../lib/waves';
import { TechDetails } from './Plain';

const END_S = 50;
const SPEED = 4;
const SKY = 78;
const DEEPEST_KM = 136;

/** Side view of the earthquake, with the same scale across and down. */
export const QuakeJourney: React.FC = () => {
  const { data, lang, openVerifySources } = useAtlas();
  const [box, W] = useWidth<HTMLDivElement>(560);
  const clock = useClock(END_S, SPEED);
  const en = lang === 'en';
  if (!data) return null;

  const ev = data.eventSummary;
  const far = ev.distance_to_pereira.epicentral_km;
  const hypo = ev.distance_to_pereira.hypocentral_km;
  const depth = ev.usgs_final.depth_km;
  const tP = arrival(hypo, P_SPEED_KM_S);
  const tS = arrival(hypo, S_SPEED_KM_S);
  const { t, playing, toggle, seek } = clock;

  const k = Math.min(W / 118, 3.5); // pixels per km, both directions
  const x0 = (W - far * k) / 2;
  const X = (km: number) => x0 + km * k;
  const Y = (km: number) => SKY + km * k;
  const H = SKY + DEEPEST_KM * k;
  const shake = t >= tS ? Math.sin(t * 9) * 5 : t >= tP ? Math.sin(t * 16) * 1.3 : 0;
  const phase = t < tP ? 0 : t < tS ? 1 : 2;

  const captions = en
    ? [
        ['The rock has just broken', 'Waves race outwards in every direction. In Pereira nobody can feel anything yet.'],
        ['The quick wave arrives', 'It is the first jolt or rattle. It carries less energy, but it is a warning.'],
        ['The strong shaking arrives', 'The second wave is slower and moves the ground sideways. This is the one that damages buildings.'],
      ]
    : [
        ['La roca acaba de romperse', 'Las ondas salen en todas las direcciones. En Pereira todavía nadie siente nada.'],
        ['Llega la onda rápida', 'Es el primer golpe o traqueteo. Lleva menos energía, pero es un aviso.'],
        ['Llega la sacudida fuerte', 'La segunda onda es más lenta y mueve el suelo de lado a lado. Es la que daña los edificios.'],
      ];

  return (
    <section className="card illo" id="quake-journey" ref={clock.ref}>
      <div className="card-header">
        <div>
          <h2 className="card-title">{en ? 'How the shaking reached the city' : 'Cómo llegó la sacudida a la ciudad'}</h2>
          <p className="card-subtitle">
            {en ? 'Imagine slicing the Earth open and looking from the side. Distances are to scale.' : 'Imagina cortar la Tierra y mirarla de lado. Las distancias están a escala.'}
          </p>
        </div>
        <button type="button" className="verify-btn" onClick={() => openVerifySources(['SRC-001'])}>
          <ShieldCheck size={12} /> {UI_TEXT[lang].verifySource}
        </button>
      </div>

      <div className="illo-split">
        <div ref={box} style={{ minWidth: 0 }}>
          <svg
            viewBox={`0 0 ${W} ${H}`}
            role="img"
            aria-label={en ? `Side view: the earthquake started ${Math.round(depth)} km down and ${Math.round(far)} km from Pereira` : `Vista lateral: el sismo empezó a ${Math.round(depth)} km de profundidad y a ${Math.round(far)} km de Pereira`}
          >
            <defs>
              <clipPath id="qj-ground"><rect x="0" y={SKY} width={W} height={H - SKY} /></clipPath>
              <linearGradient id="qj-earth" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="#B5A68B" />
                <stop offset="0.3" stopColor="#8A7A66" />
                <stop offset="1" stopColor="#4B4340" />
              </linearGradient>
            </defs>
            <rect width={W} height={SKY} fill="#E8EEF2" />
            <rect y={SKY} width={W} height={H - SKY} fill="url(#qj-earth)" />
            <g clipPath="url(#qj-ground)">
              {/* sinking ocean plate, a sketch through the known source point */}
              <path
                d={`M ${X(-160)} ${Y(depth - 118)} Q ${X(-60)} ${Y(depth - 62)} ${X(0)} ${Y(depth - 12)} T ${X(110)} ${Y(depth + 98)} L ${X(80)} ${Y(depth + 118)} Q ${X(20)} ${Y(depth + 46)} ${X(-22)} ${Y(depth + 14)} T ${X(-180)} ${Y(depth - 84)} Z`}
                fill="#2F3E4C"
                opacity="0.62"
              />
              <circle cx={X(0)} cy={Y(depth)} r={P_SPEED_KM_S * t * k} fill="none" stroke="#9BD0F5" strokeWidth="2.5" opacity="0.95" />
              <circle cx={X(0)} cy={Y(depth)} r={S_SPEED_KM_S * t * k} fill="#FF9E86" fillOpacity="0.13" stroke="#FF9E86" strokeWidth="6" />
              <line x1={X(0)} y1={Y(depth)} x2={X(far)} y2={Y(0)} stroke="#fff" strokeWidth="1.2" strokeDasharray="3 5" opacity="0.75" />
              <line x1={X(0)} y1={Y(0)} x2={X(0)} y2={Y(depth) - 14} stroke="#fff" strokeWidth="1.2" opacity="0.75" />
            </g>
            <line x1="0" x2={W} y1={SKY} y2={SKY} stroke="#5C5140" strokeWidth="3" />

            <path d={`M ${X(0)} ${Y(depth) - 13} l 4 8 l 9 -2 l -5 7 l 5 7 l -9 -2 l -4 8 l -4 -8 l -9 2 l 5 -7 l -5 -7 l 9 2 Z`} fill="#FFD166" stroke="#741A10" strokeWidth="1.5" />
            <g className="illo-on-dark">
              <text x={X(0) + 8} y={Y(depth * 0.47)}>{Math.round(depth)} km {en ? 'deep' : 'de fondo'}</text>
              <text x={X(0) + 18} y={Y(depth) + 6} fontWeight="700">{en ? 'The rock broke here' : 'Aquí se rompió la roca'}</text>
              <text x="10" y={H - 12} fontSize="12" opacity="0.85">{en ? 'Dark: sinking ocean plate (sketch)' : 'Oscuro: placa oceánica que se hunde'}</text>
            </g>

            {/* places on the surface */}
            <path d={`M ${X(0)} ${SKY - 4} l -6 -11 h 12 Z`} fill="#741A10" />
            <text x={X(0)} y={SKY - 22} textAnchor="middle" fontSize="12.5" fill="#3E4A59">San José del Palmar</text>
            <g transform={`translate(${X(far) + shake} ${SKY})`} fill={phase === 2 ? '#9B2819' : '#131A22'}>
              <rect x="-20" y="-16" width="9" height="16" />
              <rect x="-9" y="-28" width="10" height="28" />
              <rect x="3" y="-20" width="9" height="20" />
              <rect x="14" y="-12" width="8" height="12" />
            </g>
            <text x={X(far)} y={SKY - 36} textAnchor="middle" fontSize="15" fontWeight="700" fill="#131A22">Pereira</text>
            <text x={(X(0) + X(far)) / 2} y={SKY + 18} textAnchor="middle" fontSize="13" fill="#fff" fontWeight="600">{Math.round(far)} km</text>
          </svg>
        </div>

        <div className="illo-side">
          <div className="illo-clock">
            <strong>{Math.floor(t)}</strong> {en ? 'seconds after the break' : 'segundos después de la ruptura'}
          </div>
          <div className="illo-controls">
            <button type="button" className="btn-primary" onClick={toggle}>
              {playing ? <Pause size={15} /> : <Play size={15} />}
              {playing ? (en ? 'Pause' : 'Pausa') : t >= END_S ? (en ? 'Play again' : 'Repetir') : en ? 'Play' : 'Reproducir'}
            </button>
            <input type="range" min={0} max={END_S} step={0.5} value={t} onChange={(e) => seek(Number(e.target.value))} aria-label={en ? 'Seconds after the break' : 'Segundos después de la ruptura'} />
          </div>
          <ol className="illo-steps">
            {captions.map(([title, text], i) => (
              <li key={title} className={i === phase ? 'on' : ''}>
                <button type="button" onClick={() => seek(i === 0 ? 6 : i === 1 ? Math.ceil(tP) : Math.ceil(tS))}>
                  <i style={{ background: ['#FFD166', '#0E6BA8', '#C83E2B'][i] }} />
                  <span>
                    <strong>{title}{i > 0 && `, ${en ? 'about' : 'hacia los'} ${Math.round(i === 1 ? tP : tS)} s`}</strong>
                    <span>{text}</span>
                  </span>
                </button>
              </li>
            ))}
          </ol>
        </div>
      </div>

      <TechDetails title={en ? 'Technical details' : 'Detalles técnicos'}>
        <p>
          {en
            ? `Arrival times are calculated, not recorded: a straight path of ${hypo} km at assumed average speeds of ${P_SPEED_KM_S} km/s (P wave, blue) and ${S_SPEED_KM_S} km/s (S wave, red). Real paths bend and speeds change with depth, so expect errors of a few seconds. The rupture itself lasted about ${ev.moment_tensor.source_duration_s} s, which makes real shaking longer than one passing ring. This drawing sends all waves from the starting point. The USGS rupture model puts most of the movement ${Math.round(data.underground.model.t05_s)} to ${Math.round(data.underground.model.t95_s)} s later and farther southwest, so the strongest shaking may have come later than shown. The clock runs ${SPEED} times faster than real time.`
            : `Los tiempos de llegada son calculados, no registrados: un camino recto de ${hypo} km con velocidades medias supuestas de ${P_SPEED_KM_S} km/s (onda P, azul) y ${S_SPEED_KM_S} km/s (onda S, roja). Los caminos reales se curvan y la velocidad cambia con la profundidad, así que puede haber errores de unos segundos. La ruptura duró unos ${ev.moment_tensor.source_duration_s} s, por lo que la sacudida real es más larga que el paso de un anillo. Este dibujo envía todas las ondas desde el punto de inicio. El modelo de ruptura del USGS ubica la mayor parte del movimiento entre ${Math.round(data.underground.model.t05_s)} y ${Math.round(data.underground.model.t95_s)} s después y más al suroeste, así que la sacudida más fuerte pudo llegar más tarde de lo que se ve. El reloj va ${SPEED} veces más rápido que la realidad.`}
        </p>
        <div className="grid-4">
          {[
            ['USGS (us6000tjl2)', `M ${ev.magnitude}`, `${ev.usgs_final.depth_km.toFixed(1)} km · PAGER ${ev.usgs_final.pager_alert.toUpperCase()}`],
            ['SGC Colombia', `M ${ev.sgc_reported.revised_mag}`, `${ev.sgc_reported.revised_depth_km_range} km (${en ? 'first' : 'inic.'} M ${ev.sgc_reported.preliminary_mag} / 82 km)`],
            [en ? 'Source duration' : 'Duración de la fuente', `${ev.moment_tensor.source_duration_s} s`, `M₀ = ${ev.moment_tensor.scalar_moment_nm} N·m`],
            [en ? 'Straight-line distance' : 'Distancia hipocentral', `${hypo} km`, `${far} km ${en ? 'on the map (epicentral)' : 'en el mapa (epicentral)'}`],
          ].map(([a, b, c]) => (
            <div className="kpi-card" key={a}>
              <span className="kpi-label">{a}</span>
              <span className="kpi-value mono">{b}</span>
              <span className="kpi-note">{c}</span>
            </div>
          ))}
        </div>
      </TechDetails>
    </section>
  );
};
