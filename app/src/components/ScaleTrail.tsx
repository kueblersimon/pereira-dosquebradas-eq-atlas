import React from 'react';
import { useAtlas } from '../context/AppContext';
import { prefersReducedMotion } from '../lib/hooks';

const STEPS = [
  { to: 'plates', en: 'Planet', es: 'Planeta', size: '12,700 km' },
  { to: 'plates', en: 'Region', es: 'Región', size: '1,100 km' },
  { to: 'break', en: 'The break', es: 'La ruptura', size: '210 km' },
  { to: 'ground', en: 'Two cities', es: 'Dos ciudades', size: '31 km' },
  { to: 'buildings', en: 'Streets', es: 'Calles', size: '190 m' },
];

/** Shows how the scenes sit inside each other: every picture is a small piece of the one before. */
export const ScaleTrail: React.FC<{ at: number }> = ({ at }) => {
  const en = useAtlas().lang === 'en';
  return (
    <nav className="scale-trail" aria-label={en ? 'From the planet to the street' : 'Del planeta a la calle'}>
      {STEPS.map((s, i) => {
        const on = i === at || (at === 1 && i === 0);
        return (
          <button key={s.en} type="button" className={on ? 'on' : ''} aria-current={i === at ? 'step' : undefined} onClick={() => document.getElementById(`chapter-${s.to}`)?.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'start' })}>
            <i><b /></i>
            <span><strong>{s[en ? 'en' : 'es']}</strong><small>{en ? s.size : s.size.replace(',', '.')}</small></span>
          </button>
        );
      })}
    </nav>
  );
};
