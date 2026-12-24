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

const turn = (from: number, to: number) => ((((to - from + 180) % 360) + 360) % 360) - 180;
/**
 * One smooth camera move, `k` from 0 to 1. The zoom changes evenly to the eye, and the middle of the picture moves so
 * that everything on the screen keeps drifting the same way, even from the whole planet down to a street.
 */
export function flightPath(from: View3D, to: View3D, k: number): View3D {
  const e = k <= 0 ? 0 : k >= 1 ? 1 : k * k * (3 - 2 * k);
  const zoom = from.zoom * (to.zoom / from.zoom) ** e;
  const near = Math.abs(Math.log(to.zoom / from.zoom)) < 0.08 ? e : (1 / zoom - 1 / from.zoom) / (1 / to.zoom - 1 / from.zoom);
  return {
    yaw: from.yaw + turn(from.yaw, to.yaw) * e,
    pitch: from.pitch + (to.pitch - from.pitch) * e,
    zoom,
    focus: from.focus.map((f, i) => f + (to.focus[i] - f) * near) as P3,
  };
}

/** The same picture, made smaller and moved so that some pixels at the top and bottom stay free for words and buttons. */
export const clear = (home: (W: number, H: number) => View3D, room: (H: number) => [number, number]) => (W: number, H: number): View3D => {
  const [top, foot] = H > 0 ? room(H) : [0, 0];
  const h = H - top - foot;
  const v = home(W, h);
  const zoom = (v.zoom * Math.min(W / 290, h / 240)) / (Math.min(W / 290, H / 240) || 1) || v.zoom;
  const c = camera({ ...v, zoom }, W, H);
  return c.s > 0 ? { ...v, zoom, focus: v.focus.map((f, i) => f + (c.up[i] * (top - foot)) / 2 / c.s) as P3 } : v;
};
/** Room for the words and buttons that lie on the picture. The small strip above the text carries less of them. */
export const room = (H: number): [number, number] => (H < 215 ? [20, 0] : [46, 24]);
