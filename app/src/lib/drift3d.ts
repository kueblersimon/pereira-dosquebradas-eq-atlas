import type { AtlasData, Tectonics } from '../types/atlas';
import { camera, type P3, type View3D } from './block3d';
import { blend, ease, hex, lit, pen } from './draw3d';

/**
 * The slow collision as one block: x is km east of the trench below Pereira, y km north, z km up.
 * Everything below the surface has the same scale in all directions. Mountains are drawn RELIEF times taller.
 */
export const FIRST = -25;
export const LAST = 10;
export const RELIEF = 12;
const DEEP = 235;
const CRUST = 41;
const TEAR = 5;
const RAD = Math.PI / 180;
const HERE = 4.85;
const KX = 111.32 * Math.cos(HERE * RAD);
const KY = 110.57;
const BAND = 45; // width of a painted stripe on the plate, km

type Pt = [number, number];
type Curve = { s: number[]; p: Pt[] };
const curve = (p: Pt[]): Curve => {
  const s = [0];
  for (let i = 1; i < p.length; i++) s.push(s[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]));
  return { s, p };
};
/** Point after `s` km along a curve. Before the trench the sea floor is flat, past the last point it goes straight on. */
const along = (c: Curve, s: number): Pt => {
  if (s <= 0) return [s, c.p[0][1] - 4 * Math.min(1, -s / 60)];
  let i = c.s.findIndex((v) => v >= s);
  if (i < 1) i = c.s.length - 1;
  const k = (s - c.s[i - 1]) / (c.s[i] - c.s[i - 1]);
  const [a, b] = [c.p[i - 1], c.p[i]];
  return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
};

/** 0 = sinks as steeply as under Pereira today, 1 = as flat as farther north today. The dates come from volcano ages. */
const flatSouth = (T: number) => (T < -9 || T > -2 ? 0 : T < -6 ? (T + 9) / 3 : T < -4 ? 1 : (-2 - T) / 2);
/** North of the tear the plate went flat at the same time and stayed so. */
const flatNorth = (T: number) => (T < -9 ? 0 : T < -6 ? (T + 9) / 3 : 1);

/** Where a line of volcanoes ran before the plate flattened. The study gives its reach (to 7° N), not its exact course. */
const OLD_ARC: Pt[] = [[-76.1, 3.7], [-75.8, 4.7], [-75.7, 5.8], [-75.8, 6.8]];

/** How far the plate is from where it is today, in km east and north. Negative in the past. */
export const travelled = (t: Tectonics, T: number): Pt => {
  const go = t.speed_mm_yr * T;
  if (T >= 0) return [go * Math.sin(t.bearing_deg * RAD), go * Math.cos(t.bearing_deg * RAD)];
  let [e, n] = [0, 0];
  for (const h of t.history) {
    const years = Math.min(-T, h.to_ma) - h.from_ma;
    if (years <= 0) break;
    e -= h.east * years;
    n -= h.north * years;
  }
  return [e, n];
};
/** Speed at a time, in cm a year. */
export const speedAt = (t: Tectonics, T: number) => {
  const h = T < -0.05 && t.history.find((s) => -T <= s.to_ma);
  return (h ? Math.hypot(h.east, h.north) : t.speed_mm_yr) / 10;
};
/** The land rises like a lid while the plate lies flat and tears, because that is when the view below matters. */
export const autoLift = (T: number) => ease((T + 10) / 1.6) * (1 - ease((T + 2.4) / 1.4));

const HEIGHTS: Array<[number, number[]]> = [[0, hex('#A7BC8C')], [700, hex('#C3C08B')], [1800, hex('#B99B6C')], [3000, hex('#96745A')], [4200, hex('#F4F1EC')]];
const byHeight = (m: number) => {
  const i = Math.max(1, HEIGHTS.findIndex(([h]) => m <= h));
  const [[a, ca], [b, cb]] = m > 4200 ? [HEIGHTS[3], HEIGHTS[4]] : [HEIGHTS[i - 1], HEIGHTS[i]];
  return blend(ca, cb, Math.min(1, (m - a) / (b - a)));
};

export function buildDrift(data: AtlasData) {
  const t = data.tectonics;
  const g = data.relief.region;
  const [w, s, e, n] = g.bounds;
  // North of 7° the USGS model follows another plate, so the last known point is carried on to the edge
  const trench = t.trench.filter((p) => p[1] <= 7);
  const lonAt = (lat: number) => {
    const i = Math.max(1, trench.findIndex((p) => p[1] >= Math.min(lat, 7)));
    const [a, b] = [trench[i - 1], trench[i]];
    return a[0] + ((b[0] - a[0]) * (Math.min(lat, 7) - a[1])) / (b[1] - a[1]);
  };
  const x0 = lonAt(HERE);
  const X = (lon: number) => (lon - x0) * KX;
  const Y = (lat: number) => (lat - s) * KY;
  const quads: Array<{ c: P3[]; color: string }> = [];
  const walls: Array<{ c: P3[]; east: boolean }> = []; // cut faces from the surface down to sea level
  const down = (a: P3, b: P3): P3[] => [a, b, [b[0], b[1], 0], [a[0], a[1], 0]];
  for (let j = 0; j < g.ny - 1; j++)
    for (let i = 0; i < g.nx - 1; i++) {
      const el = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]].map(([a, b]) => g.elevation_m[b * g.nx + a]);
      const mean = el.reduce((a, b) => a + b, 0) / 4;
      if (mean <= 0) continue;
      const lon = (a: number) => X(w + ((e - w) * a) / (g.nx - 1));
      const lat = (b: number) => Y(s + ((n - s) * b) / (g.ny - 1));
      const c = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]].map(([a, b], k): P3 => [lon(a), lat(b), (Math.max(0, el[k]) / 1000) * RELIEF]);
      const light = 1 + Math.max(-0.4, Math.min(0.22, (el[1] - el[0] - (el[3] - el[0])) / 2600));
      quads.push({ c, color: lit(byHeight(mean), light) });
      if (j === 0) walls.push({ c: down(c[0], c[1]), east: false });
      if (i === g.nx - 2) walls.push({ c: down(c[1], c[2]), east: true });
    }
  return { t, quads, walls, X, Y, lonAt, west: X(w), east: X(e), depth: Y(n), south: s, north: n, curves: { here: curve(t.cuts.here), north: curve(t.cuts.north) }, thick: data.underground.plate.at_start.thickness_km };
}
export type DriftScene = ReturnType<typeof buildDrift>;

export const driftHome = (W: number): View3D => (W < 560
  ? { yaw: -26, pitch: 17, zoom: 0.62, focus: [140, 190, -72] }
  : { yaw: -24, pitch: 19, zoom: 0.42, focus: [60, 190, -72] });

/** The land, seen once per camera position and then moved as a picture. */
export function drawLand(ctx: CanvasRenderingContext2D, sc: DriftScene, view: View3D, W: number, H: number) {
  const cam = camera(view, W, H);
  const list = sc.quads.map((q) => ({ q, d: cam.far(q.c[0]) })).sort((a, b) => b.d - a.d);
  ctx.lineWidth = 0.8;
  for (const { q } of list) {
    ctx.beginPath();
    q.c.forEach((p, i) => (i ? ctx.lineTo(...cam.to(p)) : ctx.moveTo(...cam.to(p))));
    ctx.closePath();
    ctx.fillStyle = ctx.strokeStyle = q.color;
    ctx.fill();
    ctx.stroke();
  }
  const { path, fill, stroke } = pen(ctx, cam, W);
  for (const { c, east } of sc.walls) {
    if (east && view.yaw >= 0) continue;
    path(c);
    fill(east ? '#B7A177' : '#CDB88F');
    stroke(east ? '#B7A177' : '#CDB88F', 0.8);
  }
}

export interface DriftOptions {
  view: View3D;
  W: number;
  H: number;
  T: number;
  lift: number;
  land: HTMLCanvasElement;
  en: boolean;
}

export function drawDrift(ctx: CanvasRenderingContext2D, sc: DriftScene, { view, W, H, T, lift, land, en }: DriftOptions) {
  const { t, X, Y, lonAt, west, east, depth, curves, thick } = sc;
  const cam = camera(view, W, H);
  const { path, fill, stroke, text, dot } = pen(ctx, cam, W);
  const up = lift * 105;
  const [ride, northward] = travelled(t, T);
  const today = Math.abs(T) < 0.05;
  const burst = Math.abs(T) < 0.35;

  const profile = (flat: number) => {
    const top = (s: number): Pt => {
      const [a, b] = [along(curves.here, s), along(curves.north, s)];
      return [a[0] + (b[0] - a[0]) * flat, a[1] + (b[1] - a[1]) * flat];
    };
    const inside = (s: number, km: number): Pt => {
      const [a, b, p] = [top(s - 12), top(s + 12), top(s)];
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      return [p[0] - ((b[1] - a[1]) / l) * km, p[1] + ((b[0] - a[0]) / l) * km];
    };
    return { top, inside };
  };
  const south = profile(flatSouth(T));
  const north = profile(flatNorth(T));

  // The empty box: floor, back wall and the depth lines
  const box = (z: number): P3[] => [[west, 0, z], [east, 0, z], [east, depth, z], [west, depth, z]];
  path(box(-DEEP));
  fill('#E9D3BD');
  path([[west, depth, 0], [east, depth, 0], [east, depth, -DEEP], [west, depth, -DEEP]]);
  fill('#F5E8DB');
  for (const z of [100, 200]) {
    path([[west, depth, -z], [east, depth, -z]], false);
    stroke('#D3B89C', 1, [3, 5]);
  }

  // The plate: painted stripes ride along with it, so the eye can follow the movement
  const first = Math.floor((west - ride) / BAND);
  const sheet = (p: typeof south, from: number, to: number) => {
    const rows = 4;
    const cells: Array<{ d: number; c: P3[]; color: string }> = [];
    for (let j = 0; j < rows; j++) {
      const [la, lb] = [from + ((to - from) * j) / rows, from + ((to - from) * (j + 1)) / rows];
      const [xa, xb] = [X(lonAt(la)), X(lonAt(lb))];
      for (let k = first; ; k++) {
        const begin = ride + k * BAND;
        if (begin - Math.max(xa, xb) > 900) break;
        for (const half of [0, 0.5]) {
          const at = (q: number, lat: number, tx: number): P3 => {
            const [a, z] = p.top(Math.max(west, begin + q * BAND) - tx);
            return [tx + a, Y(lat), -z];
          };
          const c = [at(half, la, xa), at(half + 0.5, la, xa), at(half + 0.5, lb, xb), at(half, lb, xb)];
          if (begin + (half + 0.5) * BAND <= west || c[0][2] < -DEEP || c[0][0] > east) continue;
          const base = (((k % 2) + 2) % 2 ? [86, 137, 170] : [124, 170, 198]) as number[];
          cells.push({ d: cam.far(c[0]) + cam.far(c[2]), c, color: lit(base, 1.04 + c[0][2] / 520) });
        }
      }
    }
    cells.sort((a, b) => b.d - a.d);
    ctx.save();
    ctx.beginPath();
    for (const q of [box(-DEEP), [[west, 0, 0], [east, 0, 0], [east, 0, -DEEP], [west, 0, -DEEP]] as P3[], box(0)]) {
      q.forEach((v, i) => (i ? ctx.lineTo(...cam.to(v)) : ctx.moveTo(...cam.to(v))));
      ctx.closePath();
    }
    ctx.clip();
    for (const { c, color } of cells) {
      path(c);
      fill(color);
      stroke(color, 0.8);
    }
    ctx.restore();
  };
  /** The cut edge of the plate, with its true thickness. */
  const edge = (p: typeof south, lat: number, since: number, color: string) => {
    const [tx, y] = [X(lonAt(lat)), Y(lat)];
    const list = Array.from({ length: 100 }, (_, i) => west - tx + i * 14).filter((s) => s >= since);
    const keep = (q: Pt): P3 => [Math.min(east, Math.max(west, tx + q[0])), y, -Math.min(DEEP, q[1])];
    const shown = list.filter((s) => p.top(s)[1] <= DEEP && tx + p.top(s)[0] <= east);
    if (shown.length < 2) return;
    path([...shown.map((s) => keep(p.top(s))), ...[...shown].reverse().map((s) => keep(p.inside(s, thick)))]);
    fill(color);
    stroke('#1F4C66', 1.4);
  };
  sheet(north, TEAR, sc.north);
  const torn = flatNorth(T) - flatSouth(T);
  if (torn > 0.02) edge(north, TEAR, 60, '#3F7391');
  sheet(south, sc.south, TEAR);
  edge(south, sc.south, -1e9, '#48799A');
  // Marks inside the cut edge, riding along
  for (let k = first; k < first + 40; k++) {
    const s = ride + k * BAND - X(lonAt(sc.south));
    const [a, z] = south.inside(s, 11);
    const at: P3 = [X(lonAt(sc.south)) + a, 0, -z];
    if (at[0] > west && at[0] < east && z < DEEP) dot(at, Math.max(1.8, 3.4 * cam.s), '#fff', '#fff', 0);
  }

  // West wall: the plate and the sea where the block is cut
  if (view.yaw > 0) {
    path([[west, 0, -4], [west, depth, -4], [west, depth, -4 - thick], [west, 0, -4 - thick]]);
    fill('#3F7391');
  }

  // Sea, crust and land. The lid can be lifted to look below
  const tx = X(lonAt(sc.south));
  const front = (z: number): P3 => [east, 0, z + up];
  ctx.globalAlpha = 0.42;
  path(box(0));
  fill('#6FAED3');
  ctx.globalAlpha = 1;
  path([[tx, 0, -6 + up], [tx + 40, 0, up], front(0), front(-CRUST), [tx + 118, 0, -CRUST + up]]);
  fill('#CDB88F');
  stroke('#8F7A52', 1);
  if (view.yaw < 0) {
    path([[east, 0, up], [east, depth, up], [east, depth, up - CRUST], [east, 0, up - CRUST]]);
    fill('#B7A177');
    stroke('#8F7A52', 1);
  }
  const rise = up * cam.up[2] * cam.s;
  ctx.drawImage(land, 0, -rise, W, H);
  if (up > 4) {
    for (const [a, b] of [[east, 0], [east, depth]]) {
      path([[a, b, up], [a, b, 0]], false);
      stroke('#8F7A52', 1, [3, 4]);
    }
  }
  path(t.trench.filter((p) => p[1] >= sc.south && p[1] <= 7).map(([a, b]): P3 => [X(a), Y(b), 0]), false);
  stroke('#1F4C66', 3);

  // Volcanoes: symbols, not to scale
  const height = (lon: number, lat: number) => {
    const c = sc.quads.reduce((a, q) => (Math.hypot(q.c[0][0] - X(lon), q.c[0][1] - Y(lat)) < Math.hypot(a.c[0][0] - X(lon), a.c[0][1] - Y(lat)) ? q : a));
    return c.c[0][2] + up;
  };
  const cone = (lon: number, lat: number, sure: boolean) => {
    const [a, b] = cam.to([X(lon), Y(lat), height(lon, lat)]);
    const r = Math.max(8, 26 * cam.s);
    ctx.beginPath();
    ctx.moveTo(a - r, b);
    ctx.lineTo(a - r * 0.25, b - r * 1.35);
    ctx.lineTo(a + r * 0.25, b - r * 1.35);
    ctx.lineTo(a + r, b);
    ctx.closePath();
    fill(sure ? '#B5402E' : '#D9A28F');
    stroke(sure ? '#fff' : '#8C5B4C', 1.4, sure ? [] : [3, 2]);
    ctx.beginPath();
    for (let i = 0; i < 3; i++) {
      const q = (((T * 1.1 + i / 3 + lat) % 1) + 1) % 1;
      ctx.moveTo(a + q * r * 1.1 + 4, b - r * (1.6 + 1.5 * q));
      ctx.arc(a + q * r * 1.1, b - r * (1.6 + 1.5 * q), 2 + q * r * 0.42, 0, Math.PI * 2);
    }
    fill('rgba(110,118,128,0.42)');
  };
  // From 9 million years ago the line of volcanoes gets shorter from the north, before it stops
  const old = T >= -14 && T < -9 ? OLD_ARC : T >= -9 && T < -6 ? OLD_ARC.slice(0, 3) : [];
  [...old].reverse().forEach(([a, b]) => cone(a, b, false));
  const active = T >= -2 ? t.volcanoes.filter((v) => v.lat > sc.south) : [];
  [...active].sort((a, b) => b.lat - a.lat).forEach((v) => cone(v.lon, v.lat, true));

  // Names of the big parts
  const word = { weight: 650, size: 13 };
  text(en ? 'Pacific Ocean' : 'Océano Pacífico', cam.to([tx - 95, depth * 0.55, 0]), { ...word, color: '#1F4C66', align: 'center', must: false });
  text(T < -23 ? (en ? 'Farallon plate →' : 'Placa Farallón →') : en ? 'Nazca plate →' : 'Placa de Nazca →', cam.to([Math.max(west + 14, tx - (W < 560 ? 120 : 330)), 0, -thick - 17]), { ...word, color: '#1F4C66' });
  text(en ? 'South America' : 'Suramérica', cam.to([east - 20, 0, up - CRUST / 2 - 5]), { ...word, color: '#5C4A26', align: 'right' });

  // Malpelo rides on the sea floor
  const malpelo: P3 = [X(t.malpelo[0]) + ride, Y(t.malpelo[1]) + northward, 0];
  if (T < t.derived.malpelo_in_ma && malpelo[0] > west && malpelo[1] > 0) {
    dot(malpelo, 5, '#0F9D76');
    const [a, b] = cam.to(malpelo);
    text('Malpelo', [a, b - 10], { color: '#0B5E47', align: 'center', must: false });
  }

  // The rock that broke in 2026 travels with the plate
  const sunk = t.derived.sunk_km + ride;
  const [ra, rz] = today ? [t.start.x_km, t.start.depth_km] : south.inside(sunk, t.derived.inside_km);
  const rock: P3 = [ra, Y(HERE) + Math.min(0, northward), -rz];
  if (ra > west && rock[1] > -60 && rz < DEEP) {
    const at: P3 = [rock[0], Math.max(0, rock[1]), rock[2]];
    if (ra > 30) {
      path([at, [at[0], at[1], up]], false);
      stroke('#9B2819', 1.3, [4, 4]);
    }
    if (burst)
      for (const r of [17, 29, 42]) {
        ctx.beginPath();
        ctx.arc(...cam.to(at), r, 0, Math.PI * 2);
        stroke(`rgba(200,62,43,${17 / r})`, 2.6);
      }
    dot(at, 7, '#FFD166', '#741A10', 2.2);
    const [a, b] = cam.to(at);
    if (a > 0) text(en ? 'the rock of 2026' : 'la roca de 2026', [a + (burst ? 0 : 12), burst ? b + 60 : b > H - 80 ? b - 14 : b + 18], { color: '#741A10', align: burst ? 'center' : 'left' });
  }

  if (T > -2.6) {
    const city: P3 = [X(-75.6946), Y(4.8144), height(-75.6946, 4.8144)];
    dot(city, 5, '#131A22');
    const [a, b] = cam.to(city);
    text('Pereira', [a - 9, b + 4], { align: 'right', size: 14.5 });
  }
  if (torn > 0.35 && up > 20) {
    const [a, b] = cam.to([X(lonAt(TEAR)) + 330, Y(TEAR), -along(curves.north, 330)[1]]);
    text(en ? 'the plate tears here' : 'aquí se rasga la placa', [a, b - 8], { color: '#4F46E5', align: 'center' });
  } else if (flatNorth(T) > 0.5 && up > 20) {
    const [a, b] = cam.to([X(lonAt(6)) + 330, Y(6), -along(curves.north, 330)[1]]);
    text(en ? 'lies flat: no volcanoes above' : 'queda plana: sin volcanes encima', [a, b], { color: '#8A5A2B', align: 'center' });
  }
}
