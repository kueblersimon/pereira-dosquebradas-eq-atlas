import { useCallback, useEffect, useRef, useState } from 'react';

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

/**
 * Animation clock in seconds. Starts by itself the first time `ref` scrolls into view (unless the person
 * asked their device for less motion), pauses when it leaves the screen, and wraps or stops at `end`.
 */
export function useClock(end: number, speed: number, opts: { loop?: boolean; initial?: number } = {}) {
  const { loop = false, initial = 0 } = opts;
  const ref = useRef<HTMLDivElement>(null);
  const [t, setT] = useState(initial);
  const [playing, setPlaying] = useState(false);
  const [visible, setVisible] = useState(false);
  const started = useRef(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([e]) => {
        setVisible(e.isIntersecting);
        if (e.isIntersecting && !started.current) {
          started.current = true;
          if (!prefersReducedMotion()) setPlaying(true);
        }
      },
      { threshold: 0.35 }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    if (!playing || !visible) return;
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      // the first frame's timestamp can lie slightly before `last`
      const dt = Math.max(0, Math.min(0.1, (now - last) / 1000)) * speed;
      last = now;
      setT((v) => (v + dt < end ? v + dt : loop ? 0 : end));
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, visible, end, speed, loop]);

  useEffect(() => {
    if (!loop && t >= end) setPlaying(false);
  }, [t, end, loop]);

  const toggle = useCallback(() => {
    setT((v) => (v >= end ? 0 : v));
    setPlaying((p) => !p);
  }, [end]);
  const seek = useCallback((v: number) => {
    setPlaying(false);
    setT(v);
  }, []);
  const play = useCallback((from: number) => {
    setT(from);
    setPlaying(true);
  }, []);
  return { ref, t, playing, toggle, seek, play };
}
