import type { AtlasData, Language, LayerVisibility } from '../types/atlas';
import { P_SPEED_KM_S, S_SPEED_KM_S, arrival } from './waves';

export interface StoryStep {
  title: string;
  text: string;
  note?: string;
  layers: Partial<LayerVisibility>;
  view: { lng: number; lat: number; zoom: number; mobileZoom: number; pitch?: number; bearing?: number };
  terrain?: boolean;
  sources: string[];
}

/** The six stops of the guided tour. All numbers come from the data, so they cannot drift from the panels. */
export function buildStory(data: AtlasData, lang: Language): StoryStep[] {
  const en = lang === 'en';
  const n = (v: number) => v.toLocaleString(en ? 'en-US' : 'es-CO');
  const ev = data.eventSummary;
  const { Pereira: per, Dosquebradas: dq } = data.municipalComparison.municipalities;
  const ex = data.municipalComparison.exposure_analysis;
  const depth = Math.round(ev.usgs_final.depth_km);
  const dist = Math.round(ev.distance_to_pereira.epicentral_km);
  const hypo = ev.distance_to_pereira.hypocentral_km;
  const p = Math.round(arrival(hypo, P_SPEED_KM_S));
  const s = Math.round(arrival(hypo, S_SPEED_KM_S));
  const solid = data.feltIntensity.features.filter((f) => Number(f.properties.nresp) >= 3).map((f) => Number(f.properties.cdi));
  const dqPct = Math.round((100 * ex.coverage.Dosquebradas.footprints_unassessed) / ex.coverage.Dosquebradas.footprints);
  const city = { lng: -75.695, lat: 4.813, zoom: 12.7, mobileZoom: 11.7 };

  return [
    {
      title: en ? `The ground broke ${depth} km below, ${dist} km away` : `La tierra se rompió a ${depth} km de profundidad y ${dist} km de distancia`,
      text: en
        ? `On 10 August 2026 at 7:34 in the morning, rock snapped deep under San José del Palmar. Two kinds of waves spread out. A quick, weaker one reached Pereira after about ${p} seconds. The strong shaking came about ${s - p} seconds later.`
        : `El 10 de agosto de 2026 a las 7:34 de la mañana, la roca se quebró muy por debajo de San José del Palmar. Salieron dos tipos de ondas. Una rápida y más débil llegó a Pereira tras unos ${p} segundos. La sacudida fuerte llegó unos ${s - p} segundos después.`,
      note: en ? 'Arrival times are calculated from typical wave speeds, not recorded.' : 'Los tiempos se calculan con velocidades típicas de las ondas, no se registraron.',
      layers: {},
      view: { lng: -75.96, lat: 4.85, zoom: 9.2, mobileZoom: 7.9 },
      sources: ['SRC-001'],
    },
    {
      title: en ? 'People felt it as very strong' : 'La gente lo sintió muy fuerte',
      text: en
        ? `Residents described the shaking online. Where at least three people answered, it comes out between ${n(Math.min(...solid))} and ${n(Math.max(...solid))} out of 10. Around 8, ordinary buildings can be badly damaged. Faint squares rest on one or two answers.`
        : `Los habitantes describieron la sacudida en línea. Donde respondieron al menos tres personas, da entre ${n(Math.min(...solid))} y ${n(Math.max(...solid))} de 10. Cerca de 8, los edificios corrientes pueden sufrir daños graves. Los cuadros tenues se basan en una o dos respuestas.`,
      layers: { feltIntensity: true },
      view: { lng: -75.7, lat: 4.813, zoom: 12.1, mobileZoom: 11.1 },
      sources: ['SRC-003'],
    },
    {
      title: en ? 'Damage bunched up in the centre' : 'El daño se concentró en el centro',
      text: en
        ? `Experts marked ${n(per.satellite_copernicus_buildings)} damaged buildings on satellite photos. Each square is 250 metres wide. In the darkest ones, at least 30 out of every 1,000 buildings look damaged. Pins show hospitals, schools and known collapses.`
        : `Los expertos marcaron ${n(per.satellite_copernicus_buildings)} edificios dañados en fotos satelitales. Cada cuadro mide 250 metros. En los más oscuros, al menos 30 de cada 1.000 edificios se ven dañados. Los marcadores muestran hospitales, colegios y colapsos conocidos.`,
      layers: { damageGrid: true, infrastructure: true },
      view: city,
      sources: ['SRC-006', 'SRC-023'],
    },
    {
      title: en ? 'Grey does not mean safe' : 'Gris no significa a salvo',
      text: en
        ? `The satellite team studied mainly central Pereira. About ${dqPct} of every 100 buildings in Dosquebradas were left out. Yet official records count ${n(dq.rud_unusable_total)} homes there that people cannot live in.`
        : `El equipo satelital estudió sobre todo el centro de Pereira. En Dosquebradas quedaron por fuera unos ${dqPct} de cada 100 edificios. Aun así, los registros oficiales cuentan allí ${n(dq.rud_unusable_total)} viviendas en las que no se puede vivir.`,
      layers: { damageGrid: true, coverageAndGaps: true, infrastructure: true },
      view: { lng: -75.68, lat: 4.838, zoom: 11.9, mobileZoom: 10.9 },
      sources: ['SRC-006', 'SRC-008', 'SRC-023'],
    },
    {
      title: en ? 'The ground itself may have made it worse' : 'El propio suelo pudo empeorarlo',
      text: en
        ? 'Much of Pereira stands on old volcanic ash. Dosquebradas fills a valley of soft mud and sand. Soft ground can make slow shaking grow, much like jelly on a plate. This is the leading explanation, but it has not been proven for this earthquake.'
        : 'Buena parte de Pereira está sobre ceniza volcánica antigua. Dosquebradas ocupa un valle relleno de lodo y arena blandos. El suelo blando puede hacer crecer la sacudida lenta, como una gelatina en un plato. Es la explicación principal, pero no está demostrada para este sismo.',
      note: en ? 'Coloured areas are placed by hand from official descriptions. Their edges are blurred because we do not have the official border map.' : 'Las áreas de color están ubicadas a mano según descripciones oficiales. Los bordes son difusos porque no tenemos el mapa oficial de límites.',
      layers: { microzonationPereira: true, microzonationDosquebradas: true, hillshade: true },
      view: { lng: -75.693, lat: 4.822, zoom: 12.4, mobileZoom: 11.3, pitch: 58, bearing: -18 },
      terrain: true,
      sources: ['SRC-011', 'SRC-012'],
    },
    {
      title: en ? 'What is still unknown' : 'Lo que aún no se sabe',
      text: en
        ? 'The US Geological Survey lists no trusted recording from inside the two cities. A new study shows three from Pereira, but other scientists have not checked it yet and it does not say where they stood. Many districts were outside the main satellite survey. We found no exact digital soil map that is public. Tap anything on the map to see what it means and where it comes from.'
        : 'El Servicio Geológico de EE. UU. no incluye ningún registro confiable dentro de las dos ciudades. Un estudio nuevo muestra tres de Pereira, pero otros científicos aún no lo han revisado y no dice dónde estaban. Muchos barrios quedaron fuera del estudio satelital principal. No encontramos un mapa digital exacto del suelo que sea público. Toca cualquier cosa en el mapa para ver qué significa y de dónde sale.',
      layers: { damageGrid: true, coverageAndGaps: true, infrastructure: true },
      view: { lng: -75.695, lat: 4.819, zoom: 12.1, mobileZoom: 11.1 },
      sources: ['SRC-002', 'SRC-031', 'SRC-006', 'SRC-011'],
    },
  ];
}
