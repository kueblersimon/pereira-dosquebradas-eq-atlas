import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Pause, Play, RotateCcw, RotateCw, ShieldCheck } from 'lucide-react';
import { useAtlas } from '../context/AppContext';
import { UI_TEXT } from '../i18n/translations';
import { useClock, useWidth } from '../lib/hooks';
import type { GeoFeature, Underground } from '../types/atlas';
import { TechDetails } from './Plain';

const END_S = 60;
const SPEED = 5;
const FLOOR_KM = 150;
const RELIEF_X = 3;
const LAT0 = 4.65;
const LON0 = -76.15;
const KX = 111.32 * Math.cos((LAT0 * Math.PI) / 180);
const KY = 110.57;
const PEREIRA: [number, number] = [-75.6946, 4.8144];
const SLIP_RAMP: Array<[number, string]> = [
  [3, '#7A1022'],
  [2, '#B92A2A'],
  [1, '#E4633A'],
  [0.3, '#F6B25C'],
];

type P3 = [number, number, number];
type Surface = 'rock' | 'plain' | 'off';

const xy = (lon: number, lat: number): [number, number] => [(lon - LON0) * KX, (lat - LAT0) * KY];

/** Orthographic camera: yaw turns the block, pitch 0 looks from the side and 90 from straight above. */
function camera(yaw: number, pitch: number, W: number, H: number) {
  const [a, b] = [(yaw * Math.PI) / 180, (pitch * Math.PI) / 180];
  const [ca, sa, cb, sb] = [Math.cos(a), Math.sin(a), Math.cos(b), Math.sin(b)];
  const s = Math.min(W / 268, H / 236);
  const cy = H / 2 - s * (FLOOR_KM / 2) * cb;
  return {
    s,
    to: ([x, y, z]: P3): [number, number] => [W / 2 + s * (x * ca - y * sa), cy - s * (z * cb + (x * sa + y * ca) * sb)],
    far: ([x, y, z]: P3) => (x * sa + y * ca) * cb - z * sb,
  };
}

/** Planes for the active faults whose tilt and lower end are recorded. The others stay lines: we do not guess. */
function faultPlanes(faults: GeoFeature[], bounds: number[]) {
  return faults.map((f) => {
    const g = f.geometry!;
    const lines = (g.type === 'LineString' ? [g.coordinates] : g.coordinates) as number[][][];
    const p = f.properties;
    const known = typeof p.dip_deg === 'number' && typeof p.lower_depth_km === 'number';
    const depth = known ? Number(p.lower_depth_km) : 0;
    const shift = known ? depth / Math.tan((Number(p.dip_deg) * Math.PI) / 180) : 0;
    const [dx, dy] = ({ E: [1, 0], W: [-1, 0], N: [0, 1], S: [0, -1] } as Record<string, [number, number]>)[String(p.dip_dir)] ?? [0, 0];
    return { known, lines: lines.map((l) => l.filter(([lon, lat]) => lon >= bounds[0] && lon <= bounds[2] && lat >= bounds[1] && lat <= bounds[3]).map(([lon, lat]) => xy(lon, lat))), depth, dx: dx * shift, dy: dy * shift };
  });
}

const css = (c: string, light: number) => {
  const n = parseInt(c.slice(1), 16);
  const f = (v: number) => Math.max(0, Math.min(255, Math.round(v * light)));
  return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
};

function newCanvas(W: number, H: number, dpr: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = W * dpr;
  c.height = H * dpr;
  const x = c.getContext('2d')!;
  x.scale(dpr, dpr);
  return [c, x];
}

function drawSurface(ctx: CanvasRenderingContext2D, u: Underground, cam: ReturnType<typeof camera>, mode: Surface) {
  const { bounds: b, nx, ny, elevation_m: el, group } = u.block;
  const pt = (i: number, j: number): P3 => [...xy(b[0] + ((b[2] - b[0]) * i) / (nx - 1), b[1] + ((b[3] - b[1]) * j) / (ny - 1)), (el[j * nx + i] / 1000) * RELIEF_X] as P3;
  const quads: Array<{ d: number; i: number; j: number }> = [];
  for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) quads.push({ d: cam.far(pt(i, j)), i, j });
  quads.sort((p, q) => q.d - p.d);
  for (const { i, j } of quads) {
    const c = [pt(i, j), pt(i + 1, j), pt(i + 1, j + 1), pt(i, j + 1)];
    // light from the north-west, as on printed relief maps
    const light = 0.94 + ((c[1][2] - c[0][2]) * -0.5 + (c[3][2] - c[0][2]) * 0.5) * -0.11;
    const g = group[j * nx + i];
    ctx.beginPath();
    c.forEach((p, k) => (k ? ctx.lineTo(...cam.to(p)) : ctx.moveTo(...cam.to(p))));
    ctx.closePath();
    ctx.fillStyle = ctx.strokeStyle = css(mode === 'rock' && g >= 0 ? u.groups[g].color : '#C9C5B6', Math.max(0.6, Math.min(1.18, light)));
    ctx.fill();
    ctx.lineWidth = 0.7;
    ctx.stroke();
  }
}

/** Latitude of the plate tear in Syracuse et al. (2016) and Seccia (2012), both "at 5° N". */
const TEAR_LAT = 5;
const TEAR = '#4F46E5';

export const UndergroundView: React.FC = () => {
  const { data, lang, openVerifySources } = useAtlas();
  const [box, W] = useWidth<HTMLDivElement>(640);
  const clock = useClock(END_S, SPEED);
  const [yaw, setYaw] = useState(-32);
  const [pitch, setPitch] = useState(16);
  const [surface, setSurface] = useState<Surface>('rock');
  const [past, setPast] = useState(true);
  const [plate, setPlate] = useState(true);
  const canvas = useRef<HTMLCanvasElement>(null);
  const drag = useRef<{ x: number; y: number; yaw: number; pitch: number } | null>(null);
  const en = lang === 'en';
  const u = data?.underground;
  const H = Math.round(Math.max(330, Math.min(560, W * 0.78)));
  const dpr = typeof window === 'undefined' ? 1 : Math.min(2, window.devicePixelRatio || 1);
  const active = useMemo(() => (data?.activeFaults.features ?? []).filter((f) => f.properties.catalog === 'gem_active'), [data]);
  const planes = useMemo(() => faultPlanes(active, u?.block.bounds ?? [-180, -90, 180, 90]), [active, u]);

  // The surface has about 3,800 pieces and changes only when the block turns, so it is kept as a picture
  const cover = useMemo(() => {
    if (!u || surface === 'off') return null;
    const [c, x] = newCanvas(W, H, dpr);
    drawSurface(x, u, camera(yaw, pitch, W, H), surface);
    return c;
  }, [u, W, H, dpr, yaw, pitch, surface]);

  const second = Math.floor(clock.t * 2) / 2;
  useEffect(() => {
    const cv = canvas.current;
    const ctx = cv?.getContext('2d');
    if (!cv || !ctx || !u) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const cam = camera(yaw, pitch, W, H);
    const b = u.block.bounds;
    const [x0, y0] = xy(b[0], b[1]);
    const [x1, y1] = xy(b[2], b[3]);
    const corners: Array<[number, number]> = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
    const path = (pts: P3[], close = true) => {
      ctx.beginPath();
      pts.forEach((p, i) => (i ? ctx.lineTo(...cam.to(p)) : ctx.moveTo(...cam.to(p))));
      if (close) ctx.closePath();
    };
    const at = (z: number) => corners.map(([x, y]): P3 => [x, y, z]);
    const label = (text: string, p: P3, dx: number, dy: number, color = '#131A22', align: CanvasTextAlign = 'left', bold = true) => {
      const [x, y] = cam.to(p);
      ctx.font = `${bold ? 700 : 500} 13px "IBM Plex Sans", sans-serif`;
      const w = ctx.measureText(text).width;
      const left = align === 'left' ? x + dx : align === 'right' ? x + dx - w : x + dx - w / 2;
      const safe = Math.max(6, Math.min(W - w - 6, left));
      ctx.textAlign = 'left';
      ctx.lineWidth = 4;
      ctx.lineJoin = 'round';
      ctx.strokeStyle = 'rgba(255,255,255,0.92)';
      ctx.strokeText(text, safe, y + dy);
      ctx.fillStyle = color;
      ctx.fillText(text, safe, y + dy);
    };

    // The block of Earth: walls, depth lines, and the base of the crust
    path(at(-FLOOR_KM));
    ctx.fillStyle = '#D8D2C6';
    ctx.fill();
    const order = [0, 1, 2, 3].sort((p, q) => {
      const m = (i: number) => cam.far([(corners[i][0] + corners[(i + 1) % 4][0]) / 2, (corners[i][1] + corners[(i + 1) % 4][1]) / 2, 0]);
      return m(q) - m(p);
    });
    for (const i of order.slice(0, 2)) {
      const [p, q] = [corners[i], corners[(i + 1) % 4]];
      path([[...p, 0], [...q, 0], [...q, -FLOOR_KM], [...p, -FLOOR_KM]]);
      ctx.fillStyle = '#EFEBE2';
      ctx.fill();
      ctx.strokeStyle = '#B9B2A3';
      ctx.lineWidth = 1;
      ctx.stroke();
      for (const z of [50, 100]) {
        path([[...p, -z], [...q, -z]], false);
        ctx.setLineDash([3, 5]);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }
    path(at(-u.model.crust_base_km));
    ctx.fillStyle = 'rgba(138,112,84,0.17)';
    ctx.fill();
    ctx.strokeStyle = '#8A7054';
    ctx.lineWidth = 1.3;
    ctx.stroke();

    // Top of the sinking plate, cut off at the floor of the block
    if (plate) {
      const g = u.plate;
      const [w, s, e, n] = g.bounds;
      const pt = (i: number, j: number): P3 => [...xy(w + ((e - w) * i) / (g.nx - 1), s + ((n - s) * j) / (g.ny - 1)), -(g.top_km[j * g.nx + i] ?? 999)] as P3;
      ctx.strokeStyle = 'rgba(14,107,168,0.30)';
      ctx.lineWidth = 0.6;
      for (let j = 0; j < g.ny - 1; j++)
        for (let i = 0; i < g.nx - 1; i++) {
          const q = [pt(i, j), pt(i + 1, j), pt(i + 1, j + 1), pt(i, j + 1)];
          if (q.some((p) => p[2] < -FLOOR_KM)) continue;
          path(q);
          ctx.fillStyle = 'rgba(14,107,168,0.17)';
          ctx.fill();
          ctx.stroke();
        }
      // Two studies place a tear in the plate at about this latitude. Dashed, because it is an interpretation
      const j = ((TEAR_LAT - s) / (n - s)) * (g.ny - 1);
      const tear = Array.from({ length: g.nx }, (_, i): P3 => {
        const [p, q] = [pt(i, Math.floor(j)), pt(i, Math.ceil(j))];
        const k = j - Math.floor(j);
        return [p[0], p[1] + (q[1] - p[1]) * k, p[2] + (q[2] - p[2]) * k];
      }).filter((p) => p[2] >= -FLOOR_KM);
      path(tear, false);
      ctx.setLineDash([8, 6]);
      ctx.strokeStyle = TEAR;
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // The modelled break
    const quads = u.patches.map((p) => ({ ...p, v: p.c.map(([lon, lat, z]): P3 => [...xy(lon, lat), -z] as P3) }));
    for (const q of quads) {
      path(q.v);
      const color = SLIP_RAMP.find(([m]) => q.slip >= m)?.[1];
      ctx.fillStyle = color && q.t <= second ? color : 'rgba(82,96,113,0.12)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(82,96,113,0.28)';
      ctx.lineWidth = 0.6;
      ctx.stroke();
    }

    // Earlier earthquakes, far ones first
    if (past)
      for (const q of [...u.quakes].map((k) => ({ k, v: [...xy(k.p[0], k.p[1]), -k.p[2]] as P3 })).sort((p, r) => cam.far(r.v) - cam.far(p.v))) {
        if (q.k.p[2] > FLOOR_KM + 5) continue;
        const [x, y] = cam.to(q.v);
        ctx.beginPath();
        ctx.arc(x, y, Math.max(1.8, (q.k.mag - 3) * 1.7), 0, Math.PI * 2);
        ctx.fillStyle = q.k.p[2] >= 60 ? 'rgba(14,107,168,0.62)' : 'rgba(110,84,58,0.62)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.85)';
        ctx.lineWidth = 0.8;
        ctx.stroke();
      }

    // Active faults: planes where the tilt is recorded
    for (const f of planes) {
      if (!f.known) continue;
      for (const line of f.lines)
        for (let i = 1; i < line.length; i++) {
          const [p, q] = [line[i - 1], line[i]];
          path([[...p, 0], [...q, 0], [q[0] + f.dx, q[1] + f.dy, -f.depth], [p[0] + f.dx, p[1] + f.dy, -f.depth]]);
          ctx.fillStyle = 'rgba(74,44,23,0.42)';
          ctx.fill();
        }
    }

    // Starting point: the ring is the horizontal error USGS gives
    const o = u.origin;
    const start: P3 = [...xy(o.lon, o.lat), -o.depth_km] as P3;
    path([start, [start[0], start[1], 0]], false);
    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = '#9B2819';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.setLineDash([]);
    path(Array.from({ length: 33 }, (_, i): P3 => [start[0] + o.horizontal_error_km * Math.cos((i / 16) * Math.PI), start[1] + o.horizontal_error_km * Math.sin((i / 16) * Math.PI), start[2]]));
    ctx.fillStyle = 'rgba(255,209,102,0.45)';
    ctx.fill();
    ctx.stroke();
    const [sx, sy] = cam.to(start);
    ctx.beginPath();
    ctx.arc(sx, sy, 5.5, 0, Math.PI * 2);
    ctx.fillStyle = '#FFD166';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#741A10';
    ctx.stroke();

    // Surface, see-through so the underground stays visible
    if (cover) {
      ctx.globalAlpha = 0.72;
      ctx.drawImage(cover, 0, 0, W, H);
      ctx.globalAlpha = 1;
    } else {
      path(at(0));
      ctx.strokeStyle = '#526071';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }
    for (const f of planes)
      for (const line of f.lines) {
        path(line.map(([x, y]): P3 => [x, y, 5]), false);
        ctx.strokeStyle = '#4A2C17';
        ctx.lineWidth = 2;
        ctx.stroke();
      }

    // Names last, so nothing covers them
    const city: P3 = [...xy(...PEREIRA), 1.4 * RELIEF_X] as P3;
    const [cx, cy] = cam.to(city);
    ctx.beginPath();
    ctx.arc(cx, cy, 5, 0, Math.PI * 2);
    ctx.fillStyle = '#131A22';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#fff';
    ctx.stroke();
    label('Pereira', city, 0, -12, '#131A22', 'center');
    label(en ? `Start, ${Math.round(o.depth_km)} km down` : `Inicio, a ${Math.round(o.depth_km)} km`, start, 12, 5, '#741A10');
    const leftmost = corners.reduce((p, q) => (cam.to([...p, 0])[0] < cam.to([...q, 0])[0] ? p : q));
    if (pitch < 60) {
      for (const z of [50, 100, 150]) label(`${z} km`, [...leftmost, -z], 5, -4, '#5C5140', 'left', false);
      const rightmost = corners.reduce((p, q) => (cam.to([...p, 0])[0] > cam.to([...q, 0])[0] ? p : q));
      label(en ? 'Base of the crust' : 'Base de la corteza', [...rightmost, -u.model.crust_base_km], -6, 15, '#6B5238', 'right', false);
    }
    label('N', [0, y1 + 9, 0], 0, 4, '#526071', 'center');
  }, [u, W, H, dpr, yaw, pitch, cover, second, planes, past, plate, en]);

  if (!data || !u) return null;
  const m = u.model;
  const top = u.plate.at_start;
  const share = Math.floor(m.main_band_share * 100);
  const phase = second < m.t05_s ? 0 : second < m.t95_s ? 1 : 2;
  const apart = Math.round(Math.hypot((u.origin.lon - m.lon) * KX, (u.origin.lat - m.lat) * KY));
  const tearKm = Math.round(Math.abs(TEAR_LAT - u.origin.lat) * KY);
  const tilts = active.map((f) => f.properties);
  const need = tilts.map((p) => Number(p.needed_dip_deg));

  const steps: Array<[number, string, string]> = en
    ? [
        [4, 'The rock starts to break', `Deep below San José del Palmar, about ${Math.round(u.origin.depth_km)} km down.`],
        [38, `The main break, about ${Math.round(m.t05_s)} to ${Math.round(m.t95_s)} seconds later`, `The break runs southwest. In the darkest patches the two sides slid up to ${m.max_slip_m} metres past each other.`],
        [END_S, 'The break stops', `More than ${share}% of the movement happened between ${m.main_band_km[0]} and ${m.main_band_km[1]} km down. None of it came near the surface.`],
      ]
    : [
        [4, 'La roca empieza a romperse', `Muy por debajo de San José del Palmar, a unos ${Math.round(u.origin.depth_km)} km de profundidad.`],
        [38, `La ruptura principal, unos ${Math.round(m.t05_s)} a ${Math.round(m.t95_s)} segundos después`, `La ruptura avanza hacia el suroeste. En las zonas más oscuras, los dos lados se deslizaron hasta ${String(m.max_slip_m).replace('.', ',')} metros.`],
        [END_S, 'La ruptura se detiene', `Más del ${share}% del movimiento ocurrió entre ${m.main_band_km[0]} y ${m.main_band_km[1]} km de profundidad. Nada llegó cerca de la superficie.`],
      ];

  const sure: Array<[string, string, string]> = en
    ? [
        ['#0F766E', 'Well measured', 'Hills and valleys.'],
        ['#0F766E', 'Certain: it was deep', `The exact number is not. The US Geological Survey (USGS) says ${Math.round(u.origin.depth_km)} km, with an error of about ${u.origin.vertical_error_km} km. The Colombian survey (SGC) says 96 to 103 km. We draw the USGS point.`],
        ['#0E6BA8', 'Very likely', 'The break was inside the ocean plate that sinks under South America, not in a fault near the surface. USGS says "likely".'],
        ['#D97706', 'Model, can be wrong', `The sinking plate can be off by about ${top.uncertainty_km} km, and single dots by 10 km or more. The same goes for the shape, direction and timing of the break. A computer worked those out from distant stations. USGS says a second plane at another angle also fits, and its two starting points lie ${apart} km apart.`],
        ['#9B2819', 'Rough', 'Surface rocks and fault lines. They come from countrywide maps and can be off by hundreds of metres or more. Tilt is recorded for only three of the seven active faults.'],
        ['#526071', 'Not drawn', 'How four of the active faults tilt. It is not recorded, so they stay lines.'],
      ]
    : [
        ['#0F766E', 'Bien medido', 'Montañas y valles.'],
        ['#0F766E', 'Seguro: fue profundo', `El número exacto no lo es. El Servicio Geológico de EE. UU. (USGS) dice ${Math.round(u.origin.depth_km)} km, con un error de unos ${String(u.origin.vertical_error_km).replace('.', ',')} km. El Servicio Geológico Colombiano (SGC) dice entre 96 y 103 km. Dibujamos el punto del USGS.`],
        ['#0E6BA8', 'Muy probable', 'La ruptura ocurrió dentro de la placa oceánica que se hunde bajo Suramérica, no en una falla cercana a la superficie. El USGS dice "probablemente".'],
        ['#D97706', 'Modelo, puede fallar', `La placa que se hunde puede variar unos ${top.uncertainty_km} km, y cada punto 10 km o más. También la forma, la dirección y los tiempos de la ruptura: una computadora los calculó con estaciones lejanas. El USGS dice que también encaja un segundo plano con otro ángulo, y sus dos puntos de inicio están a ${apart} km entre sí.`],
        ['#9B2819', 'Aproximado', 'Rocas de la superficie y líneas de falla. Vienen de mapas de todo el país y pueden variar cientos de metros o más. Solo tres de las siete fallas activas tienen inclinación registrada.'],
        ['#526071', 'Sin dibujar', 'La inclinación de cuatro de las fallas activas. No está registrada, así que quedan como líneas.'],
      ];

  const twin = u.quakes.find((q) => q.date === '1979-11-23');
  const armenia = u.quakes.find((q) => q.date === '1999-01-25' && q.mag >= 6);

  const turn = (d: number) => setYaw((v) => ((v + d + 540) % 360) - 180);
  const view = (y: number, p: number) => {
    setYaw(y);
    setPitch(p);
  };

  return (
    <section className="card illo" id="underground-view" ref={clock.ref}>
      <div className="card-header">
        <div>
          <h2 className="card-title">{en ? 'Look under the ground in 3D' : 'Mira bajo la tierra en 3D'}</h2>
          <p className="card-subtitle">
            {en ? 'A block of Earth about 210 km wide and 150 km deep. Drag it to turn it.' : 'Un bloque de la Tierra de unos 210 km de ancho y 150 km de fondo. Arrástralo para girarlo.'}
          </p>
        </div>
        <button type="button" className="verify-btn" onClick={() => openVerifySources(u.source_ids)}>
          <ShieldCheck size={12} /> {UI_TEXT[lang].verifySource}
        </button>
      </div>

      <div className="illo-split">
        <div style={{ minWidth: 0 }}>
          <div ref={box} className="block3d">
            <canvas
              ref={canvas}
              width={W * dpr}
              height={H * dpr}
              style={{ width: '100%', height: H }}
              role="img"
              aria-label={en ? `3D block: the break lies ${m.top_km} to ${m.bottom_km} km below the surface, far under the faults near Pereira` : `Bloque 3D: la ruptura está entre ${m.top_km} y ${m.bottom_km} km bajo la superficie, muy por debajo de las fallas cercanas a Pereira`}
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                drag.current = { x: e.clientX, y: e.clientY, yaw, pitch };
              }}
              onPointerMove={(e) => {
                const d = drag.current;
                if (!d) return;
                setYaw(((d.yaw - (e.clientX - d.x) * 0.4 + 540) % 360) - 180);
                // on touch screens an up-down swipe scrolls the page instead
                if (e.pointerType === 'mouse') setPitch(Math.max(4, Math.min(88, d.pitch + (e.clientY - d.y) * 0.3)));
              }}
              onPointerUp={() => (drag.current = null)}
              onPointerCancel={() => (drag.current = null)}
            />
          </div>
          <div className="chip-row" style={{ marginTop: 10 }}>
            <button type="button" className="chip-btn" onClick={() => turn(30)} aria-label={en ? 'Turn left' : 'Girar a la izquierda'}><RotateCcw size={15} /></button>
            <button type="button" className="chip-btn" onClick={() => turn(-30)} aria-label={en ? 'Turn right' : 'Girar a la derecha'}><RotateCw size={15} /></button>
            <button type="button" className={`chip-btn ${yaw === -32 && pitch === 16 ? 'active' : ''}`} onClick={() => view(-32, 16)}>{en ? 'From the side' : 'De lado'}</button>
            <button type="button" className={`chip-btn ${yaw === 0 && pitch < 10 ? 'active' : ''}`} onClick={() => view(0, 5)}>{en ? 'See the plate sink' : 'Ver cómo se hunde la placa'}</button>
            <button type="button" className={`chip-btn ${pitch >= 70 ? 'active' : ''}`} onClick={() => view(0, 84)}>{en ? 'From above' : 'Desde arriba'}</button>
            <button type="button" className={`chip-btn ${surface === 'off' ? 'active' : ''}`} aria-pressed={surface === 'off'} onClick={() => setSurface((v) => (v === 'off' ? 'rock' : 'off'))}>
              {en ? 'Hide the surface' : 'Ocultar la superficie'}
            </button>
            <button type="button" className={`chip-btn ${past ? 'active' : ''}`} aria-pressed={past} onClick={() => setPast((v) => !v)}>
              {en ? 'Earlier earthquakes' : 'Sismos anteriores'}
            </button>
            <button type="button" className={`chip-btn ${plate ? 'active' : ''}`} aria-pressed={plate} onClick={() => setPlate((v) => !v)}>
              {en ? 'Sinking plate' : 'Placa que se hunde'}
            </button>
          </div>
        </div>

        <div className="illo-side">
          <div className="illo-clock">
            <strong>{Math.floor(clock.t)}</strong> {en ? 'seconds after the start' : 'segundos después del inicio'}
          </div>
          <div className="illo-controls">
            <button type="button" className="btn-primary" onClick={clock.toggle}>
              {clock.playing ? <Pause size={15} /> : <Play size={15} />}
              {clock.playing ? (en ? 'Pause' : 'Pausa') : clock.t >= END_S ? (en ? 'Play again' : 'Repetir') : en ? 'Play' : 'Reproducir'}
            </button>
            <input type="range" min={0} max={END_S} step={0.5} value={clock.t} onChange={(e) => clock.seek(Number(e.target.value))} aria-label={en ? 'Seconds after the start' : 'Segundos después del inicio'} />
          </div>
          <ol className="illo-steps">
            {steps.map(([at, title, text], i) => (
              <li key={title} className={i === phase ? 'on' : ''}>
                <button type="button" onClick={() => clock.seek(at)}>
                  <i style={{ background: ['#FFD166', '#B92A2A', '#526071'][i] }} />
                  <span>
                    <strong>{title}</strong>
                    <span>{text}</span>
                  </span>
                </button>
              </li>
            ))}
          </ol>
        </div>
      </div>

      <ul className="block3d-key">
        {[...SLIP_RAMP].reverse().map(([v, c], i, all) => (
          <li key={c}><i style={{ background: c }} />{i === all.length - 1 ? `${v}+ m` : `${en ? v : String(v).replace('.', ',')}–${all[i + 1][0]} m`}{i === 0 && (en ? ' of sliding' : ' de deslizamiento')}</li>
        ))}
        <li><i style={{ background: '#4A2C17' }} />{en ? 'Active fault' : 'Falla activa'}</li>
        {plate && <li><i style={{ background: 'rgba(14,107,168,0.3)' }} />{en ? 'Top of the sinking plate (model)' : 'Techo de la placa que se hunde (modelo)'}</li>}
        {plate && <li><i style={{ height: 0, borderRadius: 0, borderTop: `3px dashed ${TEAR}`, width: 20 }} />{en ? 'Possible tear in the plate' : 'Posible desgarre de la placa'}</li>}
        {past && <li><i style={{ background: '#0E6BA8', borderRadius: '50%' }} />{en ? 'Earlier earthquake, 60 km or deeper' : 'Sismo anterior, a 60 km o más'}</li>}
        {past && <li><i style={{ background: '#6E543A', borderRadius: '50%' }} />{en ? 'Earlier earthquake, shallower' : 'Sismo anterior, menos profundo'}</li>}
        {surface === 'rock' && u.groups.map((g) => <li key={g.id}><i style={{ background: g.color }} />{en ? g.en : g.es}</li>)}
      </ul>

      <div className="illo-answer" id="past-quakes">
        <strong>{en ? 'Older earthquakes work like a scan of the Earth' : 'Los sismos anteriores funcionan como una ecografía de la Tierra'}</strong>
        <p>
          {en
            ? `The dots are ${u.quakes.length} earthquakes of magnitude 4 or more since 1970. Many of the deep blue ones line up in a band that gets deeper towards the east. That band is where the ocean plate sinks under South America, and this earthquake most likely started inside it. A USGS model from 2018 puts the top of the plate about ${top.top_km} km down here, give or take ${top.uncertainty_km} km. This earthquake started below that.`
            : `Los puntos son ${u.quakes.length} sismos de magnitud 4 o más desde 1970. Muchos de los azules, los profundos, forman una banda que se hunde hacia el este. Por esa banda baja la placa oceánica bajo Suramérica, y lo más probable es que este sismo empezara dentro de ella. Un modelo del USGS de 2018 ubica aquí el techo de la placa a unos ${top.top_km} km, con un margen de ${top.uncertainty_km} km. Este sismo empezó por debajo.`}
        </p>
        <p>
          {en
            ? `It has happened here before. The earthquake of 23 November 1979 is listed only about ${twin?.km} km away from this one, ${twin?.p[2]} km down. Both positions can be off by more than that. The 1999 Armenia earthquake was the other kind: only ${armenia?.p[2]} km deep, in the crust.`
            : `Aquí ya había pasado. El sismo del 23 de noviembre de 1979 figura a solo unos ${twin?.km} km de este, a ${twin?.p[2]} km de profundidad. Ambas posiciones pueden variar más que eso. El sismo de Armenia de 1999 fue del otro tipo: a solo ${armenia?.p[2]} km, en la corteza.`}
        </p>
      </div>

      <div className="illo-answer" id="plate-tear">
        <strong>{en ? 'Is the sinking plate torn here?' : '¿Está rasgada aquí la placa que se hunde?'}</strong>
        <p>
          {en
            ? 'Probably, somewhere near here. Two studies used the waves of many earthquakes to look inside the Earth, much like an ultrasound. Both find that the plate is torn at about 5 degrees north. South of the tear it sinks steeply. North of it, it lies much flatter, and there are no volcanoes above it.'
            : 'Probablemente, en algún lugar cercano. Dos estudios usaron las ondas de muchos sismos para mirar dentro de la Tierra, como en una ecografía. Ambos encuentran que la placa está rasgada a unos 5 grados norte. Al sur del desgarre se hunde con fuerza. Al norte queda mucho más plana, y encima no hay volcanes.'}
        </p>
        <p>
          {en
            ? `This earthquake started close to that line: about 1 km from it by the Colombian position, about ${tearKm} km by the USGS one. The line itself can be off by tens of kilometres. Whether the tear played any part in this earthquake is not known. Both studies are older than the earthquake.`
            : `Este sismo empezó cerca de esa línea: a cerca de 1 km según la posición colombiana y a unos ${tearKm} km según la del USGS. La línea misma puede variar decenas de kilómetros. No se sabe si el desgarre tuvo algo que ver con este sismo. Los dos estudios son anteriores a él.`}
        </p>
      </div>

      <div className="illo-answer" id="fault-question">
        <strong>{en ? 'Could one of the faults at the surface have reached that deep?' : '¿Pudo una falla de la superficie llegar tan hondo?'}</strong>
        <p>
          {en
            ? `A fair question, because a line on the map only shows where a fault meets the surface. Below that it tilts. To hit the starting point, these faults would have to slope west at ${Math.min(...need)} to ${Math.max(...need)} degrees and stay one crack for more than ${Math.floor(u.origin.depth_km / 10) * 10} km. The three with a recorded tilt do not: two slope east, away from it, and one goes straight down. They end 23 to 32 km down.`
            : `Es una buena pregunta, porque la línea del mapa solo muestra dónde la falla toca la superficie. Más abajo se inclina. Para llegar al punto de inicio, estas fallas tendrían que inclinarse hacia el oeste entre ${Math.min(...need)} y ${Math.max(...need)} grados y seguir como una sola grieta por más de ${Math.floor(u.origin.depth_km / 10) * 10} km. Las tres con inclinación registrada no lo hacen: dos se inclinan hacia el este, alejándose, y una baja recta. Terminan entre 23 y 32 km de profundidad.`}
        </p>
        <p>
          {en
            ? `For the other four no tilt is recorded, so the angle alone cannot rule them out. Depth argues strongly against them: the crust ends about ${m.crust_base_km} km down here, and the modelled break begins at ${m.top_km} km.`
            : `De las otras cuatro no hay inclinación registrada, así que el ángulo por sí solo no las descarta. La profundidad sí habla muy en contra: aquí la corteza termina a unos ${m.crust_base_km} km y la ruptura modelada empieza a ${m.top_km} km.`}
        </p>
      </div>

      <div>
        <h3 className="block3d-h">{en ? 'How sure is this picture?' : '¿Qué tan segura es esta imagen?'}</h3>
        <dl className="block3d-sure">
          {sure.map(([c, a, b]) => (
            <div key={a}>
              <dt><i style={{ background: c }} />{a}</dt>
              <dd>{b}</dd>
            </div>
          ))}
        </dl>
      </div>

      <TechDetails title={en ? 'Technical details' : 'Detalles técnicos'}>
        <p>
          {en
            ? `USGS finite-fault model, version 1, reviewed: one plane, strike ${m.strike}°, dip ${m.dip}°, ${m.length_km} × ${m.width_km} km, 275 patches of 6 × 6 km, 76 distant body-wave records and no local stations. Peak slip ${m.max_slip_m} m at ${m.strongest.depth_km} km depth. ${share}% of the moment lies between ${m.main_band_km[0]} and ${m.main_band_km[1]} km; 90% of it was released between ${m.t05_s} and ${m.t95_s} s. The crust base (${m.crust_base_km} km) is the layer boundary in the Earth model USGS used, not a local measurement.`
            : `Modelo de falla finita del USGS, versión 1, revisado: un plano, rumbo ${m.strike}°, buzamiento ${m.dip}°, ${m.length_km} × ${m.width_km} km, 275 parches de 6 × 6 km, 76 registros lejanos de ondas de cuerpo y ninguna estación local. Deslizamiento máximo de ${m.max_slip_m} m a ${m.strongest.depth_km} km. El ${share}% del momento está entre ${m.main_band_km[0]} y ${m.main_band_km[1]} km; el 90% se liberó entre ${m.t05_s} y ${m.t95_s} s. La base de la corteza (${m.crust_base_km} km) es el límite de capa del modelo de Tierra que usó el USGS, no una medición local.`}
        </p>
        <p>
          {en
            ? 'If the modelled plane were extended straight up, it would meet the surface along a line that starts a few kilometres from Pereira and runs southwest. The model gives no sign that it did: sliding fades to about 0.1 m at its upper edge. Below ground the block has the same scale in all directions. Hills are drawn 3 times taller. Fault planes assume one constant tilt.'
            : 'Si el plano modelado se prolongara hacia arriba, tocaría la superficie en una línea que empieza a pocos kilómetros de Pereira y va hacia el suroeste. El modelo no da señales de que haya ocurrido: el deslizamiento baja a unos 0,1 m en su borde superior. Bajo tierra el bloque tiene la misma escala en todas las direcciones. Las montañas se dibujan 3 veces más altas. Los planos de falla suponen una inclinación constante.'}
        </p>
        <p>
          {en
            ? 'Plate tear: Syracuse et al. (2016, peer reviewed) invert body waves, surface waves and gravity on a 0.5° grid and find deep seismicity shifted by about 250 km across 5° N. They measure a 40° dip at 100 km depth to the south. Seccia (2012, doctoral thesis) infers the same tear from 1,405 earthquakes, and a possible second one at 3° N. Slab2, the surface drawn here, is continuous and shows no tear. The dashed line only marks the latitude on it.'
            : 'Desgarre de la placa: Syracuse et al. (2016, con revisión de pares) invierten ondas de cuerpo, ondas superficiales y gravedad en una malla de 0,5° y encuentran la sismicidad profunda desplazada unos 250 km a través de los 5° N. Miden un buzamiento de 40° a 100 km de profundidad hacia el sur. Seccia (2012, tesis doctoral) infiere el mismo desgarre con 1.405 sismos, y un posible segundo a 3° N. Slab2, la superficie dibujada aquí, es continua y no muestra ningún desgarre. La línea discontinua solo marca la latitud sobre ella.'}
        </p>
        <div style={{ overflowX: 'auto' }}>
          <table className="audit-table">
            <thead>
              <tr>
                {(en ? ['Active fault', 'Recorded tilt', 'Ends at', 'Tilt needed to reach the start'] : ['Falla activa', 'Inclinación registrada', 'Termina a', 'Inclinación necesaria para llegar al inicio']).map((h) => <th key={h}>{h}</th>)}
              </tr>
            </thead>
            <tbody>
              {tilts.map((p) => (
                <tr key={String(p.id)}>
                  <td>{String(en ? p.name : p.name_es)}</td>
                  <td className="mono">{p.dip_deg == null ? (en ? 'not recorded' : 'sin registro') : Number(p.dip_deg) === 90 ? (en ? '90° (straight down)' : '90° (vertical)') : `${p.dip_deg}° ${p.dip_dir}`}</td>
                  <td className="mono">{p.lower_depth_km == null ? (en ? 'not recorded' : 'sin registro') : `${p.lower_depth_km} km`}</td>
                  <td className="mono">{`${p.needed_dip_deg}° ${!en && p.needed_dip_dir === 'W' ? 'O' : p.needed_dip_dir}`}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </TechDetails>
    </section>
  );
};
