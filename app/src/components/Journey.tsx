import React, { useLayoutEffect, useMemo, useRef } from 'react';
import { ArrowLeft, Pause, Play, RotateCcw, ZoomOut } from 'lucide-react';
import { useAtlas } from '../context/AppContext';
import { pick, type LayerId, type Surface } from '../lib/block3d';
import { useMoment, type Run, type StoryClock } from '../lib/clock';
import { pickPin } from '../lib/geo3d';
import { useGlide } from '../lib/hooks';
import type { Shake } from '../lib/shake';
import { pickAt, type Hit, type Picked, type Scale } from '../lib/shakeScene';
import type { View3D } from '../lib/view3d';
import { buildWorld, drawWorld, limitsOf, overview, plainLooks, toLevel, toWorld, type Level, type Looks } from '../lib/world';
import type { Tapped } from './BreakDetails';
import { Stage3D } from './Stage3D';

/** Everything that can be set in the world. What a shot leaves out stays as it was. */
export interface Setting {
  /** Planet cut open. */
  open: boolean;
  /** Clock of the arrows on and in the planet, or null without them. */
  flow: number | null;
  /** Million years from today, and whether the land is lifted off. */
  T: number;
  lift: boolean;
  on: Record<LayerId, boolean>;
  surface: Surface;
  /** Seconds after the break began. */
  quake: number;
  locate: number | null;
  stretch: number;
  cut: boolean;
  damage: boolean;
  pin: string | null;
  model: Shake;
  scale: Scale;
  street: number;
  picked: Picked | null;
  /** Mark the piece that the next level shows. */
  frame: boolean;
}

export interface Shot {
  level: Level;
  /** The camera, in the level's own units. */
  home: (W: number, H: number) => View3D;
  /** The scene at a moment of the clock. */
  set: (t: number) => Partial<Setting>;
  run?: Omit<Run, 'key'>;
  /** What is happening right now, written on the picture. */
  note?: (t: number) => [string, string?];
  label: string;
  legend: React.ReactNode;
  aim?: [number, number];
}

const LEVEL_NAMES: Array<{ en: string; es: string; wide: [string, string] }> = [
  { en: 'The planet', es: 'El planeta', wide: ['12,700 km across', '12.700 km de ancho'] },
  { en: 'Colombia', es: 'Colombia', wide: ['1,100 km across', '1.100 km de ancho'] },
  { en: 'The break', es: 'La ruptura', wide: ['210 km across', '210 km de ancho'] },
  { en: 'The two cities', es: 'Las dos ciudades', wide: ['31 km across', '31 km de ancho'] },
  { en: 'The street', es: 'La calle', wide: ['190 m across', '190 m de ancho'] },
];

/** The one moving picture of the story. It flies from scene to scene and can be zoomed out at every step. */
export const Journey: React.FC<{
  /** Changes whenever the picture changes. */
  id: string;
  shot: Shot;
  start: Setting;
  clock: StoryClock;
  /** Show the telling moment at once instead of running from the beginning. */
  rest: boolean;
  out: Level | null;
  onLevel: (out: Level | null) => void;
  dock: React.ReactNode;
  onTapped: (t: Tapped | null) => void;
  onPin: (id: string) => void;
  onPicked: (p: Picked | null) => void;
  children?: React.ReactNode;
}> = ({ id, shot, start, clock, rest, out, onLevel, dock, onTapped, onPin, onPicked, children }) => {
  const { data, lang } = useAtlas();
  const en = lang === 'en';
  const { t, playing } = useMoment(clock);
  const world = useMemo(() => buildWorld(data!), [data]);
  const key = out === null ? id : `${id}/out${out}`;
  const level = out ?? shot.level;

  const kept = useRef(start);
  // in the first picture after a change the clock still shows the old one
  const at = clock.run.key === key ? t : 0;
  const set = (kept.current = { ...kept.current, frame: false, lift: false, flow: null, ...shot.set(at) });
  const open = useGlide(set.open ? 1 : 0, 1.7);
  const lift = useGlide(set.lift ? 1 : 0, 1.3);
  const stretch = useGlide(set.stretch, 1.4);
  const cut = useGlide(set.cut ? 1 : 0, 1.3);
  const damage = useGlide(set.damage ? 1 : 0, 1.1);
  const frame = useGlide(set.frame ? 1 : 0, 0.7);
  const street = { model: set.model, scale: set.scale, t: set.street, picked: set.picked };
  const looks: Looks = out !== null ? plainLooks(street, 1) : [
    { open, frame, flow: set.flow },
    { T: set.T, lift, frame },
    { on: set.on, surface: set.surface, t: Math.round(set.quake * 5) / 5, frame, locate: set.locate },
    { stretch, damage, open: cut, picked: set.pin },
    street,
  ];

  // Where the flight to this picture began
  const held = useRef({ key, level, looks });
  const from = useRef({ level, looks });
  if (held.current.key !== key) from.current = { level: held.current.level, looks: held.current.looks };
  held.current = { key, level, looks };
  const steps = Math.abs(from.current.level - level);
  const seconds = steps ? 1.6 + 0.8 * steps : 1.2;

  useLayoutEffect(() => {
    if (clock.run.key === key) return;
    const run = out === null && shot.run ? shot.run : { end: 0, speed: 1, still: 0 };
    clock.start({ ...run, key }, rest, seconds * 0.85);
  });

  const hits = useRef<Hit[]>([]);
  const run = clock.run.key === key ? clock.run : null;
  const names = LEVEL_NAMES;
  const wide = (l: Level) => names[l].wide[en ? 0 : 1];
  const note = out === null ? shot.note?.(at) : ([names[out][lang], `${wide(out)}. ${out < 4 ? (en ? 'The frame marks where you were.' : 'El marco señala dónde estabas.') : ''}`] as [string, string]);
  const up = level > 0 ? ((level - 1) as Level) : null;

  return (
    <Stage3D
      home={(W, H) => toWorld(world, level, out === null ? shot.home(W, H) : overview(world, level)(W, H))}
      homeKey={key}
      flySeconds={seconds}
      limits={limitsOf(world, level)}
      aim={shot.aim}
      label={out === null ? shot.label : `${names[out][lang]}, ${wide(out)}`}
      legend={out === null ? shot.legend : undefined}
      dock={dock}
      onOut={up === null ? undefined : () => onLevel(up)}
      onTap={(x, y, f) => {
        if (out !== null) return;
        const view = toLevel(world, level, f.view);
        if (level === 2) onTapped(pick(world.block, view, f.W, f.H, set.on, x, y));
        else if (level === 3 && set.pin) {
          const hit = pickPin(world.geo, view, f.W, f.H, stretch, x, y);
          if (hit) onPin(hit);
        } else if (level === 4) onPicked(pickAt(hits.current, x, y));
      }}
      draw={(ctx, f) => {
        const k = f.flight ? Math.min(1, f.flight.k * 1.6) : 1;
        const before = from.current.looks;
        // staying on the same level, time glides to the new moment instead of jumping
        const now = steps === 0 && level === 1 && k < 1 ? (looks.map((l, i) => (i === 1 ? { ...looks[1], T: before[1].T + (looks[1].T - before[1].T) * k } : l)) as Looks) : looks;
        hits.current = drawWorld(ctx, world, f, { level, from: from.current.level, looks: now, before, lang });
      }}
    >
      {note && (
        <div className="stage-note" aria-live="off">
          <strong>{note[0]}</strong>
          {note[1] && <span>{note[1]}</span>}
        </div>
      )}
      <div className="stage-pills">
        {run && run.end > 0 && (
          <button type="button" className="tool" id="stage-play" onClick={() => (playing ? clock.pause() : clock.play())} aria-label={playing ? (en ? 'Pause' : 'Pausa') : t >= run.end ? (en ? 'Play again' : 'Repetir') : en ? 'Play' : 'Reproducir'}>
            {playing ? <Pause size={18} /> : t >= run.end ? <RotateCcw size={18} /> : <Play size={18} />}
          </button>
        )}
        {out !== null && <button type="button" className="tool wide main" id="stage-back" onClick={() => onLevel(null)}><ArrowLeft size={17} /> {en ? 'Back to the story' : 'Volver a la historia'}</button>}
        {up !== null && (
          <button type="button" className="tool wide" id="stage-out" onClick={() => onLevel(up)} aria-label={`${en ? 'Zoom out: ' : 'Alejar: '}${names[up][lang]}`} title={`${names[up][lang]}, ${wide(up)}`}>
            <ZoomOut size={17} /> <span>{out === null && <span className="pill-more">{en ? 'Zoom out: ' : 'Alejar: '}</span>}{names[up][lang]}</span>
          </button>
        )}
      </div>
      {children}
    </Stage3D>
  );
};
