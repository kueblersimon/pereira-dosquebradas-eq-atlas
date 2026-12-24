import type { Limits, Frame } from '../components/Stage3D';
import type { AtlasData, Language } from '../types/atlas';
import { FLOOR_KM, PEREIRA, buildScene, drawScene, xy, type LayerId, type Scene, type Surface } from './block3d';
import { PLANET_LIMITS, REGION_LIMITS, buildDrift, drawPlanet, drawRegion, planetHome, regionHome, type DriftScene, type PlanetLook, type RegionLook } from './drift3d';
import { ease } from './draw3d';
import { GEO_LIMITS, buildGeo, drawGeo, geoHome, lifted, type GeoScene } from './geo3d';
import { once } from './mesh3d';
import type { Shake } from './shake';
import { SHAKE_LIMITS, drawShake, shakeHome, type Hit, type Picked, type Scale } from './shakeScene';
import { VIEWS } from './tour3d';
import { clear, room, type P3, type View3D } from './view3d';

/**
 * One world, five levels. Each level is drawn in its own units, but all share one camera, in kilometres east, north
 * and up from the middle of the break block. That is why the story can fly from the planet down to a street:
 * a place stays where it is on the screen while one level fades into the next.
 */
export type Level = 0 | 1 | 2 | 3 | 4;

export interface BreakLook { on: Record<LayerId, boolean>; surface: Surface; t: number; frame: number; locate: number | null }
export interface CityLook { stretch: number; damage: number; open: number; picked: string | null }
export interface StreetLook { model: Shake; scale: Scale; t: number; picked: Picked | null }
export type Looks = [PlanetLook, RegionLook, BreakLook, CityLook, StreetLook];

const ALL: LayerId[] = ['waves', 'break', 'cloud', 'plane2', 'plate', 'tear', 'before', 'after', 'faults', 'sgc', 'crust', 'names'];
export const only = (ids: LayerId[]) => Object.fromEntries(ALL.map((id) => [id, ids.includes(id)])) as Record<LayerId, boolean>;

interface Axis { o: P3; k: number }
interface World { drift: DriftScene; block: Scene; geo: GeoScene; axes: Axis[] }

/** Where Pereira stands in each level fixes how the levels lie on top of each other. */
export const buildWorld = once((data: AtlasData): World => {
  const [drift, block, geo] = [buildDrift(data), buildScene(data), buildGeo(data)];
  const [px, py] = xy(...PEREIRA);
  const pz = block.city[2];
  const region: Axis = { o: [px - drift.X(PEREIRA[0]), py - drift.Y(PEREIRA[1]), 0], k: 1 };
  return {
    drift, block, geo,
    axes: [
      region,
      region,
      { o: [0, 0, 0], k: 1 },
      { o: [px - geo.X(PEREIRA[0]), py - geo.Y(PEREIRA[1]), pz - lifted(geo.height(...PEREIRA), 2)], k: 1 },
      { o: [px, py, pz], k: 1000 },
    ],
  };
});

export const toWorld = (w: World, level: Level, v: View3D): View3D => {
  const { o, k } = w.axes[level];
  return { ...v, zoom: v.zoom * k, focus: v.focus.map((f, i) => f / k + o[i]) as P3 };
};
export const toLevel = (w: World, level: Level, v: View3D): View3D => {
  const { o, k } = w.axes[level];
  return { ...v, zoom: v.zoom / k, focus: v.focus.map((f, i) => (f - o[i]) * k) as P3 };
};
export const limitsOf = (w: World, level: Level): Limits => {
  const { o, k } = w.axes[level];
  const l: Limits = [PLANET_LIMITS, REGION_LIMITS, { zoom: [0.5, 40], box: [[-120, 120], [-100, 100], [-FLOOR_KM, 20]] } as Limits, GEO_LIMITS, SHAKE_LIMITS][level];
  return { ...l, box: l.box.map(([a, b], i) => [a / k + o[i], b / k + o[i]]) as Limits['box'] };
};

/** The plain picture of a level: shown on the way past it and when somebody zooms out to look around. */
export const overview = (w: World, level: Level) => (W: number, H: number): View3D =>
  [clear(planetHome(w.drift, false), room), clear(regionHome, room), clear(() => VIEWS.region as View3D, room), clear(geoHome, room), clear(shakeHome, room)][level](W, H);
export const plainLooks = (street: StreetLook, frame: number): Looks => [
  { open: 0, frame, flow: 2 },
  { T: 0, lift: 0, frame },
  { on: only(['plate', 'break', 'names']), surface: 'plain', t: 90, frame, locate: null },
  { stretch: 2, damage: 0, open: 0, picked: 'centro' },
  street,
];

/** Between two neighbours: when the closer one appears and when the wider one has gone, as shares of the way. */
const FADE: Array<[number, number, number]> = [[0.7, 0.94, 0.99], [0.2, 0.62, 0.9], [0.45, 0.74, 0.88], [0.6, 0.82, 0.93]];

const spare: HTMLCanvasElement[] = [];
/** Draws one level on its own sheet first, so that it can fade as a whole. */
function faded(ctx: CanvasRenderingContext2D, { W, H, dpr }: Frame, alpha: number, slot: number, draw: (c: CanvasRenderingContext2D) => void) {
  if (alpha <= 0.01) return;
  if (alpha >= 0.99) return draw(ctx);
  const cv = (spare[slot] ??= document.createElement('canvas'));
  const [w, h] = [Math.round(W * dpr), Math.round(H * dpr)];
  if (cv.width !== w || cv.height !== h) [cv.width, cv.height] = [w, h];
  const c = cv.getContext('2d')!;
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  c.clearRect(0, 0, W, H);
  draw(c);
  ctx.globalAlpha = alpha;
  ctx.drawImage(cv, 0, 0, W, H);
  ctx.globalAlpha = 1;
}

/** Draws the level the story is at. During a flight the levels in between come and go with the zoom. */
export function drawWorld(ctx: CanvasRenderingContext2D, w: World, f: Frame, o: { level: Level; from: Level; looks: Looks; before: Looks; lang: Language }): Hit[] {
  let hits: Hit[] = [];
  const en = o.lang === 'en';
  const paint = (level: Level, looks: Looks, flat = 1) => (c: CanvasRenderingContext2D) => {
    const base = { ...f, view: toLevel(w, level, f.view), en };
    if (level === 0) drawPlanet(c, w.drift, base, looks[0]);
    else if (level === 1) drawRegion(c, w.drift, base, looks[1], flat);
    else if (level === 2) drawScene(c, w.block, { ...base, ...looks[2], lang: o.lang });
    else if (level === 3) drawGeo(c, w.geo, { ...base, ...looks[3] });
    else hits = drawShake(c, looks[4].model, looks[4].scale, { ...base, ...looks[4] });
  };
  if (!f.flight || o.from === o.level) {
    paint(o.level, o.looks)(ctx);
    return hits;
  }
  const [top, low] = o.from < o.level ? [o.from, o.level] : [o.level, o.from];
  const zoomAt = (l: Level) => (l === o.from ? f.flight!.from.zoom : l === o.level ? f.flight!.to.zoom : toWorld(w, l, overview(w, l)(f.W, f.H)).zoom);
  let upper = top;
  while (upper < low - 1 && f.view.zoom >= zoomAt((upper + 1) as Level)) upper++;
  const lower = (upper + 1) as Level;
  const [a, b] = [zoomAt(upper as Level), zoomAt(lower)];
  const u = Math.max(0, Math.min(1, Math.log(f.view.zoom / a) / Math.log(b / a)));
  const [begin, full, gone] = FADE[upper];
  const looksOf = (l: Level) => (l === o.level ? o.looks : l === o.from ? o.before : plainLooks(o.looks[4], 1));
  // the hills of the region sink to the height they have in the break block, so the city does not jump
  const flat = upper === 1 ? 1 - 0.75 * ease(u / 0.6) : 1;
  faded(ctx, f, 1 - ease((u - full + 0.06) / (gone - full + 0.06)), 0, paint(upper as Level, looksOf(upper as Level), flat));
  faded(ctx, f, ease((u - begin) / (full - begin)), 1, paint(lower, looksOf(lower)));
  return hits;
}
