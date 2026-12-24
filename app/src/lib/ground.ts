/** Eight places with a published description of the ground below them, from west to east. */
export type Soil = 'ash' | 'fill' | 'river' | 'mud' | 'clay' | 'firm' | 'rock';
type Text = { en: string; es: string };

export const SOILS: Record<Soil, { color: string; soft: boolean; name: Text }> = {
  ash: { color: '#E0A458', soft: true, name: { en: 'Volcanic ash', es: 'Ceniza volcánica' } },
  fill: { color: '#A63D2B', soft: true, name: { en: 'Man-made fill', es: 'Relleno' } },
  mud: { color: '#C98A7D', soft: true, name: { en: 'Lake mud and sand', es: 'Lodo y arena de lago' } },
  clay: { color: '#C7AE7E', soft: true, name: { en: 'Clay from weathered rock', es: 'Arcilla de roca descompuesta' } },
  river: { color: '#7FA8A3', soft: false, name: { en: 'River gravel', es: 'Grava de río' } },
  firm: { color: '#8D8475', soft: false, name: { en: 'Firm old debris', es: 'Escombros antiguos y firmes' } },
  rock: { color: '#5F7468', soft: false, name: { en: 'Hard rock', es: 'Roca dura' } },
};

export interface GroundPlace {
  id: string;
  /** Position on the slice (a longitude), or km along the measured line from Cuba to La Romelia. */
  at: { lon: number } | { km: number };
  name: Text;
  /** Layers from the top. `to` is the published range for the depth of the base in metres; null means no value is given. */
  layers: Array<{ soil: Soil; to: [number, number] | null }>;
  /** One line under the column. */
  short: Text;
  plain: Text;
  tech: Text;
  sources: string[];
}

export const GROUND: GroundPlace[] = [
  {
    id: 'cerritos', at: { lon: -75.845 }, name: { en: 'Cerritos', es: 'Cerritos' },
    layers: [{ soil: 'firm', to: null }],
    short: { en: 'firm debris, very deep', es: 'escombros firmes, muy hondos' },
    plain: {
      en: 'Old volcanic debris reaches 300 metres down here, and 750 metres at the deepest place in the model. Scientists measured it from the surface with waves, a bit like an ultrasound.',
      es: 'Los antiguos escombros volcánicos llegan aquí a 300 metros de profundidad, y a 750 metros en el punto más hondo del modelo. Un equipo lo midió desde la superficie con ondas, un poco como una ecografía.',
    },
    tech: {
      en: 'CARDER and Universidad Nacional (2007): seismic, gravity, magnetic and electrical surveys. The exact line was not published, so the place is approximate. The source gives no thickness for the ash on top.',
      es: 'CARDER y Universidad Nacional (2007): sondeos sísmicos, de gravedad, magnéticos y eléctricos. No se publicó la línea exacta, así que el lugar es aproximado. La fuente no da el espesor de la ceniza de encima.',
    },
    sources: ['SRC-030'],
  },
  {
    id: 'cuba', at: { km: 0.42 }, name: { en: 'Cuba', es: 'Cuba' },
    layers: [{ soil: 'ash', to: [10, 20] }, { soil: 'river', to: [20, 30] }],
    short: { en: '10 to 20 m of ash', es: '10 a 20 m de ceniza' },
    plain: { en: 'A flat plain with 10 to 20 metres of soft volcanic ash. Waves slow down in it and grow.', es: 'Una planicie con 10 a 20 metros de ceniza volcánica blanda. Las ondas se frenan en ella y crecen.' },
    tech: { en: 'Zone 2B: 10–20 m ash over terraces 20–30 m deep, Vs below 280 m/s. Fa 1.60, Fv 1.67. The Casa de Justicia collapsed in this sector.', es: 'Zona 2B: 10–20 m de ceniza sobre terrazas hasta 20–30 m, Vs menor de 280 m/s. Fa 1,60, Fv 1,67. La Casa de Justicia colapsó en este sector.' },
    sources: ['SRC-011', 'SRC-066', 'SRC-016'],
  },
  {
    id: 'airport', at: { lon: -75.736 }, name: { en: 'Airport', es: 'Aeropuerto' },
    layers: [{ soil: 'ash', to: [10, 20] }, { soil: 'firm', to: [40, 70] }, { soil: 'rock', to: null }],
    short: { en: 'rock at 40 to 70 m', es: 'roca a 40 a 70 m' },
    plain: { en: '10 to 20 metres of ash, then firm debris. Hard rock is only 40 to 70 metres down: a hidden ridge seems to rise here.', es: '10 a 20 metros de ceniza y luego escombros firmes. La roca dura está a solo 40 a 70 metros: aquí parece subir una cresta oculta.' },
    tech: { en: 'Zone 2A: 10–20 m ash over stiff conglomerate, dense rock at 40–70 m. Fa 1.60, Fv 1.67.', es: 'Zona 2A: 10–20 m de ceniza sobre conglomerado rígido, roca densa a 40–70 m. Fa 1,60, Fv 1,67.' },
    sources: ['SRC-011', 'SRC-066'],
  },
  {
    id: 'fill', at: { km: 3.1 }, name: { en: 'Filled-in land', es: 'Rellenos' },
    layers: [{ soil: 'fill', to: [6, 15] }, { soil: 'ash', to: [15, 35] }],
    short: { en: 'loose fill on ash', es: 'relleno suelto sobre ceniza' },
    plain: { en: 'Old hollows filled in by people to build on. Loose fill can sink unevenly, and slow shaking grows most here under the building rules.', es: 'Hondonadas que la gente rellenó para construir. El relleno suelto puede hundirse de forma desigual y, según las normas, aquí es donde más crece la sacudida lenta.' },
    tech: { en: 'Zone 6: 6–15 m of fill over up to 20 m of ash. The base of the ash is drawn between 15 and 35 m, our addition of the two published values. Highest long-period factor in Decree 932: Fv 2.67, TL 6.4 s.', es: 'Zona 6: 6–15 m de relleno sobre hasta 20 m de ceniza. La base de la ceniza se dibuja entre 15 y 35 m, suma nuestra de los dos valores publicados. Mayor factor de periodo largo del Decreto 932: Fv 2,67, TL 6,4 s.' },
    sources: ['SRC-011', 'SRC-066'],
  },
  {
    id: 'centro', at: { km: 4.6 }, name: { en: 'City centre', es: 'Centro' },
    layers: [{ soil: 'ash', to: [20, 25] }, { soil: 'firm', to: null }],
    short: { en: '20 to 25 m of ash', es: '20 a 25 m de ceniza' },
    plain: { en: 'The most built-up part of Pereira stands on 20 to 25 metres of soft volcanic ash. Satellites show more damage per building here than in the rest of the area they checked.', es: 'La parte más construida de Pereira está sobre 20 a 25 metros de ceniza volcánica blanda. Los satélites muestran aquí más daño por edificio que en el resto del área que revisaron.' },
    tech: { en: 'Zone 3A: 20–25 m ash over more than 150 m of conglomerate, Vs below 280 m/s. Fa 1.44, Fv 2.40. The study does not say where the bottom is.', es: 'Zona 3A: 20–25 m de ceniza sobre más de 150 m de conglomerado, Vs menor de 280 m/s. Fa 1,44, Fv 2,40. El estudio no dice dónde está el fondo.' },
    sources: ['SRC-011', 'SRC-066', 'SRC-006', 'SRC-023'],
  },
  {
    id: 'otun', at: { km: 5.88 }, name: { en: 'Otún river', es: 'Río Otún' },
    layers: [{ soil: 'river', to: [8, 15] }, { soil: 'firm', to: null }],
    short: { en: 'gravel, firmer', es: 'grava, más firme' },
    plain: { en: 'River gravel, 8 to 15 metres thick. It is firmer than ash, so slow shaking grows less here.', es: 'Grava de río, de 8 a 15 metros. Es más firme que la ceniza, así que la sacudida lenta crece menos aquí.' },
    tech: { en: 'Zone 5A: 8–15 m of semi-consolidated alluvium over more than 150 m of conglomerate. Fa 1.76, Fv 1.17, Tc 0.32 s.', es: 'Zona 5A: 8–15 m de aluvión semiconsolidado sobre más de 150 m de conglomerado. Fa 1,76, Fv 1,17, Tc 0,32 s.' },
    sources: ['SRC-011', 'SRC-066'],
  },
  {
    id: 'valley', at: { km: 8.75 }, name: { en: 'Dosquebradas valley', es: 'Valle de Dosquebradas' },
    layers: [{ soil: 'mud', to: [70, 70] }],
    short: { en: 'up to 70 m of mud', es: 'hasta 70 m de lodo' },
    plain: { en: 'An old lake and swamp filled this valley with up to about 70 metres of mud and sand. A deep, soft bowl like this can keep waves bouncing inside. No instrument here recorded it, and the damage lists we found disagree on whether the valley floor was hit harder than the rest of the city. So it remains an idea.', es: 'Un antiguo lago y pantano rellenó este valle con hasta unos 70 metros de lodo y arena. Un cuenco hondo y blando puede mantener las ondas rebotando adentro. Ningún instrumento lo registró aquí, y las listas de daños que encontramos no coinciden en si el fondo del valle sufrió más que el resto de la ciudad. Por eso sigue siendo solo una idea.' },
    tech: { en: 'Zone 3: up to ~70 m of fluvio-lacustrine and marshy deposits. The column shows that maximum, so most of the valley has less. The design values of the study (CARDER Table 5-2) are not public. Resonance would matter mostly for structures with periods of 0.7–1.2 s.', es: 'Zona 3: hasta ~70 m de depósitos fluvio-lacustres y pantanosos. La columna muestra ese máximo, así que la mayor parte del valle tiene menos. Los valores de diseño del estudio (Tabla 5-2 de la CARDER) no son públicos. La resonancia afectaría sobre todo a estructuras con periodos de 0,7–1,2 s.' },
    sources: ['SRC-012', 'SRC-077', 'SRC-075', 'SRC-076', 'SRC-067'],
  },
  {
    id: 'santana', at: { lon: -75.6655 }, name: { en: 'Villa Santana', es: 'Villa Santana' },
    layers: [{ soil: 'ash', to: [0, 8] }, { soil: 'clay', to: [8, 22] }, { soil: 'rock', to: null }],
    short: { en: 'rock within 22 m', es: 'roca antes de 22 m' },
    plain: { en: 'A thin cover on hard rock, which lies within about 22 metres. A little farther east it comes out at the surface. Here the steep slopes are the worry.', es: 'Una capa delgada sobre roca dura, que está a no más de unos 22 metros. Un poco más al este sale a la superficie. Aquí preocupan las laderas empinadas.' },
    tech: { en: 'Zone 7A: less than 8 m of ash and up to 22 m of clayey residual soil on dense rock. The source gives only these upper limits, so the drawing fades towards the top. Fa 1.76, Fv 2.57.', es: 'Zona 7A: menos de 8 m de ceniza y hasta 22 m de suelo residual arcilloso sobre roca densa. La fuente solo da estos límites superiores, por eso el dibujo se difumina hacia arriba. Fa 1,76, Fv 2,57.' },
    sources: ['SRC-011', 'SRC-066'],
  },
];
