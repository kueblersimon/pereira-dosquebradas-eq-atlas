import React from 'react';
import { Pause, Play } from 'lucide-react';
import { useAtlas } from '../context/AppContext';
import type { useClock } from '../lib/hooks';

/** Play, slider and the present moment in words. The same for every moving picture. */
export const ClockBar: React.FC<{ clock: ReturnType<typeof useClock>; end: number; now: string; label: string }> = ({ clock, end, now, label }) => {
  const { lang } = useAtlas();
  const en = lang === 'en';
  return (
    <div className="story-bar">
      <button type="button" className="btn-outline" onClick={clock.toggle} aria-label={clock.playing ? (en ? 'Pause' : 'Pausa') : clock.t >= end ? (en ? 'Play again' : 'Repetir') : en ? 'Play' : 'Reproducir'}>
        {clock.playing ? <Pause size={17} /> : <Play size={17} />}
      </button>
      <input type="range" min={0} max={end} step={end / 400} value={clock.t} onChange={(e) => clock.seek(Number(e.target.value))} aria-label={label} aria-valuetext={now} />
      <strong>{now}</strong>
    </div>
  );
};
