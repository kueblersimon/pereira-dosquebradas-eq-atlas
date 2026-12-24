import React from 'react';
import { useAtlas } from '../context/AppContext';
import { buildScene } from '../lib/block3d';
import { useMoment, type StoryClock } from '../lib/clock';
import { KM_PER_SECOND, LISTEN_TO, LOCATE_END, quakeSecond } from '../lib/locate';

const [WIDE, MID, SPAN] = [300, 24, 38];

/** What each station writes down, and how the wait between the two waves becomes a distance. */
export const LocateBoard: React.FC<{ clock: StoryClock }> = ({ clock }) => {
  const { data, lang } = useAtlas();
  const moment = useMoment(clock);
  // while somebody looks around on another level, the finished picture stays
  const t = clock.run.end ? moment.t : LOCATE_END;
  if (!data) return null;
  const en = lang === 'en';
  const now = quakeSecond(t);
  const x = (s: number) => (s / SPAN) * WIDE;
  const sec = (v: number) => v.toLocaleString(en ? 'en-US' : 'es-CO', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const list = buildScene(data).stations;
  return (
    <div className="locate-board">
      {list.map((st, i) => {
        // a made-up tremor of the right timing: weak after the quick wave, strong after the slow one
        let d = '';
        for (let s = 0; s <= SPAN; s += 0.12) {
          const weak = s > st.p ? 4 * Math.exp(-(s - st.p) / 9) : 0;
          const strong = s > st.s ? 17 * Math.exp(-(s - st.s) / 5) : 0;
          d += `${s ? 'L' : 'M'}${x(s).toFixed(1)} ${(MID + (weak + strong) * Math.sin(s * 7.3 + i) * Math.cos(s * 2.1 + i * 2)).toFixed(1)}`;
        }
        const heard = now >= st.s;
        const far = t > LISTEN_TO + i * 0.8;
        return (
          <div key={st.id} className="locate-row">
            <b style={{ background: st.color }}>{st.n}</b>
            <svg viewBox={`0 0 ${WIDE} ${2 * MID}`} preserveAspectRatio="none" role="img" aria-label={en ? `Station ${st.n}: ${sec(st.gap)} seconds between the two waves` : `Estación ${st.n}: ${sec(st.gap)} segundos entre las dos ondas`}>
              {heard && <rect x={x(st.p)} y="1" width={x(st.gap)} height={2 * MID - 2} rx="3" fill={st.color} opacity="0.16" />}
              <path d={d} fill="none" stroke="#131A22" strokeWidth="1.4" vectorEffect="non-scaling-stroke" style={{ clipPath: `inset(-4px ${(1 - now / SPAN) * 100}% -4px 0)` }} />
              {now >= st.p && <line x1={x(st.p)} x2={x(st.p)} y1="0" y2={2 * MID} stroke="#0E6BA8" strokeWidth="2" vectorEffect="non-scaling-stroke" />}
              {heard && <line x1={x(st.s)} x2={x(st.s)} y1="0" y2={2 * MID} stroke="#C83E2B" strokeWidth="2" vectorEffect="non-scaling-stroke" />}
            </svg>
            <span><strong>{heard ? `${sec(st.gap)} s` : '…'}</strong>{far ? `${Math.round(st.km)} km` : ''}</span>
          </div>
        );
      })}
      <p>
        {en
          ? `Blue line: the quick wave arrives. Red line: the strong one. Each second between them means about ${Math.round(KM_PER_SECOND)} km. That distance is the size of the ball around the station. Calculated for three real stations, not their recordings.`
          : `Línea azul: llega la onda rápida. Línea roja: la fuerte. Cada segundo entre las dos equivale a unos ${Math.round(KM_PER_SECOND)} km. Esa distancia es el tamaño de la bola alrededor de la estación. Calculado para tres estaciones reales, no son sus registros.`}
      </p>
    </div>
  );
};
