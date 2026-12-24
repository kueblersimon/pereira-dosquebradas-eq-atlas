import React from 'react';
import { Pause, Play } from 'lucide-react';
import { useAtlas } from '../context/AppContext';
import { useMoment, type StoryClock } from '../lib/clock';

/** Moves the picture through time by hand. */
export const ClockBar: React.FC<{ clock: StoryClock; now: (t: number) => string; label: string }> = ({ clock, now, label }) => {
  const en = useAtlas().lang === 'en';
  const { t, playing } = useMoment(clock);
  const { end } = clock.run;
  if (!end) return null;
  return (
    <div className="time-bar">
      <button type="button" className="btn-outline" onClick={() => (playing ? clock.pause() : clock.play())} aria-label={playing ? (en ? 'Pause' : 'Pausa') : en ? 'Play' : 'Reproducir'}>
        {playing ? <Pause size={17} /> : <Play size={17} />}
      </button>
      <input type="range" min={0} max={end} step={end / 400} value={t} onChange={(e) => clock.seek(Number(e.target.value))} aria-label={label} aria-valuetext={now(t)} />
      <strong>{now(t)}</strong>
    </div>
  );
};
