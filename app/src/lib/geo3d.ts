import { RATE_STEPS, stepColor } from '../components/mapScales';
import type { AtlasData } from '../types/atlas';
import { camera, type P3, type View3D } from './block3d';
import { hex, lit, pen } from './draw3d';
import { GROUND } from './ground';

/**
 * The hills around the two cities as a block: x is km east, y km north, z km up from 1,200 m above the sea.
 * Heights are measured and can be stretched. The block opens along 4.812° N to show what the studies say lies below.
 */
const MID_M = 1200;
const FLOOR_M = 250;
/** How far the drawing fades where the source gives no lower limit. A drawing choice, not a measurement. */
const OPEN_M = 420;
const ROCK = '#8FA398';
const INTRUSION = '#C48AA6';
const WALL = hex('#D3CCBD');
export const GEO_COLORS = { rock: ROCK, magma: INTRUSION, /** buildings stand here, no survey looked */ unchecked: '#8C9DB0' };
export type Paint = 'rock' | 'damage';

export function buildGeo(data: AtlasData) {
  const g = data.relief.city;
  const u = data.underground;
  const { nx, ny, elevation_m: el } = g;
  const [w, s, e, n] = g.bounds;
  const kx = 111.32 * Math.cos((u.section.lat * Math.PI) / 180);
  const X = (lon: number) => (lon - w) * kx;
  const Y = (lat: number) => (lat - s) * 110.57;
  const xs = Array.from({ length: nx }, (_, i) => X(w + ((e - w) * i) / (nx - 1)));
  const ys = Array.from({ length: ny }, (_, j) => Y(s + ((n - s) * j) / (ny - 1)));
  const height = (lon: number, lat: number) => {
    const [p, q] = [((lon - w) / (e - w)) * (nx - 1), ((lat - s) / (n - s)) * (ny - 1)];
    const [i, j] = [Math.max(0, Math.min(nx - 2, Math.floor(p))), Math.max(0, Math.min(ny - 2, Math.floor(q)))];
    const [a, b] = [p - i, q - j];
    return (el[j * nx + i] * (1 - a) + el[j * nx + i + 1] * a) * (1 - b) + (el[(j + 1) * nx + i] * (1 - a) + el[(j + 1) * nx + i + 1] * a) * b;
  };
  /** Row of the grid the block opens along. */
  const row = Math.round(((u.section.lat - s) / (n - s)) * (ny - 1));

  // Range for the base of the debris: from the sources at the anchors, straight lines in between
  const nodes = [
    ...u.section.anchors.flatMap((a) => [a.from, a.to].map((lon) => ({ x: X(lon), low: a.low, high: a.high ?? OPEN_M }))),
    { x: X(u.section.rock_from), low: 0, high: 0 },
  ];
  const base = (x: number, k: number) => {
    const i = Math.max(1, nodes.findIndex((q) => q.x >= x));
    const [p, q] = [nodes[i - 1], nodes[i]];
    const f = Math.max(0, Math.min(1, (x - p.x) / (q.x - p.x || 1)));
    const at = (o: typeof p) => o.low + (o.high - o.low) * k;
    return at(p) + (at(q) - at(p)) * f;
  };

  const line = data.terrainTransect.points;
  const pins = GROUND.map((p) => {
    const at = p.at;
    const [lon, lat] = 'lon' in at ? [at.lon, u.section.lat] : (([, a, b]) => [a, b])(line.reduce((a, b) => (Math.abs(b[0] - at.km) < Math.abs(a[0] - at.km) ? b : a)));
    return { ...p, x: X(lon), y: Y(lat), m: height(lon, lat) };
  });
  const damage = data.wideDamage.features.flatMap((f) => {
    const ring = (f.geometry!.coordinates as number[][][])[0].slice(0, 4);
    const p = f.properties;
    if (ring.some(([a, b]) => a < w || a > e || b < s || b > n)) return [];
    return [{ c: ring.map(([a, b]) => [X(a), Y(b), height(a, b)] as P3), color: p.assessed ? stepColor(RATE_STEPS, Number(p.per_1000)) : GEO_COLORS.unchecked }];
  });
  return {
    xs, ys, el, nx, ny, row, group: g.group, base, pins, damage, height, X, Y,
    colors: u.groups.map((k) => hex(k.color)),
    flow: u.groups.find((k) => k.id === 'flow')!.color,
    strips: u.section.strips.map((k) => ({ from: X(k.from), to: X(k.to), color: u.groups.find((q) => q.id === k.group)?.color ?? '#999' })),
    rockFrom: X(u.section.rock_from),
    names: [
      { en: 'Pereira', es: 'Pereira', x: X(-75.6946), y: Y(4.8144), m: height(-75.6946, 4.8144) },
      { en: 'Dosquebradas', es: 'Dosquebradas', x: X(-75.672), y: Y(4.838), m: height(-75.672, 4.838) },
    ],
  };
}
export type GeoScene = ReturnType<typeof buildGeo>;

/** Kilometres above the middle of the block for a height in metres, after stretching. */
export const lifted = (m: number, stretch: number) => ((m - MID_M) / 1000) * stretch;

export const geoHome = (W: number): View3D => (W < 560
  ? { yaw: -22, pitch: 27, zoom: 13.5, focus: [22, 6.4, 0.1] }
  : { yaw: -22, pitch: 27, zoom: W > 900 ? 12 : 9.4, focus: [16, 6.6, -0.6] });

/** Close to the two cities, where the damage squares are large enough to see. */
export const cityHome = (W: number): View3D => ({ yaw: -16, pitch: 42, zoom: W < 560 ? 34 : 30, focus: [24, 5.9, 0.2] });

interface Bake { view: View3D; W: number; H: number; stretch: number; paint: Paint; step: number }

/** Half of the block. `north` is the part that stays and carries the drawn slice; the other half slides away. */
export function drawHalf(ctx: CanvasRenderingContext2D, sc: GeoScene, north: boolean, { view, W, H, stretch, paint, step }: Bake) {
  const cam = camera(view, W, H);
  const { path, fill, stroke } = pen(ctx, cam, W);
  const { xs, ys, el, nx, ny, row } = sc;
  const z = (m: number) => lifted(m, stretch);
  const at = (i: number, j: number): P3 => [xs[i], ys[j], z(el[j * nx + i])];
  const [j0, j1] = north ? [row, ny - 1] : [0, row];
  const every = (from: number, to: number) => {
    const list = [];
    for (let k = from; k < to; k += step) list.push(k);
    return [...list, to];
  };
  const [is, js] = [every(0, nx - 1), every(j0, j1)];

  const items: Array<{ d: number; c: P3[]; color: string }> = [];
  for (let b = 0; b < js.length - 1; b++)
    for (let a = 0; a < is.length - 1; a++) {
      const c = [at(is[a], js[b]), at(is[a + 1], js[b]), at(is[a + 1], js[b + 1]), at(is[a], js[b + 1])];
      // light from the north-west, as on printed relief maps
      const slope = (el[js[b] * nx + is[a + 1]] - el[js[b] * nx + is[a]] - (el[js[b + 1] * nx + is[a]] - el[js[b] * nx + is[a]])) / step;
      const g = sc.group[js[b] * nx + is[a]];
      const tone = paint === 'damage' || g < 0 ? hex('#CFCBBE') : sc.colors[g];
      items.push({ d: cam.far(c[0]) + cam.far(c[2]), c, color: lit(tone, Math.max(0.62, Math.min(1.16, 0.95 + slope / 190))) });
    }
  if (paint === 'damage')
    for (const q of sc.damage) {
      const y = (q.c[0][1] + q.c[2][1]) / 2;
      if (north !== y >= ys[row]) continue;
      const c = q.c.map(([a, b, m]): P3 => [a, b, z(m) + 0.03]);
      items.push({ d: cam.far(c[0]) + cam.far(c[2]) - 0.35, c, color: q.color });
    }
  items.sort((p, q) => q.d - p.d);
  for (const { c, color } of items) {
    path(c);
    fill(color);
    stroke(color, 0.7);
  }

  // Outer walls stay plain, because nobody has looked inside there
  const floor = z(FLOOR_M);
  const side = view.yaw < 0 ? nx - 1 : 0;
  path([...js.map((j) => at(side, j)), [xs[side], ys[j1], floor], [xs[side], ys[j0], floor]]);
  fill(lit(WALL, 0.88));
  const front = is.map((i) => at(i, j0));
  const [w, e] = [xs[0], xs[nx - 1]];
  if (!north) {
    path([...front, [e, ys[0], floor], [w, ys[0], floor]]);
    fill(lit(WALL, 1));
    return;
  }

  // The slice
  const y = ys[row];
  const down = (list: P3[], low: (p: P3) => number): P3[] => [...list, ...[...list].reverse().map((p): P3 => [p[0], y, low(p)])];
  path(down(front, () => floor));
  fill(ROCK);
  const cover = front.filter((p) => p[0] <= sc.rockFrom);
  path(down(front.filter((p) => p[0] >= sc.rockFrom), () => floor));
  fill(INTRUSION);
  for (let k = 0; k <= 9; k++) {
    path(down(cover, (p) => p[2] - (sc.base(p[0], k / 9) / 1000) * stretch));
    ctx.globalAlpha = k === 0 ? 1 : 0.2;
    fill(sc.flow);
    ctx.globalAlpha = 1;
  }
  for (const k of sc.strips) {
    path(front.filter((p) => p[0] >= k.from - 0.12 && p[0] <= k.to + 0.12), false);
    stroke(k.color, 4);
  }
  path(front, false);
  stroke('#3B3226', 1.3);
}

export interface GeoOptions {
  view: View3D;
  W: number;
  H: number;
  stretch: number;
  /** 0 = closed, 1 = the southern half has gone. */
  open: number;
  north: HTMLCanvasElement;
  south: HTMLCanvasElement | null;
  picked: string | null;
  en: boolean;
}

/** Where the pins stand on the screen. Pins of close neighbours get a longer needle so that no number hides another. */
const pinSpots = (sc: GeoScene, view: View3D, W: number, H: number, stretch: number) => {
  const cam = camera(view, W, H);
  const heads: Array<[number, number]> = [];
  return sc.pins.map((p) => {
    const [x, y] = cam.to(pinAt(sc, p, stretch));
    let top = y - LINE;
    for (let k = 0; k < 6 && heads.some(([a, b]) => Math.hypot(a - x, b - top) < 25); k++) top -= 14;
    heads.push([x, top]);
    return { p, x, y, top };
  });
};
const pinAt = (sc: GeoScene, p: GeoScene['pins'][number], stretch: number): P3 => [p.x, p.y, lifted(p.m, stretch)];
const LINE = 30;

export function drawGeo(ctx: CanvasRenderingContext2D, sc: GeoScene, { view, W, H, stretch, open, north, south, picked, en }: GeoOptions) {
  const cam = camera(view, W, H);
  const { stroke, fill, text } = pen(ctx, cam, W);
  ctx.drawImage(north, 0, 0, W, H);
  if (open > 0.5) {
    const y = sc.ys[sc.row];
    const say = (str: string, lon: number, m: number, o: Parameters<typeof text>[2]) => {
      const p = cam.to([sc.X(lon), y, lifted(m, stretch)]);
      if (p[0] > 60 && p[0] < W - 30) text(str, p, { align: 'center', ...o });
    };
    ctx.globalAlpha = open * 2 - 1;
    if (stretch > 2.5) {
      say(en ? 'Old volcanic debris, firm' : 'Escombros volcánicos, firmes', W < 560 ? -75.765 : -75.845, W < 560 ? 1010 : 930, { color: '#4A3510', must: false });
      say(en ? 'Older, harder rock' : 'Roca más antigua y dura', W < 560 ? -75.74 : -75.8, 420, { color: '#24332C', must: false });
      say(en ? 'Cooled magma' : 'Magma enfriado', -75.637, 900, { color: '#5D2743', must: false });
      for (const [lon, m] of [[-75.694, 1010], [-75.776, 800]]) say('?', lon, m, { size: 20 });
    }
    ctx.globalAlpha = 1;
  }
  if (south && open < 1) {
    const [a, b] = [cam.to([0, 0, 0]), cam.to([0, -4 * open, 0])];
    ctx.globalAlpha = 1 - open;
    ctx.drawImage(south, b[0] - a[0], b[1] - a[1], W, H);
    ctx.globalAlpha = 1;
  }

  const gone = (y: number) => open > 0.5 && y < sc.ys[sc.row] - 0.05;
  const spots = picked === null ? [] : pinSpots(sc, view, W, H, stretch);
  for (const [i, { p, x, y, top }] of spots.entries()) {
    const on = p.id === picked;
    const away = gone(p.y);
    ctx.globalAlpha = away ? 0.55 : 1;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x, top);
    stroke('#131A22', on ? 2 : 1.3, away ? [3, 3] : []);
    ctx.globalAlpha = 1;
    ctx.beginPath();
    ctx.arc(x, top, on ? 13 : 11, 0, Math.PI * 2);
    fill(on ? '#131A22' : away ? '#EDEAE2' : '#fff');
    stroke(away && !on ? '#64748B' : '#131A22', 1.5);
    ctx.font = '700 13px "IBM Plex Sans", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = on ? '#fff' : '#131A22';
    ctx.fillText(String(i + 1), x, top + 4.5);
  }
  const chosen = spots.find(({ p }) => p.id === picked);
  if (chosen) text(chosen.p.name[en ? 'en' : 'es'], [chosen.x, chosen.top - 19], { align: 'center', size: 14.5 });
  if (picked === null) for (const q of sc.names) text(q[en ? 'en' : 'es'], cam.to([q.x, q.y, lifted(q.m, stretch) + 2.4]), { align: 'center', size: 14.5 });
  const [a, b] = cam.to([0, sc.ys[sc.row], lifted(FLOOR_M, stretch)]);
  if (a > -40) text(en ? 'West' : 'Oeste', [Math.max(10, a), Math.min(H - 10, b + 18)], { color: '#526071', weight: 600, must: false });
}

/** Which pin lies under a tap. */
export function pickPin(sc: GeoScene, view: View3D, W: number, H: number, stretch: number, x: number, y: number) {
  let best = { d: 26, id: null as string | null };
  for (const q of pinSpots(sc, view, W, H, stretch)) {
    const d = Math.min(Math.hypot(q.x - x, q.top - y), Math.hypot(q.x - x, q.y - y));
    if (d < best.d) best = { d, id: q.p.id };
  }
  return best.id;
}
