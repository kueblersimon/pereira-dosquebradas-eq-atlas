import React, { useMemo, useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { useAtlas } from '../context/AppContext';
import { UI_TEXT } from '../i18n/translations';
import { More } from './Plain';
import type { PressItem } from '../types/atlas';

export const SEVERITY: Array<{ key: PressItem['severity']; en: string; es: string; color: string }> = [
  { key: 'Colapso', en: 'Collapse', es: 'Colapso', color: '#741A10' },
  { key: 'Grave', en: 'Severe', es: 'Grave', color: '#C2432F' },
  { key: 'Moderado', en: 'Moderate', es: 'Moderado', color: '#E08A76' },
  { key: 'Leve', en: 'Minor', es: 'Leve', color: '#F2C3B6' },
  { key: 'Sin evaluar', en: 'Not rated', es: 'Sin evaluar', color: '#B4BCC5' },
];
const KIND_EN: Record<string, string> = {
  'Edificación con daño': 'Damaged building',
  'Edificación colapsada': 'Collapsed building',
  'Vivienda afectada': 'Home',
  'Escuela o colegio': 'School',
  'Hospital o centro de salud': 'Health facility',
  'Patrimonio o templo': 'Heritage or church',
  'Servicio público': 'Public service',
  Deslizamiento: 'Landslide',
  'Vía afectada': 'Road',
  Puente: 'Bridge',
};
const STATUS_EN = { Confirmado: 'Confirmed', Reportado: 'Reported', Verificando: 'Being checked' };
const PAGE = 15;

export const PressInventoryCard: React.FC = () => {
  const { data, lang, openVerifySources } = useAtlas();
  const [query, setQuery] = useState('');
  const [muni, setMuni] = useState('all');
  const [severity, setSeverity] = useState('all');
  const [limit, setLimit] = useState(PAGE);
  const en = lang === 'en';
  const inv = data?.pressInventory;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (inv?.items ?? []).filter(
      (i) =>
        (muni === 'all' || i.municipality === muni) &&
        (severity === 'all' || i.severity === severity) &&
        (!q || `${i.code} ${i.title} ${i.sector ?? ''} ${i.kind} ${KIND_EN[i.kind] ?? ''}`.toLowerCase().includes(q))
    );
  }, [inv, query, muni, severity]);

  if (!inv) return null;
  const sev = (key: string) => SEVERITY.find((s) => s.key === key)!;

  return (
    <div className="card" id="press-inventory-card">
      <div className="card-header">
        <div>
          <h2 className="card-title">
            {en ? `${inv.items.length} Damaged Places Reported in the Press` : `${inv.items.length} lugares afectados según la prensa`}
          </h2>
          <p className="card-subtitle">
            {en
              ? 'Collected by mapadelterremoto from news of the first two weeks.'
              : 'Recopilado por mapadelterremoto de noticias de las dos primeras semanas.'}
            <More>
              {en
                ? `Up to Aug 26. The archive has no coordinates. The map only counts these reports per neighbourhood, in the news layer. ${inv.excluded.names_withheld} titles of private homes or businesses are withheld, and ${inv.excluded.retracted} retracted reports are left out.`
                : `Hasta el 26 ago. El archivo no trae coordenadas. El mapa solo cuenta estos reportes por barrio, en la capa de noticias. Se reservan ${inv.excluded.names_withheld} títulos de viviendas o negocios particulares y se omiten ${inv.excluded.retracted} reportes descartados.`}
            </More>
          </p>
        </div>
        <button type="button" className="verify-btn" onClick={() => openVerifySources(inv.source_ids)}>
          <ShieldCheck size={12} /> {UI_TEXT[lang].verifySource}
        </button>
      </div>

      {['Pereira', 'Dosquebradas'].map((m) => {
        const items = inv.items.filter((i) => i.municipality === m);
        return (
          <div key={m} className="press-bar-row">
            <span className="press-bar-label">
              {m} <span className="mono">{items.length}</span>
            </span>
            <div className="press-bar">
              {SEVERITY.map((s) => {
                const c = items.filter((i) => i.severity === s.key).length;
                return c > 0 && <i key={s.key} style={{ flexGrow: c, background: s.color }} title={`${s[lang]}: ${c}`} />;
              })}
            </div>
          </div>
        );
      })}
      <div className="press-legend">
        {SEVERITY.map((s) => (
          <button key={s.key} type="button" className={`chip-btn ${severity === s.key ? 'active' : ''}`} aria-pressed={severity === s.key} onClick={() => { setSeverity(severity === s.key ? 'all' : s.key); setLimit(PAGE); }}>
            <i style={{ background: s.color }} />
            {s[lang]} {inv.items.filter((i) => i.severity === s.key).length}
          </button>
        ))}
      </div>

      <div className="press-filters">
        <input
          type="search"
          className="search-input"
          value={query}
          onChange={(e) => { setQuery(e.target.value); setLimit(PAGE); }}
          placeholder={en ? 'Search place, sector or type' : 'Buscar lugar, sector o tipo'}
          aria-label={en ? 'Search press reports' : 'Buscar reportes de prensa'}
        />
        <select className="filter-select" value={muni} onChange={(e) => { setMuni(e.target.value); setLimit(PAGE); }} aria-label={UI_TEXT[lang].municipality}>
          <option value="all">{en ? 'Both cities' : 'Ambas ciudades'}</option>
          <option value="Pereira">Pereira</option>
          <option value="Dosquebradas">Dosquebradas</option>
        </select>
      </div>

      <ul className="press-list">
        {filtered.slice(0, limit).map((i) => (
          <li key={i.code}>
            <i style={{ background: sev(i.severity).color }} />
            <div>
              <strong>{i.withheld ? (en ? 'Private home or business (title withheld)' : 'Vivienda o negocio particular (título reservado)') : i.title}</strong>
              <span>
                {[
                  sev(i.severity)[lang],
                  en ? KIND_EN[i.kind] ?? i.kind : i.kind,
                  i.municipality,
                  !i.withheld && i.sector,
                  en ? STATUS_EN[i.status] : i.status,
                  en ? `${i.n_sources} source${i.n_sources === 1 ? '' : 's'}` : `${i.n_sources} fuente${i.n_sources === 1 ? '' : 's'}`,
                  i.code,
                ].filter(Boolean).join(' · ')}
              </span>
            </div>
          </li>
        ))}
      </ul>
      {filtered.length === 0 && <p className="card-subtitle">{en ? 'No reports match.' : 'Ningún reporte coincide.'}</p>}
      {filtered.length > limit && (
        <button type="button" className="btn-outline" style={{ marginTop: 10 }} onClick={() => setLimit((l) => l + 40)}>
          {en ? `Show more (${filtered.length - limit} left)` : `Ver más (quedan ${filtered.length - limit})`}
        </button>
      )}
    </div>
  );
};
