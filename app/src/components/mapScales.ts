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
