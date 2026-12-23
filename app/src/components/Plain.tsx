import React, { useState } from 'react';
import { useAtlas } from '../context/AppContext';

const TERMS = {
  rud: {
    en: ['official registry', 'The RUD (Registro Único de Damnificados) is the list Colombia keeps of people affected by a disaster. Being on it means a household was registered, not that every home was destroyed.'],
    es: ['registro oficial', 'El RUD (Registro Único de Damnificados) es la lista en la que Colombia anota a las personas afectadas por un desastre. Estar en ella significa que el hogar se registró, no que su vivienda quedó destruida.'],
  },
  resonance: {
    en: ['resonance', 'When a push comes at the same pace as something naturally swings, each push adds to the last. A child on a swing is the everyday example.'],
    es: ['resonancia', 'Cuando el empujón llega al mismo ritmo en que algo se mece por naturaleza, cada empujón se suma al anterior. El ejemplo cotidiano es un niño en un columpio.'],
  },
  ash: {
    en: ['volcanic ash', 'Fine material from old eruptions that settled over the hills and turned into soft, crumbly soil.'],
    es: ['ceniza volcánica', 'Material fino de erupciones antiguas que cubrió las colinas y se volvió un suelo blando.'],
  },
} as const;

/** A word that explains itself when tapped. */
export const Term: React.FC<{ id: keyof typeof TERMS }> = ({ id }) => {
  const { lang } = useAtlas();
  const [open, setOpen] = useState(false);
  const [word, definition] = TERMS[id][lang];
  return (
    <>
      <button type="button" className="term" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        {word}
      </button>
      {open && <span className="term-def" role="note">{definition}</span>}
    </>
  );
};

/** Everything a specialist needs, one tap away and out of a newcomer's way. */
export const TechDetails: React.FC<{ title: string; children: React.ReactNode; id?: string }> = ({ title, children, id }) => {
  const [open, setOpen] = useState(false);
  return (
    <details className="tech-details" id={id} open={open} onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>{title}</summary>
      {open && <div className="tech-body">{children}</div>}
    </details>
  );
};
