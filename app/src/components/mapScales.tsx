import React from 'react';
import type { Language } from '../types/atlas';

interface Step {
  min: number;
  color: string;
  label: string;
}

/** Copernicus damaged buildings per 1,000 footprints. One hue, light to dark. */
export const RATE_STEPS: Step[] = [
  { min: 0, color: '#F7ECE8', label: '0' },
  { min: 0.1, color: '#F2C3B6', label: '<5' },
  { min: 5, color: '#E08A76', label: '5' },
  { min: 15, color: '#C2432F', label: '15' },
  { min: 30, color: '#741A10', label: '30+' },
];

/** USGS community intensity. */
export const FELT_STEPS: Step[] = [
  { min: 0, color: '#D9D3F0', label: '<7' },
  { min: 7, color: '#A99CDD', label: '7' },
  { min: 7.8, color: '#7462C2', label: '7.8' },
  { min: 8.5, color: '#43319A', label: '8.5+' },
];

export const UNASSESSED_COLOR = '#8A94A0';

export function stepColor(steps: Step[], value: number): string {
  return steps.reduce((c, s) => (value >= s.min ? s.color : c), steps[0].color);
}

export const RampLegend: React.FC<{ kind: 'rate' | 'felt'; lang: Language }> = ({ kind, lang }) => {
  const en = lang === 'en';
  const steps = kind === 'rate' ? RATE_STEPS : FELT_STEPS;
  return (
    <div className="ramp-legend">
      <strong>
        {kind === 'rate'
          ? en ? 'Mapped damage per 1,000 buildings' : 'Daño mapeado por cada 1.000 edificios'
          : en ? 'Felt intensity (1\u201310)' : 'Intensidad sentida (1\u201310)'}
      </strong>
      <div className="ramp-steps">
        {steps.map((s) => (
          <span key={s.min}>
            <i style={{ background: s.color }} />
            {s.label}
          </span>
        ))}
        {kind === 'rate' && (
          <span>
            <i style={{ background: UNASSESSED_COLOR, opacity: 0.45 }} />
            {en ? 'not assessed' : 'sin evaluar'}
          </span>
        )}
      </div>
      <small>
        {kind === 'rate'
          ? en ? 'Copernicus points over map footprints. Single cells are noisy.' : 'Puntos Copernicus sobre huellas de edificios. Las celdas sueltas tienen ruido.'
          : en ? 'Faint, dashed cells: fewer than 3 responses.' : 'Celdas tenues y punteadas: menos de 3 respuestas.'}
      </small>
    </div>
  );
};
