import React, { useMemo, useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { useAtlas } from '../context/AppContext';
import { UI_TEXT } from '../i18n/translations';
import { useWidth } from '../lib/hooks';

const H = 230;
const PAD = { l: 46, r: 18, t: 34, b: 34 };

/** Measured ground elevation along a Cuba - Centro - Dosquebradas line. */
export const TerrainProfileCard: React.FC = () => {
  const { data, lang, openVerifySources } = useAtlas();
  const [box, W] = useWidth<HTMLDivElement>(760);
  const [hover, setHover] = useState<number | null>(null);
  const en = lang === 'en';
  const tr = data?.terrainTransect;

  const geo = useMemo(() => {
    if (!tr) return null;
    const km = tr.points[tr.points.length - 1][0];
    const lo = Math.floor(Math.min(...tr.points.map((p) => p[3])) / 50) * 50;
    const hi = Math.ceil(Math.max(...tr.points.map((p) => p[3])) / 50) * 50;
    const x = (v: number) => PAD.l + (v / km) * (W - PAD.l - PAD.r);
    const y = (v: number) => H - PAD.b - ((v - lo) / (hi - lo)) * (H - PAD.t - PAD.b);
    const line = tr.points.map((p, i) => `${i ? 'L' : 'M'}${x(p[0]).toFixed(1)} ${y(p[3]).toFixed(1)}`).join(' ');
    // Río Otún: lowest ground between the Plaza de Bolívar and Santa Mónica
    const from = tr.waypoints[1].km;
    const to = tr.waypoints[2].km;
    const river = tr.points.filter((p) => p[0] >= from && p[0] <= to).reduce((a, b) => (b[3] < a[3] ? b : a));
    const exaggeration = Math.round(((H - PAD.t - PAD.b) / (hi - lo)) / ((W - PAD.l - PAD.r) / (km * 1000)));
    return { km, lo, hi, x, y, line, river, exaggeration };
  }, [tr, W]);

  if (!tr || !geo) return null;
  const { km, lo, hi, x, y, line, river, exaggeration } = geo;
  const p = hover === null ? null : tr.points[hover];
  const ticks = Array.from({ length: Math.floor((hi - lo) / 100) + 1 }, (_, i) => lo + i * 100);

  return (
    <div className="card" id="terrain-profile-card">
      <div className="card-header">
        <div>
          <h2 className="card-title">{en ? 'The Real Ground Surface, Cuba to La Romelia' : 'La superficie real del terreno, de Cuba a La Romelia'}</h2>
          <p className="card-subtitle">
            {en
              ? `Elevation measured along ${km.toFixed(1)} km, heights stretched about ${exaggeration} times. It shows landform only. It says nothing about how thick the ash or valley fill is.`
              : `Elevación medida a lo largo de ${km.toFixed(1)} km, con alturas exageradas unas ${exaggeration} veces. Muestra solo la forma del terreno, no el espesor de la ceniza ni del relleno del valle.`}
          </p>
        </div>
        <button type="button" className="verify-btn" onClick={() => openVerifySources(tr.source_ids)}>
          <ShieldCheck size={12} /> {UI_TEXT[lang].verifySource}
        </button>
      </div>
      <div ref={box}>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="terrain-svg"
        role="img"
        aria-label={en ? 'Ground elevation profile from Cuba through central Pereira to La Romelia in Dosquebradas' : 'Perfil de elevación desde Cuba por el centro de Pereira hasta La Romelia en Dosquebradas'}
        onPointerMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          const v = ((((e.clientX - r.left) / r.width) * W - PAD.l) / (W - PAD.l - PAD.r)) * km;
          let best = 0;
          tr.points.forEach((q, i) => {
            if (Math.abs(q[0] - v) < Math.abs(tr.points[best][0] - v)) best = i;
          });
          setHover(best);
        }}
        onPointerLeave={() => setHover(null)}
      >
        {ticks.map((v) => (
          <g key={v}>
            <line x1={PAD.l} x2={W - PAD.r} y1={y(v)} y2={y(v)} stroke="#E2DDD3" />
            <text x={PAD.l - 7} y={y(v) + 3.5} textAnchor="end" fontSize="11.5" fill="#64748B">{v} m</text>
          </g>
        ))}
        <path d={`${line} L${x(km)} ${H - PAD.b} L${x(0)} ${H - PAD.b} Z`} fill="#B9AE97" fillOpacity="0.45" />
        <path d={line} fill="none" stroke="#6B5B3E" strokeWidth="2" strokeLinejoin="round" />
        {tr.waypoints.filter((_, i) => W > 520 || i !== 2).map((w, i, all) => (
          <g key={w.name}>
            <line x1={x(w.km)} x2={x(w.km)} y1={PAD.t - 8} y2={H - PAD.b} stroke="#94A3B8" strokeDasharray="2 4" />
            <text x={x(w.km)} y={PAD.t - 14} textAnchor={i === 0 ? 'start' : i === all.length - 1 ? 'end' : 'middle'} fontSize="11.5" fontWeight="600" fill="#131A22">{w.name}</text>
          </g>
        ))}
        <circle cx={x(river[0])} cy={y(river[3])} r="4.5" fill="#0E6BA8" stroke="#fff" strokeWidth="2" />
        <text x={x(river[0])} y={y(river[3]) + 18} textAnchor="middle" fontSize="11" fill="#3E4A59">Río Otún</text>
        {[0, 2, 4, 6, 8, 10].map((v) => (
          <text key={v} x={x(v)} y={H - 12} textAnchor="middle" fontSize="11.5" fill="#64748B">{v} km</text>
        ))}
        {p && (
          <g pointerEvents="none">
            <line x1={x(p[0])} x2={x(p[0])} y1={PAD.t} y2={H - PAD.b} stroke="#131A22" strokeWidth="1" />
            <circle cx={x(p[0])} cy={y(p[3])} r="4.5" fill="#6B5B3E" stroke="#fff" strokeWidth="2" />
          </g>
        )}
      </svg>
      </div>
      <p className="mono terrain-readout">
        {p
          ? `${p[0].toFixed(2)} km · ${Math.round(p[3])} m`
          : en ? 'Move along the profile to read elevations' : 'Recorre el perfil para leer elevaciones'}
      </p>
    </div>
  );
};
