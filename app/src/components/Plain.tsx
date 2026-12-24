import React, { useState } from 'react';
import { ChevronDown } from 'lucide-react';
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

/** A question people ask. Closed it is one line; opened it gives the short answer first, then the reasons. */
export const Answer: React.FC<{ title: string; lead: React.ReactNode; children?: React.ReactNode; id?: string }> = ({ title, lead, children, id }) => (
  <details className="ask" id={id}>
    <summary>{title}</summary>
    <div className="ask-body">
      <p><strong>{lead}</strong></p>
      {children}
    </div>
  </details>
);

/** How far to trust a drawing: one line per item, the reason behind it on tap. */
export const HowSure: React.FC<{ title: string; items: Array<[string, string, string]> }> = ({ title, items }) => (
  <details className="ask">
    <summary>{title}</summary>
    <div className="sure-list">
      {items.map(([color, name, why]) => (
        <details key={name}>
          <summary><i style={{ background: color }} />{name}</summary>
          <p>{why}</p>
        </details>
      ))}
    </div>
  </details>
);

/** Extra sentences behind a small link, for use inside a paragraph. */
export const More: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { lang } = useAtlas();
  const [open, setOpen] = useState(false);
  return (
    <>
      {' '}
      {open && <span>{children} </span>}
      <button type="button" className="more-link" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        {open ? (lang === 'en' ? 'Less' : 'Menos') : lang === 'en' ? 'More' : 'Más'}
      </button>
    </>
  );
};

/** Everything behind the main picture of a chapter. Closed at first. */
export const ChapterFold: React.FC<{ id: string; title: string; children: React.ReactNode }> = ({ id, title, children }) => {
  const [open, setOpen] = useState(false);
  return (
    <details className="chapter-fold" id={`more-${id}`} open={open} onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary><span>{title}</span><ChevronDown size={18} /></summary>
      {open && <div className="chapter-fold-body">{children}</div>}
    </details>
  );
};
