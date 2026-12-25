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

/** The clock of this picture, in seconds: listen, turn the wait into a distance, look where the balls meet. */
export const LISTEN_TO = 9;
export const REACH_TO = 13.5;
export const MEET_TO = 18.5;
export const LOCATE_END = 21;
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
  /** On the ground, and the same place at sea level, the middle of its ball. */
  top: P3;
  base: P3;
}

export function buildStations(list: Array<{ id: string; top: P3 }>, start: P3): Station[] {
  return list.map(({ id, top }, i) => {
    const base: P3 = [top[0], top[1], 0];
    const km = Math.hypot(...start.map((v, k) => v - base[k]));
    const [p, s] = [km / P_SPEED_KM_S, km / S_SPEED_KM_S];
    return { id, n: i + 1, color: STATION_COLORS[i], km, p, s, gap: s - p, top, base };
  });
}

/** How far the ball of a station has grown, 0 to 1. */
export const reached = (i: number, t: number) => ease((t - LISTEN_TO - i * 0.8) / 2.4);

/** The lower half of the line on which two balls cut each other, as an arc from the ground down and up again. */
function seam(a: Station, b: Station) {
  const [dx, dy] = [b.base[0] - a.base[0], b.base[1] - a.base[1]];
  const D = Math.hypot(dx, dy);
  const along = (a.km ** 2 - b.km ** 2 + D * D) / (2 * D);
  const r = Math.sqrt(Math.max(0, a.km ** 2 - along ** 2));
  const mid = [a.base[0] + (dx / D) * along, a.base[1] + (dy / D) * along];
  return {
    at: (phi: number): P3 => [mid[0] - (dy / D) * r * Math.cos(phi), mid[1] + (dx / D) * r * Math.cos(phi), -r * Math.sin(phi)],
    /** Angle at which the arc passes a point. */
    of: (p: P3) => Math.atan2(-p[2], (p[0] - mid[0]) * (-dy / D) + (p[1] - mid[1]) * (dx / D)),
  };
}

/** Around every station a see-through half ball: the start lies somewhere on its skin. Where all three meet, it is. */
export function drawSpheres(ctx: CanvasRenderingContext2D, cam: Camera, stations: Station[], start: P3, t: number) {
  const tilt = Math.abs(cam.up[2] > 0 ? Math.sqrt(1 - cam.up[2] ** 2) : 1);
  const calm = 1 - 0.35 * ease((t - REACH_TO) / 1.5);
  stations.forEach((st, i) => {
    const R = st.km * reached(i, t) * cam.s;
    if (R < 2) return;
    const [x, y] = cam.to(st.base);
    const rgb = hex(st.color).join(',');
    const glass = ctx.createRadialGradient(x, y, R * 0.25, x, y, R);
    glass.addColorStop(0, `rgba(${rgb},${0.05 * calm})`);
    glass.addColorStop(0.75, `rgba(${rgb},${0.15 * calm})`);
    glass.addColorStop(1, `rgba(${rgb},${0.4 * calm})`);
    ctx.beginPath();
    ctx.arc(x, y, R, 0, Math.PI);
    ctx.ellipse(x, y, R, R * tilt, 0, Math.PI, 2 * Math.PI);
    ctx.fillStyle = glass;
    ctx.fill();
    ctx.beginPath();
    ctx.arc(x, y, R, 0, Math.PI);
    ctx.strokeStyle = `rgba(${rgb},0.85)`;
    ctx.lineWidth = 1.6;
    ctx.stroke();
    // two rings on the skin, so the eye reads a ball
    ctx.lineWidth = 0.9;
    ctx.strokeStyle = `rgba(${rgb},0.35)`;
    for (const a of [0.42, 0.9]) {
      const [p, q] = cam.to([st.base[0], st.base[1], -Math.sin(a) * st.km * reached(i, t)]);
      ctx.beginPath();
      ctx.ellipse(p, q, R * Math.cos(a), R * Math.cos(a) * tilt, 0, 0, 2 * Math.PI);
      ctx.stroke();
    }
  });
  // where two balls cut each other there is a line, and the three lines cross in one point
  const k = ease((t - REACH_TO) / (MEET_TO - REACH_TO - 0.6));
  if (k <= 0) return;
  ctx.lineCap = 'round';
  for (const [a, b] of [[0, 1], [1, 2], [2, 0]]) {
    const s = seam(stations[a], stations[b]);
    const goal = s.of(start);
    for (const from of [0, Math.PI]) {
      ctx.beginPath();
      for (let i = 0; i <= 40; i++) ctx[i ? 'lineTo' : 'moveTo'](...cam.to(s.at(from + (goal - from) * k * (i / 40))));
      ctx.strokeStyle = 'rgba(19,26,34,0.75)';
      ctx.lineWidth = 4.6;
      ctx.stroke();
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 2.4;
      ctx.stroke();
    }
  }
  ctx.lineCap = 'butt';
}

/** On the ground: the rim of each ball, and a sign that says what its size means. */
function drawReach(ctx: CanvasRenderingContext2D, cam: Camera, stations: Station[], t: number, W: number, en: boolean) {
  const mid = [0, 1].map((k) => stations.reduce((s, q) => s + q.base[k], 0) / stations.length);
  const tilt = Math.sqrt(Math.max(0, 1 - cam.up[2] ** 2));
  const one = (v: number) => v.toLocaleString(en ? 'en-US' : 'es-CO', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  stations.forEach((st, i) => {
    const k = reached(i, t);
    if (k <= 0.02) return;
    const R = st.km * k;
    const [x, y] = cam.to(st.base);
    ctx.beginPath();
    ctx.ellipse(x, y, R * cam.s, R * cam.s * tilt, 0, 0, 2 * Math.PI);
    ctx.strokeStyle = st.color;
    ctx.lineWidth = 1.6;
    ctx.stroke();
    const [dx, dy] = [st.base[0] - mid[0], st.base[1] - mid[1]];
    const l = Math.hypot(dx, dy) || 1;
    const end = cam.to([st.base[0] + (dx / l) * R, st.base[1] + (dy / l) * R, 0]);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(...end);
    ctx.lineWidth = 2.2;
    ctx.setLineDash([5, 3]);
    ctx.stroke();
    ctx.setLineDash([]);
    const say = `${one(st.gap)} s = ${Math.round(st.km)} km`;
    ctx.font = '700 12.5px "IBM Plex Sans", system-ui, sans-serif';
    const w = ctx.measureText(say).width + 14;
    const left = Math.max(6, Math.min(W - w - 6, end[0] - w / 2));
    ctx.beginPath();
    ctx.roundRect(left, end[1] - 11, w, 22, 6);
    ctx.fillStyle = st.color;
    ctx.fill();
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.textAlign = 'left';
    ctx.fillStyle = '#fff';
    ctx.fillText(say, left + 7, end[1] + 4.5);
  });
}

/** On the ground: numbered stations that tremble when a wave reaches them. */
export function drawStations(ctx: CanvasRenderingContext2D, cam: Camera, stations: Station[], t: number, W: number, en: boolean) {
  const q = quakeSecond(t);
  drawReach(ctx, cam, stations, t, W, en);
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
