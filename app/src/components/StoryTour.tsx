import React, { useEffect, useRef } from 'react';
import { ArrowLeft, ArrowRight, Compass, ShieldCheck, X } from 'lucide-react';
import { useAtlas } from '../context/AppContext';
import type { StoryStep } from '../lib/story';
import { openTour3d } from '../lib/tour3d';

/** First thing a visitor sees: one sentence of context and two clear ways in. */
export const WelcomeCard: React.FC<{ onTour: () => void; onExplore: () => void }> = ({ onTour, onExplore }) => {
  const { lang } = useAtlas();
  const en = lang === 'en';
  return (
    <section className="welcome-card" aria-labelledby="welcome-title">
      <h1 id="welcome-title">{en ? 'What did the earthquake do here, and why?' : '¿Qué hizo aquí el terremoto y por qué?'}</h1>
      <p>
        {en
          ? 'On 10 August 2026 a magnitude 7.4 earthquake shook Pereira and Dosquebradas. This map shows where damage was found, which areas were not checked, and what the ground may have had to do with it.'
          : 'El 10 de agosto de 2026 un terremoto de magnitud 7,4 sacudió Pereira y Dosquebradas. Este mapa muestra dónde se encontró daño, qué zonas quedaron sin revisar y qué pudo tener que ver el suelo.'}
      </p>
      <div className="welcome-actions">
        <button type="button" className="btn-primary" id="start-tour" onClick={onTour}>
          <Compass size={16} /> {en ? 'Show me in 6 steps' : 'Muéstrame en 6 pasos'}
        </button>
        <button type="button" className="btn-outline" id="skip-tour" onClick={onExplore}>
          {en ? 'Explore on my own' : 'Explorar por mi cuenta'}
        </button>
      </div>
    </section>
  );
};

export const StoryTour: React.FC<{ steps: StoryStep[]; step: number; onStep: (i: number | null) => void; clock: number | null }> = ({ steps, step, onStep, clock }) => {
  const { lang, openVerifySources, setActiveTab } = useAtlas();
  const en = lang === 'en';
  const s = steps[step];
  const last = step === steps.length - 1;
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => heading.current?.focus({ preventScroll: true }), [step]);

  return (
    <section className="story-card" aria-live="polite">
      <div className="story-top">
        <span>{en ? `Step ${step + 1} of ${steps.length}` : `Paso ${step + 1} de ${steps.length}`}</span>
        <div className="story-progress" aria-hidden="true">
          {steps.map((_, i) => (
            <i key={i} className={i <= step ? 'on' : ''} />
          ))}
        </div>
        <button type="button" className="icon-btn" onClick={() => onStep(null)} aria-label={en ? 'Close the tour' : 'Cerrar el recorrido'}>
          <X size={16} />
        </button>
      </div>
      <h2 ref={heading} tabIndex={-1}>{s.title}</h2>
      <p>{s.text}</p>
      {clock !== null && (
        <div className="story-waves">
          <strong className="mono">{Math.round(clock)} s</strong>
          <span><i style={{ background: '#0E6BA8' }} />{en ? 'quick, weaker wave' : 'onda rápida, más débil'}</span>
          <span><i style={{ background: '#C83E2B' }} />{en ? 'strong shaking' : 'sacudida fuerte'}</span>
        </div>
      )}
      {s.note && <small>{s.note}</small>}
      <div className="story-actions">
        <button type="button" className="btn-outline" disabled={step === 0} onClick={() => onStep(step - 1)} aria-label={en ? 'Previous step' : 'Paso anterior'}>
          <ArrowLeft size={16} />
        </button>
        <button type="button" className="story-link" onClick={() => openVerifySources(s.sources)}>
          <ShieldCheck size={14} /> {en ? 'Sources' : 'Fuentes'}
        </button>
        {step === 0 && (
          <button
            type="button"
            className="story-link"
            id="story-3d"
            onClick={() => {
              openTour3d.wanted = true;
              setActiveTab('physics');
            }}
          >
            {en ? 'See it in 3D' : 'Verlo en 3D'}
          </button>
        )}
        {step === 4 && (
          <button type="button" className="story-link" onClick={() => setActiveTab('physics')}>
            {en ? 'See how it works' : 'Ver cómo funciona'}
          </button>
        )}
        <button type="button" className="btn-primary" id="story-next" onClick={() => onStep(last ? null : step + 1)}>
          {last ? (en ? 'Explore the map' : 'Explorar el mapa') : (en ? 'Next' : 'Siguiente')}
          {!last && <ArrowRight size={16} />}
        </button>
      </div>
    </section>
  );
};
