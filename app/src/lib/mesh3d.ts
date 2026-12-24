import { camera, type P3, type View3D } from './view3d';

/**
 * Solid 3D surfaces for every stage. One hidden WebGL canvas draws them all and is copied into the stage's own canvas,
 * so names and signs can be painted on top. Without WebGL the same triangles are painted from back to front.
 */
export interface Mesh {
  n: number;
  pos: Float32Array;
  col: Uint8Array;
}
export interface Part {
  mesh: Mesh;
  /** Moves the piece, in the units of the scene, after its height was stretched. */
  at?: P3;
  /** Height factor above and below z = 0. */
  tall?: number;
  tallBelow?: number;
  alpha?: number;
  /** Shines through everything in front of it. */
  through?: boolean;
  /** Rebuilt for every picture, so it is not kept on the graphics card. */
  live?: boolean;
}
export type RGB = number[];

export class Shape {
  private pos: number[] = [];
  private col: number[] = [];
  tri(a: P3, b: P3, c: P3, ca: RGB, cb: RGB = ca, cc: RGB = ca) {
    this.pos.push(...a, ...b, ...c);
    for (const k of [ca, cb, cc]) this.col.push(Math.max(0, Math.min(255, k[0])), Math.max(0, Math.min(255, k[1])), Math.max(0, Math.min(255, k[2])), 255);
    return this;
  }
  /** Four corners in order; `cb` to `cd` give corners their own colour for soft transitions. */
  quad(a: P3, b: P3, c: P3, d: P3, ca: RGB, cb: RGB = ca, cc: RGB = cb, cd: RGB = ca) {
    return this.tri(a, b, c, ca, cb, cc).tri(a, c, d, ca, cc, cd);
  }
  done(): Mesh {
    return { n: this.pos.length / 3, pos: new Float32Array(this.pos), col: Uint8Array.from(this.col) };
  }
}

/** Keeps heavy geometry alive between visits, so opening a chapter twice does not build it twice. */
export function once<K extends object, T>(build: (k: K) => T) {
  const store = new WeakMap<K, T>();
  return (k: K) => {
    let v = store.get(k);
    if (!v) store.set(k, (v = build(k)));
    return v;
  };
}

const VERTEX = `
attribute vec3 p; attribute vec4 c;
uniform vec3 right, up, away, focus, move; uniform vec2 tall, size; uniform float reach;
varying vec4 tint;
void main() {
  vec3 q = vec3(p.xy, p.z * (p.z > 0.0 ? tall.x : tall.y)) + move - focus;
  gl_Position = vec4(dot(q, right) * size.x, dot(q, up) * size.y, dot(q, away) / reach, 1.0);
  tint = c;
}`;
const FRAGMENT = `
precision mediump float; varying vec4 tint; uniform float alpha;
void main() { gl_FragColor = vec4(tint.rgb * alpha, alpha); }`;

interface Engine {
  canvas: HTMLCanvasElement;
  gl: WebGLRenderingContext;
  at: Record<string, WebGLUniformLocation | null>;
  attr: [number, number];
  kept: WeakMap<Mesh, [WebGLBuffer, WebGLBuffer]>;
  live: [WebGLBuffer, WebGLBuffer];
}
let engine: Engine | null | undefined;

function start(): Engine | null {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl', { antialias: true, alpha: true, premultipliedAlpha: true });
    if (!gl) return null;
    const program = gl.createProgram()!;
    for (const [type, code] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]] as const) {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, code);
      gl.compileShader(s);
      gl.attachShader(program, s);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
    gl.useProgram(program);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    // Phones may take the graphics card away. The next picture then starts afresh
    canvas.addEventListener('webglcontextlost', () => (engine = undefined));
    const at = Object.fromEntries(['right', 'up', 'away', 'focus', 'move', 'tall', 'size', 'reach', 'alpha'].map((k) => [k, gl.getUniformLocation(program, k)]));
    const attr: [number, number] = [gl.getAttribLocation(program, 'p'), gl.getAttribLocation(program, 'c')];
    attr.forEach((a) => gl.enableVertexAttribArray(a));
    return { canvas, gl, at, attr, kept: new WeakMap(), live: [gl.createBuffer()!, gl.createBuffer()!] };
  } catch {
    return null;
  }
}
const ready = () => (engine === undefined ? (engine = start()) : engine);
export const hasGL = () => ready() !== null;

/** Draws the pieces into `ctx`, honouring its globalAlpha. `reach` is the largest distance from the middle of the view. */
export function solid(ctx: CanvasRenderingContext2D, view: View3D, W: number, H: number, dpr: number, parts: Part[], reach = 1500) {
  const cam = camera(view, W, H);
  const e = ready();
  // see-through pieces last, so that what lies behind them is already there
  const rank = (p: Part) => (p.through ? 2 : (p.alpha ?? 1) < 1 ? 1 : 0);
  const list = parts.filter((p) => p.mesh.n && (p.alpha ?? 1) > 0.01).sort((a, b) => rank(a) - rank(b));
  if (!e) return painter(ctx, cam, list);
  const { gl, canvas, at } = e;
  const [w, h] = [Math.round(W * dpr), Math.round(H * dpr)];
  if (canvas.width < w || canvas.height < h) {
    canvas.width = Math.max(canvas.width, w);
    canvas.height = Math.max(canvas.height, h);
  }
  gl.viewport(0, 0, w, h);
  gl.clearColor(0, 0, 0, 0);
  gl.depthMask(true);
  gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  gl.uniform3fv(at.right, cam.right);
  gl.uniform3fv(at.up, cam.up);
  gl.uniform3fv(at.away, cam.away);
  gl.uniform3fv(at.focus, view.focus);
  gl.uniform2f(at.size, (2 * cam.s) / W, (2 * cam.s) / H);
  gl.uniform1f(at.reach, reach);
  for (const p of list) {
    const alpha = p.alpha ?? 1;
    let bufs = p.live ? e.live : e.kept.get(p.mesh);
    const fresh = p.live || !bufs;
    if (!bufs) e.kept.set(p.mesh, (bufs = [gl.createBuffer()!, gl.createBuffer()!]));
    gl.bindBuffer(gl.ARRAY_BUFFER, bufs[0]);
    if (fresh) gl.bufferData(gl.ARRAY_BUFFER, p.mesh.pos, p.live ? gl.STREAM_DRAW : gl.STATIC_DRAW);
    gl.vertexAttribPointer(e.attr[0], 3, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, bufs[1]);
    if (fresh) gl.bufferData(gl.ARRAY_BUFFER, p.mesh.col, p.live ? gl.STREAM_DRAW : gl.STATIC_DRAW);
    gl.vertexAttribPointer(e.attr[1], 4, gl.UNSIGNED_BYTE, true, 0, 0);
    gl.uniform3fv(at.move, p.at ?? [0, 0, 0]);
    gl.uniform2f(at.tall, p.tall ?? 1, p.tallBelow ?? 1);
    gl.uniform1f(at.alpha, alpha);
    gl.depthMask(alpha === 1 && !p.through);
    if (p.through) gl.disable(gl.DEPTH_TEST);
    else gl.enable(gl.DEPTH_TEST);
    gl.drawArrays(gl.TRIANGLES, 0, p.mesh.n);
  }
  ctx.drawImage(canvas, 0, canvas.height - h, w, h, 0, 0, W, H);
}

function painter(ctx: CanvasRenderingContext2D, cam: ReturnType<typeof camera>, list: Part[]) {
  const base = ctx.globalAlpha;
  for (const level of [0, 1, 2]) {
    const tris: Array<{ d: number; q: Array<[number, number]>; color: string; alpha: number }> = [];
    for (const p of list) {
      const alpha = p.alpha ?? 1;
      if ((p.through ? 2 : alpha < 1 ? 1 : 0) !== level) continue;
      const [mx, my, mz] = p.at ?? [0, 0, 0];
      const { pos, col, n } = p.mesh;
      for (let i = 0; i < n; i += 3) {
        const v = [0, 1, 2].map((k): P3 => {
          const z = pos[(i + k) * 3 + 2];
          return [pos[(i + k) * 3] + mx, pos[(i + k) * 3 + 1] + my, z * (z > 0 ? p.tall ?? 1 : p.tallBelow ?? 1) + mz];
        });
        const mean = (c: number) => Math.round((col[i * 4 + c] + col[i * 4 + 4 + c] + col[i * 4 + 8 + c]) / 3);
        tris.push({ d: cam.far(v[0]) + cam.far(v[1]) + cam.far(v[2]), q: v.map(cam.to), color: `rgb(${mean(0)},${mean(1)},${mean(2)})`, alpha });
      }
    }
    tris.sort((a, b) => b.d - a.d);
    ctx.lineWidth = 0.7;
    for (const { q, color, alpha } of tris) {
      ctx.globalAlpha = base * alpha;
      ctx.beginPath();
      q.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.closePath();
      ctx.fillStyle = ctx.strokeStyle = color;
      ctx.fill();
      if (alpha === 1) ctx.stroke();
    }
  }
  ctx.globalAlpha = base;
}
