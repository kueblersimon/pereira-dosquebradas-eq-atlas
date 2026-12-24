export interface Step {
  min: number;
  color: string;
  label: string;
}

/** Damaged buildings per 1,000, for both damage maps. One hue, light to dark. */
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

/** All damage sources side by side, by the worst thing any of them recorded in a square. Index = `level` in the data. */
export const LEVELS = [
  { color: '#F3EBDD', en: 'looked at, no damage recorded', es: 'mirado, sin daño registrado' },
  { color: '#EDB9A6', en: 'lighter or unclear damage only', es: 'solo daño menor o dudoso' },
  { color: '#CC523C', en: 'heavy damage, one source', es: 'daño grave, una fuente' },
  { color: '#741A10', en: 'heavy damage, two or more sources', es: 'daño grave, dos o más fuentes' },
];
export const LEVEL_NONE = '#A3ABB5';
/** Buildings found unfit or badly damaged on the ground, per 1,000 buildings standing in the square. */
export const GROUND_STEPS: Step[] = [
  { min: 0, color: '#F3EBDD', label: '0' },
  { min: 0.1, color: '#EDB9A6', label: '<10' },
  { min: 10, color: '#DB7F69', label: '10' },
  { min: 30, color: '#B93D2B', label: '30' },
  { min: 75, color: '#741A10', label: '75+' },
];

type SquareProps = Record<string, unknown>;
const num = (v: unknown) => Number(v ?? 0);
/** Three ways to colour the same squares: all sources, people on the ground, areas of the geographic institute. Null: no paint. */
export const SQUARE_PAINT: Record<'allDamage' | 'inspections' | 'igacAreas', (p: SquareProps) => string | null> = {
  allDamage: (p) => (typeof p.level === 'number' ? LEVELS[p.level].color : LEVEL_NONE),
  inspections: (p) => (num(p.insp_n) + num(p.gas_n) > 0 && num(p.buildings) > 0 ? stepColor(GROUND_STEPS, (1000 * (num(p.insp_unfit) + num(p.gas_heavy))) / num(p.buildings)) : null),
  igacAreas: (p) => (num(p.igac_destroyed) ? LEVELS[3].color : num(p.igac_affected) ? LEVELS[2].color : num(p.igac_unconfirmed) ? LEVELS[1].color : null),
};
