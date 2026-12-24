import { useEffect, useRef, useSyncExternalStore } from 'react';
import { prefersReducedMotion } from './hooks';

export interface Run {
  /** Changes with every new picture. The clock then starts afresh. */
  key: string;
  /** Length in seconds of the clock. 0 means a still picture. */
  end: number;
  /** Seconds of the clock per second of real time. */
  speed: number;
  loop?: boolean;
  /** Moment that shows the idea best. Shown when the device asks for less motion, or after going back. */
  still: number;
}

/**
 * The one clock of the story. The picture, its caption and the lines below it all read the same moment,
 * and only those parts are drawn again when it ticks.
 */
export class StoryClock {
  t = 0;
  playing = false;
  run: Run = { key: '', end: 0, speed: 1, still: 0 };
  private raf = 0;
  private last = 0;
  private hold = 0;
  private heard = new Set<() => void>();
  private shot = { t: 0, playing: false };

  listen = (f: () => void) => {
    this.heard.add(f);
    return () => { this.heard.delete(f); };
  };
  read = () => this.shot;
  private tell() {
    this.shot = { t: this.t, playing: this.playing };
    this.heard.forEach((f) => f());
  }
  private tick = (now: number) => {
    if (now < this.hold) {
      this.last = now;
      this.raf = requestAnimationFrame(this.tick);
      return;
    }
    // the first frame's timestamp can lie slightly before `last`
    const dt = Math.max(0, Math.min(0.1, (now - this.last) / 1000)) * this.run.speed;
    this.last = now;
    this.t += dt;
    if (this.t >= this.run.end) {
      this.t = this.run.loop ? 0 : this.run.end;
      if (!this.run.loop) this.playing = false;
    }
    if (this.playing) this.raf = requestAnimationFrame(this.tick);
    this.tell();
  };
  /** `wait` holds the first moment for that many seconds, so that the camera can arrive first. */
  play(from = this.t >= this.run.end ? 0 : this.t, wait = 0) {
    cancelAnimationFrame(this.raf);
    this.t = from;
    this.playing = this.run.end > 0;
    this.last = performance.now();
    this.hold = this.last + wait * 1000;
    if (this.playing) this.raf = requestAnimationFrame(this.tick);
    this.tell();
  }
  pause() {
    cancelAnimationFrame(this.raf);
    this.playing = false;
    this.tell();
  }
  seek(t: number) {
    this.t = t;
    this.pause();
  }
  /** Begins a new picture. `rest` shows its telling moment instead of running, as after a step back. */
  start(run: Run, rest: boolean, wait: number) {
    this.run = run;
    if (!run.end) return this.seek(0);
    if (prefersReducedMotion() || (rest && !run.loop)) return this.seek(run.still);
    this.play(0, wait);
  }
}

export function useStoryClock() {
  const ref = useRef<StoryClock | null>(null);
  const clock = (ref.current ??= new StoryClock());
  useEffect(() => () => clock.pause(), [clock]);
  return clock;
}
export const useMoment = (clock: StoryClock) => useSyncExternalStore(clock.listen, clock.read);
