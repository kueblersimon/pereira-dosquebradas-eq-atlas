import React from 'react';
import {
  Activity,
  BookOpen,
  Box,
  SearchCheck,
  Map as MapIcon,
  ShieldAlert,
  LifeBuoy,
  Users,
} from 'lucide-react';
import { AppProvider, useAtlas } from './context/AppContext';
import { UI_TEXT } from './i18n/translations';
import { StoryView } from './components/StoryView';
import { MapCanvas } from './components/MapCanvas';
import { WaveAndResonanceLab } from './components/WaveAndResonanceLab';
import { ImpactAndWhoPanel } from './components/ImpactAndWhoPanel';
import { ReadyView } from './components/ReadyView';
import { HypothesesPanel } from './components/HypothesesPanel';
import { AuditTablePanel } from './components/AuditTablePanel';
import { ProvenanceDrawer } from './components/ProvenanceDrawer';
import { SourceModal } from './components/SourceModal';
import type { ActiveTab } from './types/atlas';

const AtlasShell: React.FC = () => {
  const { loading, error, lang, setLang, activeTab, setActiveTab, auditMode, setAuditMode } = useAtlas();
  const t = UI_TEXT[lang];

  React.useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  if (loading) {
    return (
      <div className="loading-screen">
        <div className="loading-spinner" />
        <h2 style={{ fontSize: '1.2rem' }}>{t.loadingTitle}</h2>
        <p className="mono" style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>{t.loadingSub}</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="loading-screen">
        <ShieldAlert size={36} color="var(--accent-damage)" />
        <h2>Failed to Load Atlas Data</h2>
        <p className="mono" style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>{error}</p>
      </div>
    );
  }

  const navItems: Array<{ id: ActiveTab; label: string; icon: React.ReactNode }> = [
    { id: 'story', label: t.navStory, icon: <BookOpen size={16} /> },
    { id: 'map', label: t.navMap, icon: <MapIcon size={16} /> },
    { id: 'physics', label: t.navPhysics, icon: <Box size={16} /> },
    { id: 'impact', label: t.navImpact, icon: <Users size={16} /> },
    { id: 'ready', label: t.navReady, icon: <LifeBuoy size={16} /> },
    { id: 'hypotheses', label: t.navEvidence, icon: <SearchCheck size={16} /> },
  ];
  const evidence = activeTab === 'hypotheses' || activeTab === 'audit';
  const isOn = (id: ActiveTab) => activeTab === id || (id === 'hypotheses' && evidence);

  return (
    <div className="atlas-shell">
      <header className="atlas-header">
        <div className="brand-group">
          <div className="brand-mark" aria-hidden="true">
            <Activity size={17} />
          </div>
          <div className="brand-text">
            <div className="brand-title">{t.brandTitle}</div>
            <div className="brand-subtitle">{t.brandSub}</div>
          </div>
        </div>

        <nav className="desktop-nav" aria-label="Primary navigation">
          {navItems.map((n) => (
            <button
              key={n.id}
              id={`nav-desktop-${n.id}`}
              type="button"
              className={`desktop-nav-btn ${isOn(n.id) ? 'active' : ''}`}
              aria-current={isOn(n.id) ? 'page' : undefined}
              onClick={() => setActiveTab(n.id)}
            >
              {n.icon}
              <span>{n.label}</span>
            </button>
          ))}
        </nav>

        <div className="header-controls">
          {(activeTab === 'map' || evidence) && <button
            id="audit-mode-toggle"
            type="button"
            className={`audit-toggle-btn ${auditMode ? 'active' : ''}`}
            onClick={() => setAuditMode(!auditMode)}
            aria-pressed={auditMode}
            title={t.auditMode}
          >
            <ShieldAlert size={14} />
            <span className="audit-label">{t.auditMode}</span>
          </button>}

          <div className="lang-toggle" role="group" aria-label="Language switcher">
            <button
              id="lang-btn-en"
              type="button"
              className={`lang-btn ${lang === 'en' ? 'active' : ''}`}
              onClick={() => setLang('en')}
            >
              EN
            </button>
            <button
              id="lang-btn-es"
              type="button"
              className={`lang-btn ${lang === 'es' ? 'active' : ''}`}
              onClick={() => setLang('es')}
            >
              ES
            </button>
          </div>
        </div>
      </header>

      <main className="atlas-main">
        {activeTab === 'story' && <StoryView />}
        {activeTab === 'map' && <MapCanvas />}
        {activeTab === 'physics' && <WaveAndResonanceLab />}
        {activeTab === 'impact' && <ImpactAndWhoPanel />}
        {activeTab === 'ready' && <ReadyView />}
        {activeTab === 'hypotheses' && <HypothesesPanel />}
        {activeTab === 'audit' && <AuditTablePanel />}

        <ProvenanceDrawer />
      </main>

      <nav className="mobile-bottom-nav" aria-label="Mobile navigation">
        {navItems.map((n) => (
          <button
            key={n.id}
            id={`nav-mobile-${n.id}`}
            type="button"
            className={`mobile-nav-btn ${isOn(n.id) ? 'active' : ''}`}
            onClick={() => setActiveTab(n.id)}
          >
            {n.icon}
            <span>{n.label}</span>
          </button>
        ))}
      </nav>

      <SourceModal />
    </div>
  );
};

export function App() {
  return (
    <AppProvider>
      <AtlasShell />
    </AppProvider>
  );
}

export default App;
