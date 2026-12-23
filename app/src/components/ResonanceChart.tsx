import React, { useMemo, useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { useAtlas } from '../context/AppContext';
import { UI_TEXT } from '../i18n/translations';

interface CurveSpec {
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
const CURVES: CurveSpec[] = [
  { id: 'Z1', labelEn: 'Pereira Z1 (San Jorge)', labelEs: 'Pereira Z1 (San Jorge)', color: '#2E7D6F', To: 0.08, Tc: 0.40, TL: 3.5, Aa: 0.25, Av: 0.25, Fa: 1.76, Fv: 1.47 },
  { id: 'Z2', labelEn: 'Pereira Z2 (Cuba / Airport)', labelEs: 'Pereira Z2 (Cuba / Aerop.)', color: '#0E6BA8', To: 0.10, Tc: 0.50, TL: 4.0, Aa: 0.25, Av: 0.25, Fa: 1.60, Fv: 1.67 },
  { id: 'Z3', labelEn: 'Pereira Z3 (Centro / Álamos)', labelEs: 'Pereira Z3 (Centro / Álamos)', color: '#D97706', To: 0.17, Tc: 0.80, TL: 5.8, Aa: 0.25, Av: 0.25, Fa: 1.44, Fv: 2.40 },
  { id: 'Z4', labelEn: 'Pereira Z4 (25–35 m ash)', labelEs: 'Pereira Z4 (25–35 m ceniza)', color: '#C83E2B', To: 0.19, Tc: 0.90, TL: 5.8, Aa: 0.25, Av: 0.25, Fa: 1.28, Fv: 2.40 },
  { id: 'Z6', labelEn: 'Pereira Z6 (Anthropic Fills)', labelEs: 'Pereira Z6 (Llenos)', color: '#9B2819', To: 0.17, Tc: 0.80, TL: 6.4, Aa: 0.25, Av: 0.25, Fa: 1.60, Fv: 2.67 },
  { id: 'DQ3', labelEn: 'Dosq. Z3 (~70 m Basin, est.)', labelEs: 'Dosq. Z3 (~70 m Cuenca, est.)', color: '#4F46E5', To: 0.19, Tc: 0.95, TL: 5.5, Aa: 0.25, Av: 0.25, Fa: 1.40, Fv: 2.65, isEstimate: true },
];

function evalSa(c: CurveSpec, T: number): number {
  if (T < c.To) return 2.5 * c.Aa * c.Fa * (0.4 + 0.6 * (T / c.To));
  if (T <= c.Tc) return 2.5 * c.Aa * c.Fa;
  if (T <= c.TL) return (1.2 * c.Av * c.Fv) / T;
  return (1.2 * c.Av * c.Fv * c.TL) / (T * T);
}

export const ResonanceChart: React.FC = () => {
  const { data, lang, openVerifySources } = useAtlas();
  const t = UI_TEXT[lang];
  const [selectedId, setSelectedId] = useState<string>('Z3');

  const activeCurve = CURVES.find((c) => c.id === selectedId) ?? CURVES[2];

  // Key real SGC station points from USGS ShakeMap (converted %g -> g)
  const stationDots = useMemo(() => {
    const stations = data?.eventSummary.regional_stations_130km ?? [];
    const pick = ['CM.FLND', 'CM.CIRS', 'CM.SLNT', 'CM.ARMEC', 'CM.MAN1C', 'CM.NIZA'];
    return pick
      .map((id) => stations.find((s) => s.id === id))
      .filter((s): s is NonNullable<typeof s> => Boolean(s));
  }, [data]);

  // SVG plot geometry
  const W = 680;
  const H = 290;
  const pad = { l: 48, r: 22, t: 22, b: 44 };
  const pw = W - pad.l - pad.r;
  const ph = H - pad.t - pad.b;
  const maxT = 3.0;
  const maxSa = 1.25;

  const x = (T: number) => pad.l + (T / maxT) * pw;
  const y = (Sa: number) => pad.t + ph - (Math.min(maxSa, Sa) / maxSa) * ph;

  const buildPath = (c: CurveSpec) => {
    const pts: string[] = [];
    for (let i = 0; i <= 100; i++) {
      const T = 0.01 + (i / 100) * (maxT - 0.01);
      pts.push(`${i === 0 ? 'M' : 'L'} ${x(T).toFixed(1)} ${y(evalSa(c, T)).toFixed(1)}`);
    }
    return pts.join(' ');
  };

  // 3 schematic buildings swaying proportionally to activeCurve Sa(T)
  const buildings = [
    { label: lang === 'en' ? '2-Story Masonry' : '2 pisos mampost.', T: 0.22, floors: 2 },
    { label: lang === 'en' ? '6-Story Mid-Rise' : '6 pisos concreto', T: 0.62, floors: 6 },
    { label: lang === 'en' ? '12-Story Tower' : '12 pisos torre', T: 1.15, floors: 12 },
  ];

  return (
    <div className="card" id="resonance-chart-card">
      <div className="card-header">
        <div>
          <h2 className="card-title">
            {lang === 'en'
              ? 'Period-Matching Resonance & Real Aug 10 Accelerograph Peaks'
              : 'Resonancia por periodo y picos reales de acelerógrafos (10 ago)'}
          </h2>
          <p className="card-subtitle">
            {lang === 'en'
              ? 'Decreto 932 de 2011 elastic spectra (5% damping) vs. actual SGC regional recordings (CM network).'
              : 'Espectros elásticos del Decreto 932 de 2011 (5% amort.) vs. registros reales del SGC (red CM).'}
          </p>
        </div>
        <button type="button" className="verify-btn" onClick={() => openVerifySources(['SRC-002', 'SRC-011', 'SRC-012'])}>
          <ShieldCheck size={12} /> {t.verifySource}
        </button>
      </div>

      {/* Soil Zone Selector */}
      <div className="chip-row" style={{ marginBottom: 12 }}>
        {CURVES.map((c) => (
          <button
            key={c.id}
            type="button"
            className={`chip-btn ${selectedId === c.id ? 'active' : ''}`}
            style={selectedId === c.id ? { background: c.color, borderColor: c.color } : undefined}
            onClick={() => setSelectedId(c.id)}
          >
            {lang === 'en' ? c.labelEn : c.labelEs}
          </button>
        ))}
      </div>

      {/* Chart */}
      <svg
        viewBox={`0 0 ${W} ${H}`}
        style={{ width: '100%', height: 'auto', display: 'block', background: '#FAF9F6', borderRadius: 8, border: '1px solid var(--border-light)' }}
        role="img"
        aria-label="Spectral acceleration Sa vs period T chart"
      >
        {/* Intraslab energy band highlight */}
        <rect x={x(0.28)} y={pad.t} width={x(1.05) - x(0.28)} height={ph} fill="#C83E2B" opacity="0.08" />
        <text
          x={(x(0.28) + x(1.05)) / 2}
          y={pad.t + 14}
          textAnchor="middle"
          fontSize="9"
          fontFamily="IBM Plex Mono"
          fontWeight="600"
          fill="#9B2819"
        >
          {lang === 'en' ? 'Observed 2026 Peak Energy Band (0.3–1.0 s)' : 'Banda pico observada 2026 (0,3–1,0 s)'}
        </text>

        {/* Grid lines */}
        {[0, 0.25, 0.5, 0.75, 1.0, 1.25].map((g) => (
          <g key={g}>
            <line x1={pad.l} y1={y(g)} x2={W - pad.r} y2={y(g)} stroke="#E2DDD3" strokeWidth="1" />
            <text x={pad.l - 7} y={y(g) + 3.5} textAnchor="end" fontSize="9.5" fontFamily="IBM Plex Mono" fill="#64748B">
              {g.toFixed(2)}
            </text>
          </g>
        ))}
        {[0, 0.5, 1.0, 1.5, 2.0, 2.5, 3.0].map((T) => (
          <g key={T}>
            <line x1={x(T)} y1={pad.t} x2={x(T)} y2={H - pad.b} stroke="#EDEAE2" strokeWidth="1" />
            <text x={x(T)} y={H - pad.b + 16} textAnchor="middle" fontSize="9.5" fontFamily="IBM Plex Mono" fill="#64748B">
              {T.toFixed(1)}s
            </text>
          </g>
        ))}

        {/* Background reference curves */}
        {CURVES.map((c) => {
          const isSel = c.id === selectedId;
          return (
            <path
              key={c.id}
              d={buildPath(c)}
              fill="none"
              stroke={c.color}
              strokeWidth={isSel ? 3.2 : 1.3}
              strokeOpacity={isSel ? 1 : 0.3}
              strokeDasharray={c.isEstimate ? '6 4' : undefined}
            />
          );
        })}

        {/* Real Aug 10, 2026 SGC accelerograph readings */}
        {stationDots.map((st) => {
          const sa03 = (st.sa_0p3_pct_g ?? 0) / 100;
          const sa10 = (st.sa_1p0_pct_g ?? 0) / 100;
          const highlight = st.id === 'CM.FLND' || st.id === 'CM.SLNT' || st.id === 'CM.NIZA';
          return (
            <g key={st.id}>
              <line x1={x(0.3)} y1={y(sa03)} x2={x(1.0)} y2={y(sa10)} stroke="#131A22" strokeWidth={highlight ? 1.2 : 0.7} strokeOpacity="0.28" strokeDasharray="3 2" />
              <circle cx={x(0.3)} cy={y(sa03)} r={highlight ? 4.5 : 3.2} fill="#131A22" stroke="#fff" strokeWidth="1" />
              <circle cx={x(1.0)} cy={y(sa10)} r={highlight ? 4.5 : 3.2} fill="#0F766E" stroke="#fff" strokeWidth="1" />
              {st.id === 'CM.FLND' && (
                <text x={x(0.3) + 6} y={y(sa03) - 4} fontSize="8.3" fontFamily="IBM Plex Mono" fontWeight="600" fill="#131A22">
                  FLND 0.98g
                </text>
              )}
              {st.id === 'CM.SLNT' && (
                <text x={x(1.0) + 6} y={y(sa10) + 3} fontSize="8.3" fontFamily="IBM Plex Mono" fontWeight="600" fill="#0F766E">
                  SLNT 0.73g
                </text>
              )}
              {st.id === 'CM.NIZA' && (
                <text x={x(1.0) + 6} y={y(sa10) + 4} fontSize="7.8" fontFamily="IBM Plex Mono" fill="#526071">
                  NIZA rock 0.06g
                </text>
              )}
            </g>
          );
        })}

        {/* Axis Titles */}
        <text x={pad.l + pw / 2} y={H - 8} textAnchor="middle" fontSize="10.5" fontFamily="IBM Plex Sans" fontWeight="600" fill="#3E4A59">
          {lang === 'en' ? 'Structural / Soil Natural Period T (seconds)' : 'Periodo natural estructural / del suelo T (s)'}
        </text>
        <text
          x={14}
          y={pad.t + ph / 2}
          textAnchor="middle"
          fontSize="10.5"
          fontFamily="IBM Plex Sans"
          fontWeight="600"
          fill="#3E4A59"
          transform={`rotate(-90 14 ${pad.t + ph / 2})`}
        >
          Sa (g)
        </text>
      </svg>

      {/* Animated Building Sway Simulator */}
      <div
        style={{
          marginTop: 14,
          background: 'var(--bg-elevated)',
          border: '1px solid var(--border-light)',
          borderRadius: 10,
          padding: 12,
        }}
      >
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 6, marginBottom: 10 }}>
          <span className="mono" style={{ fontSize: '0.68rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
            {lang === 'en'
              ? `Live Sway Response on ${activeCurve.labelEn}`
              : `Respuesta sísmica estimada en ${activeCurve.labelEs}`}
          </span>
          <span className="mono" style={{ fontSize: '0.68rem', color: activeCurve.color, fontWeight: 600 }}>
            Tc={activeCurve.Tc}s · Fv={activeCurve.Fv} · TL={activeCurve.TL}s
            {activeCurve.isEstimate ? (lang === 'en' ? ' (est.)' : ' (est.)') : ''}
          </span>
        </div>

        <div className="grid-3">
          {buildings.map((b) => {
            const sa = evalSa(activeCurve, b.T);
            const swayPx = Math.max(2, Math.min(12, sa * 10));
            const dur = Math.max(0.45, b.T * 1.45);
            const danger = sa >= 0.85;
            return (
              <div
                key={b.label}
                style={{
                  background: '#fff',
                  border: `1px solid ${danger ? 'rgba(200,62,43,0.45)' : 'var(--border-light)'}`,
                  borderRadius: 8,
                  padding: '10px 8px',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: 6,
                }}
              >
                <svg viewBox="0 0 80 68" style={{ width: 76, height: 64 }}>
                  <line x1="8" y1="62" x2="72" y2="62" stroke="#526071" strokeWidth="2.5" />
                  <g>
                    <animateTransform
                      attributeName="transform"
                      type="skewX"
                      values={`${-swayPx};${swayPx};${-swayPx}`}
                      dur={`${dur}s`}
                      repeatCount="indefinite"
                    />
                    <rect
                      x="25"
                      y={62 - b.floors * 4.2}
                      width="30"
                      height={b.floors * 4.2}
                      fill={danger ? '#C83E2B' : '#3E4A59'}
                      rx="1.5"
                    />
                  </g>
                </svg>
                <div style={{ fontSize: '0.78rem', fontWeight: 600, textAlign: 'center' }}>{b.label}</div>
                <div className="mono" style={{ fontSize: '0.72rem', color: danger ? '#9B2819' : 'var(--text-secondary)', fontWeight: danger ? 700 : 500 }}>
                  T≈{b.T}s → <strong>{sa.toFixed(2)} g</strong>
                </div>
              </div>
            );
          })}
        </div>
        <p style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: 8 }}>
          {lang === 'en'
            ? 'Note: Dosquebradas Z3 is marked "(est.)" because exact CARDER Tabla 5-2 coefficients are not publicly vectorized; Pereira Z1–Z6 come verbatim from Decree 932/2011 Tabla 1.'
            : 'Nota: Dosquebradas Z3 se marca "(est.)" porque la Tabla 5-2 oficial de CARDER no está digitalizada; Pereira Z1–Z6 provienen literalmente de la Tabla 1 del Decreto 932/2011.'}
        </p>
      </div>
    </div>
  );
};
