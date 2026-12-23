import React, { useEffect, useState } from 'react';
import { Pause, Play, ShieldCheck } from 'lucide-react';
import { useAtlas } from '../context/AppContext';
import { UI_TEXT } from '../i18n/translations';

interface StratumInfo {
  id: string;
  labelEn: string;
  labelEs: string;
  depth: string;
  vs: string;
  ampEn: string;
  ampEs: string;
  sources: string[];
}

const STRATA: StratumInfo[] = [
  {
    id: 'cuba',
    labelEn: 'Pereira — Cuba (Zone 2B)',
    labelEs: 'Pereira — Cuba (Zona 2B)',
    depth: '10–20 m ash over 20–30 m terraces',
    vs: '< 280 m/s',
    ampEn: 'Flat plain slows shear waves; soft ash + terrace contact amplifies mid-to-short periods. The Casa de Justicia collapsed in this sector.',
    ampEs: 'Planicie que desacelera ondas S; el contacto ceniza + terraza amplifica periodos cortos/medios. La Casa de Justicia colapsó en este sector.',
    sources: ['SRC-011', 'SRC-016'],
  },
  {
    id: 'centro',
    labelEn: 'Pereira — Centro (Zone 3A)',
    labelEs: 'Pereira — Centro (Zona 3A)',
    depth: '20–25 m volcanic ash over >150 m conglomerate',
    vs: '< 280 m/s',
    ampEn: 'High design factor Fv = 2.40, which matters most for 3–9 story buildings.',
    ampEs: 'Factor de diseño alto, Fv = 2,40, que afecta sobre todo a edificios de 3–9 pisos.',
    sources: ['SRC-011', 'SRC-006', 'SRC-023'],
  },
  {
    id: 'fill',
    labelEn: 'Anthropic Fills (Zone 6 / Zone 5)',
    labelEs: 'Llenos antrópicos (Zona 6 / Zona 5)',
    depth: '6–15 m soft uncompacted fill',
    vs: 'Very low (< 180 m/s est.)',
    ampEn: 'Highest amplification factor in Decree 932 (Fv = 2.67, TL = 6.4 s) — vulnerable to differential settlement & localized collapse.',
    ampEs: 'Mayor factor de amplificación del Decreto 932 (Fv = 2,67, TL = 6,4 s) — vulnerable a asentamiento diferencial.',
    sources: ['SRC-011', 'SRC-012'],
  },
  {
    id: 'basin',
    labelEn: 'Dosquebradas Basin (Zone 3)',
    labelEs: 'Cuenca Dosquebradas (Zona 3)',
    depth: 'Up to ~70 m fluvio-lacustrine & marshy silt',
    vs: 'Soft saturated clay/silt',
    ampEn: 'A deep soft valley can trap S-waves and lengthen shaking, mostly for structures with periods of 0.7–1.2 s. The USGS list has no instrument inside the basin, so here it remains a hypothesis.',
    ampEs: 'Un valle profundo y blando puede atrapar ondas S y alargar la sacudida, sobre todo en estructuras con periodos de 0,7–1,2 s. La lista del USGS no tiene ningún instrumento dentro de la cuenca, así que aquí sigue siendo una hipótesis.',
    sources: ['SRC-012', 'SRC-008', 'SRC-010'],
  },
  {
    id: 'bedrock',
    labelEn: 'Conglomerate & Cretaceous Basement',
    labelEs: 'Conglomerado y basamento rocoso',
    depth: '40–220+ m depth',
    vs: 'High (stiff / dense rock)',
    ampEn: 'Transmits seismic waves rapidly from the ~103–116 km intraslab rupture with low distortion until waves hit the soft overlying sediments.',
    ampEs: 'Transmite ondas rápidamente desde la ruptura intraplaca (103–116 km) hasta que entran en los sedimentos blandos superiores.',
    sources: ['SRC-001', 'SRC-011'],
  },
];

export const CrossSectionCard: React.FC = () => {
  const { data, lang, openVerifySources } = useAtlas();
  const t = UI_TEXT[lang];
  const [playing, setPlaying] = useState(true);
  const [phase, setPhase] = useState(0); // 0..100
  const [selectedId, setSelectedId] = useState<string>('basin');

  useEffect(() => {
    if (!playing) return;
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = now - last;
      last = now;
      setPhase((p) => (p + dt * 0.022) % 100);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing]);

  const active = STRATA.find((s) => s.id === selectedId) ?? STRATA[3];

  const z = data?.municipalComparison.exposure_analysis.zone_3a_test;
  const zoneNote =
    z && active.id === 'centro'
      ? lang === 'en'
        ? ` Counted per building, mapped damage inside this zone is ${z.ratio.toFixed(1)} times the rest of the mapped area (${z.inside.per_1000} against ${z.rest_of_aoi.per_1000} per 1,000). The zone outline is approximate: moving it ${z.shift_m} m gives ${z.ratio_min.toFixed(1)} to ${z.ratio_max.toFixed(1)} times. Taller and older buildings in the centre could explain part of it.`
        : ` Por edificio, el daño mapeado en esta zona es ${z.ratio.toFixed(1)} veces el del resto del área mapeada (${z.inside.per_1000} frente a ${z.rest_of_aoi.per_1000} por 1.000). El contorno es aproximado: al moverlo ${z.shift_m} m da entre ${z.ratio_min.toFixed(1)} y ${z.ratio_max.toFixed(1)} veces. Los edificios más altos y antiguos del centro podrían explicar una parte.`
      : '';

  // Wave front elevation (0=deep bedrock, 1=surface trapped)
  const waveY = 232 - Math.min(1, phase / 68) * 165;
  const trapped = phase >= 62;
  const osc = Math.sin((phase / 100) * Math.PI * 16);

  return (
    <div className="card" id="cross-section-card">
      <div className="card-header">
        <div>
          <h2 className="card-title">
            {lang === 'en'
              ? 'Schematic Geological Profile & Wave-Trapping Explainer'
              : 'Perfil geológico esquemático y atrapamiento de ondas'}
          </h2>
          <p className="card-subtitle">
            {lang === 'en'
              ? 'A drawing, not to scale. Tap any stratum to inspect thickness, Vs & provenance.'
              : 'Dibujo sin escala. Toca cualquier estrato para ver espesor, Vs y fuente.'}
          </p>
        </div>
        <button type="button" className="verify-btn" onClick={() => openVerifySources(['SRC-011', 'SRC-012'])}>
          <ShieldCheck size={12} /> {t.verifySource}
        </button>
      </div>

      <svg
        viewBox="0 0 760 278"
        style={{ width: '100%', height: 'auto', display: 'block', borderRadius: 8, background: '#F2EFE8', border: '1px solid var(--border-light)' }}
        role="img"
        aria-label="Schematic geological cross-section of Pereira and Dosquebradas"
      >
        {/* Sky gradient */}
        <defs>
          <linearGradient id="skyBg" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#E9EEF2" />
            <stop offset="100%" stopColor="#F7F5EE" />
          </linearGradient>
        </defs>
        <rect x="0" y="0" width="760" height="86" fill="url(#skyBg)" />

        {/* Deep Bedrock */}
        <path
          d="M 0 185 L 760 185 L 760 278 L 0 278 Z"
          fill="#6B7280"
          stroke={selectedId === 'bedrock' ? '#131A22' : 'none'}
          strokeWidth="2.5"
          style={{ cursor: 'pointer' }}
          onClick={() => setSelectedId('bedrock')}
        />
        <text x="380" y="256" textAnchor="middle" fill="#F3F4F6" fontSize="11" fontFamily="IBM Plex Mono" fontWeight="600">
          {lang === 'en' ? 'CRETACEOUS BASEMENT & DEEP ROCK (Fast Vs)' : 'BASAMENTO ROCOSO (Vs alta)'}
        </text>

        {/* Stiff Conglomerates (Glacis del Quindío) */}
        <path
          d="M 0 112 L 290 112 L 350 130 L 390 130 L 420 118 L 480 186 L 615 186 L 655 112 L 760 95 L 760 190 L 0 190 Z"
          fill="#9E9583"
          stroke={selectedId === 'bedrock' ? '#131A22' : '#7C7465'}
          strokeWidth={selectedId === 'bedrock' ? 2.5 : 0.8}
          style={{ cursor: 'pointer' }}
          onClick={() => setSelectedId('bedrock')}
        />
        <text x="190" y="160" textAnchor="middle" fill="#FAF9F6" fontSize="10" fontFamily="IBM Plex Sans" fontWeight="600">
          {lang === 'en' ? 'Stiff Conglomerates (40–220 m)' : 'Conglomerados rígidos (40–220 m)'}
        </text>

        {/* Cuba Zone 2B */}
        <path
          d="M 15 80 L 160 80 L 160 116 L 15 116 Z"
          fill="#3A86A8"
          fillOpacity="0.72"
          stroke={selectedId === 'cuba' ? '#131A22' : '#2C6E91'}
          strokeWidth={selectedId === 'cuba' ? 3 : 1}
          style={{ cursor: 'pointer' }}
          onClick={() => setSelectedId('cuba')}
        />
        <text x="87" y="102" textAnchor="middle" fill="#fff" fontSize="9.5" fontFamily="IBM Plex Sans" fontWeight="600">
          Cuba (2B) 10–20 m
        </text>

        {/* Pereira Centro Zone 3A */}
        <path
          d="M 160 76 L 295 76 L 295 116 L 160 116 Z"
          fill="#D97706"
          fillOpacity="0.82"
          stroke={selectedId === 'centro' ? '#131A22' : '#B86B00'}
          strokeWidth={selectedId === 'centro' ? 3 : 1}
          style={{ cursor: 'pointer' }}
          onClick={() => setSelectedId('centro')}
        />
        <text x="228" y="99" textAnchor="middle" fill="#fff" fontSize="9.5" fontFamily="IBM Plex Sans" fontWeight="700">
          Centro (3A) 20–25 m
        </text>

        {/* Anthropic Fill pocket */}
        <path
          d="M 295 76 L 348 80 L 342 106 L 295 103 Z"
          fill="#9B2819"
          stroke={selectedId === 'fill' ? '#131A22' : '#7F1D1D'}
          strokeWidth={selectedId === 'fill' ? 3 : 1}
          style={{ cursor: 'pointer' }}
          onClick={() => setSelectedId('fill')}
        />
        <text x="321" y="93" textAnchor="middle" fill="#fff" fontSize="7.8" fontFamily="IBM Plex Mono" fontWeight="700">
          Fill Z6
        </text>

        {/* Río Otún gorge */}
        <path d="M 348 80 L 372 108 L 405 108 L 424 80" fill="#DDEBF5" stroke="#0E6BA8" strokeWidth="1.5" />
        <text x="388" y="122" textAnchor="middle" fill="#0E6BA8" fontSize="8.8" fontFamily="IBM Plex Sans" fontWeight="700">
          Río Otún
        </text>

        {/* Dosquebradas Deep 70m Fluvio-Lacustrine Basin */}
        <path
          d="M 424 80 L 660 80 L 615 186 L 480 186 Z"
          fill="#C83E2B"
          fillOpacity="0.78"
          stroke={selectedId === 'basin' ? '#131A22' : '#9B2819'}
          strokeWidth={selectedId === 'basin' ? 3 : 1.2}
          style={{ cursor: 'pointer' }}
          onClick={() => setSelectedId('basin')}
        />
        <text x="545" y="126" textAnchor="middle" fill="#fff" fontSize="10.2" fontFamily="IBM Plex Sans" fontWeight="700">
          {lang === 'en' ? 'Dosquebradas Basin (Z3)' : 'Cuenca Dosquebradas (Z3)'}
        </text>
        <text x="545" y="142" textAnchor="middle" fill="#FCECE9" fontSize="9.2" fontFamily="IBM Plex Mono">
          ~70 m Fluvio-Lacustrine
        </text>
        <text x="545" y="160" textAnchor="middle" fill="#FFE8A3" fontSize="8.3" fontFamily="IBM Plex Mono" fontWeight="600">
          {lang === 'en' ? 'not assessed by satellite' : 'sin evaluación satelital'}
        </text>

        {/* Eastern steep hillside */}
        <path d="M 658 80 L 760 44 L 760 95 L 655 112 Z" fill="#B86B00" fillOpacity="0.7" />
        <text x="712" y="83" textAnchor="middle" fill="#fff" fontSize="8.6" fontFamily="IBM Plex Sans" fontWeight="600">
          Frailes / Slopes
        </text>

        {/* Tiny schematic buildings swaying at surface */}
        <g transform={`translate(${87 + (trapped ? osc * 2.2 : 0)}, 56)`}>
          <rect x="-8" y="6" width="16" height="18" fill="#131A22" opacity="0.88" rx="1" />
          <text x="0" y="-2" textAnchor="middle" fontSize="7.4" fill="#3E4A59" fontFamily="IBM Plex Mono">2–3F</text>
        </g>
        <g transform={`translate(${228 + (trapped ? osc * 4.5 : 0)}, 40)`}>
          <rect x="-10" y="6" width="20" height="30" fill="#131A22" opacity="0.92" rx="1" />
          <text x="0" y="-2" textAnchor="middle" fontSize="7.4" fill="#9B2819" fontFamily="IBM Plex Mono" fontWeight="700">5–8F</text>
        </g>
        <g transform={`translate(${545 + (trapped ? osc * 7.5 : 0)}, 32)`}>
          <rect x="-11" y="6" width="22" height="38" fill="#131A22" opacity="0.92" rx="1" />
          <text x="0" y="-2" textAnchor="middle" fontSize="7.4" fill="#9B2819" fontFamily="IBM Plex Mono" fontWeight="700">
            {lang === 'en' ? 'Trapped!' : '¡Atrapada!'}
          </text>
        </g>

        {/* Animated rising shear wavefront */}
        <path
          d={`M 0 ${waveY} Q 95 ${waveY + osc * 6}, 190 ${waveY} T 380 ${waveY} T 545 ${waveY + (trapped ? osc * 11 : osc * 5)} T 760 ${waveY}`}
          fill="none"
          stroke={trapped ? '#FFE066' : '#FFFFFF'}
          strokeWidth={trapped ? 2.6 : 2.2}
          strokeDasharray={trapped ? 'none' : '8 5'}
          opacity="0.92"
        />

        {/* Basin edge bounce arrows when trapped */}
        {trapped && (
          <g stroke="#FFE066" strokeWidth="1.8" fill="none" opacity="0.92">
            <path d="M 455 95 L 545 152 L 620 96" strokeDasharray="4 3" />
            <circle cx="545" cy={95 + osc * 8} r="4.5" fill="#FFE066" />
          </g>
        )}

        {/* Top municipality headers */}
        <text x="175" y="21" textAnchor="middle" fontSize="11" fontWeight="700" fontFamily="Fraunces" fill="#131A22">
          ← PEREIRA (Volcanic Ash + Fills)
        </text>
        <text x="560" y="21" textAnchor="middle" fontSize="11" fontWeight="700" fontFamily="Fraunces" fill="#9B2819">
          DOSQUEBRADAS (Deep Basin) →
        </text>
      </svg>

      {/* Playback controls */}
      <div className="playback-bar" style={{ marginTop: 10 }}>
        <button
          type="button"
          className="btn-primary"
          style={{ minHeight: 34, padding: '4px 12px', fontSize: '0.75rem' }}
          onClick={() => setPlaying((p) => !p)}
        >
          {playing ? <Pause size={13} /> : <Play size={13} />}
          {playing ? (lang === 'en' ? 'Pause' : 'Pausa') : (lang === 'en' ? 'Play Wave' : 'Reproducir')}
        </button>
        <input
          type="range"
          min={0}
          max={100}
          value={Math.round(phase)}
          onChange={(e) => {
            setPlaying(false);
            setPhase(Number(e.target.value));
          }}
          aria-label="Shear wave propagation scrubber"
        />
        <span className="mono" style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', minWidth: 112, textAlign: 'right' }}>
          {phase < 32
            ? lang === 'en' ? '1. Bedrock rupture' : '1. Ruptura en roca'
            : phase < 62
              ? lang === 'en' ? '2. Slows in ash/clay' : '2. Frena en ceniza'
              : lang === 'en' ? '3. Basin resonance!' : '3. ¡Resonancia!'}
        </span>
      </div>

      {/* Tap-friendly stratum chips */}
      <div className="chip-row" style={{ marginTop: 12 }}>
        {STRATA.map((s) => (
          <button
            key={s.id}
            type="button"
            className={`chip-btn ${selectedId === s.id ? 'active' : ''}`}
            onClick={() => setSelectedId(s.id)}
          >
            {lang === 'en' ? s.labelEn : s.labelEs}
          </button>
        ))}
      </div>

      <div
        className="card"
        style={{ marginTop: 10, padding: 12, background: 'var(--bg-elevated)', display: 'flex', flexDirection: 'column', gap: 5 }}
      >
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: 6, alignItems: 'center' }}>
          <strong style={{ fontSize: '0.9rem' }}>{lang === 'en' ? active.labelEn : active.labelEs}</strong>
          <span className="mono" style={{ fontSize: '0.7rem', color: 'var(--accent-geo)', fontWeight: 600 }}>
            {active.depth} · Vs: {active.vs}
          </span>
        </div>
        <p style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
          {lang === 'en' ? active.ampEn : active.ampEs}
          {zoneNote}
        </p>
        <div style={{ marginTop: 4 }}>
          <button type="button" className="verify-btn" onClick={() => openVerifySources(active.sources)}>
            <ShieldCheck size={11} /> {active.sources.join(', ')}
          </button>
        </div>
      </div>
    </div>
  );
};
