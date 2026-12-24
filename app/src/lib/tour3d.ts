import type { Language, Underground } from '../types/atlas';
import { xy, type LayerId, type Surface, type View3D } from './block3d';

/** Lets the guided tour on the map open the 3D tour on the other page. */
export const openTour3d = { wanted: false };

const at = (lon: number, lat: number, z: number): View3D['focus'] => [...xy(lon, lat), z] as View3D['focus'];
export const VIEWS = {
  region: { yaw: -32, pitch: 16, zoom: 1, focus: [0, 0, -75] },
  side: { yaw: 0, pitch: 5, zoom: 1, focus: [0, 0, -75] },
  above: { yaw: 0, pitch: 84, zoom: 1.15, focus: [0, 0, 0] },
  break: { yaw: -38, pitch: 14, zoom: 1.8, focus: at(-76.33, 4.62, -100) },
  city: { yaw: -18, pitch: 44, zoom: 17, focus: at(-75.694, 4.822, 4) },
} satisfies Record<string, View3D>;

export interface Tour3dStep {
  title: string;
  text: string;
  more?: string;
  view: View3D;
  surface: Surface;
  layers: LayerId[];
  /** Seconds to jump to; `play` lets the clock run on from there. */
  clock: number;
  play?: boolean;
  /** Moment shown instead when the device asks for less motion. */
  still?: number;
}

export function buildTour3d(u: Underground, lang: Language): Tour3dStep[] {
  const en = lang === 'en';
  const m = u.model;
  const depth = Math.round(u.origin.depth_km);
  const before = u.quakes.filter((q) => q.date < u.event_date).length;
  const later = u.quakes.length - before;
  return [
    {
      title: en ? 'A block cut out of the Earth' : 'Un bloque cortado de la Tierra',
      text: en ? 'It is about 210 km wide and 150 km deep. Pereira sits on top.' : 'Mide unos 210 km de ancho y 150 km de fondo. Pereira está arriba.',
      view: VIEWS.region, surface: 'rock', layers: ['names', 'crust'], clock: 0,
    },
    {
      title: en ? 'Sea floor slides under South America' : 'El fondo del mar se mete bajo Suramérica',
      text: en ? 'The blue sheet is the top of the Pacific sea floor. It sinks to the right, about 5 cm a year.' : 'La lámina azul es el techo del fondo del Pacífico. Se hunde hacia la derecha, unos 5 cm por año.',
      view: VIEWS.side, surface: 'rock', layers: ['plate', 'crust'], clock: 0,
    },
    {
      title: en ? 'Old earthquakes show where it is' : 'Los sismos anteriores muestran dónde está',
      text: en ? `Each dot is one of ${before} earthquakes since 1970. The deep blue ones follow the sinking plate.` : `Cada punto es uno de ${before} sismos desde 1970. Los azules, los profundos, siguen la placa que se hunde.`,
      more: en ? 'Tap a dot to see its date, size and depth. A single dot can be 10 km or more off.' : 'Toca un punto para ver fecha, tamaño y profundidad. Cada punto puede estar corrido 10 km o más.',
      view: VIEWS.side, surface: 'plain', layers: ['plate', 'before', 'crust'], clock: 0,
    },
    {
      title: en ? `The rock broke ${depth} km down` : `La roca se rompió a ${depth} km de profundidad`,
      text: en ? 'The yellow point is where it began, most likely inside the sinking plate.' : 'El punto amarillo es donde empezó, muy probablemente dentro de la placa que se hunde.',
      view: VIEWS.break, surface: 'plain', layers: ['plate', 'break', 'crust'], clock: 0,
    },
    {
      title: en ? 'The crack grew for about 50 seconds' : 'La grieta creció durante unos 50 segundos',
      text: en ? `This is not a wave. The colours show how far the two sides slid past each other: up to ${m.max_slip_m} metres.` : `Esto no es una onda. Los colores muestran cuánto se deslizaron los dos lados: hasta ${String(m.max_slip_m).replace('.', ',')} metros.`,
      view: VIEWS.break, surface: 'off', layers: ['break', 'crust'], clock: 0, play: true, still: 60,
    },
    {
      title: en ? 'Why is it a flat sheet?' : '¿Por qué es una lámina plana?',
      text: en
        ? 'Nobody saw the crack. Scientists assumed one flat sheet because it is the simplest shape that explains the recordings. The real one is surely rougher.'
        : 'Nadie vio la grieta. Se supuso una sola lámina plana porque es la forma más simple que explica los registros. La real seguramente es más irregular.',
      more: en
        ? `The soft cloud is our addition: 10 km around the sheet, about how far off it may be. The dashed frame is a second sheet that also fits. Green dots are ${later} earthquakes since then. The deep ones lie typically ${m.later_quakes_off_km} km to the side of the sheet, so a wider area was disturbed.`
        : `La nube suave es un añadido nuestro: 10 km alrededor de la lámina, más o menos lo que podría estar corrida. El marco discontinuo es una segunda lámina que también encaja. Los puntos verdes son ${later} sismos posteriores. Los profundos están normalmente a ${m.later_quakes_off_km} km de la lámina, así que se alteró una zona más ancha.`,
      view: { ...VIEWS.break, yaw: 28, pitch: 24, zoom: 1.45 }, surface: 'off', layers: ['break', 'cloud', 'plane2', 'after', 'crust'], clock: 60,
    },
    {
      title: en ? 'Waves went in every direction' : 'Las ondas salieron en todas las direcciones',
      text: en
        ? 'Blue is the quick, weak wave. Red is the strong shaking. Dark red left later, when the strongest patch broke.'
        : 'Azul es la onda rápida y débil. Rojo es la sacudida fuerte. El rojo oscuro salió después, cuando se rompió la zona más fuerte.',
      more: en ? 'Calculated with typical wave speeds, not recorded. Each ball is cut off where the block ends.' : 'Calculadas con velocidades típicas, no registradas. Cada bola se corta donde termina el bloque.',
      view: VIEWS.region, surface: 'plain', layers: ['waves', 'break', 'crust'], clock: 2, play: true, still: 20,
    },
    {
      title: en ? 'Why do some fault lines stop?' : '¿Por qué algunas fallas se cortan?',
      text: en
        ? 'A white ring means the record ends there. The fault may go on. At the edge of the block, only our picture ends.'
        : 'Un anillo blanco indica que el registro termina ahí. La falla puede continuar. En el borde del bloque, solo termina nuestro dibujo.',
      more: en
        ? 'Dark lines are the active faults in a world database. Brown sheets show their tilt and depth where both are on record. Dashed violet ones have only a tilt, and we chose where they stop. Thin lines are other faults on the national map. Tap a dark line for its name.'
        : 'Las líneas oscuras son las fallas activas de una base de datos mundial. Las láminas marrones muestran inclinación y profundidad donde hay registro de ambas. Las violetas punteadas solo tienen inclinación, y elegimos dónde terminan. Las finas son otras fallas del mapa nacional. Toca una línea oscura para ver su nombre.',
      view: { yaw: -24, pitch: 48, zoom: 1.35, focus: [10, 0, -10] }, surface: 'plain', layers: ['faults', 'sgc', 'names'], clock: 0,
    },
    {
      title: en ? 'And on top, the city' : 'Y arriba, la ciudad',
      text: en
        ? 'Darker squares: more damaged buildings seen by satellite. Grey squares were not checked, so grey does not mean safe.'
        : 'Cuadros más oscuros: más edificios dañados vistos por satélite. Los grises no se revisaron, así que gris no significa a salvo.',
      view: VIEWS.city, surface: 'plain', layers: ['damage', 'names'], clock: 0,
    },
  ];
}
