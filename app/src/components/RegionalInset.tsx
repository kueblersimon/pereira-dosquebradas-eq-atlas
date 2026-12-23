import React, { useState } from 'react';
import { ChevronDown, ChevronUp, Radio } from 'lucide-react';
import { useAtlas } from '../context/AppContext';
import { UI_TEXT } from '../i18n/translations';

/**
 * Collapsible Regional Epicenter Inset linking San José del Palmar (us6000tjl2)
 * to the Pereira–Dosquebradas corridor (~62 km epicentral / ~132 km hypocentral).
 */
export const RegionalInset: React.FC = () => {
  const { data, lang, openVerifySources } = useAtlas();
  const [collapsed, setCollapsed] = useState(typeof window !== 'undefined' ? window.innerWidth < 640 : true);
  const t = UI_TEXT[lang];

  if (!data) return null;
  const ev = data.eventSummary;
  const stations = ev.regional_stations_130km.slice(0, 6);

  // Project regional bbox: lon [-76.55, -75.25], lat [4.40, 5.25] into SVG 210 x 130
  const W = 210;
  const H = 128;
  const proj = (lon: number, lat: number) => ({
    x: ((lon - -76.55) / (-75.25 - -76.55)) * W,
    y: H - ((lat - 4.40) / (5.25 - 4.40)) * H,
  });

  const epi = proj(ev.usgs_final.lon, ev.usgs_final.lat);
  const per = proj(-75.6946, 4.8144);
  const dq = proj(-75.6796, 4.8249);

  return (
    <div className={`epicenter-inset ${collapsed ? 'collapsed' : ''}`}>
      <button
        id="epicenter-inset-toggle"
        type="button"
        className="epicenter-inset-hdr"
        onClick={() => setCollapsed((c) => !c)}
      >
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
          <Radio size={12} color="var(--accent-damage)" />
          {t.epicenterInset}
        </span>
        {collapsed ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
      </button>

      {!collapsed && (
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <svg
            viewBox={`0 0 ${W} ${H}`}
            style={{ width: '100%', height: 'auto', display: 'block', background: '#EDEAE1' }}
            role="img"
            aria-label="Regional epicenter to Pereira corridor map"
          >
            {/* Subtle topo bands */}
            <rect x="0" y="0" width={W} height={H} fill="#EDEAE1" />
            <path d="M 62 0 C 74 42, 68 85, 76 128 L 128 128 C 122 80, 128 38, 120 0 Z" fill="#E1DDD1" opacity="0.7" />
            <path d="M 148 0 C 160 40, 154 88, 162 128 L 210 128 L 210 0 Z" fill="#D5D0C3" opacity="0.65" />

            {/* Epicentral ray */}
            <line
              x1={epi.x}
              y1={epi.y}
              x2={per.x}
              y2={per.y}
              stroke="#C83E2B"
              strokeWidth="1.4"
              strokeDasharray="4 3"
            />
            <text
              x={epi.x * 0.38 + per.x * 0.62}
              y={(epi.y + per.y) / 2 - 7}
              textAnchor="middle"
              fontSize="9.5"
              fontFamily="IBM Plex Mono"
              fontWeight="600"
              fill="#9B2819"
            >
              {ev.distance_to_pereira.epicentral_km} km
            </text>

            {/* Animated shock rings */}
            <circle cx={epi.x} cy={epi.y} r="9" fill="none" stroke="#C83E2B" strokeWidth="1.2" opacity="0.5">
              <animate attributeName="r" from="4" to="34" dur="2.6s" repeatCount="indefinite" />
              <animate attributeName="opacity" from="0.85" to="0" dur="2.6s" repeatCount="indefinite" />
            </circle>
            <circle cx={epi.x} cy={epi.y} r="9" fill="none" stroke="#D97706" strokeWidth="1" opacity="0.4">
              <animate attributeName="r" from="4" to="24" dur="2.6s" begin="0.9s" repeatCount="indefinite" />
              <animate attributeName="opacity" from="0.75" to="0" dur="2.6s" begin="0.9s" repeatCount="indefinite" />
            </circle>

            {/* Nearby stations */}
            {stations.map((st) => {
              const p = proj(st.lon, st.lat);
              return (
                <circle
                  key={st.id}
                  cx={p.x}
                  cy={p.y}
                  r={st.flagged_in_shakemap ? 2.5 : 2.3}
                  fill={st.flagged_in_shakemap ? '#B86B00' : '#0F766E'}
                  stroke="#fff"
                  strokeWidth="0.7"
                />
              );
            })}

            {/* Pereira & Dosquebradas */}
            <circle cx={per.x} cy={per.y} r="4.2" fill="#131A22" stroke="#fff" strokeWidth="1.2" />
            <circle cx={dq.x} cy={dq.y} r="3" fill="#0E6BA8" stroke="#fff" strokeWidth="1" />
            <text x={per.x + 6} y={per.y + 4} fontSize="9.5" fontWeight="700" fontFamily="IBM Plex Sans" fill="#131A22">
              Pereira
            </text>

            {/* Epicenter star */}
            <circle cx={epi.x} cy={epi.y} r="4.6" fill="#C83E2B" stroke="#fff" strokeWidth="1.2" />
            <text x={epi.x} y={epi.y - 8} textAnchor="middle" fontSize="9.5" fontWeight="700" fontFamily="IBM Plex Sans" fill="#9B2819">
              {ev.usgs_final.depth_km.toFixed(0)} km ↓
            </text>
            <text x={epi.x} y={epi.y + 13} textAnchor="middle" fontSize="9.5" fontFamily="IBM Plex Sans" fill="#526071">
              San José del Palmar
            </text>
          </svg>
          <div
            style={{
              padding: '5px 8px',
              fontSize: '0.7rem',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              background: 'var(--bg-surface)',
              borderTop: '1px solid var(--border-light)',
            }}
          >
            <span className="mono" style={{ color: 'var(--text-muted)' }}>
              {lang === 'en' ? 'Straight line' : 'Línea recta'}: {ev.distance_to_pereira.hypocentral_km} km
            </span>
            <button
              type="button"
              style={{
                border: 'none',
                background: 'none',
                color: 'var(--accent-geo)',
                fontFamily: 'var(--font-mono)',
                fontSize: '0.7rem',
                fontWeight: 600,
                padding: 0,
              }}
              onClick={() => openVerifySources(['SRC-001', 'SRC-002'])}
            >
              {t.verifySource}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
