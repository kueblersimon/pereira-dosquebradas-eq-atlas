import type { AtlasData, GeoFeature, Underground } from '../types/atlas';
import { ease, hex } from './draw3d';
import { PLACES } from './places';
import { STATION_IDS, buildStations, drawStations, drawSpheres, MEET_TO } from './locate';
import { Shape, once, solid } from './mesh3d';
import { camera, type P3, type View3D } from './view3d';
import { P_SPEED_KM_S, S_SPEED_KM_S, surfaceRadius } from './waves';

export const FLOOR_KM = 150;
export const RELIEF_X = 3;
export const PEREIRA: [number, number] = [-75.6946, 4.8144];
/** Latitude of the plate tear in Syracuse et al. (2016) and Seccia (2012), both "at 5° N". */
export const TEAR_LAT = 5;
/** How far the soft cloud reaches around the modelled sheet. Our own choice, about the error of the positions. */
export const CLOUD_KM = 10;
const LAT0 = 4.65;
const LON0 = -76.15;
export const KX = 111.32 * Math.cos((LAT0 * Math.PI) / 180);
export const KY = 110.57;

export const SLIP_RAMP: Array<[number, string]> = [
  [3, '#7A1022'],
  [2, '#B92A2A'],
  [1, '#E4633A'],
  [0.3, '#F6B25C'],
];
export const COLORS = { fault: '#4A2C17', sgc: '#A07C5B', plate: '#6E5F55', tear: '#4F46E5', before: '#0E6BA8', beforeShallow: '#6E543A', after: '#0F9D76', p: '#0E6BA8', s: '#C83E2B', crust: '#8A7054' };

export type Surface = 'rock' | 'plain' | 'off';
export type LayerId = 'waves' | 'break' | 'cloud' | 'plane2' | 'plate' | 'tear' | 'before' | 'after' | 'faults' | 'sgc' | 'crust' | 'names';
export const xy = (lon: number, lat: number): [number, number] => [(lon - LON0) * KX, (lat - LAT0) * KY];


/** Cuts a line exactly at the edge of the block. `record` marks the ends that are the end of the source's own line. */
function clipLine(coords: number[][], b: number[]) {
  const out: Array<{ pts: Array<[number, number]>; record: Array<[number, number]> }> = [];
  let cur: Array<[number, number]> = [];
  const close = () => {
    if (cur.length > 1) out.push({ pts: cur, record: [] });
    cur = [];
  };
  for (let i = 1; i < coords.length; i++) {
    const [[x0, y0], [x1, y1]] = [coords[i - 1], coords[i]];
    let [t0, t1] = [0, 1];
    for (const [p, q] of [[x0 - x1, x0 - b[0]], [x1 - x0, b[2] - x0], [y0 - y1, y0 - b[1]], [y1 - y0, b[3] - y0]]) {
      if (p < 0) t0 = Math.max(t0, q / p);
      else if (p > 0) t1 = Math.min(t1, q / p);
      else if (q < 0) t1 = -1;
    }
    if (t0 >= t1) {
      close();
      continue;
    }
    if (t0 > 0) close();
    if (!cur.length) cur.push([x0 + (x1 - x0) * t0, y0 + (y1 - y0) * t0]);
    cur.push([x0 + (x1 - x0) * t1, y0 + (y1 - y0) * t1]);
    if (t1 < 1) close();
  }
  close();
  const inside = (p: number[]) => p[0] > b[0] && p[0] < b[2] && p[1] > b[1] && p[1] < b[3];
  if (out.length && inside(coords[0])) out[0].record.push([coords[0][0], coords[0][1]]);
  const last = coords[coords.length - 1];
  if (out.length && inside(last)) out[out.length - 1].record.push([last[0], last[1]]);
  return out;
}

const lines = (f: GeoFeature) => (f.geometry!.type === 'LineString' ? [f.geometry!.coordinates] : f.geometry!.coordinates) as number[][][];

function grid(g: Underground['block']) {
  const { bounds: b, nx, ny, elevation_m: el } = g;
  const at = (i: number, j: number): P3 => [...xy(b[0] + ((b[2] - b[0]) * i) / (nx - 1), b[1] + ((b[3] - b[1]) * j) / (ny - 1)), (el[j * nx + i] / 1000) * RELIEF_X] as P3;
  const height = (lon: number, lat: number) => {
    const [u, v] = [((lon - b[0]) / (b[2] - b[0])) * (nx - 1), ((lat - b[1]) / (b[3] - b[1])) * (ny - 1)];
    if (u < 0 || v < 0 || u > nx - 1 || v > ny - 1) return null;
    const [i, j] = [Math.min(nx - 2, Math.floor(u)), Math.min(ny - 2, Math.floor(v))];
    const [fu, fv] = [u - i, v - j];
    const e = (a: number, c: number) => el[c * nx + a];
    return (((e(i, j) * (1 - fu) + e(i + 1, j) * fu) * (1 - fv) + (e(i, j + 1) * (1 - fu) + e(i + 1, j + 1) * fu) * fv) / 1000) * RELIEF_X;
  };
  return { ...g, at, height };
}

/** Our choice, not a measurement. It only shows which way these faults lean. */
export const GUESSED_DEPTH_KM = 15;

/** Everything that does not change while the block turns, in km from the middle of the block. */
export const buildScene = once((data: AtlasData) => {
  const u = data.underground;
  const b = u.block.bounds;
  const coarse = grid(u.block);
  const fine = grid(u.city);
  const ground = (lon: number, lat: number) => fine.height(lon, lat) ?? coarse.height(lon, lat) ?? 0;
  const drape = ([lon, lat]: number[]): P3 => [...xy(lon, lat), ground(lon, lat) + 0.15] as P3;

  const gem = data.activeFaults.features.filter((f) => f.properties.catalog === 'gem_active');
  const faults = gem.map((f) => {
    const p = f.properties;
    const known = typeof p.dip_deg === 'number' && typeof p.lower_depth_km === 'number';
    // The old USGS report gives a tilt but no depth: drawn as a dashed sheet down to a depth we chose
    const guessed = !known && typeof p.report_dip_deg === 'number';
    const depth = known ? Number(p.lower_depth_km) : guessed ? GUESSED_DEPTH_KM : 0;
    const shift = depth ? depth / Math.tan((Number(known ? p.dip_deg : p.report_dip_deg) * Math.PI) / 180) : 0;
    const [dx, dy] = ({ E: [1, 0], W: [-1, 0], N: [0, 1], S: [0, -1], NW: [-Math.SQRT1_2, Math.SQRT1_2] } as Record<string, [number, number]>)[String(known ? p.dip_dir : p.report_dip_dir)] ?? [0, 0];
    const parts = lines(f).flatMap((l) => clipLine(l, b));
    // An end that touches another recorded active fault is a junction, not an end
    const joined = ([lon, lat]: [number, number]) =>
      gem.some((g) => g !== f && lines(g).some((l) => l.some((q) => Math.hypot((q[0] - lon) * KX, (q[1] - lat) * KY) < 3)));
    return {
      props: p,
      known,
      guessed,
      depth,
      dx: dx * shift,
      dy: dy * shift,
      flat: parts.map((l) => l.pts.map(([lon, lat]) => xy(lon, lat))),
      lines: parts.map((l) => l.pts.map(drape)),
      ends: parts.flatMap((l) => l.record.filter((e) => !joined(e)).map(drape)),
    };
  });
  const sgc = data.activeFaults.features.filter((f) => f.properties.catalog === 'sgc_mapped').flatMap((f) => lines(f).flatMap((l) => clipLine(l, b)).map((l) => l.pts.map(drape)));

  const patches = u.patches.map((p) => {
    const v = p.c.map(([lon, lat, z]): P3 => [...xy(lon, lat), -z] as P3);
    const mid = [0, 1, 2].map((k) => v.reduce((s, q) => s + q[k], 0) / 4) as P3;
    return { ...p, v, mid };
  });
  const start: P3 = [...xy(u.origin.lon, u.origin.lat), -u.origin.depth_km] as P3;
  const crack = branches(patches, start);
  const st = u.model.strongest;
  const strongest: P3 = [...xy(st.lon, st.lat), -st.depth_km] as P3;

  // The second plane USGS offers. Its size is not known, so it is drawn as a plain 100 by 50 km frame around the start
  const [sr, dr] = [u.model.other_plane.strike, u.model.other_plane.dip].map((d) => (d * Math.PI) / 180);
  const along: P3 = [Math.sin(sr), Math.cos(sr), 0];
  const down: P3 = [Math.cos(sr) * Math.cos(dr), -Math.sin(sr) * Math.cos(dr), -Math.sin(dr)];
  const plane2 = ([[-50, -25], [50, -25], [50, 25], [-50, 25]] as const).map(([p, q]) => start.map((c, k) => c + p * along[k] + q * down[k]) as P3);

  const quakes = u.quakes.map((q) => ({ ...q, later: q.date >= u.event_date, v: [...xy(q.p[0], q.p[1]), -q.p[2]] as P3 })).filter((q) => q.p[2] <= FLOOR_KM);
  const names = PLACES.filter((p) => p.name !== 'Pereira' && p.kind !== 'river').map((p) => ({ ...p, v: drape([p.lon, p.lat]) }));
  const stations = buildStations(
    STATION_IDS.map((id) => {
      const [lon, lat] = data.shakemapStations.features.find((f) => f.properties.name === id)!.geometry!.coordinates as number[];
      return { id, top: drape([lon, lat]) };
    }),
    start
  );
  // Corners of the flat sheet the model assumes: the outermost patch corners along it and down it
  const [sx, sy] = [Math.sin((u.model.strike * Math.PI) / 180), Math.cos((u.model.strike * Math.PI) / 180)];
  const spots = patches.flatMap((p) => p.v);
  const farthest = (a: number, d: number) => spots.reduce((b, q) => (a * (q[0] * sx + q[1] * sy) - d * q[2] * 3 > a * (b[0] * sx + b[1] * sy) - d * b[2] * 3 ? q : b));
  const sheet = [farthest(-1, -1), farthest(1, -1), farthest(1, 1), farthest(-1, 1)];
  return { u, stations, sheet, crack, coarse, fine, faults, sgc, patches, start, strongest, plane2, quakes, names, city: drape(PEREIRA), next: data.relief.city.bounds };
});
export type Scene = ReturnType<typeof buildScene>;

interface Branch { pts: P3[]; from: number; to: number; weight: number }
/**
 * A drawn crack that spreads over the sheet. Each square is joined to the nearest one that broke before it, so the
 * order comes from the calculation. The jagged course between the squares is only drawing.
 */
function branches(patches: Array<{ v: P3[]; mid: P3; slip: number; t: number }>, start: P3): Branch[] {
  const list = patches.filter((p) => p.slip >= 0.3).sort((a, b) => a.t - b.t);
  const jag = (seed: number) => { const v = Math.sin(seed * 127.1) * 43758.5453; return v - Math.floor(v) - 0.5; };
  const [o, a, , d] = patches[0].v;
  /** A point moved within the sheet, in shares of a square. */
  const shift = (p: P3, i: number, size: number) => p.map((v, k) => v + ((a[k] - o[k]) * jag(i * 2 + 1) + (d[k] - o[k]) * jag(i * 2 + 2)) * size) as P3;
  const node = [{ at: start, t: 0, up: -1, kids: 1 }];
  list.forEach((p, i) => {
    let [best, near] = [0, Infinity];
    node.forEach((n, k) => {
      const far = Math.hypot(...p.mid.map((v, j) => v - n.at[j]));
      if (far < near && n.t <= p.t) [best, near] = [k, far];
    });
    node.push({ at: shift(p.mid, i + 1, 0.6), t: p.t, up: best, kids: 1 });
  });
  for (let i = node.length - 1; i > 0; i--) node[node[i].up].kids += node[i].kids;
  return node.slice(1).map((n, i) => {
    const m = node[n.up];
    const n3 = (k: number) => shift(m.at.map((v, j) => v + (n.at[j] - v) * k) as P3, i * 5 + k * 9, 0.42);
    return { pts: [m.at, n3(0.25), n3(0.5), n3(0.75), n.at], from: Math.min(m.t, n.t - 1.5), to: n.t, weight: Math.min(1, Math.sqrt(n.kids / 24)) };
  });
}

/** Hills and rocks as one solid skin, with the finer grid around the two cities. */
const skins = once((sc: Scene) => ({ rock: skin(sc, true), plain: skin(sc, false) }));
function skin(sc: Scene, rock: boolean) {
  const sh = new Shape();
  const [w, s, e, n] = sc.fine.bounds;
  const [[x0, y0], [x1, y1]] = [xy(w, s), xy(e, n)];
  const add = (g: Scene['coarse'], slope: number, skip?: (p: P3) => boolean) => {
    const light = (i: number, j: number) => {
      const h = (a: number, b: number) => g.at(Math.max(0, Math.min(g.nx - 1, a)), Math.max(0, Math.min(g.ny - 1, b)))[2];
      return Math.max(0.6, Math.min(1.18, 0.94 + ((h(i + 1, j) - h(i - 1, j) - (h(i, j + 1) - h(i, j - 1))) / 2) * slope));
    };
    for (let j = 0; j < g.ny - 1; j++)
      for (let i = 0; i < g.nx - 1; i++) {
        const c = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]] as const;
        const p = c.map(([a, b]) => g.at(a, b));
        if (skip?.(p[0])) continue;
        const k = g.group[j * g.nx + i];
        const tone = hex(rock && k >= 0 ? sc.u.groups[k].color : '#C9C5B6');
        const t = c.map(([a, b]) => tone.map((v) => v * light(a, b)));
        sh.quad(p[0], p[1], p[2], p[3], t[0], t[1], t[2], t[3]);
      }
  };
  // the coarse grid steps aside where the finer one takes over, with an overlap so no gap opens
  add(sc.coarse, 0.055, ([x, y]) => x > x0 && x < x1 - 3.1 && y > y0 && y < y1 - 3.1);
  add(sc.fine, 0.16);
  return sh.done();
}

/** The part of a flat piece that lies above the floor of the block. */
const aboveFloor = (q: P3[]) =>
  q.flatMap((p, i) => {
    const n = q[(i + 1) % q.length];
    const out = p[2] >= -FLOOR_KM ? [p] : [];
    if (p[2] >= -FLOOR_KM !== n[2] >= -FLOOR_KM) {
      const k = (-FLOOR_KM - p[2]) / (n[2] - p[2]);
      out.push([p[0] + (n[0] - p[0]) * k, p[1] + (n[1] - p[1]) * k, -FLOOR_KM]);
    }
    return out;
  });

const hull = (pts: Array<[number, number]>) => {
  const s = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const half = (list: typeof s) => {
    const h: typeof s = [];
    for (const p of list) {
      while (h.length > 1) {
        const [a, b] = [h[h.length - 2], h[h.length - 1]];
        if ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) > 0) break;
        h.pop();
      }
      h.push(p);
    }
    return h.slice(0, -1);
  };
  return [...half(s), ...half(s.reverse())];
};

export interface DrawOptions {
  view: View3D;
  W: number;
  H: number;
  on: Record<LayerId, boolean>;
  t: number;
  dpr: number;
  surface: Surface;
  lang: 'en' | 'es';
  /** How clearly the piece of the next picture is marked, 0 to 1. */
  frame: number;
  /** Moment of the search for the start, or null when it is not on show. */
  locate: number | null;
}

export function drawScene(ctx: CanvasRenderingContext2D, sc: Scene, { view, W, H, dpr, on, t, surface: mode, lang, frame, locate }: DrawOptions) {
  const { u } = sc;
  const en = lang === 'en';
  const cam = camera(view, W, H);
  const below = view.pitch < 0;
  const [bw, bs, be, bn] = u.block.bounds;
  const [[x0, y0], [x1, y1]] = [xy(bw, bs), xy(be, bn)];
  const corners: Array<[number, number]> = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
  const at = (z: number) => corners.map(([x, y]): P3 => [x, y, z]);
  const inBlock = (x: number, y: number) => x >= x0 && x <= x1 && y >= y0 && y <= y1;
  const path = (pts: P3[], close = true) => {
    ctx.beginPath();
    pts.forEach((p, i) => (i ? ctx.lineTo(...cam.to(p)) : ctx.moveTo(...cam.to(p))));
    if (close) ctx.closePath();
  };
  const stroke = (color: string, width: number, dash: number[] = []) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.setLineDash(dash);
    ctx.stroke();
    ctx.setLineDash([]);
  };
  const fill = (color: string) => {
    ctx.fillStyle = color;
    ctx.fill();
  };
  const taken: Array<[number, number, number, number]> = [];
  /** Names keep clear of each other and vanish with the point they belong to. */
  const label = (text: string, p: P3, dx: number, dy: number, color = '#131A22', align: CanvasTextAlign = 'left', bold = true, must = true) => {
    const [x, y] = cam.to(p);
    if (x < -20 || x > W + 20 || y < 0 || y > H + 10) return;
    ctx.font = `${bold ? 700 : 500} 13px "IBM Plex Sans", sans-serif`;
    const w = ctx.measureText(text).width;
    const left = Math.max(6, Math.min(W - w - 6, align === 'left' ? x + dx : align === 'right' ? x + dx - w : x + dx - w / 2));
    const base = y + dy;
    if (!must && taken.some(([l, tp, r, bt]) => left < r + 4 && left + w > l - 4 && base - 12 < bt && base + 4 > tp)) return;
    taken.push([left, base - 12, left + w, base + 4]);
    ctx.textAlign = 'left';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(255,255,255,0.92)';
    ctx.lineWidth = 4;
    ctx.strokeText(text, left, base);
    ctx.fillStyle = color;
    ctx.fillText(text, left, base);
  };
  const dot = (p: P3, r: number, color: string, edge: string, w: number) => {
    ctx.beginPath();
    ctx.arc(...cam.to(p), r, 0, Math.PI * 2);
    fill(color);
    stroke(edge, w);
  };
  const surface = () => {
    if (mode !== 'off') {
      // zoomed in on the city, the ground matters more than what lies below it
      ctx.globalAlpha = below ? 0.55 : Math.max(0.72, Math.min(0.97, 0.72 + (view.zoom - 2) * 0.1));
      solid(ctx, view, W, H, dpr, [{ mesh: skins(sc)[mode] }], 600);
      ctx.globalAlpha = 1;
    } else {
      path(at(0));
      stroke('#526071', 1.2);
    }
  };

  // The block of Earth: floor, the two far walls, depth lines, base of the crust
  if (below) surface();
  else {
    path(at(-FLOOR_KM));
    fill('#D8D2C6');
  }
  const order = [0, 1, 2, 3].sort((p, q) => {
    const m = (i: number) => cam.far([(corners[i][0] + corners[(i + 1) % 4][0]) / 2, (corners[i][1] + corners[(i + 1) % 4][1]) / 2, 0]);
    return m(q) - m(p);
  });
  for (const i of order.slice(0, 2)) {
    const [p, q] = [corners[i], corners[(i + 1) % 4]];
    path([[...p, 0], [...q, 0], [...q, -FLOOR_KM], [...p, -FLOOR_KM]]);
    fill(below ? 'rgba(239,235,226,0.6)' : '#EFEBE2');
    stroke('#B9B2A3', 1);
    for (const z of [50, 100]) {
      path([[...p, -z], [...q, -z]], false);
      stroke('#B9B2A3', 1, [3, 5]);
    }
  }
  if (on.crust) {
    path(at(-u.model.crust_base_km));
    fill('rgba(138,112,84,0.17)');
    stroke(COLORS.crust, 1.3);
  }

  // Top of the sinking plate, cut off at the floor of the block
  if (on.plate || on.tear) {
    const g = u.plate;
    const [w, s, e, n] = g.bounds;
    const pt = (i: number, j: number): P3 => [...xy(w + ((e - w) * i) / (g.nx - 1), s + ((n - s) * j) / (g.ny - 1)), -(g.top_km[j * g.nx + i] ?? FLOOR_KM + 50)] as P3;
    if (on.plate)
      for (let j = 0; j < g.ny - 1; j++)
        for (let i = 0; i < g.nx - 1; i++) {
          const q = [pt(i, j), pt(i + 1, j), pt(i + 1, j + 1), pt(i, j + 1)];
          const cut = aboveFloor(q);
          if (cut.length < 3) continue;
          path(cut);
          // the same painted stripes of old sea floor as in the picture before
          fill(i % 2 ? 'rgba(74,62,55,0.40)' : 'rgba(138,122,110,0.40)');
          stroke('rgba(74,62,55,0.35)', 0.5);
        }
    if (on.tear) {
      const j = ((TEAR_LAT - s) / (n - s)) * (g.ny - 1);
      const k = j - Math.floor(j);
      const tear = Array.from({ length: g.nx }, (_, i): P3 => {
        const [p, q] = [pt(i, Math.floor(j)), pt(i, Math.ceil(j))];
        return [p[0], p[1] + (q[1] - p[1]) * k, p[2] + (q[2] - p[2]) * k];
      }).filter((p) => p[2] >= -FLOOR_KM);
      path(tear, false);
      stroke(COLORS.tear, 3, [8, 6]);
    }
  }

  if (on.plane2) {
    path(sc.plane2);
    fill('rgba(217,119,6,0.10)');
    stroke('#B45309', 1.8, [7, 5]);
  }

  if (on.cloud) {
    ctx.fillStyle = 'rgba(228,99,58,0.055)';
    for (const q of sc.patches) {
      if (q.slip < 1 || q.t > t) continue;
      ctx.beginPath();
      ctx.arc(...cam.to(q.mid), CLOUD_KM * cam.s, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  if (on.break)
    for (const q of sc.patches) {
      path(q.v);
      const color = SLIP_RAMP.find(([m]) => q.slip >= m)?.[1];
      ctx.globalAlpha = on.cloud ? 0.75 : 1;
      fill(color && q.t <= t ? color : 'rgba(82,96,113,0.12)');
      ctx.globalAlpha = 1;
      const fresh = 1 - (t - q.t) / 4;
      if (color && fresh > 0 && fresh <= 1) {
        ctx.globalAlpha = 0.85 * fresh;
        fill('#FFF3C4');
        ctx.globalAlpha = 1;
      }
      stroke('rgba(82,96,113,0.28)', 0.6);
    }
  if (on.break) {
    path(sc.sheet);
    stroke('#131A22', 1.4, [6, 4]);
    // the crack runs from the start over the sheet: glowing where it is new, dark where it has passed
    const wide = Math.max(0.55, Math.min(1.5, cam.s / 2.2));
    for (const b of sc.crack) {
      const done = (t - b.from) / (b.to - b.from);
      if (done <= 0) continue;
      const whole = Math.min(1, done) * (b.pts.length - 1);
      const pts = b.pts.slice(0, Math.floor(whole) + 1);
      const i = Math.floor(whole);
      if (whole > i) pts.push(b.pts[i].map((v, k) => v + (b.pts[i + 1][k] - v) * (whole - i)) as P3);
      const w = (0.9 + 2.6 * b.weight) * wide;
      const heat = Math.max(0, Math.min(1, 1 - (t - b.to) / 6));
      path(pts, false);
      ctx.lineJoin = 'round';
      if (heat > 0) {
        stroke(`rgba(255,122,26,${0.45 * heat})`, w + 7 * wide);
        stroke(`rgba(255,226,122,${0.7 * heat})`, w + 3.4 * wide);
      }
      stroke(heat > 0.5 ? '#fff' : '#2A0E08', w);
    }
  }

  if (on.before || on.after) {
    const seen = sc.quakes.filter((q) => (q.later ? on.after : on.before)).map((q) => ({ q, d: cam.far(q.v) }));
    seen.sort((p, r) => r.d - p.d);
    const grow = Math.min(2, Math.sqrt(view.zoom));
    for (const { q } of seen) {
      dot(q.v, Math.max(1.8, (q.mag - 3) * 1.7) * grow, q.later ? COLORS.after : q.p[2] >= 60 ? 'rgba(14,107,168,0.62)' : 'rgba(110,84,58,0.62)', 'rgba(255,255,255,0.85)', 0.8);
    }
  }

  if (on.faults)
    for (const f of sc.faults) {
      if (!f.known && !f.guessed) continue;
      for (const line of f.flat)
        for (let i = 1; i < line.length; i++) {
          const [p, q] = [line[i - 1], line[i]];
          path([[...p, 0], [...q, 0], [q[0] + f.dx, q[1] + f.dy, -f.depth], [p[0] + f.dx, p[1] + f.dy, -f.depth]]);
          fill(f.known ? 'rgba(74,44,23,0.42)' : 'rgba(79,70,229,0.13)');
        }
      if (f.guessed) {
        for (const line of f.flat) {
          path([...line.map(([x, y]): P3 => [x, y, 0]), ...[...line].reverse().map(([x, y]): P3 => [x + f.dx, y + f.dy, -f.depth])]);
          stroke('#4F46E5', 1.5, [5, 4]);
        }
      }
    }

  // Waves leave in every direction: each front is a ball that grows, cut off at the edge of the block
  const fronts = on.waves
    ? [
        { c: sc.start, r: P_SPEED_KM_S * t, color: COLORS.p, rgb: '14,107,168', w: 1.6 },
        { c: sc.start, r: S_SPEED_KM_S * t, color: COLORS.s, rgb: '200,62,43', w: 2 },
        { c: sc.strongest, r: S_SPEED_KM_S * (t - u.model.strongest_t_s), color: '#7A1022', rgb: '122,16,34', w: 3.4 },
      ].filter((f) => f.r > 0.5 && f.r < 330)
    : [];
  const circle = (c: P3, r: number, z: number | null) => {
    ctx.beginPath();
    let pen = false;
    for (let i = 0; i <= 120; i++) {
      const [x, y] = [c[0] + r * Math.cos((i / 60) * Math.PI), c[1] + r * Math.sin((i / 60) * Math.PI)];
      if (!inBlock(x, y)) {
        pen = false;
        continue;
      }
      const p = cam.to([x, y, z ?? 4]);
      if (pen) ctx.lineTo(...p);
      else ctx.moveTo(...p);
      pen = true;
    }
  };
  if (fronts.length) {
    ctx.save();
    ctx.beginPath();
    hull([...at(0), ...at(-FLOOR_KM)].map(cam.to)).forEach((p, i) => (i ? ctx.lineTo(...p) : ctx.moveTo(...p)));
    ctx.closePath();
    ctx.clip();
    for (const f of fronts) {
      const [cx, cy] = cam.to(f.c);
      const R = f.r * cam.s;
      const g = ctx.createRadialGradient(cx, cy, R * 0.55, cx, cy, R);
      g.addColorStop(0, `rgba(${f.rgb},0)`);
      g.addColorStop(1, `rgba(${f.rgb},0.15)`);
      ctx.beginPath();
      ctx.arc(cx, cy, R, 0, Math.PI * 2);
      fill(g as unknown as string);
      for (let z = -FLOOR_KM; z < 0; z += 25) {
        const h = f.r * f.r - (z - f.c[2]) ** 2;
        if (h <= 0) continue;
        circle(f.c, Math.sqrt(h), z);
        stroke(`rgba(${f.rgb},0.42)`, f.w * 0.55);
      }
    }
    ctx.restore();
  }

  // Starting point: the flat ring is the horizontal error USGS gives
  const o = u.origin;
  const found = locate === null || locate >= MEET_TO;
  if (locate !== null) drawSpheres(ctx, cam, sc.stations, sc.start, locate);
  if (found) {
  path([sc.start, [sc.start[0], sc.start[1], 0]], false);
  stroke('#9B2819', 1.4, [4, 4]);
  path(Array.from({ length: 33 }, (_, i): P3 => [sc.start[0] + o.horizontal_error_km * Math.cos((i / 16) * Math.PI), sc.start[1] + o.horizontal_error_km * Math.sin((i / 16) * Math.PI), sc.start[2]]));
  fill('rgba(255,209,102,0.45)');
  stroke('#9B2819', 1.4);
  dot(sc.start, 5.5, '#FFD166', '#741A10', 2);
  }
  // the moment the rock snaps
  if (on.break && t > 0 && t < 7) {
    const [x, y] = cam.to(sc.start);
    const k = t / 7;
    const r = (14 + 62 * ease(k * 1.6)) * Math.max(0.8, Math.min(1.6, cam.s / 1.6));
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(255,255,255,${0.95 * (1 - k)})`);
    g.addColorStop(0.35, `rgba(255,226,122,${0.75 * (1 - k)})`);
    g.addColorStop(1, 'rgba(255,122,26,0)');
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = g;
    ctx.fill();
  }
  if (locate !== null && found)
    for (const r of [0, 0.5]) {
      const k = ((locate - MEET_TO) * 0.7 + r) % 1;
      ctx.beginPath();
      ctx.arc(...cam.to(sc.start), 8 + 26 * k, 0, Math.PI * 2);
      stroke(`rgba(200,62,43,${0.8 * (1 - k)})`, 2.4);
    }

  if (!below) surface();

  if (on.sgc) {
    ctx.beginPath();
    for (const l of sc.sgc) l.forEach((p, i) => (i ? ctx.lineTo(...cam.to(p)) : ctx.moveTo(...cam.to(p))));
    stroke(COLORS.sgc, 1);
  }
  if (on.faults)
    for (const f of sc.faults) {
      for (const line of f.lines) {
        path(line, false);
        stroke(COLORS.fault, 2.2);
      }
      for (const e of f.ends) dot(e, 4, '#fff', COLORS.fault, 2);
    }
  for (const f of fronts) {
    const r = surfaceRadius(f.r, 1, -f.c[2]);
    if (!r) continue;
    circle(f.c, r, null);
    stroke(f.color, f.w * 1.7);
  }

  // The piece of land that the next picture shows close up
  if (!below && frame > 0.02) {
    ctx.globalAlpha = frame;
    const [w, s, e, n] = sc.next;
    path(([[w, s], [e, s], [e, n], [w, n]] as Array<[number, number]>).map(([a, b]): P3 => [...xy(a, b), sc.city[2] + 1] as P3));
    stroke('#fff', 4.4);
    stroke('#131A22', 2);
    ctx.globalAlpha = 1;
  }

  // Names last, so nothing covers them
  dot(sc.city, 5, '#131A22', '#fff', 2);
  if (locate !== null) label('Pereira', sc.city, 10, 14, '#131A22', 'left');
  else label('Pereira', sc.city, 0, -12, '#131A22', 'center');
  if (locate !== null) {
    if (found) {
      const top: P3 = [sc.start[0], sc.start[1], sc.coarse.height(o.lon, o.lat) ?? 0];
      dot(top, 5, '#fff', '#741A10', 2.4);
      label(en ? 'Epicentre' : 'Epicentro', top, 0, 19, '#741A10', 'center');
    }
    drawStations(ctx, cam, sc.stations, locate, W, en);
  }
  if (found) label(en ? `Start, ${Math.round(o.depth_km)} km down` : `Inicio, a ${Math.round(o.depth_km)} km`, sc.start, 12, 5, '#741A10');
  const edge = (sign: number) => corners.reduce((p, q) => (sign * cam.to([...p, 0])[0] < sign * cam.to([...q, 0])[0] ? p : q));
  if (view.pitch < 60) {
    for (const z of [50, 100, 150]) label(`${z} km`, [...edge(1), -z], 5, -4, '#5C5140', 'left', false);
    if (on.crust) label(W < 560 ? (en ? 'Crust ends here' : 'Aquí termina la corteza') : en ? "Bottom of South America's crust" : 'Fondo de la corteza de Suramérica', [...edge(-1), -u.model.crust_base_km], 4, 15, '#6B5238', 'left', false);
  }
  if (on.break && H > 230) {
    // say on the picture itself that this is a calculation, not something anybody saw
    const top = [...sc.sheet].sort((a, b) => cam.to(a)[1] - cam.to(b)[1])[0];
    label(en ? 'Calculated on one flat sheet' : 'Calculado en una lámina plana', top, 0, -8, '#3B3226', 'center', true, false);
  }
  if (on.plate && H > 230 && view.pitch < 60) {
    const g = u.plate;
    const i = Math.round(g.nx * 0.2);
    const [w, s, e] = g.bounds;
    label(en ? 'Top of the sinking plate' : 'Techo de la placa que se hunde', [...xy(w + ((e - w) * i) / (g.nx - 1), s), -(g.top_km[i] ?? FLOOR_KM)], 0, 16, '#3E342D', 'left', true, false);
  }
  if (W > 560) label('N', [0, y1 + 9, 0], 0, 4, '#526071', 'center');
  if (on.names)
    for (const p of sc.names) {
      if (view.zoom > 5 ? p.kind === 'town' && p.name !== 'Santa Rosa de Cabal' : p.kind !== 'town') continue;
      if (view.zoom <= 5) dot(p.v, 2.6, '#3E4A59', '#fff', 1);
      label(p.name, p.v, 0, p.kind === 'town' ? -7 : 4, '#3E4A59', 'center', p.kind === 'city', false);
    }
}

/** What lies under a tap: an earthquake dot first, then a fault line. */
export function pick(sc: Scene, view: View3D, W: number, H: number, on: Record<LayerId, boolean>, x: number, y: number) {
  const cam = camera(view, W, H);
  let best: { d: number; quake?: Scene['quakes'][number]; fault?: Scene['faults'][number]['props'] } = { d: 16 };
  for (const q of sc.quakes) {
    if (!(q.later ? on.after : on.before)) continue;
    const [a, b] = cam.to(q.v);
    const d = Math.hypot(a - x, b - y);
    if (d < best.d) best = { d, quake: q };
  }
  if (best.quake || !on.faults) return best.quake ? best : null;
  for (const f of sc.faults)
    for (const l of f.lines)
      for (let i = 1; i < l.length; i++) {
        const [[ax, ay], [bx, by]] = [cam.to(l[i - 1]), cam.to(l[i])];
        const k = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2 || 1)));
        const d = Math.hypot(ax + k * (bx - ax) - x, ay + k * (by - ay) - y);
        if (d < best.d) best = { d, fault: f.props };
      }
  return best.fault ? best : null;
}
