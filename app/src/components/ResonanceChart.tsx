import React, { useMemo, useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { useAtlas } from '../context/AppContext';
import { UI_TEXT } from '../i18n/translations';
import { useWidth } from '../lib/hooks';
import { CURVES, evalSa, type CurveSpec } from '../lib/spectra';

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
  const [box, W] = useWidth<HTMLDivElement>(680);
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
      <div ref={box}>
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
          fontSize="11"
          fontFamily="IBM Plex Mono"
          fontWeight="600"
          fill="#9B2819"
        >
          {W < 520 ? '0.3–1.0 s' : lang === 'en' ? 'Observed 2026 peak energy band (0.3–1.0 s)' : 'Banda pico observada 2026 (0,3–1,0 s)'}
        </text>

        {/* Grid lines */}
        {[0, 0.25, 0.5, 0.75, 1.0, 1.25].map((g) => (
          <g key={g}>
            <line x1={pad.l} y1={y(g)} x2={W - pad.r} y2={y(g)} stroke="#E2DDD3" strokeWidth="1" />
            <text x={pad.l - 7} y={y(g) + 3.5} textAnchor="end" fontSize="11" fontFamily="IBM Plex Mono" fill="#64748B">
              {g.toFixed(2)}
            </text>
          </g>
        ))}
        {[0, 0.5, 1.0, 1.5, 2.0, 2.5, 3.0].map((T) => (
          <g key={T}>
            <line x1={x(T)} y1={pad.t} x2={x(T)} y2={H - pad.b} stroke="#EDEAE2" strokeWidth="1" />
            <text x={x(T)} y={H - pad.b + 16} textAnchor="middle" fontSize="11" fontFamily="IBM Plex Mono" fill="#64748B">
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
                <text x={x(0.3) + 6} y={y(sa03) - 4} fontSize="11" fontFamily="IBM Plex Mono" fontWeight="600" fill="#131A22">
                  FLND 0.98g
                </text>
              )}
              {st.id === 'CM.SLNT' && (
                <text x={x(1.0) + 6} y={y(sa10) + 3} fontSize="11" fontFamily="IBM Plex Mono" fontWeight="600" fill="#0F766E">
                  SLNT 0.73g
                </text>
              )}
              {st.id === 'CM.NIZA' && (
                <text x={x(1.0) + 6} y={y(sa10) + 4} fontSize="11" fontFamily="IBM Plex Mono" fill="#526071">
                  NIZA 0.06g
                </text>
              )}
            </g>
          );
        })}

        {/* Axis Titles */}
        <text x={pad.l + pw / 2} y={H - 8} textAnchor="middle" fontSize="11.5" fontFamily="IBM Plex Sans" fontWeight="600" fill="#3E4A59">
          {lang === 'en' ? 'Structural / Soil Natural Period T (seconds)' : 'Periodo natural estructural / del suelo T (s)'}
        </text>
        <text
          x={14}
          y={pad.t + ph / 2}
          textAnchor="middle"
          fontSize="11.5"
          fontFamily="IBM Plex Sans"
          fontWeight="600"
          fill="#3E4A59"
          transform={`rotate(-90 14 ${pad.t + ph / 2})`}
        >
          Sa (g)
        </text>
      </svg>
      </div>

        <p style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: 8 }}>
          {lang === 'en'
            ? 'Note: Dosquebradas Z3 is marked "(est.)" because exact CARDER Tabla 5-2 coefficients are not publicly vectorized; Pereira Z1–Z6 come verbatim from Decree 932/2011 Tabla 1.'
            : 'Nota: Dosquebradas Z3 se marca "(est.)" porque la Tabla 5-2 oficial de CARDER no está digitalizada; Pereira Z1–Z6 provienen literalmente de la Tabla 1 del Decreto 932/2011.'}
        </p>
    </div>
  );
};
