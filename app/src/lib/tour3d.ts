import type { Language, Underground } from '../types/atlas';
import { xy, type LayerId, type Surface } from './block3d';
import type { View3D } from './view3d';

const at = (lon: number, lat: number, z: number): View3D['focus'] => [...xy(lon, lat), z] as View3D['focus'];
export const VIEWS = {
  region: { yaw: -32, pitch: 16, zoom: 1, focus: [0, 0, -75] },
  side: { yaw: 0, pitch: 5, zoom: 1, focus: [0, 0, -75] },
  above: { yaw: 0, pitch: 84, zoom: 1.15, focus: [0, 0, 0] },
  break: { yaw: -38, pitch: 14, zoom: 1.55, focus: at(-76.33, 4.62, -102) },
} satisfies Record<string, View3D>;

export interface Tour3dStep {
  /** Short question for the button. */
  ask: string;
  title: string;
  text: string;
  more?: string;
  view: View3D;
  surface: Surface;
  layers: LayerId[];
  /** Seconds to jump to; `play` lets the clock run on from there. */
  clock: number;
  play?: boolean;
  /** Last second shown, if not the usual one. */
  end?: number;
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
      ask: en ? 'How did it reach the city?' : '¿Cómo llegó a la ciudad?',
      title: en ? 'Waves went in every direction' : 'Las ondas salieron en todas las direcciones',
      text: en
        ? 'Blue is the quick, weak wave. Red is the strong shaking. Dark red left later, when the strongest patch broke.'
        : 'Azul es la onda rápida y débil. Rojo es la sacudida fuerte. El rojo oscuro salió después, cuando se rompió la zona más fuerte.',
      more: en ? 'Calculated with typical wave speeds, not recorded. Each ball is cut off where the block ends.' : 'Calculadas con velocidades típicas, no registradas. Cada bola se corta donde termina el bloque.',
      view: VIEWS.region, surface: 'plain', layers: ['waves', 'break', 'plate'], clock: 2, play: true, still: 20,
    },
    {
      ask: en ? 'Where did it break?' : '¿Dónde se rompió?',
      title: en ? `The rock broke ${depth} km down` : `La roca se rompió a ${depth} km de profundidad`,
      text: en ? 'This block is about 210 km wide and 150 km deep, with Pereira on top. The yellow point is where it began, most likely inside the sinking plate.' : 'Este bloque mide unos 210 km de ancho y 150 km de fondo, con Pereira arriba. El punto amarillo es donde empezó, muy probablemente dentro de la placa que se hunde.',
      view: VIEWS.region, surface: 'plain', layers: ['plate', 'break', 'names'], clock: 0,
    },
    {
      ask: en ? 'How did the crack grow?' : '¿Cómo creció la grieta?',
      title: en ? 'The crack grew for about 50 seconds' : 'La grieta creció durante unos 50 segundos',
      text: en ? `This is not a wave. The colours show how far the two sides slid past each other: up to ${m.max_slip_m} metres.` : `Esto no es una onda. Los colores muestran cuánto se deslizaron los dos lados: hasta ${String(m.max_slip_m).replace('.', ',')} metros.`,
      more: en
        ? `The main break came about ${Math.round(m.t05_s)} to ${Math.round(m.t95_s)} seconds after the start and ran southwest. None of it came near the surface.`
        : `La ruptura principal llegó unos ${Math.round(m.t05_s)} a ${Math.round(m.t95_s)} segundos después del inicio y avanzó hacia el suroeste. No llegó cerca de la superficie.`,
      view: VIEWS.break, surface: 'off', layers: ['plate', 'break'], clock: 0, play: true, end: 62, still: 60,
    },
    {
      ask: en ? 'Why a flat sheet?' : '¿Por qué una lámina plana?',
      title: en ? 'Why is it a flat sheet?' : '¿Por qué es una lámina plana?',
      text: en
        ? 'Nobody saw the crack. Scientists assumed one flat sheet because it is the simplest shape that explains the recordings. The real one is surely rougher.'
        : 'Nadie vio la grieta. Se supuso una sola lámina plana porque es la forma más simple que explica los registros. La real seguramente es más irregular.',
      more: en
        ? `The soft cloud is our addition: 10 km around the part that slid 1 metre or more, about how far off it may be. The dashed frame is a second sheet that also fits. Green dots are ${later} earthquakes since then. The deep ones lie typically ${m.later_quakes_off_km} km to the side of the sheet, so a wider area was disturbed.`
        : `La nube suave es un añadido nuestro: 10 km alrededor de la parte que se deslizó 1 metro o más, más o menos lo que podría estar corrida. El marco discontinuo es una segunda lámina que también encaja. Los puntos verdes son ${later} sismos posteriores. Los profundos están normalmente a ${m.later_quakes_off_km} km de la lámina, así que se alteró una zona más ancha.`,
      view: { ...VIEWS.break, yaw: 28, pitch: 24, zoom: 1.45 }, surface: 'off', layers: ['break', 'cloud', 'plane2', 'after'], clock: 60,
    },
    {
      ask: en ? 'What is the striped sheet?' : '¿Qué es la lámina a franjas?',
      title: en ? 'Sea floor slides under South America' : 'El fondo del mar se mete bajo Suramérica',
      text: en ? 'The striped sheet is the plate from the pictures before, the old Pacific sea floor. It sinks to the right, about 5 cm a year.' : 'La lámina a franjas es la placa de las imágenes anteriores, el antiguo fondo del Pacífico. Se hunde hacia la derecha, unos 5 cm por año.',
      view: VIEWS.side, surface: 'plain', layers: ['plate'], clock: 0,
    },
    {
      ask: en ? 'Were there others before?' : '¿Hubo otros antes?',
      title: en ? 'Old earthquakes show where it is' : 'Los sismos anteriores muestran dónde está',
      text: en ? `Each dot is one of ${before} earthquakes since 1970. The deep blue ones follow the sinking plate.` : `Cada punto es uno de ${before} sismos desde 1970. Los azules, los profundos, siguen la placa que se hunde.`,
      more: en ? 'Tap a dot to see its date, size and depth. A single dot can be 10 km or more off.' : 'Toca un punto para ver fecha, tamaño y profundidad. Cada punto puede estar corrido 10 km o más.',
      view: VIEWS.side, surface: 'plain', layers: ['plate', 'before'], clock: 0,
    },
    {
      ask: en ? 'What about the faults near the city?' : '¿Y las fallas cerca de la ciudad?',
      title: en ? 'Why do some fault lines stop?' : '¿Por qué algunas fallas se cortan?',
      text: en
        ? 'A white ring means the record ends there. The fault may go on. At the edge of the block, only our picture ends.'
        : 'Un anillo blanco indica que el registro termina ahí. La falla puede continuar. En el borde del bloque, solo termina nuestro dibujo.',
      more: en
        ? 'Dark lines are the active faults in a world database. Brown sheets show their tilt and depth where both are on record. Dashed violet ones have only a tilt, and we chose where they stop. Thin lines are other faults on the national map. Tap a dark line for its name.'
        : 'Las líneas oscuras son las fallas activas de una base de datos mundial. Las láminas marrones muestran inclinación y profundidad donde hay registro de ambas. Las violetas punteadas solo tienen inclinación, y elegimos dónde terminan. Las finas son otras fallas del mapa nacional. Toca una línea oscura para ver su nombre.',
      view: { yaw: -24, pitch: 48, zoom: 1.35, focus: [10, 0, -10] }, surface: 'plain', layers: ['faults', 'sgc', 'names'], clock: 0,
    },
  ];
}
