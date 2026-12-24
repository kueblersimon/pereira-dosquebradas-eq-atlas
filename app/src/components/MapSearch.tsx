import React, { useMemo, useState } from 'react';
import { ExternalLink, Map as MapIcon, Search, X } from 'lucide-react';
import { useAtlas } from '../context/AppContext';
import { PLACES } from '../lib/places';

export interface Place { name: string; lng: number; lat: number; zoom: number }

const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
/** Search only around the two cities: west, north, east, south. */
const AROUND = '-75.95,4.95,-75.55,4.68';

/** Finds places the atlas already knows at once. Streets and shops are looked up at OpenStreetMap, only when asked. */
export const MapSearch: React.FC<{ found: Place | null; onFound: (p: Place | null) => void; view: () => { lng: number; lat: number; zoom: number } }> = ({ found, onFound, view }) => {
  const { data, lang, setFlyTarget } = useAtlas();
  const en = lang === 'en';
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [hits, setHits] = useState<Place[] | null>(null);
  const [state, setState] = useState<'idle' | 'busy' | 'failed'>('idle');

  const known = useMemo(() => {
    const list: Place[] = PLACES.filter((p) => p.kind !== 'river').map((p) => ({ name: p.name, lng: p.lon, lat: p.lat, zoom: p.kind === 'district' ? 14.2 : 12.6 }));
    for (const f of [...(data?.infrastructureNodes.features ?? []), ...(data?.newsReports.features ?? []), ...(data?.comunasApprox.features ?? [])]) {
      const g = f.geometry;
      if (!g) continue;
      const pts = (g.type === 'Point' ? [g.coordinates] : g.type === 'Polygon' ? (g.coordinates as number[][][])[0] : g.type === 'MultiPolygon' ? (g.coordinates as number[][][][])[0][0] : []) as number[][];
      if (!pts.length) continue;
      const mid = (i: number) => (Math.min(...pts.map((p) => p[i])) + Math.max(...pts.map((p) => p[i]))) / 2;
      const name = String((!en && f.properties.name_es) || f.properties.name);
      if (!list.some((p) => plain(p.name) === plain(name))) list.push({ name, lng: mid(0), lat: mid(1), zoom: g.type === 'Point' ? 15.4 : 13.6 });
    }
    return list;
  }, [data, en]);

  const q = plain(text.trim());
  const local = q.length > 1 ? known.filter((p) => plain(p.name).includes(q)).slice(0, 5) : [];

  const go = (p: Place) => {
    onFound(p);
    setFlyTarget({ lng: p.lng, lat: p.lat, zoom: p.zoom, ts: Date.now() });
    setOpen(false);
  };
  const lookUp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (q.length < 2 || state === 'busy') return;
    setState('busy');
    try {
      const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=6&bounded=1&countrycodes=co&viewbox=${AROUND}&accept-language=${lang}&q=${encodeURIComponent(text.trim())}`;
      const res = await fetch(url);
      if (!res.ok) throw new Error(String(res.status));
      const list = (await res.json()) as Array<{ display_name: string; lat: string; lon: string }>;
      setHits(list.map((r) => ({ name: r.display_name.split(', ').slice(0, 4).join(', '), lng: Number(r.lon), lat: Number(r.lat), zoom: 16 })));
      setState('idle');
    } catch {
      setHits(null);
      setState('failed');
    }
  };
  const google = () => {
    const v = view();
    window.open(found ? `https://www.google.com/maps/search/?api=1&query=${found.lat.toFixed(5)},${found.lng.toFixed(5)}` : `https://www.google.com/maps/@${v.lat.toFixed(5)},${v.lng.toFixed(5)},${(v.zoom + 1).toFixed(1)}z`, '_blank', 'noopener');
  };
  const row = (p: Place, i: number) => (
    <li key={`${p.name}${i}`}><button type="button" onClick={() => go(p)}>{p.name}</button></li>
  );

  return (
    <div className="map-search">
      <button type="button" id="map-search-toggle" className={`map-pill-btn ${open ? 'active' : ''}`} aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        <Search size={15} /><span>{en ? 'Search' : 'Buscar'}</span>
      </button>
      {found && !open && (
        <div className="map-found" role="status">
          <span>{found.name}</span>
          <button type="button" className="icon-btn" aria-label={en ? 'Remove the pin' : 'Quitar el marcador'} onClick={() => onFound(null)}><X size={15} /></button>
        </div>
      )}
      {open && (
        <div className="layer-panel" role="search">
          <form onSubmit={lookUp}>
            <input id="map-search-input" type="search" autoFocus value={text} placeholder={en ? 'Street, neighbourhood, place' : 'Calle, barrio, lugar'} aria-label={en ? 'Search for a place' : 'Buscar un lugar'} onChange={(e) => { setText(e.target.value); setHits(null); setState('idle'); }} />
            <button type="submit" className="btn-primary" disabled={q.length < 2 || state === 'busy'}>{state === 'busy' ? '…' : en ? 'Search' : 'Buscar'}</button>
          </form>
          <ul>
            {local.map(row)}
            {hits?.map(row)}
          </ul>
          {hits?.length === 0 && <p>{en ? 'OpenStreetMap found nothing around the two cities. Try without the house number.' : 'OpenStreetMap no encontró nada en las dos ciudades. Prueba sin el número de la casa.'}</p>}
          {state === 'failed' && <p>{en ? 'The search is not reachable right now. The places above still work.' : 'La búsqueda no responde en este momento. Los lugares de arriba sí funcionan.'}</p>}
          <button type="button" className="btn-outline" onClick={google}><ExternalLink size={15} /> {en ? 'Open this area in Google Maps' : 'Abrir esta zona en Google Maps'}</button>
          <p className="map-search-note">{en ? 'When you press Search, your words go to OpenStreetMap. The atlas does not store them.' : 'Al pulsar Buscar, tus palabras van a OpenStreetMap. El atlas no las guarda.'}</p>
        </div>
      )}
    </div>
  );
};

/** Plain grey, everyday streets, or the photo from above. */
export const BaseMapSwitch: React.FC = () => {
  const { lang, visibleLayers: v, setVisibleLayers } = useAtlas();
  const en = lang === 'en';
  const now = v.satellitePhoto ? 'photo' : v.streetMap ? 'streets' : 'plain';
  const kinds = [['plain', en ? 'Plain' : 'Simple'], ['streets', en ? 'Streets' : 'Calles'], ['photo', en ? 'Photo' : 'Foto']] as const;
  return (
    <div className="seg base-switch" role="group" aria-label={en ? 'Background map' : 'Mapa de fondo'}>
      <MapIcon size={15} />
      {kinds.map(([id, name]) => (
        <button key={id} type="button" id={`base-${id}`} className={now === id ? 'active' : ''} aria-pressed={now === id} onClick={() => setVisibleLayers((s) => ({ ...s, streetMap: id === 'streets', satellitePhoto: id === 'photo' }))}>{name}</button>
      ))}
    </div>
  );
};
