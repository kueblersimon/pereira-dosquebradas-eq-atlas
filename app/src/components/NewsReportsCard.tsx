import React, { useState } from 'react';
import { ExternalLink, MapPin, MapPinOff, ShieldCheck } from 'lucide-react';
import { useAtlas } from '../context/AppContext';
import { UI_TEXT } from '../i18n/translations';
import type { Language, NewsReport, PressItem } from '../types/atlas';
import { More } from './Plain';
import { SEVERITY } from './PressInventoryCard';

const KINDS: Array<{ key: NewsReport['kind']; en: string; es: string }> = [
  { key: 'press', en: 'Newspaper', es: 'Prensa' },
  { key: 'authority', en: 'City authority', es: 'Autoridad municipal' },
  { key: 'social', en: 'Social media, place checked', es: 'Redes sociales, lugar verificado' },
];

const day = (iso: string, lang: Language) =>
  new Date(`${iso}T12:00:00Z`).toLocaleDateString(lang === 'en' ? 'en-GB' : 'es-CO', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

const Out: React.FC<{ url?: string; children: React.ReactNode }> = ({ url, children }) =>
  url ? (
    <a className="news-link" href={url} target="_blank" rel="noopener noreferrer">
      {children} <ExternalLink size={12} aria-hidden="true" />
    </a>
  ) : (
    <span>{children}</span>
  );

/** One report in our own words, with who said it, when, and a link to read it. */
export const NewsItem: React.FC<{ report: NewsReport; url?: string; lang: Language; where?: string }> = ({ report: r, url, lang, where }) => {
  const en = lang === 'en';
  return (
    <li>
      <span className={`news-kind ${r.kind}`}>{KINDS.find((k) => k.key === r.kind)![lang]}</span>
      {where && (
        <strong>
          {r.pinned ? <MapPin size={14} aria-hidden="true" /> : <MapPinOff size={14} aria-hidden="true" />} {where}
        </strong>
      )}
      <p>{r[lang]}</p>
      {r.disputed && <p className="news-disputed">{en ? 'Reports disagree here. We show both and do not know which is right.' : 'Aquí los reportes no coinciden. Mostramos ambos y no sabemos cuál es correcto.'}</p>}
      <Out url={url}>
        {r.outlet}, {day(r.date, lang)}
      </Out>
    </li>
  );
};

/** How the press compilation rated the places it lists in one neighbourhood. */
export const PressCounts: React.FC<{ items: PressItem[]; url?: string; lang: Language }> = ({ items, url, lang }) => {
  if (!items.length) return null;
  const en = lang === 'en';
  return (
    <div className="news-counts">
      <strong>{en ? 'From the press list' : 'De la lista de prensa'}</strong>
      <ul>
        {SEVERITY.map((s) => ({ s, n: items.filter((i) => i.severity === s.key).length }))
          .filter((x) => x.n > 0)
          .map(({ s, n }) => (
            <li key={s.key}>
              <i style={{ background: s.color }} /> {s[lang]}: {n}
            </li>
          ))}
      </ul>
      <Out url={url}>mapadelterremoto</Out>
    </div>
  );
};

export const NewsReportsCard: React.FC = () => {
  const { data, lang, sourceMap, openVerifySources, setVisibleLayers, flyToOnMap } = useAtlas();
  const [kind, setKind] = useState<'all' | NewsReport['kind']>('all');
  if (!data) return null;
  const en = lang === 'en';
  const all = data.newsList.reports;
  const shown = all.filter((r) => kind === 'all' || r.kind === kind).sort((a, b) => b.date.localeCompare(a.date));
  const where = (r: NewsReport) =>
    r.pinned ? `${r.places.map((p) => p.name).join(', ')} (${r.places[0].municipality})` : (en ? r.where_en : r.where_es) ?? '';

  return (
    <div className="card" id="news-reports-card">
      <div className="card-header">
        <div>
          <h2 className="card-title">{en ? 'What News and Social Media Said' : 'Qué dijeron las noticias y las redes'}</h2>
          <p className="card-subtitle">
            {en
              ? 'Less certain than the rest of this atlas.'
              : 'Menos seguro que el resto de este atlas.'}
            <More>
              {en
                ? 'We read these pages and retell them in our own words, but nobody checked the damage on site for this map. We leave out the names of private people.'
                : 'Leímos estas páginas y las contamos con nuestras palabras, pero nadie revisó los daños en el lugar para este mapa. No incluimos nombres de particulares.'}
            </More>
          </p>
        </div>
        <button type="button" className="verify-btn" onClick={() => openVerifySources(data.newsList.source_ids)}>
          <ShieldCheck size={12} /> {UI_TEXT[lang].verifySource}
        </button>
      </div>

      <button
        type="button"
        className="btn-outline"
        id="news-show-map"
        onClick={() => {
          setVisibleLayers((v) => ({ ...v, newsReports: true }));
          flyToOnMap(-75.69, 4.815, 12.4);
        }}
      >
        <MapPin size={15} /> {en ? 'Show these neighbourhoods on the map' : 'Mostrar estos barrios en el mapa'}
      </button>

      <div className="press-legend" role="group" aria-label={en ? 'Filter by type' : 'Filtrar por tipo'}>
        {[{ key: 'all' as const, en: 'All', es: 'Todo' }, ...KINDS].map((k) => (
          <button key={k.key} type="button" className={`chip-btn ${kind === k.key ? 'active' : ''}`} aria-pressed={kind === k.key} onClick={() => setKind(k.key)}>
            {k[lang]} {k.key === 'all' ? all.length : all.filter((r) => r.kind === k.key).length}
          </button>
        ))}
      </div>

      <ul className="news-list">
        {shown.map((r) => (
          <NewsItem key={r.id} report={r} url={sourceMap[r.source]?.url} lang={lang} where={where(r)} />
        ))}
      </ul>

      <details className="tech-details">
        <summary>{en ? 'How we chose, and what is missing' : 'Cómo elegimos y qué falta'}</summary>
        <div className="tech-body">
          <p>
            {en
              ? 'A quiet neighbourhood is not a safe one. Reporters go where they can get to, and centres get more attention than hillsides or villages. A place without a pin was simply not named in what we read.'
              : 'Que un barrio no aparezca no significa que esté bien. Los periodistas van a donde pueden llegar, y los centros reciben más atención que las laderas o las veredas. Un lugar sin marcador simplemente no fue nombrado en lo que leímos.'}
          </p>
          <p>
            {en
              ? 'This is a small selection, not a full search of the news. Social media posts are included only when fact-checkers had worked out where they were filmed. We did not search the platforms ourselves.'
              : 'Es una selección pequeña, no una búsqueda completa de las noticias. Las publicaciones de redes solo se incluyen cuando verificadores ya habían establecido dónde se grabaron. No buscamos en las plataformas.'}
          </p>
          <p>
            {en
              ? 'Pins sit at the middle of the neighbourhood in OpenStreetMap. Avenues and places that the open map does not name stay in this list without a pin. The pins also count entries from the press list above; private homes in that list are never placed.'
              : 'Los marcadores están en el centro del barrio según OpenStreetMap. Las avenidas y los lugares que el mapa abierto no nombra quedan en esta lista sin marcador. Los marcadores también cuentan entradas de la lista de prensa de arriba; las viviendas particulares de esa lista nunca se ubican.'}
          </p>
        </div>
      </details>
    </div>
  );
};
