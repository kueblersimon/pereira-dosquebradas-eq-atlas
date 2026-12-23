import React from 'react';
import { ExternalLink, ShieldCheck, X } from 'lucide-react';
import { useAtlas } from '../context/AppContext';
import { TIER_LABELS, UI_TEXT } from '../i18n/translations';

export const SourceModal: React.FC = () => {
  const { activeSourceIds, closeVerifySources, sourceMap, lang } = useAtlas();
  if (!activeSourceIds || activeSourceIds.length === 0) return null;
  const t = UI_TEXT[lang];

  return (
    <div className="modal-overlay" role="dialog" aria-modal="true" onClick={closeVerifySources}>
      <div className="modal-card" id="source-verify-modal" onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <ShieldCheck size={20} color="var(--tier-official)" />
            <h3 style={{ fontSize: '1.15rem' }}>{t.provenanceSources}</h3>
          </div>
          <button type="button" className="icon-btn" onClick={closeVerifySources} aria-label={t.close}>
            <X size={16} />
          </button>
        </div>

        <p style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
          {lang === 'en'
            ? 'Every metric, marker, polygon, and chart in this atlas resolves to the canonical sources below, archived with cutoff dates and SHA-256 checksums.'
            : 'Cada cifra, marcador, polígono y gráfico de este atlas se rastrea hasta las fuentes canónicas siguientes, archivadas con fechas de corte y sumas SHA-256.'}
        </p>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {activeSourceIds.map((sid) => {
            const s = sourceMap[sid];
            if (!s) return null;
            return (
              <div key={sid} className="source-cite-card">
                <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <span className="mono" style={{ fontWeight: 700, fontSize: '0.74rem', color: 'var(--accent-geo)' }}>
                      {s.source_id}
                    </span>
                    <span className={`badge badge-${s.confidence_tier}`}>
                      {TIER_LABELS[s.confidence_tier]?.[lang]}
                    </span>
                  </div>
                  <span className="mono" style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>
                    {t.cutoffDate}: {s.cutoff_date}
                  </span>
                </div>
                <h4>{s.title}</h4>
                <div style={{ fontSize: '0.76rem', color: 'var(--text-secondary)' }}>
                  <strong>{s.publisher}</strong> · {s.license}
                </div>
                <div style={{ fontSize: '0.76rem', color: 'var(--text-secondary)' }}>{s.notes}</div>
                <div className="mono" style={{ fontSize: '0.66rem', color: 'var(--text-muted)' }}>
                  {lang === 'en' ? 'Spatial precision' : 'Precisión'}: {s.spatial_precision}
                </div>
                {s.sha256 && (
                  <div className="mono" style={{ fontSize: '0.64rem', color: 'var(--text-muted)', wordBreak: 'break-all' }}>
                    {t.rawSha}: {s.sha256}
                  </div>
                )}
                <a
                  href={s.url}
                  target="_blank"
                  rel="noreferrer"
                  style={{ fontSize: '0.76rem', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: 5, marginTop: 3 }}
                >
                  {t.openOriginal} <ExternalLink size={12} />
                </a>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
