import { END_S, FLOOR_M, FRAME_S, HOUSES, P_AT, P_CLIMB, SITES, S_AT, S_CLIMB, type HouseId, type Shake, type SiteId } from './shake';
import { camera, type View3D } from './view3d';

/** Everything in metres: x to the right, y away from the viewer, z up. The street lies at z = 0. */
export const shakeHome = (W: number, H: number): View3D => {
  // in the narrow strip above the text only the buildings and the ground right below them count
  const strip = H < 200;
  return { yaw: 24, pitch: 20, zoom: Math.min(W / 212, H / (strip ? 108 : 204)) / (Math.min(W / 290, H / 240) || 1) || 1, focus: [0, 0, strip ? 0 : -45] };
};
export const SHAKE_LIMITS = { zoom: [0.55, 9] as [number, number], box: [[-110, 110], [-60, 60], [-125, 50]] as [[number, number], [number, number], [number, number]], pitch: [3, 86] as [number, number] };
export interface Picked { site: SiteId; house: HouseId | null }
export interface Hit extends Picked { poly: number[][] }

const HALF = 28; // half the width of a block of ground
const DEEP = 25; // half its depth
const STEP_X = 66;
const SOFT_TO = 70;
const BASE = 46;
const CENTRE: Record<SiteId, number> = { rock: -STEP_X, ash: 0, mud: STEP_X };
export const GROUND: Record<SiteId | 'deep', string> = { rock: '#A79B88', ash: '#E0A458', mud: '#B98A6E', deep: '#7D7365' };
export const WAVE = { quick: '#0E6BA8', strong: '#C83E2B' };
const PLOTS: Record<HouseId, { x: number; y: number; w: number; d: number }> = {
  tower: { x: -13, y: 11, w: 17, d: 17 },
  six: { x: 14, y: 11, w: 17, d: 15 },
  brick: { x: -13, y: -14, w: 14, d: 11 },
  house: { x: 14, y: -14, w: 14, d: 11 },
};

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const mix = (a: number[], b: number[], k: number) => a.map((v, i) => v + (b[i] - v) * k);
const css = (c: number[], light = 1) => `rgb(${c.map((v) => Math.round(Math.min(255, v * light))).join(',')})`;
const QUICK = rgb(WAVE.quick);
const STRONG = rgb(WAVE.strong);
const HEAT: Array<[number, number[]]> = [[0, rgb('#8D9AA8')], [0.35, rgb('#C9B27C')], [0.65, rgb('#E08A3A')], [1, rgb('#B7261A')]];
/** Bending (roof shift divided by height) that gets the darkest red. */
export const HOT = 0.0055;
export function heat(bend: number): number[] {
  const v = Math.min(1, bend / HOT);
  const i = Math.max(1, HEAT.findIndex(([at]) => v <= at));
  const [[a, ca], [b, cb]] = [HEAT[i - 1], HEAT[i]];
  return mix(ca, cb, (v - a) / (b - a));
}
export const heatCss = (bend: number) => css(heat(bend));

/** How much larger than life the movement is drawn, so that it can be seen without buildings crossing. */
export function exaggeration(s: Shake) {
  let [roof, low, lift, fast, fastUp] = [0, 0, 0, 0, 0];
  for (const g of s.sites) {
    const n = g.levels;
    for (let f = 1; f * n < g.side.length; f++) {
      const top = f * n + n - 1;
      roof = Math.max(roof, Math.abs(g.side[top] + g.roof.tower[f]), Math.abs(g.side[top] + g.roof.six[f]));
      low = Math.max(low, Math.abs(g.roof.house[f]));
      lift = Math.max(lift, Math.abs(g.up[top]));
      fast = Math.max(fast, Math.abs(g.side[top] - g.side[top - n]) / FRAME_S);
      fastUp = Math.max(fastUp, Math.abs(g.up[top] - g.up[top - n]) / FRAME_S);
    }
  }
  return { side: Math.min(7.5 / roof, 1.6 / low), up: 1.5 / lift, fast, fastUp };
}
export type Scale = ReturnType<typeof exaggeration>;

export function drawShake(ctx: CanvasRenderingContext2D, s: Shake, k: Scale, o: { view: View3D; W: number; H: number; t: number; picked: Picked | null; en: boolean }): Hit[] {
  const { view, W, H, picked, en } = o;
  const t = Math.min(o.t, END_S - 2 * FRAME_S);
  const hits: Hit[] = [];
  const cam = camera(view, W, H);
  const px = cam.s;
  const cy = Math.cos((view.yaw * Math.PI) / 180);
  const sy = -Math.sin((view.yaw * Math.PI) / 180);
  const far = (x: number, y: number) => y * cy - x * sy;
  const P = (x: number, y: number, z: number): number[] => cam.to([x, y, z]);
  const path = (pts: number[][]) => {
    ctx.beginPath();
    pts.forEach(([a, b], i) => (i ? ctx.lineTo(a, b) : ctx.moveTo(a, b)));
    ctx.closePath();
  };
  // sides as [corner, corner, light]. Only those that face the viewer are drawn
  const SIDES: Array<[number, number, number, number, number]> = [[-1, -1, 1, -1, 1], [1, -1, 1, 1, 0.8], [1, 1, -1, 1, 0.9], [-1, 1, -1, -1, 0.86]];
  const facing = SIDES.filter(([ax, ay, bx, by]) => far((ax + bx) / 2, (ay + by) / 2) < -1e-6);
  type Shift = [number, number];
  /** A slice of ground or a floor: a box whose top and bottom are shifted differently. */
  const slice = (x: number, y: number, hx: number, hy: number, z0: number, a: Shift, z1: number, b: Shift, c: number[], hit?: Picked) => {
    for (const [ax, ay, bx, by, light] of facing) {
      const quad = [P(x + ax * hx + a[0], y + ay * hy, z0 + a[1]), P(x + bx * hx + a[0], y + by * hy, z0 + a[1]), P(x + bx * hx + b[0], y + by * hy, z1 + b[1]), P(x + ax * hx + b[0], y + ay * hy, z1 + b[1])];
      path(quad);
      ctx.fillStyle = ctx.strokeStyle = css(c, light);
      ctx.lineWidth = 0.7;
      ctx.fill();
      ctx.stroke();
      if (hit) hits.push({ ...hit, poly: quad });
    }
  };
  const lid = (x: number, y: number, hx: number, hy: number, z: number, a: Shift, c: string, hit?: Picked) => {
    const quad = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => P(x + i * hx + a[0], y + j * hy, z + a[1]));
    path(quad);
    ctx.fillStyle = c;
    ctx.fill();
    if (hit) hits.push({ ...hit, poly: quad });
    return quad;
  };
  const text = (str: string, [x, y]: number[], size: number, colour: string, halo: string, align: CanvasTextAlign = 'center', weight = 650) => {
    ctx.font = `${weight} ${size}px "IBM Plex Sans", system-ui, sans-serif`;
    ctx.textAlign = align;
    ctx.lineWidth = 3.4;
    ctx.lineJoin = 'round';
    ctx.strokeStyle = halo;
    ctx.strokeText(str, x, y);
    ctx.fillStyle = colour;
    ctx.fillText(str, x, y);
  };
  const tint = (base: number[], side: number, up: number) => mix(mix(base, QUICK, 0.9 * Math.min(1, Math.abs(up) / k.fastUp) ** 0.6), STRONG, 0.85 * Math.min(1, Math.abs(side) / k.fast) ** 0.7);
  const speed = (f: (t: number) => number, at: number) => (f(at + FRAME_S) - f(at - FRAME_S)) / (2 * FRAME_S);

  // The rock all three stand on. Its depth is squeezed, so the waves are drawn climbing at a pace the eye can follow
  const deep = rgb(GROUND.deep);
  // what reaches the top now passed this depth a little earlier
  const under = (d: number): Shift => [s.side(t + (d / BASE) * S_CLIMB) * k.side, s.up(t + (d / BASE) * P_CLIMB) * k.up];
  const N = 24;
  for (let i = 0; i < N; i++) {
    const [d0, d1] = [BASE * (1 - i / N), BASE * (1 - (i + 1) / N)];
    const d = (d0 + d1) / 2;
    slice(0, 0, STEP_X + HALF, DEEP, -SOFT_TO - d0, under(d0), -SOFT_TO - d1, under(d1), tint(deep, speed(s.side, t + (d / BASE) * S_CLIMB) * 2.2, speed(s.up, t + (d / BASE) * P_CLIMB) * 3.5));
  }
  lid(0, 0, STEP_X + HALF, DEEP, -SOFT_TO, under(0), css(deep, 1.12));

  const order = SITES.map((site, i) => ({ site, i })).sort((a, b) => far(CENTRE[b.site.id], 0) - far(CENTRE[a.site.id], 0));
  const f = Math.floor(t / FRAME_S);
  const part = t / FRAME_S - f;
  const signs: Array<() => void> = [];
  for (const { site, i } of order) {
    const g = s.sites[i];
    const n = g.levels;
    const x = CENTRE[site.id];
    const read = (a: Float32Array, level: number) => a[f * n + level] * (1 - part) + a[(f + 1) * n + level] * part;
    const rate = (a: Float32Array, level: number) => (a[(f + 1) * n + level] - a[f * n + level]) / FRAME_S;
    const level = (l: number): Shift => [read(g.side, l) * k.side, read(g.up, l) * k.up];
    const here: Picked = { site: site.id, house: null };
    // firm part: from the common rock up to the bottom of the soft ground
    const firm = SOFT_TO - site.soft;
    const from = under(0);
    const to = level(0);
    const steps = Math.ceil(firm / 6);
    const stone = rgb(GROUND.rock);
    for (let j = 0; j < steps; j++) {
      const at = (q: number): Shift => [from[0] + (to[0] - from[0]) * q, from[1] + (to[1] - from[1]) * q];
      slice(x, 0, HALF, DEEP, -SOFT_TO + (firm * j) / steps, at(j / steps), -SOFT_TO + (firm * (j + 1)) / steps, at((j + 1) / steps), tint(stone, rate(g.side, 0), rate(g.up, 0)), here);
    }
    const soil = rgb(GROUND[site.id]);
    for (let l = 0; site.soft && l < n - 1; l++) {
      const z = (q: number) => -site.soft + (site.soft * q) / (n - 1);
      slice(x, 0, HALF, DEEP, z(l), level(l), z(l + 1), level(l + 1), tint(soil, rate(g.side, l + 1), rate(g.up, l + 1)), here);
    }
    const street = level(n - 1);
    const rim = lid(x, 0, HALF, DEEP, 0, street, css(mix(soil, [255, 255, 255], 0.45)), here);
    path(rim);
    ctx.strokeStyle = picked?.site === site.id ? '#131A22' : 'rgba(70,58,44,0.5)';
    ctx.lineWidth = picked?.site === site.id ? 2.4 : 1;
    ctx.stroke();

    const houses = [...HOUSES].sort((a, b) => far(PLOTS[b.id].x, PLOTS[b.id].y) - far(PLOTS[a.id].x, PLOTS[a.id].y));
    for (const h of houses) {
      const p = PLOTS[h.id];
      const [hx, hy] = [p.w / 2, p.d / 2];
      const roof = (g.roof[h.id][f] * (1 - part) + g.roof[h.id][f + 1] * part) * k.side;
      const lean = (q: number): Shift => [street[0] + roof * q ** 1.4, street[1]];
      const bend = g.bend[h.id][f];
      const wall = heat(bend);
      const me: Picked = { site: site.id, house: h.id };
      const chosen = picked?.site === site.id && picked.house === h.id;
      for (let q = 0; q < h.floors; q++) {
        const [a, b] = [lean(q / h.floors), lean((q + 1) / h.floors)];
        const [z0, z1] = [q * FLOOR_M, (q + 1) * FLOOR_M];
        slice(x + p.x, p.y, hx, hy, z0, a, z1, b, wall, me);
        for (const [ax, ay, bx, by] of facing) {
          // a point on this wall: u along it, v up it, both 0 to 1
          const on = (u: number, v: number) => P(x + p.x + (ax + (bx - ax) * u) * hx + a[0] + (b[0] - a[0]) * v, p.y + (ay + (by - ay) * u) * hy, z0 + (z1 - z0) * v + a[1]);
          const panes = h.floors > 2 ? 4 : 2;
          for (let w = 0; w < panes; w++) {
            const u0 = (w + 0.25) / panes;
            const u1 = (w + 0.75) / panes;
            path([on(u0, 0.32), on(u1, 0.32), on(u1, 0.78), on(u0, 0.78)]);
            ctx.fillStyle = 'rgba(255,255,255,0.72)';
            ctx.fill();
          }
          if (h.id === 'brick') {
            ctx.beginPath();
            for (const v of [0.2, 0.9]) {
              ctx.moveTo(...(on(0, v) as [number, number]));
              ctx.lineTo(...(on(1, v) as [number, number]));
            }
            ctx.strokeStyle = 'rgba(120,52,34,0.55)';
            ctx.lineWidth = 0.8;
            ctx.stroke();
          }
          if (bend >= h.cracks && q < Math.max(1, h.floors / 3)) {
            ctx.beginPath();
            const jag = [[0.12, 0.05], [0.33, 0.36], [0.45, 0.4], [0.62, 0.72], [0.88, 0.96]];
            jag.forEach(([u, v], j) => ctx[j ? 'lineTo' : 'moveTo'](...(on(q % 2 ? 1 - u : u, v) as [number, number])));
            ctx.strokeStyle = '#1B1512';
            ctx.lineWidth = Math.max(1.2, 0.5 * px);
            ctx.stroke();
          }
        }
      }
      const top = h.floors * FLOOR_M;
      const cap = lean(1);
      if (h.id === 'brick') {
        // pitched tile roof
        const c = (i1: number, j1: number, z: number) => P(x + p.x + i1 * (hx + 0.8) + cap[0], p.y + j1 * (hy + 0.8), z + cap[1]);
        const planes = [[c(-1, 1, top), c(1, 1, top), c(1, 0, top + 4), c(-1, 0, top + 4)], [c(-1, -1, top), c(1, -1, top), c(1, 0, top + 4), c(-1, 0, top + 4)]];
        const gables = [[c(-1, -1, top), c(-1, 1, top), c(-1, 0, top + 4)], [c(1, -1, top), c(1, 1, top), c(1, 0, top + 4)]];
        const show = [...(cy >= 0 ? planes : planes.reverse()).map((q, j) => ({ q, c: j ? '#A9523A' : '#8E432F' })), { q: gables[sy < 0 ? 0 : 1], c: '#C98E78' }];
        for (const r of show) {
          path(r.q);
          ctx.fillStyle = r.c;
          ctx.fill();
          hits.push({ ...me, poly: r.q });
        }
      } else lid(x + p.x, p.y, hx, hy, top, cap, css(wall, 1.22), me);
      const more = g.peak[h.id] / s.sites[0].peak[h.id];
      const head = P(x + p.x + cap[0], p.y, top + (h.id === 'brick' ? 5 : 1.5) + cap[1]);
      if (chosen) signs.push(() => text('▼', [head[0], head[1] - 5], 14, '#131A22', '#fff'));
      else if (t > 8 && i > 0 && more >= 2) signs.push(() => text(`${more.toLocaleString(en ? 'en-US' : 'es-CO', { maximumFractionDigits: 1 })}×`, [head[0], head[1] - 6], 13, '#8A1C12', '#fff', 'center', 750));
    }
    // name on the ground itself
    const name = { rock: en ? 'Firm ground' : 'Suelo firme', ash: en ? 'Volcanic ash' : 'Ceniza', mud: en ? 'Lake mud' : 'Lodo de lago' }[site.id];
    if (Math.abs(cy) > 0.25 && px > 1.25) signs.push(() => text(name, P(x, -DEEP * Math.sign(cy), -13), 13, '#1E1812', 'rgba(255,248,236,0.85)'));
  }
  signs.forEach((d) => d());

  if (cy > 0.25) {
    // the two waves carry their names while they climb
    const tag = (begin: number, climb: number, until: number, str: string, colour: string) => {
      const q = (t - (begin - climb)) / climb;
      if (q < 0 || t > until) return;
      const z = -SOFT_TO - BASE * (1 - Math.min(1, q)) - 3;
      text(str, P(-STEP_X - HALF + 3, -DEEP, Math.max(z, -SOFT_TO - BASE + 5)), 13, colour, '#fff', 'left', 750);
    };
    tag(P_AT, P_CLIMB, S_AT - S_CLIMB, en ? '↕ quick wave' : '↕ onda rápida', WAVE.quick);
    tag(S_AT, S_CLIMB, 8, en ? '↔ strong wave' : '↔ onda fuerte', WAVE.strong);
  }
  return hits;
}

export function pickAt(hits: Hit[], x: number, y: number): Picked | null {
  for (let i = hits.length - 1; i >= 0; i--) {
    const { poly, site, house } = hits[i];
    let inside = false;
    for (let a = 0, b = poly.length - 1; a < poly.length; b = a++) {
      const [[ax, ay], [bx, by]] = [poly[a], poly[b]];
      if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) inside = !inside;
    }
    if (inside) return { site, house };
  }
  return null;
}
