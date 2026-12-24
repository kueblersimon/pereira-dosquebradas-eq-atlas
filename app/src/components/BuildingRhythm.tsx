import React, { useState } from 'react';
import { Pause, Play } from 'lucide-react';
import { useAtlas } from '../context/AppContext';
import { useClock } from '../lib/hooks';
import { ResonanceChart } from './ResonanceChart';
import { More, TechDetails, Term } from './Plain';

const DAMPING = 0.05;
export const BUILDINGS = [
  { floors: 2, T: 0.22 },
  { floors: 6, T: 0.62 },
  { floors: 12, T: 1.15 },
];
const FASTEST = 0.15;
const SLOWEST = 1.6;

/** How much a simple 5%-damped building sways compared with the ground under steady shaking. */
function response(buildingT: number, groundT: number) {
  const r = buildingT / groundT;
  return {
    gain: 1 / Math.sqrt((1 - r * r) ** 2 + (2 * DAMPING * r) ** 2),
    lag: Math.atan2(2 * DAMPING * r, 1 - r * r),
  };
}

export const BuildingRhythm: React.FC = () => {
  const { lang } = useAtlas();
  const en = lang === 'en';
  const [ground, setGround] = useState(0.62);
  const { ref, t, playing, toggle } = useClock(6000, 0.6, { loop: true });
  const w = (2 * Math.PI) / ground;
  const rows = BUILDINGS.map((b) => ({ ...b, ...response(b.T, ground) }));
  const worst = rows.reduce((a, b) => (b.gain > a.gain ? b : a));

  return (
    <section className="card illo" id="building-rhythm" ref={ref}>
      <div className="card-header">
        <div>
          <h2 className="card-title">{en ? 'Every building has its own rhythm' : 'Cada edificio tiene su propio ritmo'}</h2>
          <p className="card-subtitle">
            {en ? 'Trouble starts when the ground moves at the same pace as the building. Try it with the slider.' : 'El problema empieza cuando el suelo se mueve al mismo ritmo que el edificio. Pruébalo con el control.'}
          </p>
        </div>
      </div>

      <div className="rhythm-stage">
        {rows.map((b) => {
          const FH = 13;
          const h = b.floors * FH;
          const amp = Math.min(22, 2.4 * b.gain);
          const base = 3 * Math.sin(w * t);
          const top = base + amp * Math.sin(w * t - b.lag);
          const hot = b.gain >= 4;
          const at = (i: number) => base + (top - base) * (i / b.floors) ** 1.4;
          return (
            <figure key={b.floors} className={hot ? 'hot' : ''}>
              <svg viewBox="0 -16 120 204" role="img" aria-label={en ? `${b.floors}-storey building` : `Edificio de ${b.floors} pisos`}>
                {Array.from({ length: b.floors }, (_, i) => {
                  const y0 = 176 - i * FH;
                  const [a, c] = [at(i), at(i + 1)];
                  return (
                    <g key={i}>
                      <path d={`M${38 + a} ${y0} L${38 + c} ${y0 - FH} h44 L${82 + a} ${y0} Z`} fill={hot ? '#C83E2B' : '#4A5868'} stroke="#fff" strokeWidth="1" />
                      {[45, 57, 69].map((x) => <rect key={x} x={x + (a + c) / 2} y={y0 - FH + 4} width="6" height="5.5" fill="#fff" opacity="0.75" />)}
                    </g>
                  );
                })}
                <rect x={14 + base} y="176" width="92" height="8" rx="2" fill="#8D8475" />
                <text x="60" y={176 - h - 12} textAnchor="middle" fontSize="15" fontWeight="600" fill="#3E4A59">{b.floors} {en ? 'floors' : 'pisos'}</text>
              </svg>
              <figcaption>
                {en ? 'Sways ' : 'Se mece '}
                <strong>{b.gain >= 1.5 ? `${b.gain.toLocaleString(en ? 'en-US' : 'es-CO', { maximumFractionDigits: b.gain < 3 ? 1 : 0 })}×` : en ? 'about as much' : 'casi igual'}</strong>
                {b.gain >= 1.5 ? (en ? ' as much as the ground' : ' lo que el suelo') : en ? ' as the ground or less' : ' que el suelo o menos'}
              </figcaption>
            </figure>
          );
        })}
      </div>

      <div className="rhythm-slider">
        <span>{en ? 'Quick shaking' : 'Sacudida rápida'}</span>
        <input type="range" min={FASTEST} max={SLOWEST} step={0.01} value={ground} onChange={(e) => setGround(Number(e.target.value))} aria-label={en ? 'Pace of the shaking' : 'Ritmo de la sacudida'} aria-valuetext={`${ground.toFixed(2)} s`} />
        <span>{en ? 'Slow shaking' : 'Sacudida lenta'}</span>
      </div>
      <div className="chip-row">
        <button type="button" className="btn-outline" onClick={toggle}>
          {playing ? <Pause size={15} /> : <Play size={15} />} {playing ? (en ? 'Pause' : 'Pausa') : en ? 'Play' : 'Reproducir'}
        </button>
        {BUILDINGS.map((b) => (
          <button key={b.floors} type="button" className={`chip-btn ${Math.abs(ground - b.T) < 0.005 ? 'active' : ''}`} onClick={() => setGround(b.T)}>
            {en ? `Match ${b.floors} floors` : `Ritmo de ${b.floors} pisos`}
          </button>
        ))}
      </div>

      <div className="illo-answer" aria-live="polite">
        <strong>
          {worst.gain >= 4
            ? en ? `At this pace, the ${worst.floors}-storey building is hit hardest` : `A este ritmo, el edificio de ${worst.floors} pisos es el que más sufre`
            : en ? 'At this pace, no building is in tune with the ground' : 'A este ritmo, ningún edificio va al compás del suelo'}
        </strong>
        <p>
          {en ? 'The effect is called ' : 'El efecto se llama '}
          <Term id="resonance" />
          .
          <More>{en ? 'Low houses rock quickly, tall towers slowly. Deep, soft ground tends to pass on slower shaking, which suits taller buildings badly. A real building also bends, cracks and loses energy, so it would not reach these numbers.' : 'Las casas bajas se mecen rápido y las torres despacio. El suelo hondo y blando suele transmitir una sacudida más lenta, que afecta más a los edificios altos. Un edificio real además se deforma, se agrieta y pierde energía, así que no llegaría a estos números.'}</More>
        </p>
      </div>

      <TechDetails title={en ? 'Technical details: design spectra and recordings' : 'Detalles técnicos: espectros de diseño y registros'}>
        <p>
          {en
            ? `Steady-state response of a single-degree-of-freedom oscillator with 5% damping. Assumed building periods: ${BUILDINGS.map((b) => `${b.floors} floors ${b.T} s`).join(', ')}. Ground period now: ${ground.toFixed(2)} s. Movement is exaggerated and shown slower than real time.`
            : `Respuesta estacionaria de un oscilador de un grado de libertad con 5% de amortiguamiento. Periodos supuestos: ${BUILDINGS.map((b) => `${b.floors} pisos ${b.T} s`).join(', ')}. Periodo actual del suelo: ${ground.toFixed(2)} s. El movimiento está exagerado y va más lento que la realidad.`}
        </p>
        <ResonanceChart />
      </TechDetails>
    </section>
  );
};
