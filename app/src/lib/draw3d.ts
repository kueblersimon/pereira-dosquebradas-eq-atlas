import type { Camera, P3 } from './block3d';

/** Small drawing helpers the 3D scenes share. */
export function pen(ctx: CanvasRenderingContext2D, cam: Camera, W: number) {
  const taken: Array<[number, number, number, number]> = [];
  const path = (pts: P3[], close = true) => {
    ctx.beginPath();
    pts.forEach((p, i) => (i ? ctx.lineTo(...cam.to(p)) : ctx.moveTo(...cam.to(p))));
    if (close) ctx.closePath();
  };
  const fill = (color: string | CanvasGradient) => {
    ctx.fillStyle = color;
    ctx.fill();
  };
  const stroke = (color: string, width: number, dash: number[] = []) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineJoin = 'round';
    ctx.setLineDash(dash);
    ctx.stroke();
    ctx.setLineDash([]);
  };
  /** Text with a light edge. It stays inside the picture; with `must` false it gives way to earlier names. */
  const text = (str: string, [x, y]: [number, number], o: { color?: string; align?: 'left' | 'center' | 'right'; size?: number; weight?: number; must?: boolean; halo?: string } = {}) => {
    const { color = '#131A22', align = 'left', size = 13, weight = 700, must = true, halo = 'rgba(255,255,255,0.92)' } = o;
    ctx.font = `${weight} ${size}px "IBM Plex Sans", system-ui, sans-serif`;
    const w = ctx.measureText(str).width;
    const left = Math.max(6, Math.min(W - w - 6, align === 'left' ? x : align === 'right' ? x - w : x - w / 2));
    if (!must && taken.some(([l, t, r, b]) => left < r + 5 && left + w > l - 5 && y - size < b && y + 4 > t)) return false;
    taken.push([left, y - size, left + w, y + 4]);
    ctx.textAlign = 'left';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = halo;
    ctx.lineWidth = 4;
    ctx.strokeText(str, left, y);
    ctx.fillStyle = color;
    ctx.fillText(str, left, y);
    return true;
  };
  const dot = (p: P3, r: number, color: string, edge = '#fff', w = 1.8) => {
    ctx.beginPath();
    ctx.arc(...cam.to(p), r, 0, Math.PI * 2);
    fill(color);
    if (w) stroke(edge, w);
  };
  return { path, fill, stroke, text, dot };
}

export const hex = (c: string) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
export const lit = (c: number[], light: number) => `rgb(${c.map((v) => Math.max(0, Math.min(255, Math.round(v * light)))).join(',')})`;
export const blend = (a: number[], b: number[], k: number) => a.map((v, i) => v + (b[i] - v) * k);
export const ease = (x: number) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
