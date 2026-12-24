import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ArrowDown, ArrowLeft, ArrowRight, Eye, List, Map as MapIcon, ShieldCheck, X } from 'lucide-react';
import { useAtlas } from '../context/AppContext';
import { buildScene } from '../lib/block3d';
import { useStoryClock } from '../lib/clock';
import { prefersReducedMotion } from '../lib/hooks';
import { shake } from '../lib/shake';
import { exaggeration } from '../lib/shakeScene';
import { only, type Level } from '../lib/world';
import { tappedText, type Tapped } from './BreakDetails';
import { Journey, type Setting, type Shot } from './Journey';
import { Credit, mediaUrl } from './Media';
import { ChapterFold } from './Plain';
import { FRESH, GROUPS, buildSteps, coverShot, tellTime, type Own } from './storySteps';

/** The step is remembered while other pages are open. 0 is the cover. */
let remembered = 0;
/** Two columns, with the picture beside the text instead of above it. */
const BESIDE = '(min-width: 960px), (orientation: landscape) and (min-width: 640px) and (max-height: 560px)';
/** Height of the picture when it has shrunk to a strip above the text. */
const STRIP = 164;

/** The story: one step at a time, one picture that travels along, one bar to move forward and back. */
export const StoryView: React.FC = () => {
  const { data, lang, setActiveTab, applyPreset, openVerifySources } = useAtlas();
  const en = lang === 'en';
  const clock = useStoryClock();
  const [at, setAt] = useState(remembered);
  const [own, setOwn] = useState<Own>(FRESH);
  const [out, setOut] = useState<Level | null>(null);
  const [rest, setRest] = useState(false);
  const [tapped, setTapped] = useState<Tapped | null>(null);
  const [list, setList] = useState(false);
  const scroller = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const model = useMemo(() => shake(own.mix), [own.mix]);
  const scale = useMemo(() => exaggeration(model), [model]);

  const change = useCallback((part: Partial<Own>) => setOwn((o) => ({ ...o, ...part })), []);
  const steps = useMemo(
    () => (data ? buildSteps({
      data, lang, own, change, clock, model, scale,
      go: { map: (preset) => { applyPreset(preset); setActiveTab('map'); }, tab: setActiveTab },
    }) : []),
    [data, lang, own, change, clock, model, scale, applyPreset, setActiveTab]
  );
  const last = steps.length;

  const toTop = (smooth = false) => scroller.current?.scrollTo({ top: 0, behavior: smooth && !prefersReducedMotion() ? 'smooth' : 'auto' });
  const go = useCallback((next: number) => {
    if (next < 0 || next > last || next === at) return;
    remembered = next;
    setRest(next < at);
    setAt(next);
    setOwn(FRESH);
    setOut(null);
    setTapped(null);
    setList(false);
    toTop();
  }, [at, last]);
  const closer = (extra: number | null) => {
    setRest(false);
    change({ extra, layers: null });
    setOut(null);
    setTapped(null);
    toTop(true);
  };
  const level = (l: Level | null) => {
    setRest(true);
    setOut(l);
    setTapped(null);
  };

  useEffect(() => {
    const press = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setList(false);
      const el = e.target as HTMLElement;
      if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || el.closest('canvas, input, select, textarea, video, [role="dialog"]')) return;
      if (e.key === 'ArrowRight') go(at + 1);
      else if (e.key === 'ArrowLeft') go(at - 1);
    };
    window.addEventListener('keydown', press);
    return () => window.removeEventListener('keydown', press);
  }, [go, at]);

  // On a phone the picture shrinks to a strip while the text scrolls, so it stays in sight
  useLayoutEffect(() => {
    const [root, el] = [scroller.current, stage.current];
    if (!root || !el) return;
    const beside = window.matchMedia(BESIDE);
    const fit = () => {
      if (beside.matches) {
        el.style.height = `${root.clientHeight}px`;
        el.style.marginBottom = '';
        el.classList.remove('small');
        return;
      }
      const full = Math.max(230, Math.min(480, root.clientHeight * 0.5));
      const h = Math.max(Math.min(STRIP, full), full - root.scrollTop);
      el.style.height = `${h}px`;
      el.style.marginBottom = `${full - h}px`;
      el.classList.toggle('small', h < 215);
    };
    fit();
    root.addEventListener('scroll', fit, { passive: true });
    beside.addEventListener('change', fit);
    const ro = new ResizeObserver(fit);
    ro.observe(root);
    return () => {
      root.removeEventListener('scroll', fit);
      beside.removeEventListener('change', fit);
      ro.disconnect();
    };
  }, [at, data]);

  const kept = useRef<Shot | null>(null);
  const first = useMemo<Setting>(() => ({
    open: false, flow: null, T: 0, lift: false, on: only([]), surface: 'plain', quake: 0, locate: null, stretch: 2, cut: false, damage: false,
    pin: 'centro', model: shake('quake'), scale: exaggeration(shake('quake')), street: 0, picked: null, frame: false,
  }), []);
  if (!data) return null;

  const ev = data.eventSummary;
  const step = at ? steps[at - 1] : null;
  const open = step && own.extra !== null ? step.extras?.[own.extra] : undefined;
  const hero = data.media.items.find((m) => m.chapter === 'hero' && m.kind === 'photo');
  const shot = open?.shot ?? step?.shot ?? (!step && !hero ? coverShot(data, lang) : undefined);
  if (shot) kept.current = shot;
  tellTime.current = (t) => { const n = kept.current?.note?.(t); return n ? n[0] : ''; };
  // the ground is seen from the front in one of its looks, which needs its own camera
  const id = step ? `${step.id}${own.extra === null ? '' : `/${own.extra}`}${own.look ? (own.look === 'slice' ? '/slice' : '/block') : ''}` : 'cover';
  const popup = tapped && buildScene(data) && tappedText(tapped, en);

  const doors = (
    <section className="story-doors" aria-label={en ? 'Where to next' : 'Y ahora'}>
      <h2>{en ? 'Now look for yourself' : 'Ahora míralo tú'}</h2>
      <div>
        {([
          [() => setActiveTab('map'), en ? 'Map' : 'Mapa', en ? 'Tap your neighbourhood and see what is known.' : 'Toca tu barrio y mira qué se sabe.'],
          [() => setActiveTab('ready'), en ? 'Be ready' : 'Prepárate', en ? 'What to do when it shakes, and what to check at home.' : 'Qué hacer cuando tiembla y qué revisar en casa.'],
          [() => setActiveTab('audit'), en ? 'Evidence' : 'Pruebas', en ? 'Every record with its source and date.' : 'Cada registro con su fuente y fecha.'],
        ] as Array<[() => void, string, string]>).map(([act, a, b]) => (
          <button key={a} type="button" onClick={act}><strong>{a} <ArrowRight size={16} /></strong><span>{b}</span></button>
        ))}
      </div>
    </section>
  );

  const words = step && (
    <>
      <h2 id="step-title">{open?.title ?? step.title}</h2>
      <p className="step-text">{open?.text ?? step.text}</p>
      {!open && step.look && <p className="chapter-look"><Eye size={18} /><span><strong>{en ? 'Look for: ' : 'Fíjate: '}</strong>{step.look}</span></p>}
      {step.extras && (
        <div className="step-closer" role="group" aria-label={en ? 'Look closer' : 'Mirar de cerca'}>
          <span>{en ? 'Look closer' : 'Mirar de cerca'}</span>
          {[step.ask!, ...step.extras.map((x) => x.ask)].map((ask, i) => {
            const on = (own.extra ?? -1) === i - 1;
            return <button key={ask} type="button" className={`chip-btn ${on ? 'active' : ''}`} aria-pressed={on} onClick={() => closer(i ? i - 1 : null)}>{ask}</button>;
          })}
        </div>
      )}
    </>
  );
  const move = (
    <div className="player-move">
      <button type="button" className="btn-outline" onClick={() => go(at - 1)}><ArrowLeft size={17} /> {en ? 'Back' : 'Atrás'}</button>
      <span>{at} / {last}</span>
      <button type="button" className="btn-primary" disabled={at === last} onClick={() => go(at + 1)}>{en ? 'Next' : 'Siguiente'} <ArrowRight size={17} /></button>
    </div>
  );

  return (
    <div className="player" id="story-panel">
      <div className={`player-scroll ${!at ? 'cover ' : ''}${shot ? 'staged' : 'plain'}`} ref={scroller}>
        {/* The one picture stays mounted, so that it can fly on from where it was */}
        <div className="player-stage" ref={stage} hidden={!shot}>
          {kept.current && (
            <Journey
              id={id} shot={kept.current} start={first} clock={clock} rest={rest}
              out={out} onLevel={level}
              onTapped={setTapped} onPin={(pin) => change({ pin, look: own.look ?? 'cut' })} onPicked={(picked) => change({ picked })}
              dock={<>{words}{move}</>}
            >
              {popup && (
                <div className="block3d-picked" role="status">
                  <strong>{popup[0]}</strong>
                  <span>{popup[1]}</span>
                  <button type="button" className="icon-btn" onClick={() => setTapped(null)} aria-label={en ? 'Close' : 'Cerrar'}><X size={15} /></button>
                </div>
              )}
              <button type="button" className="stage-grow" onClick={() => toTop(true)} aria-label={en ? 'Make the picture large again' : 'Agrandar la imagen'}><ArrowDown size={16} /></button>
            </Journey>
          )}
        </div>

        {!step && (
          <header className={`story-hero ${hero ? 'with-photo' : ''}`}>
            {hero && <img src={mediaUrl(hero.file!)} width={hero.width} height={hero.height} alt={hero.title[lang]} />}
            <div className="story-hero-text">
              <h1>{en ? 'What did the earthquake do here, and why?' : '¿Qué hizo aquí el terremoto y por qué?'}</h1>
              <p>{en ? `On 10 August 2026 a magnitude ${ev.magnitude} earthquake shook Pereira and Dosquebradas. Follow what happened in ${last} short steps, from the whole planet down to a street.` : `El 10 de agosto de 2026 un terremoto de magnitud ${String(ev.magnitude).replace('.', ',')} sacudió Pereira y Dosquebradas. Sigue lo que pasó en ${last} pasos cortos, desde el planeta entero hasta una calle.`}</p>
              <div className="story-hero-actions">
                <button type="button" className="btn-primary" id="story-start" onClick={() => go(1)}><ArrowRight size={17} /> {en ? 'Start the story' : 'Empezar la historia'}</button>
                <button type="button" className="btn-outline" id="story-map" onClick={() => setActiveTab('map')}><MapIcon size={16} /> {en ? 'Straight to the map' : 'Ir al mapa'}</button>
              </div>
              {hero && <Credit m={hero} />}
            </div>
          </header>
        )}

        {step && (
          <article className="player-text" key={step.id} id={`step-${step.id}`} aria-labelledby="step-title">
            {shot && out === null && <div className="stage-legend loose">{shot.legend}</div>}
            {words}
            {step.body && <div className="step-body">{step.body}</div>}
            {step.fold && <ChapterFold id={step.id} title={step.fold.title}><div className="illo">{step.fold.body}</div></ChapterFold>}
            <div className="chapter-foot">
              {step.deeper && <button type="button" className="btn-outline" onClick={step.deeper.go}>{step.deeper.label} <ArrowRight size={15} /></button>}
              <button type="button" className="story-link" onClick={() => openVerifySources(step.sources)}><ShieldCheck size={14} /> {en ? 'Sources' : 'Fuentes'}</button>
            </div>
            {at === last && doors}
          </article>
        )}
      </div>

      {step && list && (
        <div className="player-list" role="dialog" aria-label={en ? 'All steps' : 'Todos los pasos'}>
          <button type="button" className="player-list-cover" onClick={() => go(0)}>{en ? 'Beginning' : 'Inicio'}</button>
          {GROUPS.map((g, k) => (
            <section key={g.en}>
              <h3>{g[lang]}</h3>
              {steps.map((x, i) => x.group === k && (
                <button key={x.id} type="button" className={i + 1 === at ? 'on' : ''} aria-current={i + 1 === at ? 'step' : undefined} onClick={() => (i + 1 === at ? setList(false) : go(i + 1))}><b>{i + 1}</b>{x.title}</button>
              ))}
            </section>
          ))}
        </div>
      )}
      {step && (
        <nav className="player-bar" aria-label={en ? 'Story' : 'Historia'}>
          <button type="button" className="btn-outline" id="story-back" onClick={() => go(at - 1)} aria-label={en ? 'Back' : 'Atrás'}><ArrowLeft size={19} /><span>{en ? 'Back' : 'Atrás'}</span></button>
          <button type="button" className="player-where" id="story-where" aria-expanded={list} aria-label={en ? `Step ${at} of ${last}: ${step.title}. Show all steps` : `Paso ${at} de ${last}: ${step.title}. Ver todos los pasos`} onClick={() => setList((v) => !v)}>
            <span className="player-track">
              {GROUPS.map((g, k) => {
                const mine = steps.map((x, i) => (x.group === k ? i + 1 : 0)).filter(Boolean);
                const done = mine.filter((i) => i <= at).length / mine.length;
                return <i key={g.en} style={{ flexGrow: mine.length }}><b style={{ width: `${done * 100}%` }} /></i>;
              })}
            </span>
            <span className="player-label"><strong>{at}/{last}</strong> {GROUPS[step.group][lang]} <List size={15} /></span>
          </button>
          <button type="button" className="btn-primary" id="story-next" disabled={at === last} onClick={() => go(at + 1)}><span>{en ? 'Next' : 'Siguiente'}</span><ArrowRight size={19} /></button>
        </nav>
      )}
    </div>
  );
};
