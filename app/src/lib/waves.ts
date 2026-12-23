/**
 * How far the earthquake waves had travelled at a given moment.
 * Speeds are assumed averages for the path from 116 km depth, not measurements: good to a few seconds.
 */
export const P_SPEED_KM_S = 7.7;
export const S_SPEED_KM_S = 4.4;

export const arrival = (distanceKm: number, speed: number) => distanceKm / speed;

/** Radius on the ground of a wave that started `depth` km down, or 0 while it is still below the surface. */
export function surfaceRadius(t: number, speed: number, depth: number): number {
  const r = speed * t;
  return r > depth ? Math.sqrt(r * r - depth * depth) : 0;
}

export function ring(lon: number, lat: number, km: number): number[][] {
  const kx = 111.32 * Math.cos((lat * Math.PI) / 180);
  return Array.from({ length: 73 }, (_, i) => {
    const a = (i / 72) * 2 * Math.PI;
    return [lon + (km * Math.cos(a)) / kx, lat + (km * Math.sin(a)) / 110.57];
  });
}
