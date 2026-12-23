import React from 'react';
import { FlaskConical, MapPin, ShieldCheck, Sparkles } from 'lucide-react';
import { useAtlas } from '../context/AppContext';
import { UI_TEXT } from '../i18n/translations';

const HYP_FOCUS: Record<string, { lng: number; lat: number; zoom: number }> = {
  'HYP-001': { lng: -75.712, lat: 4.805, zoom: 12.6 },
  'HYP-002': { lng: -75.671, lat: 4.839, zoom: 12.8 },
  'HYP-003': { lng: -75.693, lat: 4.808, zoom: 13.4 },
  'HYP-004': { lng: -75.646, lat: 4.782, zoom: 12.4 },
  'HYP-005': { lng: -75.695, lat: 4.822, zoom: 12.0 },
};

export const HypothesesPanel: React.FC = () => {
  const { data, lang, openVerifySources, flyToOnMap } = useAtlas();
  const t = UI_TEXT[lang];
  if (!data) return null;

  return (
    <div className="panel-scroll-view" id="hypotheses-panel">
      <div className="panel-inner">
        <div className="section-hero">
          <h1>
            {lang === 'en'
              ? 'Informed Scientific Speculation & Open Hypotheses'
              : 'Especulación científica informada e hipótesis abiertas'}
          </h1>
          <p>
            {lang === 'en'
              ? 'These five analytical hypotheses synthesize verified seismology, microzonation decrees, satellite blind spots, RUD records, and insurance payouts to propose WHY damage concentrated where it did. They are explicitly NOT official conclusions.'
              : 'Estas cinco hipótesis analíticas sintetizan sismología verificada, microzonificación, puntos ciegos satelitales, RUD y seguros para explicar POR QUÉ el daño se concentró allí. NO son conclusiones oficiales.'}
          </p>
        </div>

        <div className="banner-hypothesis">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Sparkles size={18} color="var(--tier-hypothesis)" />
            <strong style={{ color: 'var(--tier-hypothesis)', fontSize: '0.9rem' }}>
              {lang === 'en'
                ? 'EPISTEMIC SEPARATION NOTICE — confidence_tier: "scientific_hypothesis"'
                : 'AVISO DE SEPARACIÓN EPISTÉMICA — confidence_tier: "scientific_hypothesis"'}
            </strong>
          </div>
          <p style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
            {lang === 'en'
              ? 'Every hypothesis below is rendered on the map with a distinct dashed indigo outline, flagged is_speculative=true in the data schema, and paired with concrete evidence sources plus a falsification/verification test.'
              : 'Cada hipótesis se muestra en el mapa con borde punteado índigo, lleva is_speculative=true en el esquema de datos y detalla tanto las fuentes base como una prueba de falsación/verificación.'}
          </p>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {data.hypothesesList.map((h) => {
            const focus = HYP_FOCUS[h.id] ?? { lng: -75.695, lat: 4.82, zoom: 12.2 };
            return (
              <article key={h.id} className="hyp-card" id={`card-${h.id}`}>
                <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                  <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 6 }}>
                    <span className="badge badge-scientific_hypothesis">
                      <FlaskConical size={10} /> {h.id}
                    </span>
                    <span className="badge" style={{ background: 'var(--bg-subtle)', color: 'var(--text-secondary)' }}>
                      {h.municipality}
                    </span>
                    <span className="mono" style={{ fontSize: '0.68rem', color: 'var(--tier-hypothesis)', fontWeight: 600 }}>
                      {h.confidence_level === 'moderate_hypothesis'
                        ? (lang === 'en' ? 'Moderate Confidence Hypothesis' : 'Hipótesis moderada')
                        : (lang === 'en' ? 'Exploratory Hypothesis' : 'Hipótesis exploratoria')}
                    </span>
                  </div>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <button
                      type="button"
                      className="verify-btn"
                      onClick={() => openVerifySources(h.source_ids)}
                    >
                      <ShieldCheck size={11} /> {t.verifySource}
                    </button>
                    <button
                      type="button"
                      className="btn-primary"
                      style={{ minHeight: 30, padding: '4px 10px', fontSize: '0.7rem', background: 'var(--tier-hypothesis)', borderColor: 'var(--tier-hypothesis)' }}
                      onClick={() => flyToOnMap(focus.lng, focus.lat, focus.zoom, true)}
                    >
                      <MapPin size={12} /> {t.locateOnMap}
                    </button>
                  </div>
                </div>

                <h2 style={{ fontSize: '1.15rem', color: 'var(--text-primary)' }}>
                  {lang === 'en' ? h.title_en : h.title_es}
                </h2>
                <p style={{ fontSize: '0.88rem', color: 'var(--text-secondary)' }}>
                  {lang === 'en' ? h.summary_en : h.summary_es}
                </p>

                <div className="grid-2" style={{ marginTop: 4 }}>
                  <div style={{ background: 'var(--bg-elevated)', border: '1px solid var(--border-light)', borderRadius: 8, padding: 11 }}>
                    <div className="mono" style={{ fontSize: '0.65rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: 4 }}>
                      {lang === 'en' ? 'Proposed Physical / Socio-Spatial Mechanism' : 'Mecanismo físico / socioespacial propuesto'}
                    </div>
                    <p style={{ fontSize: '0.8rem', color: 'var(--text-primary)' }}>
                      {lang === 'en' ? h.causal_mechanism_en : h.causal_mechanism_es}
                    </p>
                  </div>
                  <div style={{ background: '#F4F3FF', border: '1px solid rgba(79,70,229,0.22)', borderRadius: 8, padding: 11 }}>
                    <div className="mono" style={{ fontSize: '0.65rem', fontWeight: 700, color: 'var(--tier-hypothesis)', textTransform: 'uppercase', marginBottom: 4 }}>
                      {lang === 'en' ? 'How to Verify or Falsify' : 'Cómo verificar o refutar'}
                    </div>
                    <p style={{ fontSize: '0.8rem', color: 'var(--text-primary)' }}>
                      {lang === 'en' ? h.verification_test_en : h.verification_test_es}
                    </p>
                  </div>
                </div>

                <div className="mono" style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>
                  {lang === 'en' ? 'Evidence anchors:' : 'Fuentes base:'} {h.source_ids.join(', ')}
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </div>
  );
};
