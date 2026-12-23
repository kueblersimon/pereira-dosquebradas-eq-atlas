import React from 'react';
import { ShieldCheck } from 'lucide-react';
import { useAtlas } from '../context/AppContext';
import { UI_TEXT } from '../i18n/translations';
import { Term } from './Plain';

/** One hundred people per city, with the registered share filled in. */
export const PeoplePictogram: React.FC = () => {
  const { data, lang, openVerifySources } = useAtlas();
  if (!data) return null;
  const en = lang === 'en';
  const n = (v: number) => v.toLocaleString(en ? 'en-US' : 'es-CO');
  const m = data.municipalComparison.municipalities;
  const rows = [
    { city: 'Pereira', color: '#C83E2B', pct: m.Pereira.rud_pct_population, people: m.Pereira.rud_personas, homes: m.Pereira.rud_viv_destruidas + m.Pereira.rud_nohabitables },
    { city: 'Dosquebradas', color: '#0E6BA8', pct: m.Dosquebradas.rud_pct_population, people: m.Dosquebradas.rud_personas, homes: m.Dosquebradas.rud_unusable_total },
  ];
  return (
    <section className="card" id="people-pictogram">
      <div className="card-header">
        <div>
          <h2 className="card-title">{en ? 'Out of every 100 people' : 'De cada 100 personas'}</h2>
          <p className="card-subtitle">
            {en ? 'Coloured figures are people on the ' : 'Las figuras de color son personas en el '}
            <Term id="rud" />
            {en ? ' of those affected.' : ' de damnificados.'}
          </p>
        </div>
        <button type="button" className="verify-btn" onClick={() => openVerifySources(['SRC-008'])}>
          <ShieldCheck size={12} /> {UI_TEXT[lang].verifySource}
        </button>
      </div>
      <div className="grid-2">
        {rows.map((r) => {
          const full = Math.round(r.pct);
          return (
            <div key={r.city} className="picto">
              <svg viewBox="0 0 300 118" role="img" aria-label={en ? `${r.city}: ${full} of every 100 people` : `${r.city}: ${full} de cada 100 personas`}>
                {Array.from({ length: 100 }, (_, i) => (
                  <g key={i} transform={`translate(${(i % 20) * 15 + 3} ${Math.floor(i / 20) * 23 + 3})`} fill={i < full ? r.color : '#D5CFC3'}>
                    <circle cx="4.5" cy="3.4" r="3.2" />
                    <path d="M0 17 V11 a4.5 4.2 0 0 1 9 0 V17 Z" />
                  </g>
                ))}
              </svg>
              <p>
                <strong>{r.city}: {full} {en ? 'of every 100' : 'de cada 100'}</strong>
                <br />
                {en ? `${n(r.people)} people registered. ${n(r.homes)} homes destroyed or unfit to live in.` : `${n(r.people)} personas registradas. ${n(r.homes)} viviendas destruidas o inhabitables.`}
              </p>
            </div>
          );
        })}
      </div>
    </section>
  );
};
