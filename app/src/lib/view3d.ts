export type P3 = [number, number, number];
export interface View3D {
  yaw: number;
  pitch: number;
  zoom: number;
  /** Point in the middle of the picture, in the units of the scene. */
  focus: P3;
}

/** Orthographic camera: yaw turns the block, pitch 0 looks from the side, 90 from straight above, below 0 from underneath. */
export function camera(v: View3D, W: number, H: number) {
  const [a, b] = [(v.yaw * Math.PI) / 180, (v.pitch * Math.PI) / 180];
  const [ca, sa, cb, sb] = [Math.cos(a), Math.sin(a), Math.cos(b), Math.sin(b)];
  const s = Math.min(W / 290, H / 240) * v.zoom;
  const right: P3 = [ca, -sa, 0];
  const up: P3 = [sa * sb, ca * sb, cb];
  const [fx, fy, fz] = v.focus;
  return {
    s,
    right,
    up,
    /** Points away from the viewer. */
    away: [sa * cb, ca * cb, -sb] as P3,
    to: ([x, y, z]: P3): [number, number] => [W / 2 + s * ((x - fx) * ca - (y - fy) * sa), H / 2 - s * ((x - fx) * up[0] + (y - fy) * up[1] + (z - fz) * cb)],
    far: ([x, y, z]: P3) => (x * sa + y * ca) * cb - z * sb,
  };
}
export type Camera = ReturnType<typeof camera>;
