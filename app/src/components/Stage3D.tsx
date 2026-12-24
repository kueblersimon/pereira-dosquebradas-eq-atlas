import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Maximize2, Minus, Plus, RotateCcw, X } from 'lucide-react';
import { useAtlas } from '../context/AppContext';
import { camera, type P3, type View3D } from '../lib/view3d';
import { prefersReducedMotion } from '../lib/hooks';

export interface Frame { W: number; H: number; view: View3D; dpr: number }
export interface Limits {
  /** Smallest and largest zoom, as multiples of the first view. */
  zoom: [number, number];
  /** How far the middle of the picture may be moved: west to east, south to north, down to up. */
  box: [[number, number], [number, number], [number, number]];
  /** Lowest and highest look, in degrees. Below 0 looks from underneath. */
  pitch?: [number, number];
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
export const wrap = (deg: number) => ((((deg + 180) % 360) + 360) % 360) - 180;

/** What the person changed, kept apart from the scene's own camera so that both can move at once. */
interface Hand { yaw: number; pitch: number; zoom: number; focus: P3 }
const STILL: Hand = { yaw: 0, pitch: 0, zoom: 1, focus: [0, 0, 0] };
const add = (h: View3D, d: Hand): View3D => ({ yaw: wrap(h.yaw + d.yaw), pitch: h.pitch + d.pitch, zoom: h.zoom * d.zoom, focus: h.focus.map((f, i) => f + d.focus[i] / h.zoom) as P3 });
const between = (h: View3D, v: View3D): Hand => ({ yaw: wrap(v.yaw - h.yaw), pitch: v.pitch - h.pitch, zoom: v.zoom / h.zoom, focus: v.focus.map((f, i) => (f - h.focus[i]) * h.zoom) as P3 });
const tame = (v: View3D, zoom: number, l: Limits): View3D => ({
  yaw: v.yaw,
  pitch: clamp(v.pitch, ...(l.pitch ?? [-60, 89])),
  zoom: clamp(v.zoom, zoom * l.zoom[0], zoom * l.zoom[1]),
  focus: v.focus.map((f, i) => clamp(f, ...l.box[i])) as P3,
});

/**
 * The frame every 3D scene shares. One finger or the mouse turns it, two fingers or the wheel zoom, two fingers or
 * Shift slide it. On the page an up-down swipe keeps scrolling; full screen gives every gesture to the scene.
 */
export const Stage3D: React.FC<{
  draw: (ctx: CanvasRenderingContext2D, f: Frame) => void;
  /** The scene's own camera, for a given size of the picture. It may move while the scene plays. */
  home: (W: number, H: number) => View3D;
  /** The camera glides to the new `home` when this changes. */
  homeKey?: string;
  limits: Limits;
  label: string;
  className?: string;
  /** What the colours and signs mean. Always right below the picture. */
  legend?: React.ReactNode;
  /** Buttons and sliders. They come along to full screen. */
  dock?: React.ReactNode;
  /** Point of the picture the zoom buttons move towards, as shares of its width and height. */
  aim?: [number, number];
  onTap?: (x: number, y: number, f: Frame) => void;
  children?: React.ReactNode;
}> = ({ draw, home, homeKey = '', limits, label, className = '', legend, dock, aim = [0.5, 0.5], onTap, children }) => {
  const { lang } = useAtlas();
  const en = lang === 'en';
  const shell = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const fingers = useRef(new Map<number, { x: number; y: number }>());
  const moved = useRef(0);
  const glide = useRef(0);
  const [{ W, H }, setSize] = useState({ W: 0, H: 0 });
  const [hand, setHand] = useState<Hand>(STILL);
  const [full, setFull] = useState(false);
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const base = home(W, H);
  const view = tame(add(base, hand), base.zoom, limits);
  const now = useRef({ base, view, W, H, limits });
  const key = useRef(homeKey);

  /** Lets go of the person's own view step by step. */
  const release = useCallback((from: Hand) => {
    cancelAnimationFrame(glide.current);
    if (prefersReducedMotion()) return setHand(STILL);
    const t0 = performance.now();
    setHand(from);
    const step = (time: number) => {
      const k = clamp((time - t0) / 1000, 0, 1);
      const left = 1 - k * k * (3 - 2 * k);
      setHand(k === 1 ? STILL : { yaw: from.yaw * left, pitch: from.pitch * left, zoom: from.zoom ** left, focus: from.focus.map((f) => f * left) as P3 });
      if (k < 1) glide.current = requestAnimationFrame(step);
    };
    glide.current = requestAnimationFrame(step);
  }, []);
  // The view that was on the screen before the scene picked a new camera
  const last = useRef(view);
  useLayoutEffect(() => {
    if (key.current === homeKey) return;
    key.current = homeKey;
    release(between(base, last.current));
  });
  useEffect(() => () => cancelAnimationFrame(glide.current), []);
  useEffect(() => {
    now.current = { base, view, W, H, limits };
    if (key.current === homeKey) last.current = view;
  });

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = () => el.clientWidth > 0 && setSize({ W: el.clientWidth, H: el.clientHeight });
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const cv = canvas.current;
    const ctx = cv?.getContext('2d');
    if (!cv || !ctx || !W) return;
    const [w, h] = [Math.round(W * dpr), Math.round(H * dpr)];
    if (cv.width !== w || cv.height !== h) {
      cv.width = w;
      cv.height = h;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    draw(ctx, { W, H, view, dpr });
  });

  const change = useCallback((f: (v: View3D, W: number, H: number) => View3D) => {
    cancelAnimationFrame(glide.current);
    const s = now.current;
    const next = tame(f(s.view, s.W, s.H), s.base.zoom, s.limits);
    s.view = next; // several events can arrive before the next picture
    setHand(between(s.base, next));
  }, []);
  const slide = (v: View3D, dx: number, dy: number, w: number, h: number): View3D => {
    const c = camera(v, w, h);
    return { ...v, focus: v.focus.map((f, k) => f - (dx * c.right[k] - dy * c.up[k]) / c.s) as P3 };
  };
  /** Zooms without moving the point under the finger or the mouse. */
  const zoomAt = useCallback((v: View3D, factor: number, x: number, y: number, w: number, h: number): View3D => {
    const { base: b, limits: l } = now.current;
    const zoom = clamp(v.zoom * factor, b.zoom * l.zoom[0], b.zoom * l.zoom[1]);
    const k = 1 - zoom / v.zoom;
    return slide({ ...v, zoom }, (x - w / 2) * k, (y - h / 2) * k, w, h);
  }, []);

  const onDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    if (!fingers.current.size) moved.current = 0;
    fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
  };
  const onMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const was = fingers.current.get(e.pointerId);
    if (!was) return;
    const [dx, dy] = [e.clientX - was.x, e.clientY - was.y];
    const other = [...fingers.current].find(([id]) => id !== e.pointerId)?.[1];
    fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    moved.current += Math.abs(dx) + Math.abs(dy);
    if (moved.current < 6) return;
    if (other) {
      const r = e.currentTarget.getBoundingClientRect();
      const gap = (p: { x: number; y: number }) => Math.max(20, Math.hypot(p.x - other.x, p.y - other.y));
      const factor = gap({ x: e.clientX, y: e.clientY }) / gap(was);
      change((v, w, h) => slide(zoomAt(v, factor, (e.clientX + other.x) / 2 - r.left, (e.clientY + other.y) / 2 - r.top, w, h), dx / 2, dy / 2, w, h));
    } else if (e.shiftKey || e.buttons === 2 || e.buttons === 4) change((v, w, h) => slide(v, dx, dy, w, h));
    else change((v) => ({ ...v, yaw: v.yaw + dx * 0.38, pitch: v.pitch + dy * 0.3 }));
  };
  const onUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    fingers.current.delete(e.pointerId);
    if (e.type !== 'pointerup' || moved.current >= 6) return;
    const r = e.currentTarget.getBoundingClientRect();
    onTap?.(e.clientX - r.left, e.clientY - r.top, { W, H, view, dpr });
  };
  const onKey = (e: React.KeyboardEvent) => {
    const by = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (by) change((v, w, h) => (e.shiftKey ? slide(v, by[0] * -30, by[1] * -30, w, h) : { ...v, yaw: v.yaw + by[0] * 8, pitch: v.pitch + by[1] * 6 }));
    else if (e.key === '+' || e.key === '=') change((v) => ({ ...v, zoom: v.zoom * 1.25 }));
    else if (e.key === '-') change((v) => ({ ...v, zoom: v.zoom / 1.25 }));
    else return;
    e.preventDefault();
  };
  // React listens to the wheel passively, which would scroll the page along with the zoom
  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    const wheel = (e: WheelEvent) => {
      if (!full && !e.ctrlKey) return;
      e.preventDefault();
      const r = el.getBoundingClientRect();
      change((v, w, h) => zoomAt(v, Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015)), e.clientX - r.left, e.clientY - r.top, w, h));
    };
    el.addEventListener('wheel', wheel, { passive: false });
    return () => el.removeEventListener('wheel', wheel);
  }, [full, change, zoomAt]);

  // Full screen: Escape and the phone's back button close it, and the page behind stays still
  const openFull = () => {
    window.history.pushState({ block3d: true }, '');
    setFull(true);
  };
  const closeFull = useCallback(() => {
    if (window.history.state?.block3d) window.history.back();
    else setFull(false);
  }, []);
  useEffect(() => {
    if (!full) return;
    const leave = () => setFull(false);
    const press = (e: KeyboardEvent) => e.key === 'Escape' && closeFull();
    window.addEventListener('popstate', leave);
    window.addEventListener('keydown', press);
    document.body.classList.add('block3d-open');
    shell.current?.focus({ preventScroll: true });
    return () => {
      window.removeEventListener('popstate', leave);
      window.removeEventListener('keydown', press);
      document.body.classList.remove('block3d-open');
    };
  }, [full, closeFull]);

  const touched = hand !== STILL;
  return (
    <div ref={shell} className={`block3d-shell ${full ? 'full' : ''}`} tabIndex={-1} {...(full ? { role: 'dialog', 'aria-modal': true, 'aria-label': en ? '3D view, full screen' : 'Vista 3D, pantalla completa' } : {})}>
      <div className={`stage-frame ${legend ? 'keyed' : ''}`}>
        <div ref={box} className={`block3d ${className}`}>
          <canvas
            ref={canvas}
            className={full ? 'loose' : ''}
            role="img"
            tabIndex={0}
            aria-label={`${label} ${en ? 'Arrow keys turn it, plus and minus zoom.' : 'Las flechas lo giran; más y menos acercan y alejan.'}`}
            onPointerDown={onDown}
            onPointerMove={onMove}
            onPointerUp={onUp}
            onPointerCancel={onUp}
            onContextMenu={(e) => e.preventDefault()}
            onKeyDown={onKey}
          />
          <div className="block3d-tools">
            {full
              ? <button type="button" className="tool stage-close" onClick={closeFull} aria-label={en ? 'Close full screen' : 'Cerrar pantalla completa'}><X size={19} /></button>
              : <button type="button" className="tool stage-full" onClick={openFull} aria-label={en ? 'Full screen, move freely' : 'Pantalla completa, mover libremente'} title={en ? 'Full screen' : 'Pantalla completa'}><Maximize2 size={18} /></button>}
            <button type="button" className="tool" onClick={() => change((v, w, h) => zoomAt(v, 1.4, w * aim[0], h * aim[1], w, h))} aria-label={en ? 'Zoom in' : 'Acercar'}><Plus size={19} /></button>
            <button type="button" className="tool" onClick={() => change((v) => ({ ...v, zoom: v.zoom / 1.4 }))} aria-label={en ? 'Zoom out' : 'Alejar'}><Minus size={19} /></button>
            {touched && <button type="button" className="tool" onClick={() => release(hand)} aria-label={en ? 'Back to the first view' : 'Volver a la vista inicial'}><RotateCcw size={17} /></button>}
          </div>
          {children}
        </div>
        {legend && <div className="stage-legend">{legend}</div>}
      </div>
      {(dock || full) && (
        <div className="block3d-dock">
          {dock}
          {full && <p className="block3d-hint">{en ? 'One finger turns. Two fingers zoom and slide. With a mouse: drag, wheel, and Shift + drag.' : 'Un dedo gira. Dos dedos acercan y desplazan. Con ratón: arrastrar, rueda y Mayús + arrastrar.'}</p>}
        </div>
      )}
    </div>
  );
};

/** One entry of a legend: a colour or a small sign and what it means. */
export const Key: React.FC<{ look: React.CSSProperties | string; children: React.ReactNode }> = ({ look, children }) => (
  <span><i style={typeof look === 'string' ? { background: look } : look} />{children}</span>
);
