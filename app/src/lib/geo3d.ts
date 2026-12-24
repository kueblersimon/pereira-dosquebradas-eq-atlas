import { LEVELS, LEVEL_NONE } from '../components/mapScales';
import type { AtlasData } from '../types/atlas';
import { camera, type P3, type View3D } from './view3d';
import { hex, pen } from './draw3d';
import { GROUND } from './ground';
import { Shape, once, solid, type Mesh, type Part } from './mesh3d';

/**
 * The hills around the two cities as a block: x is km east, y km north, z km up from 1,200 m above the sea.
 * Heights are measured and can be stretched. The block opens along 4.812° N to show what the studies say lies below.
 */
const MID_M = 1200;
const FLOOR_M = 60;
type Paint = 'rock' | 'damage';
/** Colours of the slice, also used by its legend. */
export const SLICE = { ash: '#C9702B', debris: '#E7B04C', layers: '#B9C48A', seafloor: '#7FA58C', magma: '#C58FA8', edge: '#3B3226', fault: '#B3261E' };
/** Main lines of the slice. Depths in metres: the published value or the middle of the published range. */
const DEBRIS: Array<[number, number, boolean]> = [[-75.84, 300, true], [-75.79, 300, true], [-75.756, 185, true], [-75.746, 55, true], [-75.726, 55, true], [-75.704, 190, false], [-75.684, 190, false], [-75.672, 15, true], [-75.6538, 6, true]];
/** Top of the old sea-floor lava: measured in the west (down to 991 m), only joined up from there to the airport ridge. */
const LAVA_TOP: Array<[number, number]> = [[-75.84, 991], [-75.8, 900], [-75.746, 55]];
const LEAN = 0.18; // how far a fault line moves east per km down, about 80 degrees. The published sketch shows them steep and leaning west

const straight = (l: ReadonlyArray<readonly [number, number, ...unknown[]]>, x: number) => {
  const at = l.findIndex((q) => q[0] >= x);
  const i = Math.max(1, at < 0 ? l.length - 1 : at);
  const [a, b] = [l[i - 1], l[i]];
  const k = Math.max(0, Math.min(1, (x - a[0]) / (b[0] - a[0])));
  return a[1] + (b[1] - a[1]) * k * k * (3 - 2 * k);
};

function build(data: AtlasData) {
  const g = data.relief.city;
  const u = data.underground;
  const { nx, ny, elevation_m: el } = g;
  const [w, s, e, n] = g.bounds;
  const kx = 111.32 * Math.cos((u.section.lat * Math.PI) / 180);
  const X = (lon: number) => (lon - w) * kx;
  const Y = (lat: number) => (lat - s) * 110.57;
  const lonOf = (x: number) => w + x / kx;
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
  const z = (m: number) => (m - MID_M) / 1000;
  const at = (i: number, j: number): P3 => [xs[i], ys[j], z(el[j * nx + i])];

  // Light from the north-west, as on printed relief maps
  const shade = (i: number, j: number) => {
    const h = (a: number, b: number) => el[Math.max(0, Math.min(ny - 1, b)) * nx + Math.max(0, Math.min(nx - 1, a))];
    const slope = h(i + 1, j) - h(i - 1, j) - (h(i, j + 1) - h(i, j - 1));
    return Math.max(0.58, Math.min(1.18, 0.96 + slope / 330));
  };
  const lights = Array.from({ length: nx * ny }, (_, k) => shade(k % nx, Math.floor(k / nx)));
  const tones = u.groups.map((k) => hex(k.color));
  const plain = hex('#D3CFC2');
  const half = (north: boolean, paint: Paint): Mesh => {
    const sh = new Shape();
    const [j0, j1] = north ? [row, ny - 1] : [0, row];
    for (let j = j0; j < j1; j++)
      for (let i = 0; i < nx - 1; i++) {
        const k = g.group[j * nx + i];
        const tone = paint === 'damage' || k < 0 ? plain : tones[k];
        const c = (a: number, b: number) => tone.map((v) => v * lights[b * nx + a]);
        sh.quad(at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1), c(i, j), c(i + 1, j), c(i + 1, j + 1), c(i, j + 1));
      }
    // Outer walls stay plain, because nobody has looked inside there
    const floor = z(FLOOR_M);
    const wall = (list: Array<[number, number]>, tone: string) => {
      for (let k = 1; k < list.length; k++) {
        const [a, b] = [at(...list[k - 1]), at(...list[k])];
        sh.quad(a, b, [b[0], b[1], floor], [a[0], a[1], floor], hex(tone));
      }
    };
    const along = (from: number, to: number, f: (v: number) => [number, number]) => Array.from({ length: to - from + 1 }, (_, v) => f(from + v));
    wall(along(j0, j1, (j) => [0, j]), '#C6BEAD');
    wall(along(j0, j1, (j) => [nx - 1, j]), '#BDB5A3');
    wall(along(0, nx - 1, (i) => [i, j0]), '#D3CCBD');
    wall(along(0, nx - 1, (i) => [i, j1]), '#CBC3B2');
    sh.quad([xs[0], ys[j0], floor], [xs[nx - 1], ys[j0], floor], [xs[nx - 1], ys[j1], floor], [xs[0], ys[j1], floor], hex('#B5AD9C'));
    return sh.done();
  };
  const squares = (north: boolean): Mesh => {
    const sh = new Shape();
    for (const f of data.allDamage.features) {
      const ring = (f.geometry!.coordinates as number[][][])[0];
      const [x0, x1, y0, y1] = [Math.min(...ring.map((p) => p[0])), Math.max(...ring.map((p) => p[0])), Math.min(...ring.map((p) => p[1])), Math.max(...ring.map((p) => p[1]))];
      if (x0 < w || x1 > e || y0 < s || y1 > n || north !== Y((y0 + y1) / 2) >= ys[row]) continue;
      const level = f.properties.level as number | null;
      const tone = hex(level === null ? LEVEL_NONE : LEVELS[level].color);
      const c = (a: number, b: number): P3 => {
        const [lon, lat] = [x0 + ((x1 - x0) * a) / 3, y0 + ((y1 - y0) * b) / 3];
        return [X(lon), Y(lat), z(height(lon, lat)) + 0.016];
      };
      for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) sh.quad(c(a, b), c(a + 1, b), c(a + 1, b + 1), c(a, b + 1), tone);
    }
    return sh.done();
  };
  const kept: Record<string, Mesh> = {};
  const get = (key: string, make: () => Mesh) => (kept[key] ??= make());

  const line = data.terrainTransect.points;
  const pins = GROUND.map((p) => {
    const spot = p.at;
    const [lon, lat] = 'lon' in spot ? [spot.lon, u.section.lat] : (([, a, b]) => [a, b])(line.reduce((a, b) => (Math.abs(b[0] - spot.km) < Math.abs(a[0] - spot.km) ? b : a)));
    return { ...p, x: X(lon), y: Y(lat), m: height(lon, lat) };
  });

  // Faults of the national map where they cross the slice
  const faults = data.activeFaults.features.filter((f) => f.properties.catalog === 'sgc_mapped' && f.geometry).flatMap((f) => {
    const parts = (f.geometry!.type === 'LineString' ? [f.geometry!.coordinates] : f.geometry!.coordinates) as number[][][];
    return parts.flatMap((l) => l.slice(1).flatMap((b, i) => {
      const a = l[i];
      if ((a[1] - u.section.lat) * (b[1] - u.section.lat) >= 0) return [];
      const lon = a[0] + ((b[0] - a[0]) * (u.section.lat - a[1])) / (b[1] - a[1]);
      return lon > w && lon < e ? [{ x: X(lon), en: String(f.properties.name), es: String(f.properties.name_es) }] : [];
    }));
  });
  const surface = xs.map((x, i): [number, number] => [x, el[row * nx + i]]);
  const debris = (x: number) => straight(DEBRIS, lonOf(x));
  const lava = (x: number) => Math.max(straight(LAVA_TOP, lonOf(x)), debris(x));
  return {
    xs, ys, row, X, Y, height, pins, faults, surface, debris, lava,
    land: (north: boolean, paint: Paint) => get(`${north}${paint}`, () => half(north, paint)),
    squares: (north: boolean) => get(`sq${north}`, () => squares(north)),
    debrisTo: X(-75.6538),
    layersTo: X(-75.746),
    magmaFrom: X(u.section.rock_from),
    anchors: u.section.anchors.map((a) => ({ x: X((Math.max(a.from, w) + a.to) / 2), low: a.low, high: a.high })),
    names: [
      { en: 'Pereira', es: 'Pereira', x: X(-75.6946), y: Y(4.8144), m: height(-75.6946, 4.8144) },
      { en: 'Dosquebradas', es: 'Dosquebradas', x: X(-75.672), y: Y(4.838), m: height(-75.672, 4.838) },
    ],
  };
}
export const buildGeo = once(build);
export type GeoScene = ReturnType<typeof build>;

/** Kilometres above the middle of the block for a height in metres, after stretching. */
export const lifted = (m: number, stretch: number) => ((m - MID_M) / 1000) * stretch;

export const geoHome = (W: number): View3D => (W < 560
  ? { yaw: -22, pitch: 27, zoom: 12.5, focus: [20, 9.4, 0.3] }
  : { yaw: -22, pitch: 27, zoom: W > 900 ? 11 : 9.4, focus: [16, 9.6, 0] });
/** Close to the two cities, where the damage squares are large enough to see. */
export const cityHome = (W: number): View3D => ({ yaw: -16, pitch: 46, zoom: W < 560 ? 21 : 23, focus: [22.5, 7.5, 0.8] });
/** Straight onto the slice, like a drawing in a textbook. */
export const sliceHome = (W: number, H: number): View3D => {
  const s = Math.min(W / 290, H / 240);
  const wide = W < 560 ? 19 : 32.5;
  return { yaw: 0, pitch: 0, zoom: (W - (W < 560 ? 40 : 76)) / wide / s, focus: [W < 560 ? 17 : 14.7, 10, W < 560 ? -0.6 : -0.5] };
};
export const GEO_LIMITS = { zoom: [0.55, 9] as [number, number], box: [[-4, 35], [-4, 26], [-6, 8]] as [[number, number], [number, number], [number, number]] };

export interface GeoOptions {
  view: View3D;
  W: number;
  H: number;
  dpr: number;
  stretch: number;
  /** 0 = coloured by rock, 1 = by damage. */
  damage: number;
  /** 0 = closed, 1 = the southern half has gone. */
  open: number;
  picked: string | null;
  en: boolean;
}

/** Seen from the side of the slice and almost level: then it reads like a printed cross-section. */
const isFlat = (v: View3D) => Math.abs(v.yaw) < 9 && Math.abs(v.pitch) < 9;

export function drawGeo(ctx: CanvasRenderingContext2D, sc: GeoScene, { view, W, H, dpr, stretch, damage, open, picked, en }: GeoOptions) {
  const cam = camera(view, W, H);
  const tools = pen(ctx, cam, W);
  const { stroke, fill, text } = tools;
  const flat = isFlat(view);
  const tall = { tall: stretch, tallBelow: stretch };
  const parts: Part[] = [];
  const south = { ...tall, at: [0, -7 * open, 0] as P3 };
  if (damage < 1) {
    parts.push({ mesh: sc.land(true, 'rock'), ...tall });
    if (open < 1) parts.push({ mesh: sc.land(false, 'rock'), ...south, alpha: 1 - open });
  }
  if (damage > 0) {
    parts.push({ mesh: sc.land(true, 'damage'), ...tall, alpha: damage }, { mesh: sc.squares(true), ...tall, alpha: damage });
    if (open < 1) parts.push({ mesh: sc.land(false, 'damage'), ...south, alpha: damage * (1 - open) }, { mesh: sc.squares(false), ...south, alpha: damage * (1 - open) });
  }
  solid(ctx, view, W, H, dpr, parts, 90);

  const y = sc.ys[sc.row];
  if (open > 0.4 && Math.cos((view.yaw * Math.PI) / 180) > 0.05 && view.pitch > -50) {
    ctx.save();
    ctx.globalAlpha = Math.min(1, (open - 0.4) / 0.5);
    drawSlice(ctx, sc, (x, m) => cam.to([x, y, lifted(m, stretch)]), tools, { px: cam.s, names: cam.s * stretch > 26 && view.pitch < 60, flat, en, W, H });
    ctx.restore();
  }

  if (flat && open > 0.5) {
    axis(ctx, sc, cam.to, cam.s, stretch, { W, H, en }, tools);
    return;
  }
  const gone = (q: number) => open > 0.5 && q < y - 0.05;
  const spots = picked === null ? [] : pinSpots(sc, view, W, H, stretch);
  for (const [i, { p, x, y: foot, top }] of spots.entries()) {
    const on = p.id === picked;
    const away = gone(p.y);
    ctx.globalAlpha = away ? 0.55 : 1;
    ctx.beginPath();
    ctx.moveTo(x, foot);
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
  if (picked === null)
    for (const q of sc.names) {
      const [a, b] = cam.to([q.x, q.y, lifted(q.m, stretch)]);
      ctx.beginPath();
      ctx.moveTo(a, b);
      ctx.lineTo(a, b - 26);
      stroke('#131A22', 1.4);
      text(q[en ? 'en' : 'es'], [a, b - 31], { align: 'center', size: 14.5 });
    }
  const [a, b] = cam.to([0, open > 0.5 ? y : 0, lifted(FLOOR_M, stretch)]);
  if (a > -40 && Math.abs(view.yaw) < 80) text(en ? 'West' : 'Oeste', [Math.max(10, a), Math.min(H - 10, b + 18)], { color: '#526071', weight: 600, must: false });
}

type Tools = ReturnType<typeof pen>;
type Spot = [number, number];

/** The cross-section itself: outlined layers, faults and depth marks. `to` turns km east and metres above the sea into a point of the picture. */
function drawSlice(ctx: CanvasRenderingContext2D, sc: GeoScene, to: (x: number, m: number) => Spot, { fill, stroke, text }: Tools, o: { px: number; names: boolean; flat: boolean; en: boolean; W: number; H: number }) {
  const { surface, debris, lava } = sc;
  const [first, last] = [surface[0][0], surface[surface.length - 1][0]];
  const top = (x: number) => {
    const k = Math.max(0, Math.min(surface.length - 1.001, ((x - first) / (last - first)) * (surface.length - 1)));
    const i = Math.floor(k);
    return surface[i][1] + (surface[i + 1][1] - surface[i][1]) * (k - i);
  };
  const range = (from: number, to_: number) => Array.from({ length: 121 }, (_, i) => from + ((to_ - from) * i) / 120);
  const area = (list: Spot[]) => {
    ctx.beginPath();
    list.forEach(([a, b], i) => (i ? ctx.lineTo(a, b) : ctx.moveTo(a, b)));
    ctx.closePath();
  };
  const line = (list: Spot[]) => {
    ctx.beginPath();
    list.forEach(([a, b], i) => (i ? ctx.lineTo(a, b) : ctx.moveTo(a, b)));
  };
  const under = (from: number, to_: number, upper: (x: number) => number, lower: (x: number) => number): Spot[] => [...range(from, to_).map((x) => to(x, upper(x))), ...range(from, to_).reverse().map((x) => to(x, lower(x)))];
  const deep = () => FLOOR_M;
  const thin = Math.max(0.8, Math.min(1.8, o.px / 22));

  // Oldest first: sea-floor lava, the magma that rose into it, layered rock, volcanic debris, ash
  area(under(first, last, top, deep));
  fill(SLICE.seafloor);
  ctx.save();
  ctx.clip();
  // a pattern of short waves, as geologists draw lava
  ctx.beginPath();
  for (let m = 120, r = 0; m < 1500; m += 135, r++)
    for (let x = first + (r % 2) * 0.6 + 0.3; x < last; x += 1.2) {
      const [a, b] = to(x, m);
      const w = 0.34 * o.px;
      ctx.moveTo(a - w, b);
      ctx.quadraticCurveTo(a - w / 2, b - w * 0.55, a, b);
      ctx.quadraticCurveTo(a + w / 2, b + w * 0.55, a + w, b);
    }
  stroke('rgba(36,70,52,0.28)', 1);
  ctx.restore();
  const magma: Spot[] = [...range(sc.magmaFrom, last).map((x) => to(x, top(x))), to(last, FLOOR_M), to(sc.magmaFrom + 0.7, FLOOR_M)];
  area(magma);
  fill(SLICE.magma);
  ctx.save();
  ctx.clip();
  ctx.beginPath();
  for (let m = 100, r = 0; m < 2200; m += 110, r++)
    for (let x = sc.magmaFrom + (r % 2) * 0.45; x < last; x += 0.9) {
      const [a, b] = to(x, m);
      const w = Math.max(1.6, 0.07 * o.px);
      ctx.moveTo(a - w, b);
      ctx.lineTo(a + w, b);
      ctx.moveTo(a, b - w);
      ctx.lineTo(a, b + w);
    }
  stroke('rgba(93,39,67,0.35)', 1);
  ctx.restore();
  line([to(sc.magmaFrom, top(sc.magmaFrom)), to(sc.magmaFrom + 0.7, FLOOR_M)]);
  stroke(SLICE.edge, thin * 1.2, [6, 4]);

  const layered = under(first, sc.layersTo, (x) => top(x) - debris(x), (x) => top(x) - lava(x));
  area(layered);
  fill(SLICE.layers);
  ctx.save();
  ctx.clip();
  for (let k = 1; k < 7; k++) {
    line(range(first, sc.layersTo).map((x) => to(x, top(x) - debris(x) - ((lava(x) - debris(x)) * k) / 7)));
    stroke('rgba(88,98,48,0.45)', 1);
  }
  ctx.restore();
  line(range(first, sc.layersTo).map((x) => to(x, top(x) - lava(x))));
  stroke(SLICE.edge, thin * 1.2, [6, 4]);

  area(under(first, sc.debrisTo, top, (x) => top(x) - debris(x)));
  fill(SLICE.debris);
  ctx.save();
  ctx.clip();
  ctx.beginPath();
  for (let d = 24, r = 0; d < 320; d += 42, r++)
    for (let x = first + ((r * 0.37) % 0.6); x < sc.debrisTo; x += 0.6) {
      const [a, b] = to(x, top(x) - d);
      const w = Math.max(1, (0.045 + 0.03 * ((r * 7 + Math.round(x * 5)) % 3)) * o.px);
      ctx.moveTo(a + w, b);
      ctx.ellipse(a, b, w, w * 0.62, 0, 0, Math.PI * 2);
    }
  fill('rgba(120,78,16,0.30)');
  ctx.restore();
  // solid where a depth is published, dashed where we only join the places up
  const spans: Array<[number, number, boolean]> = [[-75.84, -75.79, true], [-75.79, -75.758, false], [-75.758, -75.754, true], [-75.754, -75.746, false], [-75.746, -75.726, true], [-75.726, -75.672, false], [-75.672, -75.659, true], [-75.659, -75.6538, false]];
  for (const [a, b, known] of spans) {
    line(range(sc.X(a), sc.X(b)).map((x) => to(x, top(x) - debris(x))));
    stroke(SLICE.edge, thin * 1.5, known ? [] : [5, 4]);
  }
  line(range(sc.X(-75.776), sc.X(-75.663)).map((x) => to(x, top(x) - 14)));
  stroke(SLICE.ash, Math.max(3, o.px * 0.06));
  line(surface.map(([x, m]) => to(x, m)));
  stroke(SLICE.edge, thin * 1.6);
  line([to(first, top(first)), to(first, FLOOR_M), to(last, FLOOR_M), to(last, top(last))]);
  stroke(SLICE.edge, thin * 1.6);

  // Faults: known at the surface, their way down is not
  for (const f of sc.faults) {
    const from = top(f.x) - (f.x < sc.debrisTo ? debris(f.x) : 0);
    line([to(f.x, top(f.x)), to(f.x + ((top(f.x) - from) / 1000) * LEAN, from)]);
    stroke(SLICE.fault, 1.2, [2, 4]);
    const end = 260;
    line([to(f.x + ((top(f.x) - from) / 1000) * LEAN, from), to(f.x + ((top(f.x) - end) / 1000) * LEAN, end)]);
    stroke('rgba(255,255,255,0.75)', 4.4);
    stroke(SLICE.fault, 2.2);
    const [a, b] = to(f.x + ((top(f.x) - end) / 1000) * LEAN, end);
    text('?', [a, b + 13], { align: 'center', size: 13, color: SLICE.fault });
  }
  if (!o.names) return;
  // The published range at each place that was looked at
  for (const a of sc.anchors) {
    const [m, up] = [top(a.x), to(a.x, top(a.x) - a.low)];
    const low = to(a.x, m - (a.high ?? a.low + 260));
    if (Math.abs(low[1] - up[1]) < 9) continue;
    line([up, low]);
    stroke('#fff', 5);
    stroke('#131A22', 2);
    line([[up[0] - 5, up[1]], [up[0] + 5, up[1]]]);
    stroke('#131A22', 2);
    if (a.high === null) text('?', [low[0], low[1] + 13], { align: 'center', size: 16 });
    else {
      line([[low[0] - 5, low[1]], [low[0] + 5, low[1]]]);
      stroke('#131A22', 2);
    }
  }
  const say = (str: string, lon: number, m: number, color: string) => {
    const [a, b] = to(sc.X(lon), m);
    if (a > 40 && a < o.W - 40 && b < o.H - 8) text(str, [a, b], { color, align: 'center', size: o.W < 560 ? 12.5 : 13.5, must: false });
  };
  const small = o.W < 560;
  say(o.en ? 'Volcanic debris' : 'Escombros volcánicos', small ? -75.772 : -75.806, small ? 1120 : 985, '#5B3B08');
  say(o.en ? 'Layers of clay and sandstone' : 'Capas de arcilla y arenisca', small ? -75.775 : -75.807, small ? 810 : 610, '#3F4A1C');
  say(o.en ? 'Old sea-floor lava' : 'Lava antigua del fondo del mar', small ? -75.715 : -75.722, 620, '#1C3A2B');
  say(o.en ? 'Cooled magma' : 'Magma enfriado', small ? -75.642 : -75.63, 1080, '#5D2743');
}

/** Height scale, distance scale and names on top, as in a printed cross-section. */
function axis(ctx: CanvasRenderingContext2D, sc: GeoScene, to: (p: P3) => Spot, px: number, stretch: number, { W, H, en }: { W: number; H: number; en: boolean }, { stroke, text }: Tools) {
  const y = sc.ys[sc.row];
  const left = Math.max(0, to([0, y, 0])[0]);
  for (let m = 500; m <= 2000; m += 500) {
    const b = to([0, y, lifted(m, stretch)])[1];
    if (b < 12 || b > H - 8) continue;
    ctx.beginPath();
    ctx.moveTo(left - 7, b);
    ctx.lineTo(left + 1, b);
    stroke('#131A22', 1.4);
    text(`${m.toLocaleString(en ? 'en-US' : 'es-CO')}${m === 2000 || W >= 560 ? ' m' : ''}`, [left - 9, b + 4], { align: 'right', size: 12, weight: 600 });
  }
  // Names stand on their place, one row higher as long as another name is in the way
  const inside = sc.pins.filter((p) => Math.abs(p.y - y) < 0.9).sort((a, b) => a.x - b.x);
  for (const p of inside) {
    const [a, b] = to([p.x, y, lifted(p.m, stretch)]);
    if (a < 10 || a > W - 10) continue;
    const name = p.name[en ? 'en' : 'es'];
    let up = b - 24;
    while (up > 34 && !text(name, [a, up], { align: 'center', size: 13, must: false })) up -= 18;
    ctx.beginPath();
    ctx.moveTo(a, b - 1);
    ctx.lineTo(a, up + 4);
    stroke('#131A22', 1.4);
  }
  for (const f of sc.faults) {
    const [a] = to([f.x, y, 0]);
    const b = to([f.x + ((1300 - 260) / 1000) * LEAN, y, lifted(60, stretch)])[1];
    if (a > 20 && a < W - 20 && W >= 560) text(f[en ? 'en' : 'es'].replace(/ Fault| fault|Falla de |Falla /g, ''), [a, b + 15], { align: 'center', size: 11.5, weight: 600, color: SLICE.fault, must: false });
  }
  const km = W < 560 ? 2 : 5;
  const [bx, by] = [Math.max(left, 14), H - 14];
  ctx.beginPath();
  ctx.moveTo(bx, by - 5);
  ctx.lineTo(bx, by);
  ctx.lineTo(bx + km * px, by);
  ctx.lineTo(bx + km * px, by - 5);
  stroke('#131A22', 1.8);
  text(`${km} km`, [bx + (km * px) / 2, by - 6], { align: 'center', size: 12, weight: 600 });
  text(en ? 'West' : 'Oeste', [Math.max(left + 4, 10), 18], { size: 13, color: '#526071' });
  text(en ? 'East' : 'Este', [W - 64, 18], { size: 13, color: '#526071', align: 'right' });
  text(stretch === 1 ? (en ? 'true height' : 'altura real') : en ? `heights × ${Math.round(stretch)}` : `alturas × ${Math.round(stretch)}`, [bx + km * px + 14, by], { size: 12, weight: 600, color: '#526071' });
}

/** Where the pins stand on the screen. Pins of close neighbours get a longer needle so that no number hides another. */
const pinSpots = (sc: GeoScene, view: View3D, W: number, H: number, stretch: number) => {
  const cam = camera(view, W, H);
  const heads: Spot[] = [];
  return sc.pins.map((p) => {
    const [x, y] = cam.to([p.x, p.y, lifted(p.m, stretch)]);
    let top = y - 30;
    for (let k = 0; k < 6 && heads.some(([a, b]) => Math.hypot(a - x, b - top) < 25); k++) top -= 14;
    heads.push([x, top]);
    return { p, x, y, top };
  });
};

/** Which pin lies under a tap. */
export function pickPin(sc: GeoScene, view: View3D, W: number, H: number, stretch: number, x: number, y: number) {
  let best = { d: 26, id: null as string | null };
  if (isFlat(view)) return null;
  for (const q of pinSpots(sc, view, W, H, stretch)) {
    const d = Math.min(Math.hypot(q.x - x, q.top - y), Math.hypot(q.x - x, q.y - y));
    if (d < best.d) best = { d, id: q.p.id };
  }
  return best.id;
}
