import { blend, ease, hex } from './draw3d';
import type { Camera, P3 } from './view3d';
import { P_SPEED_KM_S, S_SPEED_KM_S } from './waves';

/**
 * How three stations find the place where the rock broke. Positions of the stations are real, arrival times are
 * calculated with the same average speeds as the waves in the picture. Real agencies use dozens of stations.
 */
export const STATION_IDS = ['CTRUJ', 'ARMEC', 'CANSE'] as const;
export const STATION_COLORS = ['#7A4FB5', '#0F766E', '#B45309'];
/** Kilometres per second of waiting between the quick and the strong wave. */
export const KM_PER_SECOND = 1 / (1 / S_SPEED_KM_S - 1 / P_SPEED_KM_S);

/** The clock of this picture, in seconds: listen, turn the wait into a distance, swing the strings. */
export const LISTEN_TO = 9;
export const REACH_TO = 13;
export const SWING_TO = 17.5;
export const LOCATE_END = 20;
/** Seconds after the break began, while the stations listen. */
export const quakeSecond = (t: number) => Math.min(38, (t / LISTEN_TO) * 38);

export interface Station {
  id: string;
  n: number;
  color: string;
  /** Kilometres to the start, straight through the ground. */
  km: number;
  p: number;
  s: number;
  gap: number;
  /** On the ground, and the same place at sea level, where the string hangs. */
  top: P3;
  hang: P3;
}

export function buildStations(list: Array<{ id: string; top: P3 }>, start: P3): Station[] {
  return list.map(({ id, top }, i) => {
    const hang: P3 = [top[0], top[1], 0];
    const km = Math.hypot(...start.map((v, k) => v - hang[k]));
    const [p, s] = [km / P_SPEED_KM_S, km / S_SPEED_KM_S];
    return { id, n: i + 1, color: STATION_COLORS[i], km, p, s, gap: s - p, top, hang };
  });
}

/** End of the string of a station: it hangs straight down, then swings until all three meet. */
function tip(st: Station, start: P3, t: number, i: number): P3 {
  const reach = ease((t - LISTEN_TO - i * 0.7) / 2);
  const goal = start.map((v, k) => (v - st.hang[k]) / st.km);
  const tilt = Math.acos(-goal[2]);
  const flat = Math.hypot(goal[0], goal[1]);
  // searching: it first swings a little too far, then settles
  const k = (t - REACH_TO) / (SWING_TO - REACH_TO);
  const swing = k <= 0 ? 0 : k >= 1 ? 1 : ease(k) + 0.28 * Math.sin(k * Math.PI * 2 + i) * (1 - k) * k * 4 * 0.6;
  const a = tilt * swing;
  const L = st.km * reach;
  return [st.hang[0] + (goal[0] / flat) * Math.sin(a) * L, st.hang[1] + (goal[1] / flat) * Math.sin(a) * L, -Math.cos(a) * L];
}

/** Below the ground: the strings and, faintly, everywhere else their ends could be. */
export function drawStrings(ctx: CanvasRenderingContext2D, cam: Camera, stations: Station[], start: P3, t: number) {
  stations.forEach((st, i) => {
    const reach = ease((t - LISTEN_TO - i * 0.7) / 2);
    if (reach <= 0) return;
    const R = st.km * reach;
    // the bowl: one arc for every direction the string could swing to
    ctx.strokeStyle = st.color;
    ctx.lineWidth = 1;
    ctx.globalAlpha = 0.3 * (1 - 0.55 * ease((t - SWING_TO) / 1.5));
    for (let d = 0; d < 6; d++) {
      const [c, s] = [Math.cos((d / 6) * Math.PI), Math.sin((d / 6) * Math.PI)];
      ctx.beginPath();
      for (let k = -14; k <= 14; k++) {
        const a = (k / 14) * 1.15;
        const q = cam.to([st.hang[0] + c * Math.sin(a) * R, st.hang[1] + s * Math.sin(a) * R, -Math.cos(a) * R]);
        if (k === -14) ctx.moveTo(...q);
        else ctx.lineTo(...q);
      }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  });
  stations.forEach((st, i) => {
    if (t <= LISTEN_TO + i * 0.7) return;
    const end = tip(st, start, t, i);
    ctx.beginPath();
    ctx.moveTo(...cam.to(st.hang));
    ctx.lineTo(...cam.to(end));
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 5.4;
    ctx.stroke();
    ctx.strokeStyle = st.color;
    ctx.lineWidth = 2.8;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(...cam.to(end), 5, 0, Math.PI * 2);
    ctx.fillStyle = st.color;
    ctx.fill();
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 1.6;
    ctx.stroke();
  });
}

/** On the ground: numbered stations that tremble when a wave reaches them. */
export function drawStations(ctx: CanvasRenderingContext2D, cam: Camera, stations: Station[], t: number) {
  const q = quakeSecond(t);
  for (const st of stations) {
    const [x, y] = cam.to(st.top);
    const strong = q > st.s;
    const live = t < LISTEN_TO && q > st.p ? (strong ? 4.5 * Math.exp(-(q - st.s) / 5) : 1.4 * Math.exp(-(q - st.p) / 6)) : 0;
    const shiver = live * Math.sin(q * 9);
    const tone = blend(hex(st.color), hex(strong ? '#C83E2B' : '#0E6BA8'), Math.min(0.8, live / 2));
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + shiver, y - 22);
    ctx.strokeStyle = '#131A22';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x + shiver, y - 30, 12, 0, Math.PI * 2);
    ctx.fillStyle = `rgb(${tone.map(Math.round).join(',')})`;
    ctx.fill();
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.font = '700 14px "IBM Plex Sans", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fff';
    ctx.fillText(String(st.n), x + shiver, y - 25);
  }
}
