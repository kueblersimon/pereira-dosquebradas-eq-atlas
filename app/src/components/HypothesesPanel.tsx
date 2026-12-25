import React from 'react';
import { FlaskConical, MapPin, ShieldCheck, Sparkles } from 'lucide-react';
import { useAtlas } from '../context/AppContext';
import { EvidenceSwitch } from './EvidenceSwitch';
import { UI_TEXT } from '../i18n/translations';
import { More, TechDetails } from './Plain';

const HYP_FOCUS: Record<string, { lng: number; lat: number; zoom: number }> = {
  'HYP-001': { lng: -75.712, lat: 4.805, zoom: 12.6 },
  'HYP-002': { lng: -75.671, lat: 4.839, zoom: 12.8 },
  'HYP-003': { lng: -75.693, lat: 4.808, zoom: 13.4 },
  'HYP-004': { lng: -75.646, lat: 4.782, zoom: 12.4 },
  'HYP-005': { lng: -75.695, lat: 4.822, zoom: 12.0 },
};

/** The idea in everyday words. The full scientific wording stays in the details of each card. */
const PLAIN: Record<string, { en: [string, string]; es: [string, string] }> = {
  'HYP-001': {
    en: ['Did volcanic ash make the shaking stronger in Pereira?', 'Soft ash can make shaking grow, and broken roofs are more common on soft ground. But that difference comes from four districts. Without them it disappears. Inspections by the city still show a smaller one, yet inspectors also went to soft ground more often.'],
    es: ['¿La ceniza volcánica hizo más fuerte la sacudida en Pereira?', 'La ceniza blanda puede hacer crecer la sacudida, y los techos rotos son más comunes en suelo blando. Pero esa diferencia viene de cuatro comunas. Sin ellas desaparece. En las inspecciones de la ciudad queda una más pequeña, aunque los inspectores también fueron más al suelo blando.'],
  },
  'HYP-002': {
    en: ['Did the soft valley of Dosquebradas trap the waves?', 'A deep, soft valley can keep waves bouncing. The survey on the ground found more damaged homes in Dosquebradas than in Pereira, but not where they stand. From above, the valley floor has no more broken roofs than the rest of the city.'],
    es: ['¿El valle blando de Dosquebradas atrapó las ondas?', 'Un valle hondo y blando puede mantener las ondas rebotando. El censo en el lugar encontró más viviendas dañadas en Dosquebradas que en Pereira, pero no dice dónde están. Desde arriba, el fondo del valle no tiene más techos rotos que el resto de la ciudad.'],
  },
  'HYP-003': {
    en: ['Were older buildings already weakened in 1999?', 'Damage bunched up in areas that also suffered in the 1999 earthquake. Small cracks left from then may have played a part.'],
    es: ['¿Los edificios antiguos ya venían debilitados desde 1999?', 'El daño se concentró en zonas que también sufrieron en el sismo de 1999. Pequeñas grietas de entonces pudieron influir.'],
  },
  'HYP-004': {
    en: ['How hard did the ground really shake inside the cities?', 'We have no recording there that other scientists have reviewed. The nearest station showed surprisingly weak shaking, and USGS did not use it.'],
    es: ['¿Qué tan fuerte se movió de verdad el suelo en las ciudades?', 'No tenemos allí un registro que otros científicos hayan revisado. La estación más cercana mostró una sacudida sorprendentemente débil, y el USGS no la usó.'],
  },
  'HYP-005': {
    en: ['Will families without insurance recover more slowly?', 'Insurers paid out large sums in both cities. Yet 55,327 families are in the public registry, and we suspect that many of them had no insurance.'],
    es: ['¿Las familias sin seguro se recuperarán más despacio?', 'Las aseguradoras pagaron grandes sumas en ambas ciudades. Aun así, 55.327 familias están en el registro público, y sospechamos que muchas no tenían seguro.'],
  },
};

export const HypothesesPanel: React.FC = () => {
  const { data, lang, openVerifySources, flyToOnMap } = useAtlas();
  const t = UI_TEXT[lang];
  if (!data) return null;

  return (
    <div className="panel-scroll-view" id="hypotheses-panel">
      <div className="panel-inner">
        <EvidenceSwitch />
        <div className="section-hero">
          <h1>
            {lang === 'en'
              ? 'Five ideas that still need proof'
              : 'Cinco ideas que aún necesitan pruebas'}
          </h1>
          <p>
            {lang === 'en'
              ? 'They try to explain why damage bunched up where it did. None is an official conclusion.'
              : 'Intentan explicar por qué el daño se concentró donde lo hizo. Ninguna es una conclusión oficial.'}
            <More>
              {lang === 'en'
                ? 'They combine checked earthquake data, soil decrees, satellite blind spots, the official registry (RUD) and insurance payouts.'
                : 'Combinan datos sísmicos revisados, decretos de suelo, puntos ciegos satelitales, el registro oficial (RUD) y pagos de seguros.'}
            </More>
          </p>
        </div>

        <div className="banner-hypothesis">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Sparkles size={18} color="var(--tier-hypothesis)" />
            <strong style={{ color: 'var(--tier-hypothesis)', fontSize: '0.9rem' }}>
              {lang === 'en'
                ? 'Kept apart from the facts'
                : 'Separadas de los hechos'}
            </strong>
          </div>
          <p style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
            {lang === 'en'
              ? 'On the map they always have a dashed violet outline.'
              : 'En el mapa siempre tienen un borde violeta punteado.'}
            <More>
              {lang === 'en'
                ? 'Each one lists its sources and a test that could prove it wrong. In the data they carry confidence_tier "scientific_hypothesis" and is_speculative=true.'
                : 'Cada una muestra sus fuentes y una prueba que podría refutarla. En los datos llevan confidence_tier "scientific_hypothesis" e is_speculative=true.'}
            </More>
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
                  {PLAIN[h.id]?.[lang][0] ?? (lang === 'en' ? h.title_en : h.title_es)}
                </h2>
                <p style={{ fontSize: '0.95rem', color: 'var(--text-secondary)' }}>
                  {PLAIN[h.id]?.[lang][1] ?? (lang === 'en' ? h.summary_en : h.summary_es)}
                </p>

                <TechDetails title={lang === 'en' ? 'Full wording, how it would work and how to test it' : 'Texto completo, cómo funcionaría y cómo comprobarlo'}>
                  <p><strong>{lang === 'en' ? h.title_en : h.title_es}.</strong> {lang === 'en' ? h.summary_en : h.summary_es}</p>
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
                </TechDetails>
              </article>
            );
          })}
        </div>
      </div>
    </div>
  );
};
