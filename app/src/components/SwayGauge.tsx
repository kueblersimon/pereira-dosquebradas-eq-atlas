import React, { useMemo } from 'react';
import { useAtlas } from '../context/AppContext';
import { useMoment, type StoryClock } from '../lib/clock';
import { END_S, FLOOR_M, FRAME_S, HOUSES, SITES, type HouseId, type Shake } from '../lib/shake';
import { GROUND, heatCss, type Picked } from '../lib/shakeScene';

const ROWS: Array<{ id: HouseId | 'ground'; en: string; es: string }> = [
  { id: 'tower', en: '12 floors', es: '12 pisos' },
  { id: 'six', en: '6 floors', es: '6 pisos' },
  { id: 'house', en: 'Low house', es: 'Casa baja' },
  { id: 'ground', en: 'Ground', es: 'Suelo' },
];
const [WIDE, HALF] = [240, 26];

/**
 * A seismograph under every building and every kind of ground, all drawn by the same shaking.
 * One row is one height, one column one ground, so both comparisons can be read off directly.
 */
export const SwayGauge: React.FC<{ model: Shake; clock: StoryClock; picked: Picked | null; onPick: (p: Picked | null) => void }> = ({ model, clock, picked, onPick }) => {
  const { lang } = useAtlas();
  const moment = useMoment(clock);
  const t = clock.run.end ? moment.t : END_S;
  const en = lang === 'en';
  const rows = useMemo(() => ROWS.map((row) => {
    const floors = HOUSES.find((h) => h.id === row.id)?.floors ?? 0;
    const cells = model.sites.map((g) => {
      const frames = g.side.length / g.levels;
      const at = (f: number) => (row.id === 'ground' ? g.side[f * g.levels + g.levels - 1] : g.roof[row.id][f]);
      const values = Array.from({ length: Math.min(frames, Math.round(END_S / FRAME_S)) }, (_, f) => at(f));
      let top = 0;
      const peak = values.map((v) => (top = Math.max(top, Math.abs(v))));
      return { values, peak };
    });
    const most = Math.max(...cells.map((c) => c.peak[c.peak.length - 1]));
    return {
      ...row, floors, most,
      cells: cells.map((c) => ({
        ...c,
        path: c.values.reduce((d, v, f) => (f % 3 ? d : `${d}${f ? 'L' : 'M'}${((f * FRAME_S) / END_S * WIDE).toFixed(1)} ${(HALF - (v / most) * (HALF - 2)).toFixed(1)}`), ''),
      })),
    };
  }), [model]);
  const share = Math.min(1, t / END_S);
  const f = Math.min(rows[0].cells[0].values.length - 1, Math.floor(t / FRAME_S));
  const num = (v: number) => v.toLocaleString(en ? 'en-US' : 'es-CO', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const names = en ? ['Firm ground', 'Volcanic ash', 'Lake mud'] : ['Suelo firme', 'Ceniza', 'Lodo de lago'];

  return (
    <div className="gauge" role="group" aria-label={en ? 'How far each building sways on each kind of ground' : 'Cuánto se mece cada edificio en cada tipo de suelo'}>
      <div className="gauge-row gauge-head">
        <span>{en ? 'Sway, live' : 'Vaivén, en vivo'}</span>
        {SITES.map((s, i) => <span key={s.id}><i style={{ background: GROUND[s.id] }} />{names[i]}</span>)}
      </div>
      {rows.map((r) => (
        <div key={r.id} className="gauge-row">
          <span className="gauge-name">{r[lang]}</span>
          {r.cells.map((c, i) => {
            const ground = r.id === 'ground';
            const peak = c.peak[f];
            const more = peak / rows.find((x) => x.id === r.id)!.cells[0].peak[f];
            const color = ground ? '#5C5140' : heatCss(peak / (r.floors * FLOOR_M));
            const site = SITES[i].id;
            const on = picked?.site === site && picked.house === (ground ? null : r.id);
            const factor = i > 0 && t > 4 && Number.isFinite(more) ? `${num(more)}×` : '';
            return (
              <button key={site} type="button" className={on ? 'on' : ''} aria-pressed={on} aria-label={`${r[lang]}, ${names[i]}${factor ? `: ${factor} ${en ? 'as much as on firm ground' : 'lo que en suelo firme'}` : ''}`} onClick={() => onPick(on ? null : { site, house: ground ? null : (r.id as HouseId) })}>
                <svg viewBox={`0 0 ${WIDE} ${2 * HALF}`} preserveAspectRatio="none" aria-hidden="true">
                  <line x1="0" x2={WIDE} y1={HALF} y2={HALF} stroke="#D8D2C6" vectorEffect="non-scaling-stroke" />
                  <path d={c.path} fill="none" stroke={color} strokeWidth="1.7" vectorEffect="non-scaling-stroke" style={{ clipPath: `inset(-4px ${(1 - share) * 100}% -4px 0)` }} />
                </svg>
                <span className="gauge-bar"><i style={{ height: `${(peak / r.most) * 100}%`, background: color }} /></span>
                <b>{factor}</b>
              </button>
            );
          })}
        </div>
      ))}
      <p>{en ? 'Each line is drawn like a seismograph. The bar keeps the widest swing so far. The number compares it with firm ground. Calculated, not recorded.' : 'Cada línea se dibuja como en un sismógrafo. La barra guarda el mayor vaivén hasta ahora. El número lo compara con el suelo firme. Calculado, no registrado.'}</p>
    </div>
  );
};
