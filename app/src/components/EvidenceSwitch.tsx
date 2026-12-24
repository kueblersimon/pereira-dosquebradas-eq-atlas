import React from 'react';
import { useAtlas } from '../context/AppContext';

/** Open questions and the full source table live under one entry in the menu. */
export const EvidenceSwitch: React.FC = () => {
  const { lang, activeTab, setActiveTab } = useAtlas();
  const en = lang === 'en';
  return (
    <nav className="scene-nav" aria-label={en ? 'Evidence' : 'Pruebas'}>
      {([['hypotheses', en ? 'Open questions' : 'Preguntas abiertas'], ['audit', en ? 'All data and sources' : 'Todos los datos y fuentes']] as const).map(([id, name]) => (
        <button key={id} id={`evidence-${id}`} type="button" className={`plain ${activeTab === id ? 'active' : ''}`} aria-current={activeTab === id ? 'page' : undefined} onClick={() => setActiveTab(id)}>{name}</button>
      ))}
    </nav>
  );
};
