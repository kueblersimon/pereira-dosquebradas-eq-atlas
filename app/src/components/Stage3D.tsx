import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Minus, Plus, RotateCcw } from 'lucide-react';
import { useAtlas } from '../context/AppContext';

export interface Turn { yaw: number; pitch: number; zoom: number }
export interface Frame<V> { W: number; H: number; view: V; dpr: number }
export interface Limits { yaw: [number, number]; pitch: [number, number]; zoom: [number, number] }

const clamp = (v: number, [lo, hi]: [number, number]) => Math.max(lo, Math.min(hi, v));

/** A drawing on a second canvas that is only repeated when `key` changes. For parts that stay still while others move. */
export function useBaked() {
  const store = useRef<{ key: string; canvas: HTMLCanvasElement } | null>(null);
  return useCallback((key: string, W: number, H: number, dpr: number, paint: (ctx: CanvasRenderingContext2D) => void) => {
    const full = `${key}|${W}x${H}@${dpr}`;
    if (store.current?.key === full) return store.current.canvas;
    const canvas = store.current?.canvas ?? document.createElement('canvas');
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    const ctx = canvas.getContext('2d')!;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    paint(ctx);
    store.current = { key: full, canvas };
    return canvas;
  }, []);
}

/**
 * The frame every 3D scene shares: a canvas that fits its box, turns by dragging, zooms with buttons and keys.
 * On touch screens an up-down swipe keeps scrolling the page.
 */
export function Stage3D<V extends Turn>({ draw, home, limits, label, className = '', onTap, onView, children }: {
  draw: (ctx: CanvasRenderingContext2D, f: Frame<V>) => void;
  /** First view, for a given width of the picture. */
  home: (W: number) => V;
  limits: Limits;
  label: string;
  className?: string;
  onTap?: (x: number, y: number, f: Frame<V>) => void;
  /** Called when the person turns or zooms, so that automatic camera moves can stop. */
  onView?: () => void;
  children?: React.ReactNode;
}) {
  const { lang } = useAtlas();
  const en = lang === 'en';
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const finger = useRef<{ id: number; x: number; y: number; far: number } | null>(null);
  const [size, setSize] = useState({ W: 0, H: 0 });
  const [turned, setTurned] = useState<Partial<Turn> | null>(null);
  const { W, H } = size;
  const view = { ...home(W), ...turned } as V;
  const dpr = Math.min(2, window.devicePixelRatio || 1);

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
    if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) {
      cv.width = Math.round(W * dpr);
      cv.height = Math.round(H * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    draw(ctx, { W, H, view, dpr });
  });

  const change = (f: (v: V) => Partial<Turn>) => {
    onView?.();
    setTurned((was) => {
      const v = { ...home(W), ...was } as V;
      const n = { yaw: v.yaw, pitch: v.pitch, zoom: v.zoom, ...f(v) };
      const base = home(W).zoom;
      return { yaw: clamp(n.yaw, limits.yaw), pitch: clamp(n.pitch, limits.pitch), zoom: clamp(n.zoom, [limits.zoom[0] * base, limits.zoom[1] * base]) };
    });
  };
  const onDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (finger.current) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    finger.current = { id: e.pointerId, x: e.clientX, y: e.clientY, far: 0 };
  };
  const onMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const p = finger.current;
    if (p?.id !== e.pointerId) return;
    const [dx, dy] = [e.clientX - p.x, e.clientY - p.y];
    finger.current = { ...p, x: e.clientX, y: e.clientY, far: p.far + Math.abs(dx) + Math.abs(dy) };
    if (finger.current.far >= 6) change((v) => ({ yaw: v.yaw - dx * 0.35, pitch: v.pitch + (e.pointerType === 'mouse' ? dy * 0.3 : 0) }));
  };
  const onUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const p = finger.current;
    if (p?.id !== e.pointerId) return;
    finger.current = null;
    if (e.type !== 'pointerup' || p.far >= 6) return;
    const r = e.currentTarget.getBoundingClientRect();
    onTap?.(e.clientX - r.left, e.clientY - r.top, { W, H, view, dpr });
  };
  const onKey = (e: React.KeyboardEvent) => {
    const by = { ArrowLeft: [8, 0], ArrowRight: [-8, 0], ArrowUp: [0, 6], ArrowDown: [0, -6] }[e.key];
    if (by) change((v) => ({ yaw: v.yaw + by[0], pitch: v.pitch + by[1] }));
    else if (e.key === '+' || e.key === '=') change((v) => ({ zoom: v.zoom * 1.25 }));
    else if (e.key === '-') change((v) => ({ zoom: v.zoom / 1.25 }));
    else return;
    e.preventDefault();
  };

  return (
    <div ref={box} className={`block3d ${className}`}>
      <canvas ref={canvas} role="img" tabIndex={0} aria-label={label} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} onKeyDown={onKey} />
      <div className="block3d-tools row">
        <button type="button" className="tool" onClick={() => change((v) => ({ zoom: v.zoom * 1.35 }))} aria-label={en ? 'Zoom in' : 'Acercar'}><Plus size={19} /></button>
        <button type="button" className="tool" onClick={() => change((v) => ({ zoom: v.zoom / 1.35 }))} aria-label={en ? 'Zoom out' : 'Alejar'}><Minus size={19} /></button>
        {turned && <button type="button" className="tool" onClick={() => setTurned(null)} aria-label={en ? 'Back to the first view' : 'Volver a la vista inicial'}><RotateCcw size={17} /></button>}
      </div>
      {children}
    </div>
  );
}
