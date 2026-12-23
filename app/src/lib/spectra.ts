export interface CurveSpec {
  id: string;
  labelEn: string;
  labelEs: string;
  color: string;
  To: number;
  Tc: number;
  TL: number;
  Aa: number;
  Av: number;
  Fa: number;
  Fv: number;
  isEstimate?: boolean;
}

// EXACT verbatim Tabla 1 values from Decreto 932 de 2011 (pp. 25–26) + schematic Dosquebradas Z3
export const CURVES: CurveSpec[] = [
  { id: 'Z1', labelEn: 'Pereira Z1 (San Jorge)', labelEs: 'Pereira Z1 (San Jorge)', color: '#2E7D6F', To: 0.08, Tc: 0.40, TL: 3.5, Aa: 0.25, Av: 0.25, Fa: 1.76, Fv: 1.47 },
  { id: 'Z2', labelEn: 'Pereira Z2 (Cuba / Airport)', labelEs: 'Pereira Z2 (Cuba / Aerop.)', color: '#0E6BA8', To: 0.10, Tc: 0.50, TL: 4.0, Aa: 0.25, Av: 0.25, Fa: 1.60, Fv: 1.67 },
  { id: 'Z3', labelEn: 'Pereira Z3 (Centro / Álamos)', labelEs: 'Pereira Z3 (Centro / Álamos)', color: '#D97706', To: 0.17, Tc: 0.80, TL: 5.8, Aa: 0.25, Av: 0.25, Fa: 1.44, Fv: 2.40 },
  { id: 'Z4', labelEn: 'Pereira Z4 (25–35 m ash)', labelEs: 'Pereira Z4 (25–35 m ceniza)', color: '#C83E2B', To: 0.19, Tc: 0.90, TL: 5.8, Aa: 0.25, Av: 0.25, Fa: 1.28, Fv: 2.40 },
  { id: 'Z6', labelEn: 'Pereira Z6 (Anthropic Fills)', labelEs: 'Pereira Z6 (Llenos)', color: '#9B2819', To: 0.17, Tc: 0.80, TL: 6.4, Aa: 0.25, Av: 0.25, Fa: 1.60, Fv: 2.67 },
  { id: 'DQ3', labelEn: 'Dosq. Z3 (~70 m Basin, est.)', labelEs: 'Dosq. Z3 (~70 m Cuenca, est.)', color: '#4F46E5', To: 0.19, Tc: 0.95, TL: 5.5, Aa: 0.25, Av: 0.25, Fa: 1.40, Fv: 2.65, isEstimate: true },
];

export function evalSa(c: CurveSpec, T: number): number {
  if (T < c.To) return 2.5 * c.Aa * c.Fa * (0.4 + 0.6 * (T / c.To));
  if (T <= c.Tc) return 2.5 * c.Aa * c.Fa;
  if (T <= c.TL) return (1.2 * c.Av * c.Fv) / T;
  return (1.2 * c.Av * c.Fv * c.TL) / (T * T);
}
