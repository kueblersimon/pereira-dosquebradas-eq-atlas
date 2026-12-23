import type { GeoFeature, GeoFeatureCollection } from '../types/atlas';

const SCALES = [1.14, 1.04, 0.94, 0.84, 0.74];

/** Cuts the corners off a closed ring three times, which rounds a box into a soft shape. */
function round(ring: number[][]): number[][] {
  let pts = ring.slice(0, -1);
  for (let k = 0; k < 3; k++) {
    pts = pts.flatMap((p, i) => {
      const q = pts[(i + 1) % pts.length];
      return [
        [0.75 * p[0] + 0.25 * q[0], 0.75 * p[1] + 0.25 * q[1]],
        [0.25 * p[0] + 0.75 * q[0], 0.25 * p[1] + 0.75 * q[1]],
      ];
    });
  }
  return [...pts, pts[0]];
}

/**
 * The soil zones are hand-placed boxes, because the official border plan is not in our sources.
 * Drawing them as stacked, fading shapes says "roughly here" instead of suggesting a surveyed edge.
 * Display only: counts and statistics keep using the original geometry.
 */
export function softZones(fc: GeoFeatureCollection): GeoFeatureCollection {
  const features: GeoFeature[] = [];
  SCALES.forEach((s, step) => {
    for (const f of fc.features) {
      if (f.geometry?.type !== 'Polygon') continue;
      const ring = (f.geometry.coordinates as number[][][])[0];
      const n = ring.length - 1;
      const cx = ring.slice(0, n).reduce((a, p) => a + p[0], 0) / n;
      const cy = ring.slice(0, n).reduce((a, p) => a + p[1], 0) / n;
      const scaled = ring.map(([x, y]) => [cx + (x - cx) * s, cy + (y - cy) * s]);
      features.push({ ...f, geometry: { ...f.geometry, coordinates: [round(scaled)] }, properties: { ...f.properties, soft_step: step } });
    }
  });
  return { ...fc, features };
}
