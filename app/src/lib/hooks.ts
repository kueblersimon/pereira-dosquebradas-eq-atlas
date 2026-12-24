import { useEffect, useRef, useState } from 'react';

/** Width of an element in CSS pixels, so drawings can be laid out at real size instead of shrinking their text. */
export function useWidth<T extends HTMLElement>(fallback = 640): [React.RefObject<T | null>, number] {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(fallback);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => el.clientWidth > 0 && setWidth(el.clientWidth);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, width];
}

export const prefersReducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;

/** Follows a target value smoothly, or jumps straight to it when the person asked for less motion. */
export function useGlide(target: number, seconds = 1.1) {
  const [v, setV] = useState(target);
  const now = useRef(target);
  useEffect(() => {
    const from = now.current;
    if (from === target) return;
    if (prefersReducedMotion()) {
      now.current = target;
      setV(target);
      return;
    }
    const began = performance.now();
    let raf = requestAnimationFrame(function step(time) {
      const k = Math.max(0, Math.min(1, (time - began) / (seconds * 1000)));
      now.current = k === 1 ? target : from + (target - from) * k * k * (3 - 2 * k);
      setV(now.current);
      if (k < 1) raf = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(raf);
  }, [target, seconds]);
  return v;
}
