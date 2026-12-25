import type { AtlasData, Tectonics } from '../types/atlas';
import { xy } from './block3d';
import { camera, type P3, type View3D } from './view3d';
import { blend, ease, hex, pen } from './draw3d';
import { Shape, once, solid, type Mesh, type Part, type RGB } from './mesh3d';

/**
 * The slow collision, first on the whole planet, then as one block: x is km east of the trench below Pereira,
 * y km north of the cut, z km up. The planet and the block are cut along the same line, right below Pereira.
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
const CUT = 4.8;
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
/** Share of today's height. Our own simple curve: that the Andes grew in this time is known, how high they were at each moment is not known to us. */
export const grown = (T: number) => 0.3 + 0.7 * ease((T + 22) / 21);

export const BASALT = { dark: '#5B4E47', light: '#8A7A6E', mantle: '#8D8B6E', edge: '#2E2723' };
export const EARTH = { crust: '#CDB88F', mantle: '#D9763C', core: '#F6B13C', inner: '#FFF0B5', sea: '#4F9CC4', magma: '#FF7A1A' };

const HEIGHTS: Array<[number, RGB]> = [[0, hex('#8FAE74')], [500, hex('#A9B779')], [1500, hex('#B9A070')], [2700, hex('#96785E')], [3700, hex('#8A7B70')], [4300, hex('#F6F5F2')]];
const byHeight = (m: number) => {
  const at = HEIGHTS.findIndex(([h]) => m <= h);
  const i = at < 0 ? HEIGHTS.length - 1 : Math.max(1, at);
  const [[a, ca], [b, cb]] = [HEIGHTS[i - 1], HEIGHTS[i]];
  return blend(ca, cb, Math.max(0, Math.min(1, (m - a) / (b - a))));
};
const dim = (c: RGB, k: number) => c.map((v) => v * k);

// ---- The planet ----
const R = 6371;
const OUTER_CORE = 3480;
const INNER_CORE = 1220;
const TOP_LON = -76.2;

/** Turns longitude and latitude into the axes of the block, with the cut below Pereira on top. */
function globe(rings: number[][][], edges: number[][][], middle: number) {
  const [la, lo] = [CUT * RAD, TOP_LON * RAD];
  const place = (lon: number, lat: number, r = R): P3 => {
    const [a, b] = [lat * RAD, lon * RAD - lo];
    const [x, y, z] = [Math.cos(a) * Math.sin(b), Math.sin(a) * Math.cos(la) - Math.cos(a) * Math.cos(b) * Math.sin(la), Math.sin(a) * Math.sin(la) + Math.cos(a) * Math.cos(b) * Math.cos(la)];
    return [middle + x * r, y * r, z * r - R];
  };
  const back = (x: number, y: number, z: number): Pt => [
    (Math.atan2(x, z * Math.cos(la) - y * Math.sin(la)) + lo) / RAD,
    Math.asin(Math.max(-1, Math.min(1, y * Math.cos(la) + z * Math.sin(la)))) / RAD,
  ];
  // Land or sea, looked up in a small painted world map
  const [mw, mh] = [1440, 720];
  const map = document.createElement('canvas');
  [map.width, map.height] = [mw, mh];
  const ctx = map.getContext('2d', { willReadFrequently: true })!;
  ctx.fillStyle = '#fff';
  for (const ring of rings) {
    // an island on the date line would smear into a band around the whole Earth
    if (ring.some((p, i) => i && Math.abs(p[0] - ring[i - 1][0]) > 180) && ring.every((p) => p[1] > -60)) continue;
    ctx.beginPath();
    ring.forEach(([lon, lat], i) => ctx[i ? 'lineTo' : 'moveTo'](((lon + 180) / 360) * mw, ((90 - lat) / 180) * mh));
    ctx.fill();
  }
  const pixels = ctx.getImageData(0, 0, mw, mh).data;
  const isLand = (lon: number, lat: number) => {
    const x = Math.floor(((((lon + 180) % 360) + 360) % 360) / 360 * mw);
    return pixels[(Math.min(mh - 1, Math.floor(((90 - lat) / 180) * mh)) * mw + x) * 4 + 3] > 127;
  };
  const sun = [-0.42, -0.5, 0.76];
  const half = (sign: 1 | -1): Mesh => {
    const sh = new Shape();
    const [na, nb] = [280, 70];
    const p = (i: number, j: number) => {
      const [a, b] = [(i / na) * 2 * Math.PI, ((sign * j) / nb) * (Math.PI / 2)];
      return [Math.cos(b) * Math.sin(a), Math.sin(b), Math.cos(b) * Math.cos(a)];
    };
    const at = (v: number[]): P3 => [middle + v[0] * R, v[1] * R, v[2] * R - R];
    for (let j = 0; j < nb; j++)
      for (let i = 0; i < na; i++) {
        const c = [p(i, j), p(i + 1, j), p(i + 1, j + 1), p(i, j + 1)];
        const m = p(i + 0.5, j + 0.5);
        const [lon, lat] = back(m[0], m[1], m[2]);
        const land = isLand(lon, lat);
        const cold = Math.abs(lat) > 68 ? 1 : 0;
        const dry = Math.max(0, 1 - Math.abs(Math.abs(lat) - 24) / 13);
        const tone = land ? (cold ? hex('#E9EEF0') : blend(hex('#7FA268'), hex('#D3B984'), dry * 0.75)) : blend(hex('#2F7FAE'), hex('#1F5F8C'), Math.abs(lat) / 90);
        const light = 0.5 + 0.62 * Math.max(0, m[0] * sun[0] + m[1] * sun[1] + m[2] * sun[2]);
        sh.quad(at(c[0]), at(c[1]), at(c[2]), at(c[3]), dim(tone, light));
      }
    return sh.done();
  };
  const face = () => {
    const sh = new Shape();
    const rings: Array<[number, number, string, string]> = [[0, INNER_CORE, EARTH.inner, '#FFE08A'], [INNER_CORE, OUTER_CORE, '#F9C04E', '#EE8E2E'], [OUTER_CORE, 5700, '#CF5E33', '#B9502F'], [5700, R - 70, '#B14A2C', '#96402A'], [R - 70, R + 6, '#3F2A20', '#3F2A20']];
    const n = 160;
    for (const [r0, r1, c0, c1] of rings)
      for (let i = 0; i < n; i++) {
        const q = (r: number, k: number): P3 => [middle + r * Math.sin((k / n) * 2 * Math.PI), 0, r * Math.cos((k / n) * 2 * Math.PI) - R];
        sh.quad(q(r0, i), q(r0, i + 1), q(r1, i + 1), q(r1, i), hex(c0), hex(c0), hex(c1), hex(c1));
      }
    return sh.done();
  };
  return { north: half(1), south: half(-1), face: face(), place, rings, edges };
}

function build(data: AtlasData) {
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
  const Y = (lat: number) => (lat - CUT) * KY;
  const lonOf = (i: number) => w + ((e - w) * i) / (g.nx - 1);
  const latOf = (j: number) => s + ((n - s) * j) / (g.ny - 1);
  const j0 = Math.round(((CUT - s) / (n - s)) * (g.ny - 1));
  const el = (i: number, j: number) => g.elevation_m[Math.max(0, Math.min(g.ny - 1, j)) * g.nx + Math.max(0, Math.min(g.nx - 1, i))];
  const z = (m: number) => (m > 0 ? (m / 1000) * RELIEF + 0.01 : m / 1000);
  const land = new Shape();
  const sea = new Shape();
  const light = (i: number, j: number) => Math.max(0.55, Math.min(1.22, 1 + (el(i + 1, j) - el(i - 1, j) - (el(i, j + 1) - el(i, j - 1))) / 3600));
  const water = hex(EARTH.sea);
  for (let j = j0; j < g.ny - 1; j++)
    for (let i = 0; i < g.nx - 1; i++) {
      const c: Array<[number, number]> = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]];
      const p = c.map(([a, b]): P3 => [X(lonOf(a)), Y(latOf(b)), z(el(a, b))]);
      const low = c.some(([a, b]) => el(a, b) <= 0);
      if (low) sea.quad([p[0][0], p[0][1], 0], [p[1][0], p[1][1], 0], [p[2][0], p[2][1], 0], [p[3][0], p[3][1], 0], water);
      if (lonOf(i) < lonAt(latOf(j))) continue; // west of the trench the sea floor is the plate itself
      const k = c.map(([a, b]) => dim(el(a, b) > 0 ? byHeight(el(a, b)) : hex('#A89B80'), light(a, b)));
      land.quad(p[0], p[1], p[2], p[3], k[0], k[1], k[2], k[3]);
    }
  const height = (lon: number, lat: number) => {
    const [p, q] = [((lon - w) / (e - w)) * (g.nx - 1), ((lat - s) / (n - s)) * (g.ny - 1)];
    return z(Math.max(...[0, 1].flatMap((a) => [0, 1].map((b) => el(Math.floor(p) + a, Math.floor(q) + b)))));
  };
  const [west, east, depth] = [X(w), X(e), Y(n)];

  // The inside of the box: walls that glow warmer with depth. Only those behind the plate are drawn
  const walls = ([[[west, depth], [east, depth], [0, 1]], [[west, 0], [west, depth], [-1, 0]], [[east, 0], [east, depth], [1, 0]], [[west, 0], [east, 0], [0, -1]]] as Array<[Pt, Pt, Pt]>).map(([a, b, out]) => {
    const sh = new Shape();
    const tone = (k: number) => blend(hex('#F4E2C8'), hex('#E08F58'), k);
    for (let i = 0; i < 8; i++) sh.quad([...a, (-DEEP * i) / 8], [...b, (-DEEP * i) / 8], [...b, (-DEEP * (i + 1)) / 8], [...a, (-DEEP * (i + 1)) / 8], tone(i / 8), tone(i / 8), tone((i + 1) / 8), tone((i + 1) / 8));
    return { mesh: sh.done(), out };
  });
  const floor = new Shape().quad([west, 0, -DEEP], [east, 0, -DEEP], [east, depth, -DEEP], [west, depth, -DEEP], hex('#D98350')).done();
  const middle = X(TOP_LON);
  return {
    t, X, Y, lonAt, west, east, depth, south: CUT, north: n, height, walls, floor, middle,
    land: land.done(), sea: sea.done(),
    edgeAt: (lat: number) => {
      const j = Math.round(((lat - s) / (n - s)) * (g.ny - 1));
      return (x: number) => {
        const p = ((x / KX + x0 - w) / (e - w)) * (g.nx - 1);
        const i = Math.max(0, Math.min(g.nx - 2, Math.floor(p)));
        return el(i, j) + (el(i + 1, j) - el(i, j)) * Math.max(0, Math.min(1, p - i));
      };
    },
    planet: globe(t.globe, t.plate_edges, middle),
    cone: { sure: cone(true), idea: cone(false) },
    curves: { here: curve(t.cuts.here), north: curve(t.cuts.north) },
    thick: data.underground.plate.at_start.thickness_km,
    block: data.underground.block.bounds,
  };
}
export const buildDrift = once(build);
export type DriftScene = ReturnType<typeof build>;

/** A volcano with a crater, gullies and, where we know it stands there today, some snow. Not to scale. */
function cone(sure: boolean): Mesh {
  const sh = new Shape();
  const n = 28;
  // from the foot to the rim and down into the crater: [radius, height] in km
  const shape: Pt[] = [[19, 0], [12.5, 6], [8, 13], [5, 20], [3.3, 26], [2.4, 25], [1.2, 22.5]];
  const tones = sure ? ['#7C705E', '#6E5F52', '#5C4D44', '#6B5F58', '#F1EFEB', '#8C2F17', '#FF7A1A'] : ['#A79A86', '#9F917E', '#968876', '#8D7F6F', '#8A7A6B', '#96624C', '#B87A5A'];
  for (let k = 0; k < shape.length - 1; k++)
    for (let i = 0; i < n; i++) {
      const p = (kk: number, ii: number): P3 => {
        const a = (ii / n) * 2 * Math.PI;
        const r = shape[kk][0] * (1 + (kk < 4 ? 0.1 * Math.sin(ii * 2.6 + kk) : 0));
        return [r * Math.cos(a), r * Math.sin(a), shape[kk][1] + 0.02];
      };
      const a = ((i + 0.5) / n) * 2 * Math.PI;
      const light = 0.92 - 0.24 * Math.cos(a) + 0.12 * Math.sin(a) + 0.07 * Math.sin(i * 2.6);
      sh.quad(p(k, i), p(k, i + 1), p(k + 1, i + 1), p(k + 1, i), dim(hex(tones[k]), light), dim(hex(tones[k]), light), dim(hex(tones[k + 1]), light), dim(hex(tones[k + 1]), light));
    }
  return sh.done();
}

/** Names of the largest plates. Where each name stands is our choice. */
const PLATES: Array<{ at: Pt; en: string; es: string; near?: boolean; code?: string }> = [
  { at: [-93, -10], en: 'Nazca', es: 'Nazca', near: true, code: 'NZ' },
  { at: [-53, -24], en: 'South America', es: 'Suramérica', near: true, code: 'SA' },
  { at: [-71, 15.5], en: 'Caribbean', es: 'Caribe', near: true },
  { at: [-97, 9], en: 'Cocos', es: 'Cocos' },
  { at: [-128, -8], en: 'Pacific', es: 'Pacífico' },
  { at: [-96, 42], en: 'North America', es: 'Norteamérica' },
  { at: [-8, 8], en: 'Africa', es: 'África' },
  { at: [-85, -62], en: 'Antarctica', es: 'Antártida' },
];
export const EDGE = '#E0301E';
export const FLOW = { arrow: '#FFE27A', cold: '#CDE6F5', warm: '#FFD27A', slab: '#34495C' };
/** An arrow on the globe is as long as the way its plate covers in this time, in million years. */
export const ARROW_MA = 18;
/** Seconds of the clock after which the moving signs repeat. */
export const FLOW_S = 12;
/** Middle speed of a plate against the average of all plates, in whole cm a year. */
export const plateSpeed = (t: Tectonics, code: string) => {
  const v = t.plate_moves.filter((m) => m[4] === code).map((m) => Math.hypot(m[2], m[3]) / 10);
  return Math.round(v.reduce((a, b) => a + b, 0) / v.length);
};

/** The whole planet, closed and seen from above South America, or cut open and seen from the side. */
export const planetHome = (sc: DriftScene, cut: boolean) => (W: number, H: number): View3D => {
  const unit = Math.min(W / 290, H / 240) || 1;
  if (!cut) return { yaw: -6, pitch: 71, zoom: (Math.min(W * 0.47, H * 0.455) || 100) / R / unit, focus: [sc.middle, 0, -R] };
  // the upper half fills the picture, because there the plates are moved
  const head = W < 560 ? 42 : 64;
  const r = Math.max(60, Math.min(W * 0.48, (H - head) * 0.93));
  const v: View3D = { yaw: -9, pitch: 9, zoom: r / R / unit, focus: [sc.middle, 0, -R] };
  const c = camera(v, W, H);
  return { ...v, focus: v.focus.map((f, i) => f + (c.up[i] * (head + r - H / 2)) / (c.s || 1)) as P3 };
};
export const regionHome = (W: number): View3D => (W < 560
  ? { yaw: -24, pitch: 17, zoom: 0.47, focus: [140, 120, -70] }
  : { yaw: -24, pitch: 19, zoom: 0.36, focus: [90, 130, -72] });
export const PLANET_LIMITS = { zoom: [0.6, 8] as [number, number], box: [[-9000, 9000], [-7000, 7000], [-13500, 500]] as [[number, number], [number, number], [number, number]] };
export const REGION_LIMITS = { zoom: [0.6, 7] as [number, number], box: [[-700, 900], [-300, 700], [-300, 120]] as [[number, number], [number, number], [number, number]] };

interface Canvas { view: View3D; W: number; H: number; dpr: number; en: boolean }
export interface PlanetLook {
  /** 0 = whole, 1 = the southern half has gone. */
  open: number;
  /** How clearly the piece of the next picture is marked, 0 to 1. */
  frame: number;
  /** Seconds of the clock that moves the arrows, or null for a planet without them. */
  flow: number | null;
}
export interface RegionLook {
  /** Million years from today. Negative in the past. */
  T: number;
  lift: number;
  frame: number;
}

/** The globe itself. While only the arrows on it move, the last picture of it is used again. */
const kept = { key: '', wanted: '', sheet: null as HTMLCanvasElement | null };
function globeBase(ctx: CanvasRenderingContext2D, sc: DriftScene, c: Canvas, open: number) {
  const key = JSON.stringify([c.view, c.W, c.H, c.dpr, open]);
  const settled = kept.wanted === key;
  kept.wanted = key;
  if (!settled) return paintGlobe(ctx, sc, c, open);
  if (kept.key !== key) {
    const sheet = (kept.sheet ??= document.createElement('canvas'));
    [sheet.width, sheet.height] = [Math.round(c.W * c.dpr), Math.round(c.H * c.dpr)];
    const own = sheet.getContext('2d')!;
    own.setTransform(c.dpr, 0, 0, c.dpr, 0, 0);
    paintGlobe(own, sc, c, open);
    kept.key = key;
  }
  ctx.drawImage(kept.sheet!, 0, 0, c.W, c.H);
}

/** Arrows on the plates: which way each one moves today and how fast. */
function drawMoves(ctx: CanvasRenderingContext2D, sc: DriftScene, cam: ReturnType<typeof camera>, W: number, flow: number) {
  const { planet, middle, t } = sc;
  const small = W < 560;
  const tiny = R * cam.s < 95; // the strip above the text
  const unit = (p: P3): P3 => [(p[0] - middle) / R, p[1] / R, (p[2] + R) / R];
  const toward = (u: P3) => -(u[0] * cam.away[0] + u[1] * cam.away[1] + u[2] * cam.away[2]);
  t.plate_moves.forEach(([lon, lat, east, north], i) => {
    if (Math.abs(lat) > 78 || (tiny && i % 2)) return;
    const u = unit(planet.place(lon, lat, R));
    if (toward(u) < 0.22) return;
    const v = Math.hypot(east, north);
    const q = unit(planet.place(lon + east / v / Math.cos(lat * RAD), lat + north / v, R));
    const dot = u.reduce((s, a, k) => s + a * q[k], 0);
    const e = u.map((a, k) => q[k] - a * dot);
    const l = Math.hypot(...e) || 1;
    /** Point `km` along the way of the plate, seen from the middle of the arrow. */
    const on = (km: number) => {
      const a = km / R;
      const r = R + 30;
      return cam.to([middle + (u[0] * Math.cos(a) + (e[0] / l) * Math.sin(a)) * r, (u[1] * Math.cos(a) + (e[1] / l) * Math.sin(a)) * r, (u[2] * Math.cos(a) + (e[2] / l) * Math.sin(a)) * r - R]);
    };
    const long = v * ARROW_MA;
    const head = tiny ? 4 : small ? 6 : 8.5;
    // the arrow glides along its own way and starts again, so the eye sees the direction at once
    const f = (flow / 4 + i * 0.618) % 1;
    const shift = (f - 0.5) * long * 0.55;
    const pts = [-0.5, -0.25, 0, 0.25, 0.5].map((k) => on(k * long + shift));
    const [a, b] = [pts[4], on(0.5 * long + shift - 60)];
    const turn = Math.atan2(a[1] - b[1], a[0] - b[0]);
    const tip: Pt = [a[0] + Math.cos(turn) * head * 0.7, a[1] + Math.sin(turn) * head * 0.7];
    ctx.globalAlpha = Math.min(1, toward(u) * 2) * (0.6 + 0.4 * Math.sin(f * Math.PI));
    ctx.lineCap = 'round';
    for (const [color, w] of [['rgba(16,30,42,0.75)', tiny ? 2.8 : small ? 4.4 : 5.6], [FLOW.arrow, tiny ? 1.4 : small ? 2.1 : 2.8]] as Array<[string, number]>) {
      ctx.beginPath();
      pts.forEach((p, k) => ctx[k ? 'lineTo' : 'moveTo'](...p));
      ctx.moveTo(tip[0] - Math.cos(turn - 0.55) * head, tip[1] - Math.sin(turn - 0.55) * head);
      ctx.lineTo(...tip);
      ctx.lineTo(tip[0] - Math.cos(turn + 0.55) * head, tip[1] - Math.sin(turn + 0.55) * head);
      ctx.strokeStyle = color;
      ctx.lineWidth = w;
      ctx.lineJoin = 'round';
      ctx.stroke();
    }
    ctx.lineCap = 'butt';
  });
  ctx.globalAlpha = 1;
}

/** Ways on the cut face as [degrees east of Pereira, km deep]. Drawn as an idea, not measured. */
const SLAB_WAY: Pt[] = [[-1.7, 30], [0.4, 170], [2.6, 380], [5.2, 610], [8.6, 760], [11.4, 1050], [13.2, 1550], [14.2, 2100], [14.6, 2600]];
const FLOWS: Array<{ way: Pt[]; color: string }> = [
  { way: [[-58, 2350], [-62, 1700], [-61, 1000], [-54, 480]], color: FLOW.warm },
  { way: [[-51, 390], [-38, 300], [-24, 300], [-12, 330]], color: '#FFF4DC' },
  { way: [[-5, 480], [0, 900], [5, 1400], [7, 2000]], color: FLOW.cold },
  { way: [[3, 2480], [-14, 2620], [-34, 2620], [-52, 2520]], color: '#FFF4DC' },
  { way: [[62, 2350], [66, 1700], [65, 1000], [58, 480]], color: FLOW.warm },
  { way: [[55, 390], [44, 300], [31, 300], [19, 340]], color: '#FFF4DC' },
  { way: [[17, 560], [20, 1000], [22, 1500], [22, 2050]], color: FLOW.cold },
  { way: [[25, 2480], [36, 2620], [48, 2600], [57, 2520]], color: '#FFF4DC' },
];

/** What moves the plates: the cold one sinks and pulls, warm rock creeps round to take its place. */
function drawDrive(ctx: CanvasRenderingContext2D, sc: DriftScene, cam: ReturnType<typeof camera>, W: number, flow: number, en: boolean, text: ReturnType<typeof pen>['text']) {
  const small = W < 560;
  const at = ([deg, km]: Pt) => cam.to([sc.middle + (R - km) * Math.sin(deg * RAD), -8, (R - km) * Math.cos(deg * RAD) - R]);
  /** A soft curve through the points. */
  const trace = (way: Pt[]) => {
    const p = way.map(at);
    ctx.beginPath();
    ctx.moveTo(...p[0]);
    for (let i = 0; i < p.length - 1; i++) {
      const [a, b, c, d] = [p[Math.max(0, i - 1)], p[i], p[i + 1], p[Math.min(p.length - 1, i + 2)]];
      ctx.bezierCurveTo(b[0] + (c[0] - a[0]) / 6, b[1] + (c[1] - a[1]) / 6, c[0] - (d[0] - b[0]) / 6, c[1] - (d[1] - b[1]) / 6, c[0], c[1]);
    }
    return p;
  };
  const line = (color: string, w: number) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = w;
    ctx.stroke();
  };
  const head = (p: Pt[], size: number, color: string) => {
    const [a, b] = [p[p.length - 1], p[p.length - 2]];
    const turn = Math.atan2(a[1] - b[1], a[0] - b[0]);
    ctx.beginPath();
    ctx.moveTo(a[0] + Math.cos(turn) * size, a[1] + Math.sin(turn) * size);
    for (const side of [2.4, -2.4]) ctx.lineTo(a[0] + Math.cos(turn + side) * size, a[1] + Math.sin(turn + side) * size);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
  };
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const w = small ? 2.2 : 3;
  for (const { way, color } of FLOWS) {
    const p = trace(way);
    ctx.setLineDash([9, 9]);
    ctx.lineDashOffset = -flow * 13.5; // 9 lengths of the pattern in one round of the clock
    line(color, w);
    ctx.setLineDash([]);
    head(p, w * 2.7, color);
  }
  // the plate that sinks: cold and heavy, still hanging on the part at the surface
  const s = trace(SLAB_WAY);
  line('rgba(255,244,220,0.55)', small ? 9 : 14);
  line(FLOW.slab, small ? 6.5 : 10.5);
  ctx.setLineDash([5, 13]);
  ctx.lineDashOffset = -flow * 13.5;
  line('#fff', small ? 2 : 2.8);
  ctx.setLineDash([]);
  head(s, small ? 8 : 12, FLOW.slab);
  // above the ground: the rest of the plate follows
  const follow = trace([[-31, -330], [-22, -330], [-12, -330]]);
  line('#fff', small ? 6 : 8);
  line(FLOW.slab, small ? 3 : 4.4);
  head(follow, small ? 7 : 10, FLOW.slab);
  ctx.lineCap = 'butt';
  ctx.lineDashOffset = 0;

  const o = { size: small ? 12.5 : 15, halo: 'rgba(70,22,8,0.8)', color: '#fff' };
  const pull = at([18, 1330]);
  text(en ? 'cold plate sinks' : 'la placa fría se hunde', [pull[0] + 4, pull[1]], { ...o, align: 'left' });
  text(en ? 'and pulls' : 'y jala', [pull[0] + 4, pull[1] + o.size + 3], { ...o, align: 'left' });
  if (R * cam.s < 130) return;
  const rise = at([-50, 1500]);
  text(en ? 'warm rock' : 'roca caliente', rise, { ...o, align: 'center', color: '#FFE3A8' });
  text(en ? 'rises slowly' : 'sube despacio', [rise[0], rise[1] + o.size + 3], { ...o, align: 'center', color: '#FFE3A8' });
  const f = at([-33, W < 560 ? -600 : -520]);
  text(en ? 'the rest follows' : 'el resto la sigue', [f[0], f[1]], { size: o.size, align: 'center', color: '#22384A' });
}

export function drawPlanet(ctx: CanvasRenderingContext2D, sc: DriftScene, c: Canvas, { open, frame, flow }: PlanetLook) {
  const { planet, middle } = sc;
  const { view, W, H, en } = c;
  const cam = camera(view, W, H);
  const { text, stroke, fill } = pen(ctx, cam, W);
  const r = R * cam.s;
  globeBase(ctx, sc, c, open);
  if (flow !== null && open < 0.05 && r < 2.2 * W) drawMoves(ctx, sc, cam, W, flow);
  const facing = (p: P3) => -((p[0] - middle) * cam.away[0] + p[1] * cam.away[1] + (p[2] + R) * cam.away[2]) / R;
  if (open < 0.05 && r < 1.4 * W)
    for (const near of [true, false])
      for (const n of PLATES) {
        const p = planet.place(n.at[0], n.at[1], R + 14);
        if (!n.near === near || facing(p) <= 0.3) continue;
        const [a, b] = cam.to(p);
        const o = { align: 'center' as const, color: '#fff', halo: 'rgba(16,30,42,0.85)', must: false };
        text(n[en ? 'en' : 'es'], [a, b], { ...o, size: n.near ? 14 : 12.5, weight: n.near ? 750 : 600 });
        if (flow !== null && n.code && r >= 95) text(en ? `${plateSpeed(sc.t, n.code)} cm a year` : `${plateSpeed(sc.t, n.code)} cm por año`, [a, b + 17], { ...o, size: 12, color: FLOW.arrow });
      }

  if (open > 0.85 && r < 1.4 * W) {
    ctx.globalAlpha = ease((open - 0.85) / 0.15);
    const say = (str: string, depth: number, color: string) => text(str, cam.to([middle, -10, -depth]), { align: 'center', color, halo: 'rgba(255,255,255,0.75)', size: W < 560 ? 13 : 15 });
    if (H >= 215) say(en ? 'solid inner core' : 'núcleo interno sólido', R + 60, '#5C3A05');
    if (H >= 215) say(en ? 'liquid outer core' : 'núcleo externo líquido', 4100, '#5C3A05');
    if (flow !== null) drawDrive(ctx, sc, cam, W, flow, en, text);
  }
  ctx.globalAlpha = 1;
  if (frame > 0.02) {
    // the block of the next picture, laid on the ground
    const edge = [[sc.west, 0], [sc.east, 0], [sc.east, sc.depth], [sc.west, sc.depth]].map(([x, y]): P3 => [x, y, 20 - ((x - middle) ** 2 + y ** 2) / (2 * R)]);
    ctx.globalAlpha = frame;
    ctx.beginPath();
    edge.forEach((p, i) => ctx[i ? 'lineTo' : 'moveTo'](...cam.to(p)));
    ctx.closePath();
    stroke('#fff', 5);
    stroke('#131A22', 2.4);
    ctx.globalAlpha = 1;
  }
  const [a, b] = cam.to([sc.X(-75.6946), 0, 0]);
  ctx.beginPath();
  ctx.arc(a, b, 5, 0, Math.PI * 2);
  fill('#C83E2B');
  stroke('#fff', 2);
  if (open < 0.05) text('Pereira', [a + 10, b + 5], { align: 'left', size: 15 });
  else text('Pereira', [a, b - 13], { align: 'center', size: 15 });
}

function paintGlobe(ctx: CanvasRenderingContext2D, sc: DriftScene, { view, W, H, dpr }: Canvas, open: number) {
  const { planet, middle } = sc;
  const cam = camera(view, W, H);
  const { stroke, fill } = pen(ctx, cam, W);
  // a thin veil of air
  const [cx, cy] = cam.to([middle, 0, -R]);
  const r = R * cam.s;
  if (r < 2 * W) {
    const air = ctx.createRadialGradient(cx, cy, r * 0.98, cx, cy, r * 1.07);
    air.addColorStop(0, 'rgba(120,175,215,0.55)');
    air.addColorStop(1, 'rgba(120,175,215,0)');
    ctx.beginPath();
    ctx.arc(cx, cy, r * 1.07, 0, Math.PI * 2);
    fill(air);
  }
  const parts: Part[] = [{ mesh: planet.north }];
  if (open > 0) parts.push({ mesh: planet.face, at: [0, -2, 0] });
  if (open < 1) parts.push({ mesh: planet.south, at: [0, -5200 * open, 0], alpha: (1 - open) ** 1.4 });
  solid(ctx, view, W, H, dpr, parts, 26000);
  // Coastlines and plate edges, only on the side that faces us
  const facing = (p: P3) => -((p[0] - middle) * cam.away[0] + p[1] * cam.away[1] + (p[2] + R) * cam.away[2]) / R;
  const lines = (list: number[][][], high: number) => {
    ctx.beginPath();
    for (const ring of list) {
      let on = false;
      for (const [lon, lat] of ring) {
        const p = planet.place(lon, lat, R + high);
        const seen = facing(p) > 0 && (p[1] >= 0 || open < 0.05);
        if (seen) ctx[on ? 'lineTo' : 'moveTo'](...cam.to(p));
        on = seen;
      }
    }
  };
  lines(planet.rings, 8);
  ctx.globalAlpha = 0.5;
  stroke('#F4F1E6', 0.9);
  ctx.globalAlpha = 1;
  lines(planet.edges, 14);
  stroke('rgba(255,255,255,0.55)', W < 560 ? 3.4 : 4.2);
  stroke(EDGE, W < 560 ? 1.8 : 2.2);
}

/** `flat` presses the hills down towards the height they have in the next picture. */
export function drawRegion(ctx: CanvasRenderingContext2D, sc: DriftScene, { view, W, H, dpr, en }: Canvas, { T, lift, frame }: RegionLook, flat = 1) {
  const { t, X, Y, lonAt, west, east, depth, curves, thick } = sc;
  const cam = camera(view, W, H);
  const { path, fill, stroke, text, dot } = pen(ctx, cam, W);
  const up = lift * 95;
  const tall = grown(T) * flat;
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
    /** Depth of the plate `x` km east of the trench. */
    const under = (x: number) => {
      let last = 0;
      for (let s = 0; s < 1000; s += 12) {
        const p = top(s);
        if (p[0] >= x) return p[1];
        last = p[1];
      }
      return last;
    };
    return { top, inside, under };
  };
  const south = profile(flatSouth(T));
  const north = profile(flatNorth(T));

  // ---- The plate: a solid slab of old sea floor. Painted stripes ride along, so the eye can follow the movement ----
  const slab = new Shape();
  const [dark, pale, body, bodyPale] = [BASALT.dark, BASALT.light, BASALT.mantle, '#A3A184'].map(hex);
  const piece = (p: typeof south, from: number, to: number) => {
    const rows = Math.max(1, Math.round((to - from) / 0.55));
    const step = BAND / 4;
    for (let j = 0; j < rows; j++) {
      const lats = [from + ((to - from) * j) / rows, from + ((to - from) * (j + 1)) / rows];
      const tx = lats.map((l) => X(lonAt(l)));
      for (let k = Math.floor((west - Math.max(...tx) - ride) / step); ; k++) {
        const s0 = ride + k * step;
        const at = (side: 0 | 1, s: number, km: number): P3 => {
          const own = Math.max(west - tx[side], s);
          const [a, d] = km ? p.inside(own, km) : p.top(own);
          return [Math.max(west, Math.min(east, tx[side] + a)), Y(lats[side]), -Math.min(DEEP, d)];
        };
        const a = at(0, s0, 0);
        if (-a[2] >= DEEP || a[0] >= east) break;
        if (Math.max(...tx) + s0 + step <= west) continue;
        const [b, c, d] = [at(0, s0 + step, 0), at(1, s0 + step, 0), at(1, s0, 0)];
        const stripe = ((Math.floor(k / 2) % 2) + 2) % 2;
        const warm = (v: RGB, z: number) => blend(v, [150, 78, 44], Math.min(0.3, -z / 700));
        slab.quad(a, b, c, d, warm(stripe ? dark : pale, a[2]), warm(stripe ? dark : pale, b[2]));
        const deepB = [at(0, s0, thick), at(0, s0 + step, thick), at(1, s0 + step, thick), at(1, s0, thick)];
        slab.quad(deepB[0], deepB[1], deepB[2], deepB[3], dim(body, 0.8));
        // cut faces: a thin dark crust of basalt on a thick body of cooler mantle rock
        for (const [side, on] of [[0, j === 0], [1, j === rows - 1]] as Array<[0 | 1, boolean]>) {
          if (!on) continue;
          const [m0, m1] = [at(side, s0, 8), at(side, s0 + step, 8)];
          slab.quad(side ? d : a, side ? c : b, m1, m0, hex(BASALT.edge));
          slab.quad(m0, m1, at(side, s0 + step, thick), at(side, s0, thick), warm(stripe ? body : bodyPale, a[2]));
        }
      }
    }
  };
  piece(north, TEAR, sc.north);
  piece(south, sc.south, TEAR);
  slab.quad([west, 0, -4], [west, depth, -4], [west, depth, -4 - thick], [west, 0, -4 - thick], body);

  // ---- The continent: real hills on a solid crust that ends where the plate slides under ----
  const crust = new Shape();
  const [rock, rockLow] = [hex(EARTH.crust), hex('#A98A5C')];
  const side = (lat: number, p: typeof south, tone: number) => {
    const [tx, y, el] = [X(lonAt(lat)), Y(lat), sc.edgeAt(lat)];
    const n = 150;
    const z = (x: number) => { const m = el(x); return m > 0 ? (m / 1000) * RELIEF * tall : m / 1000; };
    const base = (x: number) => Math.min(z(x) - 0.5, -Math.min(CRUST, Math.max(4.5, p.under(x - tx) - 0.5)));
    for (let i = 0; i < n; i++) {
      const [a, b] = [tx + ((east - tx) * i) / n, tx + ((east - tx) * (i + 1)) / n];
      crust.quad([a, y, z(a)], [b, y, z(b)], [b, y, base(b)], [a, y, base(a)], dim(rock, tone), dim(rock, tone), dim(rockLow, tone), dim(rockLow, tone));
    }
  };
  side(sc.south, south, 1);
  side(sc.north, north, 0.86);
  const far = 24;
  for (let i = 0; i < far; i++) {
    const [la, lb] = [sc.south + ((sc.north - sc.south) * i) / far, sc.south + ((sc.north - sc.south) * (i + 1)) / far];
    const z = (l: number) => { const m = sc.edgeAt(l)(east); return m > 0 ? (m / 1000) * RELIEF * tall : 0; };
    crust.quad([east, Y(la), z(la)], [east, Y(lb), z(lb)], [east, Y(lb), -CRUST], [east, Y(la), -CRUST], dim(rock, 0.9), dim(rock, 0.9), dim(rockLow, 0.9), dim(rockLow, 0.9));
  }

  // ---- Volcanoes and the way of the magma ----
  // From 9 million years ago the line of volcanoes gets shorter from the north, before it stops
  const old = T >= -14 && T < -9 ? OLD_ARC : T >= -9 && T < -6 ? OLD_ARC.slice(0, 3) : [];
  const vents = [
    ...old.filter(([, lat]) => lat > sc.south - 0.15).map(([lon, lat]) => ({ lon, lat: Math.max(lat, sc.south + 0.05), sure: false, size: Math.min(1, (T + 14) * 2) })),
    ...(T >= -2 ? t.volcanoes.filter((v) => v.lat > sc.south).map((v) => ({ lon: v.lon, lat: v.lat, sure: true, size: Math.min(1, (T + 2) * 2 + 0.2) })) : []),
  ].map((v) => {
    const foot: P3 = [X(v.lon), Y(v.lat), sc.height(v.lon, v.lat) * tall - 4 + up];
    const plate = (v.lat < TEAR ? south : north).under(foot[0] - X(lonAt(v.lat)));
    return { ...v, foot, plate: Math.min(plate, DEEP - 6) };
  });
  const magma = new Shape();
  const hot = hex(EARTH.magma);
  for (const v of vents) {
    const [x, y, z] = v.foot;
    const room = up - 16; // where magma collects before it rises, inside the crust
    // the way up: thin threads from the plate, one chamber, one pipe
    const ways: Array<[P3, P3, number]> = [[[x, y, room], [x, y, z + 22 * v.size], 1.5]];
    for (const d of [-26, 0, 26]) ways.push([[x + d, y, -v.plate], [x + d * 0.12, y, room], 1.1]);
    for (const [a, b, w] of ways)
      for (let i = 0; i < 12; i++) {
        const q = (k: number): P3 => { const f = k / 12; const bow = Math.sin(f * 9 + v.lat * 7) * 2.2 * Math.sin(f * Math.PI); return [a[0] + (b[0] - a[0]) * f ** 1.5 + bow, a[1], a[2] + (b[2] - a[2]) * f]; };
        const [p, r] = [q(i), q(i + 1)];
        const c = blend([190, 58, 24], hot, i / 12);
        magma.quad([p[0] - w, p[1], p[2]], [p[0] + w, p[1], p[2]], [r[0] + w, r[1], r[2]], [r[0] - w, r[1], r[2]], c);
      }
    for (let i = 0; i < 20; i++) {
      const q = (k: number): P3 => [x + 11 * Math.cos((k / 10) * Math.PI), y, room + 5.5 * Math.sin((k / 10) * Math.PI)];
      magma.tri([x, y, room], q(i), q(i + 1), hex('#FFC04D'), hot, hot);
    }
  }

  const facing = (out: Pt) => out[0] * cam.away[0] + out[1] * cam.away[1] > 0; // inner side of a far wall
  const parts: Part[] = [
    ...sc.walls.filter((v) => facing(v.out)).map((v) => ({ mesh: v.mesh })),
    ...(view.pitch > 0 ? [{ mesh: sc.floor }] : []),
    { mesh: slab.done(), live: true },
    { mesh: crust.done(), live: true, at: [0, 0, up] as P3 },
    { mesh: sc.land, tall, at: [0, 0, up] },
    ...vents.map((v) => ({ mesh: v.sure ? sc.cone.sure : sc.cone.idea, at: v.foot, tall: v.size })),
    { mesh: sc.sea, alpha: 0.64 },
    { mesh: magma.done(), live: true, through: true, alpha: 0.92 },
  ];
  solid(ctx, view, W, H, dpr, parts, 1800);

  // Depth marks on the edge of the box
  if (view.pitch > -8 && view.pitch < 50 && Math.cos(view.yaw * RAD) > 0.3)
    for (const z of [100, 200]) {
      const p: P3 = [east, 0, -z];
      path([p, [east - 14, 0, -z]], false);
      stroke('#6B3A1C', 1.4);
      const [a, b] = cam.to(p);
      if (a < W - 8) text(`${z} km`, [a + 5, b + 4], { size: 12, weight: 600, color: '#6B3A1C', must: false });
    }
  // Smoke
  for (const v of vents) {
    const [a, b] = cam.to([v.foot[0], v.foot[1], v.foot[2] + 26 * v.size]);
    const r = Math.max(5, 20 * cam.s) * v.size;
    ctx.beginPath();
    for (let i = 0; i < 4; i++) {
      const f = (((T * 1.1 + i / 4 + v.lat) % 1) + 1) % 1;
      ctx.moveTo(a + f * r * 1.5 + 4, b - r * 1.9 * f);
      ctx.arc(a + f * r * 1.5, b - r * 1.9 * f, 1.5 + f * r * 0.5, 0, Math.PI * 2);
    }
    fill('rgba(96,102,110,0.36)');
  }
  if (up > 4)
    for (const [a, b] of [[east, 0], [X(lonAt(sc.south)) + 130, 0]]) {
      path([[a, b, up - CRUST], [a, b, -CRUST]], false);
      stroke('#8F7A52', 1.4, [4, 4]);
    }

  // Names of the big parts
  const torn = flatNorth(T) - flatSouth(T);
  /** What happens to the plate right now. */
  const telling = torn > 0.35 ? (T < -1.5 || up > 20 ? 'tear' : '') : flatNorth(T) > 0.5 && torn < 0.05 && !vents.length ? 'flat' : '';
  const tx = X(lonAt(sc.south));
  const small = W < 560;
  const word = { weight: 650, size: 13 };
  text(en ? 'Pacific Ocean' : 'Océano Pacífico', cam.to([tx - (small ? 60 : 110), depth * 0.6, 0]), { ...word, color: '#174A66', align: 'center', must: false });
  const plate = cam.to([east - (small ? 150 : 210), 0, up - CRUST / 2 - 4]);
  if (!(telling && up < 20) && !(small && (telling || burst))) text(en ? 'South American plate' : 'Placa Suramericana', plate, { ...word, color: '#4A3A1C', align: 'center', must: !small });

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
  const named = cam.to([Math.max(west + 14, tx - (small ? 130 : 330)), 0, -thick - 19]);
  const rockX = cam.to([ra, 0, -rz])[0];
  // On a phone the rock passes right over the name, which then steps aside
  if (!small || rockX < named[0] - 12 || rockX > named[0] + 122) text(T < -23 ? (en ? 'Farallon plate →' : 'Placa Farallón →') : en ? 'Nazca plate →' : 'Placa de Nazca →', named, { ...word, color: '#3A2F28' });
  if (ra > west && Y(HERE) + northward > -60 && rz < DEEP) {
    const at: P3 = [ra, Math.max(0, Y(HERE) + Math.min(0, northward)), -rz];
    if (burst)
      for (const r of [17, 29, 42]) {
        ctx.beginPath();
        ctx.arc(...cam.to(at), r, 0, Math.PI * 2);
        stroke(`rgba(200,62,43,${17 / r})`, 2.6);
      }
    dot(at, 7, '#FFD166', '#741A10', 2.2);
    const [a, b] = cam.to(at);
    if (a > 0) text(en ? 'the rock of 2026' : 'la roca de 2026', burst ? [a + 47, b + 5] : [Math.max(a, 62), b > H - 60 ? b - 16 : b + 25], { color: '#741A10', align: burst ? 'left' : 'center' });
  }

  if (T > -2.6) {
    const city: P3 = [X(-75.6946), Y(4.8144), sc.height(-75.6946, 4.8144) * tall + up];
    dot(city, 5, '#131A22');
    const [a, b] = cam.to(city);
    path([city, [city[0], city[1], city[2] + 34]], false);
    stroke('#131A22', 1.4);
    text('Pereira', [a - 4, b - 36 * cam.s * cam.up[2] - 5], { align: 'center', size: 14.5 });
  }
  // Where the next picture looks closer
  if (frame > 0.02) {
    const [[x1], [x2]] = [xy(sc.block[0], 0), xy(sc.block[2], 0)];
    const [a, b] = [X(sc.block[0]), X(sc.block[0]) + (x2 - x1)];
    const back = Y(sc.block[3]);
    ctx.globalAlpha = frame;
    path([[a, 0, 0], [b, 0, 0], [b, 0, -150], [a, 0, -150]]);
    stroke('#fff', 3.6);
    stroke('#131A22', 1.8, [7, 4]);
    path([[a, 0, 0], [a, back, 0], [b, back, 0], [b, 0, 0]], false);
    stroke('#131A22', 1.2, [3, 4]);
    ctx.globalAlpha = 1;
  }
  if (up < 10) text(en ? 'hot mantle' : 'manto caliente', cam.to([east - (small ? 150 : 190), 0, -150]), { ...word, color: '#8A3D14', align: 'center', must: false });
  if (telling === 'tear') {
    const [a, b] = cam.to([X(lonAt(TEAR)) + 330, Y(TEAR), -along(curves.north, 330)[1]]);
    text(en ? 'the plate tears here' : 'aquí se rasga la placa', [a, b - 8], { color: '#3730A3', align: 'center' });
  } else if (telling === 'flat') {
    const [a, b] = cam.to([X(lonAt(6)) + 330, Y(6), -along(curves.north, 330)[1]]);
    text(en ? 'lies flat: no volcanoes above' : 'queda plana: sin volcanes encima', [a, b], { color: '#5B3413', align: 'center' });
  }
}
