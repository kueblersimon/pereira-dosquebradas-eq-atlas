/**
 * One earthquake, three kinds of ground, four buildings: a small physics model for the 3D scene.
 * Ground: a one-dimensional column of soft soil on rock, waves coming straight up. Buildings: one swinging mass each.
 * Everything stays elastic, so nothing in here can break. It explains a pattern and does not reproduce any place.
 */
export type Mix = 'quake' | 'quick' | 'slow';
export type SiteId = 'rock' | 'ash' | 'mud';
export type HouseId = 'brick' | 'house' | 'six' | 'tower';

export interface Site { id: SiteId; /** metres of soft ground */ soft: number; /** speed of the strong wave at its bottom and at the surface, m/s */ vs: [number, number] }
/** Ash: middle of the published 20 to 25 m, speed below the published 280 m/s. Lake mud: published maximum depth, speeds assumed. */
export const SITES: Site[] = [
  { id: 'rock', soft: 0, vs: [800, 800] },
  { id: 'ash', soft: 22.5, vs: [210, 150] },
  { id: 'mud', soft: 70, vs: [380, 130] },
];
export const HOUSES: Array<{ id: HouseId; floors: number; T: number; /** bending (roof shift / height) at which we draw cracks */ cracks: number }> = [
  { id: 'brick', floors: 2, T: 0.22, cracks: 0.0012 },
  { id: 'house', floors: 2, T: 0.22, cracks: 0.004 },
  { id: 'six', floors: 6, T: 0.62, cracks: 0.004 },
  { id: 'tower', floors: 12, T: 1.15, cracks: 0.004 },
];
export const FLOOR_M = 3;
export const END_S = 12;
/** When each wave reaches the bottom of the soft ground, and how long it needs through the squeezed rock below. */
export const P_AT = 1;
export const S_AT = 3.2;
export const P_CLIMB = 0.7;
export const S_CLIMB = 1.3;

const ROCK_VS = 800;
const ROCK_TO_SOIL_DENSITY = 1.25;
const SOIL_DAMPING = 0.05;
const DAMPED_AT_HZ = 3;
const HOUSE_DAMPING = 0.05;
const P_FASTER = 2.2;
/** Strongest push on firm ground, in g. Chosen by us. */
export const ROCK_PUSH_G = 0.2;
const STEP = 0.0005;
const KEEP = 20;
export const FRAME_S = STEP * KEEP;
const FRAMES = Math.round(END_S / FRAME_S) + 1;

// Swings mixed into the incoming wave: [seconds per swing, share of the push, phase]
const MIXTURE: Array<[number, number, number]> = [[0.16, 0.8, 0.4], [0.23, 0.9, 2.1], [0.33, 1, 4.4], [0.47, 1, 1.3], [0.63, 0.9, 5.2], [0.85, 0.7, 3.1], [1.1, 0.5, 0.2], [1.5, 0.3, 2.6]];
const MIXES: Record<Mix, (T: number) => number> = { quake: () => 1, quick: (T) => (T < 0.3 ? 1 : 0.04), slow: (T) => (T > 0.8 ? 1 : 0.04) };
const smooth = (x: number) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
const strongEnvelope = (s: number) => smooth(s / 0.6) * (s < 2.8 ? 1 : Math.exp(-(s - 2.8) / 1.1));
const quickEnvelope = (s: number) => smooth(s / 0.08) * Math.exp(-Math.max(0, s - 0.7) / 0.4);

export interface Shake {
  /** Incoming waves in rock (metres): sideways and up-down. */
  side: (t: number) => number;
  up: (t: number) => number;
  /** Per ground: movement of each level from the bottom of the soft ground up to the surface. */
  sites: Array<{ levels: number; side: Float32Array; up: Float32Array; roof: Record<HouseId, Float32Array>; bend: Record<HouseId, Float32Array>; peak: Record<HouseId, number>; push: Record<HouseId, number> }>;
}

/** Soft column on rock: shear beam with an absorbing bottom, stepped forward in time. */
function column(site: Site, faster: number, incoming: (t: number) => number, nodes: number): Float32Array {
  const dz = site.soft / nodes;
  const k = Float64Array.from({ length: nodes }, (_, i) => ((faster * (site.vs[0] + (site.vs[1] - site.vs[0]) * ((i + 0.5) / nodes))) / dz) ** 2);
  const slow = (2 * SOIL_DAMPING) / (2 * Math.PI * DAMPED_AT_HZ * faster);
  const bottom = (ROCK_TO_SOIL_DENSITY * ROCK_VS * faster) / dz;
  const u = new Float64Array(nodes + 1);
  const v = new Float64Array(nodes + 1);
  const a = new Float64Array(nodes + 1);
  const out = new Float32Array(FRAMES * (nodes + 1));
  for (let n = 0, f = 0; f < FRAMES; n++) {
    if (n % KEEP === 0) out.set(u, f++ * (nodes + 1));
    const t = n * STEP;
    const vin = (incoming(t + STEP / 2) - incoming(t - STEP / 2)) / STEP;
    a.fill(0);
    for (let i = 0; i < nodes; i++) {
      const pull = k[i] * (u[i + 1] - u[i] + slow * (v[i + 1] - v[i]));
      a[i] += pull;
      a[i + 1] -= pull;
    }
    a[0] = (a[0] + bottom * (2 * vin - v[0])) * 2; // half a slice of soil at the bottom and at the top
    a[nodes] *= 2;
    for (let i = 0; i <= nodes; i++) {
      v[i] += a[i] * STEP;
      u[i] += v[i] * STEP;
    }
  }
  return out;
}

/** Roof movement against the ground for a simple swinging building. */
function swing(ground: (f: number) => number, T: number): { roof: Float32Array; push: number } {
  const w = (2 * Math.PI) / T;
  const out = new Float32Array(FRAMES);
  const dt = FRAME_S / 4;
  let [x, v, push] = [0, 0, 0];
  for (let f = 0; f < FRAMES; f++) {
    out[f] = x;
    const acc = (ground(Math.min(FRAMES - 1, f + 1)) - 2 * ground(f) + ground(Math.max(0, f - 1))) / FRAME_S ** 2;
    for (let i = 0; i < 4; i++) {
      v += (-acc - 2 * HOUSE_DAMPING * w * v - w * w * x) * dt;
      x += v * dt;
    }
    push = Math.max(push, Math.abs(w * w * x) / 9.81);
  }
  return { roof: out, push };
}

export function shake(mix: Mix, SWINGS = MIXTURE): Shake {
  const wave = (keep: (T: number) => number, begin: number, envelope: (s: number) => number, faster: number) => (t: number) => {
    const s = t - begin;
    if (s <= 0) return 0;
    let sum = 0;
    for (const [T, share, phase] of SWINGS) {
      const w = (2 * Math.PI * faster) / T;
      sum += ((share * keep(T)) / (w * w)) * Math.sin(w * s + phase);
    }
    return envelope(s) * sum;
  };
  const strongest = (f: (t: number) => number) => {
    let m = 0;
    for (let t = 0; t < END_S; t += 0.005) m = Math.max(m, Math.abs(f(t + 0.005) - 2 * f(t) + f(t - 0.005)) / 0.005 ** 2);
    return m;
  };
  const raw = wave(MIXES[mix], S_AT, strongEnvelope, 1);
  const rawUp = wave(MIXES.quake, P_AT, quickEnvelope, 1.8);
  // firm ground at the surface moves twice as much as the wave that arrives from below
  const scale = (ROCK_PUSH_G * 9.81) / 2 / strongest(raw);
  const scaleUp = (ROCK_PUSH_G * 0.35 * 9.81) / 2 / strongest(rawUp);
  const side = (t: number) => raw(t) * scale;
  const up = (t: number) => rawUp(t) * scaleUp;

  const sites = SITES.map((s) => {
    const nodes = s.soft ? Math.round(s.soft / 2.5) : 1;
    const both = (f: (t: number) => number) => Float32Array.from({ length: FRAMES * 2 }, (_, i) => 2 * f(Math.floor(i / 2) * FRAME_S));
    const across = s.soft ? column(s, 1, side, nodes) : both(side);
    const lift = s.soft ? column(s, P_FASTER, up, nodes) : both(up);
    const top = (f: number) => across[f * (nodes + 1) + nodes];
    const out = { levels: nodes + 1, side: across, up: lift, roof: {}, bend: {}, peak: {}, push: {} } as Shake['sites'][number];
    for (const h of HOUSES) {
      const { roof, push } = swing(top, h.T);
      out.roof[h.id] = roof;
      out.push[h.id] = push;
      let most = 0;
      out.bend[h.id] = roof.map((x) => (most = Math.max(most, Math.abs(x) / (h.floors * FLOOR_M))));
      out.peak[h.id] = most;
    }
    return out;
  });
  return { side, up, sites };
}
