import React from 'react';
import type { AtlasData, Language } from '../types/atlas';
import { COLORS, SLIP_RAMP, type LayerId, type Surface } from '../lib/block3d';
import type { StoryClock } from '../lib/clock';
import { BASALT, EARTH, EDGE, FLOW, FLOW_S, planetHome, regionHome } from '../lib/drift3d';
import { SLICE, cityHome, geoHome, sliceHome } from '../lib/geo3d';
import { GROUND } from '../lib/ground';
import { LISTEN_TO, LOCATE_END, MEET_TO, REACH_TO, quakeSecond } from '../lib/locate';
import { END_S, P_AT, S_AT, type HouseId, type Mix, type Shake, type SiteId } from '../lib/shake';
import { GROUND as SITE_LOOK, WAVE, heatCss, shakeHome, type Picked, type Scale } from '../lib/shakeScene';
import { buildTour3d, type Tour3dStep } from '../lib/tour3d';
import { clear, room } from '../lib/view3d';
import { P_SPEED_KM_S, S_SPEED_KM_S, arrival } from '../lib/waves';
import { buildWorld, only } from '../lib/world';
import { BreakDetails, BreakLayers, CRACK_PACE, PLATE_LOOK, WAVE_PACE } from './BreakDetails';
import { ClockBar } from './ClockBar';
import { CitySurvey, HeightDamage } from './FieldSurvey';
import { GroundDetails, Heights } from './GroundDetails';
import type { Setting, Shot } from './Journey';
import { LocateBoard } from './LocateBoard';
import { LEVELS, LEVEL_NONE } from './mapScales';
import { MediaCard } from './Media';
import { PereiraRecordings } from './PereiraRecordings';
import { HowSure, More } from './Plain';
import { PlanetDetails } from './PlanetDetails';
import { PlateDetails } from './PlateDetails';
import { SituationArt } from './SafetyArt';
import { SHAKE_PACE, ShakeDetails } from './ShakeDetails';
import { HowSureAll, HowSureWide, SoilDamage } from './SoilDamage';
import { Key } from './Stage3D';
import { StationTable } from './StationTable';
import { SwayGauge } from './SwayGauge';

export type Look = 'hills' | 'cut' | 'slice';

/** What the reader has changed in the picture of the current step. */
export interface Own {
  /** Which closer look is open, or null for the picture of the step. */
  extra: number | null;
  layers: { on: Record<LayerId, boolean>; surface: Surface } | null;
  stretch: number | null;
  look: Look | null;
  pin: string;
  mix: Mix;
  picked: Picked | null;
}
export const FRESH: Own = { extra: null, layers: null, stretch: null, look: null, pin: 'centro', mix: 'quake', picked: null };

export interface Step {
  id: string;
  group: number;
  title: string;
  text: React.ReactNode;
  look?: string;
  shot?: Shot;
  /** Button that leads back from a closer look to the picture of the step. */
  ask?: string;
  extras?: Array<{ ask: string; title: string; text: React.ReactNode; shot: Shot }>;
  body?: React.ReactNode;
  fold?: { title: string; body: React.ReactNode };
  sources: string[];
  deeper?: { label: string; go: () => void };
}

export const GROUPS: Array<Record<Language, string>> = [
  { en: 'The push', es: 'El empuje' },
  { en: 'The break', es: 'La ruptura' },
  { en: 'The damage', es: 'El daño' },
  { en: 'Why here?', es: '¿Por qué aquí?' },
  { en: 'And now', es: 'Y ahora' },
];

interface Tools {
  data: AtlasData;
  lang: Language;
  own: Own;
  change: (part: Partial<Own>) => void;
  clock: StoryClock;
  model: Shake;
  scale: Scale;
  go: { map: (preset: 'rate' | 'gaps' | 'why') => void; tab: (tab: 'impact' | 'ready' | 'hypotheses') => void };
}

export function whenText(T: number, en: boolean) {
  const age = Math.abs(T);
  const num = (v: number, digits = 0) => v.toLocaleString(en ? 'en-US' : 'es-CO', { maximumFractionDigits: digits });
  if (age < 0.05) return en ? 'Today' : 'Hoy';
  if (T < 0) return en ? `${num(age, age < 10 ? 1 : 0)} million years ago` : `Hace ${num(age, age < 10 ? 1 : 0)} millones de años`;
  return en ? `In ${num(age, 1)} million years` : `En ${num(age, 1)} millones de años`;
}

/** The picture behind the opening words: the planet, a little smaller and turned. */
export const coverShot = (data: AtlasData, lang: Language): Shot => {
  const home = planetHome(buildWorld(data).drift, false);
  return {
    level: 0,
    home: (W, H) => { const v = home(W, H); return { ...v, yaw: -34, pitch: 66, zoom: v.zoom * 0.86 }; },
    set: () => ({ open: false }),
    label: lang === 'en' ? '3D view of the planet with the edges of the plates in red.' : 'Vista 3D del planeta con los bordes de las placas en rojo.',
    legend: null,
  };
};

/** The whole atlas told once, from the planet to the open questions. One idea and one picture per step. */
export function buildSteps({ data, lang, own, change, clock, model, scale, go }: Tools): Step[] {
  const en = lang === 'en';
  const L = <T,>(a: T, b: T) => (en ? a : b);
  const n = (v: number) => v.toLocaleString(en ? 'en-US' : 'es-CO');
  const world = buildWorld(data);
  const u = data.underground;
  const ev = data.eventSummary;
  const { Pereira: per, Dosquebradas: dq } = data.municipalComparison.municipalities;
  const depth = Math.round(ev.usgs_final.depth_km);
  const far = Math.round(ev.distance_to_pereira.epicentral_km);
  const hypo = ev.distance_to_pereira.hypocentral_km;
  const [p, s] = [P_SPEED_KM_S, S_SPEED_KM_S].map((v) => Math.round(arrival(hypo, v)));
  const wide = data.municipalComparison.wide_damage;
  const checks = data.municipalComparison.ground_checks;
  const { Pereira: sqP, Dosquebradas: sqD } = checks.squares;
  const survey = data.municipalComparison.field_survey.homes.cities;
  const hurt = survey.Pereira.affected + survey.Dosquebradas.affected;
  const shots = data.media.items.filter((m) => !(m.chapter === 'hero' && m.kind === 'photo'));
  const piece = (text: string) => <Key look={{ background: '#fff', border: '2px solid #131A22' }}>{text}</Key>;
  const nextPiece = piece(L('the piece the story zooms into next', 'la parte a la que se acerca ahora la historia'));
  const laterPiece = piece(L('the piece the story zooms into later', 'la parte a la que se acerca después la historia'));

  /* ---- Planet ---- */
  const planet = (cut: boolean): Shot => ({
    level: 0,
    home: cut ? planetHome(world.drift, true) : planetHome(world.drift, false),
    run: { end: FLOW_S, speed: 1, loop: true, still: 2 },
    set: (t) => ({ open: cut, frame: !cut, flow: t }),
    label: cut
      ? L('3D view of the planet, cut open below Pereira. A cold plate sinks into the mantle, and warm rock rises to the sides.', 'Vista 3D del planeta, cortado bajo Pereira. Una placa fría se hunde en el manto y roca caliente sube a los lados.')
      : L('3D view of the planet from above South America. Red lines mark the edges of the plates, arrows show which way each plate moves.', 'Vista 3D del planeta sobre Suramérica. Las líneas rojas marcan los bordes de las placas y las flechas muestran hacia dónde se mueve cada una.'),
    legend: (
      <>
        <Key look={{ background: EDGE, height: 4 }}>{L('edge between two plates', 'borde entre dos placas')}</Key>
        {!cut && <Key look={{ background: FLOW.arrow, border: '1.5px solid #22384A', height: 6 }}>{L('movement today: the longer, the faster', 'movimiento de hoy: cuanto más larga, más rápido')}</Key>}
        {cut && (
          <>
            <Key look={FLOW.slab}>{L('cold plate, sinking', 'placa fría que se hunde')}</Key>
            <Key look={{ background: 'transparent', height: 0, borderRadius: 0, borderTop: '3px dashed #E0A63A' }}>{L('creeping rock, drawn as an idea', 'roca que fluye, dibujada como idea')}</Key>
            <Key look="#3F2A20">{L('crust', 'corteza')}</Key>
            <Key look="#B9502F">{L('mantle', 'manto')}</Key>
            <Key look="linear-gradient(90deg,#F9C04E,#EE8E2E)">{L('outer core', 'núcleo externo')}</Key>
            <Key look={EARTH.inner}>{L('inner core', 'núcleo interno')}</Key>
          </>
        )}
        {!cut && laterPiece}
      </>
    ),
  });

  /* ---- Colombia, millions of years ---- */
  const phase = (T: number): string =>
    T > 0.05 ? L('extrapolation: if nothing changes', 'extrapolación: si nada cambia')
      : T > -0.05 ? L('from measurements and models', 'con mediciones y modelos')
        : `${T < -22 ? L('a new plate is born', 'nace una nueva placa')
          : T < -14 ? L('the plate sinks steeply', 'la placa se hunde con fuerza')
            : T < -9 ? L('volcanoes line the Andes', 'volcanes a lo largo de los Andes')
              : T < -7 ? L('the plate sinks less and less steeply', 'la placa se hunde cada vez menos')
              : T < -4 ? L('the plate slides in flat', 'la placa entra casi plana')
                : T < -3.5 ? L('the plate tears', 'la placa se rasga')
                  : T < -2 ? L('the rock of 2026 goes under', 'la roca de 2026 entra')
                    : L('volcanoes build the land', 'los volcanes forman el terreno')}. ${L('Simplified reconstruction', 'Reconstrucción simplificada')}`;
  const region = (begin: number, end: number, speed: number, more: Partial<Setting> = {}): Shot => ({
    level: 1,
    home: clear(regionHome, room),
    run: end === begin ? undefined : { end: end - begin, speed, still: end - begin },
    set: (t) => ({ T: Math.round((begin + t) * 100) / 100, frame: Math.abs(begin + t) < 0.3, ...more }),
    note: (t) => [whenText(Math.round((begin + t) * 100) / 100, en), phase(begin + t)],
    label: L('3D block of Colombia: the Nazca plate slides east and sinks under South America.', 'Bloque 3D de Colombia: la placa de Nazca se mueve al este y se hunde bajo Suramérica.'),
    legend: (
      <>
        <Key look={`linear-gradient(90deg, ${BASALT.dark} 50%, ${BASALT.light} 50%)`}>{begin < -23 ? L('ocean plate, first Farallon, then Nazca: stripes are paint', 'placa oceánica, primero Farallón, luego Nazca: franjas pintadas') : L('Nazca plate: old sea floor, stripes are paint', 'placa de Nazca: antiguo fondo del mar, franjas pintadas')}</Key>
        <Key look={EARTH.crust}>{L('South American plate', 'placa Suramericana')}</Key>
        <Key look={EARTH.sea}>{L('ocean', 'océano')}</Key>
        <Key look="linear-gradient(#F4E2C8,#E08F58)">{L('hot mantle', 'manto caliente')}</Key>
        <Key look={EARTH.magma}>{L('rising magma', 'magma que sube')}</Key>
        {end > -8 && <Key look={{ background: '#FFD166', border: '2px solid #741A10', borderRadius: '50%' }}>{L('the rock of 2026', 'la roca de 2026')}</Key>}
        {begin === -2.4 && nextPiece}
      </>
    ),
  });
  const timeBar = <ClockBar clock={clock} now={(t) => (clock.run.end ? tellTime.current(t) : '')} label={L('Moment of the picture', 'Momento de la imagen')} />;

  /* ---- The break ---- */
  const tour = buildTour3d(u, lang);
  const seconds = (t: number): [string, string] => [
    t < 1 ? L('The rock snaps', 'La roca se quiebra') : t < 2 ? L('1 second later', '1 segundo después') : L(`${Math.floor(t)} seconds later`, `${Math.floor(t)} segundos después`),
    t < p ? L('Nobody in Pereira feels it yet', 'En Pereira nadie siente nada aún') : t < s ? L('The quick wave reaches Pereira', 'La onda rápida llega a Pereira') : L('The strong shaking is in Pereira', 'La sacudida fuerte está en Pereira'),
  ];
  const breakShot = (q: Tour3dStep, note?: Shot['note'], frame = false): Shot => {
    const { on, surface } = own.layers ?? { on: only(q.layers), surface: q.surface };
    return {
      level: 2,
      home: clear(() => q.view, room),
      run: q.play ? { end: q.end ?? 90, speed: q.end ? CRACK_PACE : WAVE_PACE, still: q.still ?? 90 } : undefined,
      set: (t) => ({ on, surface, quake: q.play ? t : q.clock, locate: null, frame }),
      note,
      label: L(`3D block: the break lies ${u.model.top_km} to ${u.model.bottom_km} km below the surface, far under the faults near Pereira.`, `Bloque 3D: la ruptura está entre ${u.model.top_km} y ${u.model.bottom_km} km bajo la superficie, muy por debajo de las fallas cercanas a Pereira.`),
      legend: breakLegend(on, surface, frame),
    };
  };
  const breakLegend = (on: Record<LayerId, boolean>, surface: Surface, frame: boolean) => (
    <>
      {on.waves && <Key look={COLORS.p}>{L('quick, weak wave', 'onda rápida y débil')}</Key>}
      {on.waves && <Key look={COLORS.s}>{L('strong shaking', 'sacudida fuerte')}</Key>}
      {on.waves && <Key look="#7A1022">{L('later strong wave, from the patch that slid most', 'onda fuerte posterior, de la zona que más se deslizó')}</Key>}
      {on.break && <Key look={{ width: 40, background: `linear-gradient(90deg, ${[...SLIP_RAMP].reverse().map(([, c]) => c).join(',')})` }}>{L('the break: slid 0.3 to over 3 m, calculated', 'la ruptura: se deslizó de 0,3 a más de 3 m, calculado')}</Key>}
      {on.break && <Key look={{ background: '#2A0E08', height: 3 }}>{L('path of the crack, drawn', 'camino de la grieta, dibujado')}</Key>}
      {on.break && <Key look={{ background: 'transparent', border: '1.5px dashed #131A22' }}>{L('the flat sheet used for the calculation', 'la lámina plana usada para el cálculo')}</Key>}
      {on.plate && <Key look={PLATE_LOOK}>{L('top of the sinking plate', 'techo de la placa que se hunde')}</Key>}
      {on.cloud && <Key look={{ background: 'rgba(228,99,58,0.4)', borderRadius: '50%' }}>{L('where the break may also lie, our addition', 'donde también podría estar la ruptura, añadido nuestro')}</Key>}
      {on.plane2 && <Key look={{ background: 'transparent', border: '1.5px dashed #B45309' }}>{L('second sheet that also fits', 'segunda lámina que también encaja')}</Key>}
      {on.tear && <Key look={{ height: 0, borderRadius: 0, borderTop: `3px dashed ${COLORS.tear}` }}>{L('possible tear in the plate', 'posible desgarre de la placa')}</Key>}
      {on.crust && <Key look="rgba(138,112,84,0.45)">{L("bottom of South America's crust", 'fondo de la corteza de Suramérica')}</Key>}
      {on.after && <Key look={{ background: COLORS.after, borderRadius: '50%' }}>{L('earthquakes since then', 'sismos posteriores')}</Key>}
      {on.before && <Key look={{ background: COLORS.before, borderRadius: '50%' }}>{L('earlier earthquake, deep', 'sismo anterior, profundo')}</Key>}
      {on.before && <Key look={{ background: COLORS.beforeShallow, borderRadius: '50%' }}>{L('earlier, less than 60 km deep', 'anterior, a menos de 60 km')}</Key>}
      {on.faults && <Key look={COLORS.fault}>{L('active fault', 'falla activa')}</Key>}
      {on.faults && <Key look={{ background: 'rgba(79,70,229,0.13)', border: '1.5px dashed #4F46E5' }}>{L('tilt known, depth is our guess', 'inclinación conocida, profundidad supuesta')}</Key>}
      {on.faults && <Key look="rgba(74,44,23,0.42)">{L('tilt and depth on record', 'inclinación y profundidad registradas')}</Key>}
      {on.faults && <Key look={{ background: '#fff', border: `2px solid ${COLORS.fault}`, borderRadius: '50%' }}>{L('the record ends here', 'el registro termina aquí')}</Key>}
      {on.sgc && <Key look={{ background: COLORS.sgc, height: 2 }}>{L('other faults on the national map', 'otras fallas del mapa nacional')}</Key>}
      {surface === 'rock' && u.groups.map((g) => <Key key={g.id} look={g.color}>{g[lang]}</Key>)}
      {frame && laterPiece}
    </>
  );
  const extra = (q: Tour3dStep, frame = false) => ({ ask: q.ask, title: q.title, text: <>{q.text}{q.more && <> {q.more}</>}</>, shot: breakShot(q, undefined, frame) });
  const layers = own.layers ?? (() => { const q = own.extra === null ? tour[0] : [tour[1], tour[4], tour[5], tour[6]][own.extra] ?? tour[0]; return { on: only(q.layers), surface: q.surface }; })();

  const locateShot: Shot = {
    level: 2,
    home: clear((W, H) => ({ yaw: -28, pitch: 22, zoom: Math.min((W - (W < 560 ? 24 : 130)) / 358, H / 218) / (Math.min(W / 290, H / 240) || 1) || 1, focus: [4, 0, -52] }), (H) => [room(H)[0] + (H < 215 ? 0 : 12), room(H)[1]]),
    run: { end: LOCATE_END, speed: 1, still: LOCATE_END },
    set: (t) => ({ on: only(['waves']), surface: 'plain', quake: t < LISTEN_TO ? quakeSecond(t) : 0, locate: t, frame: t >= MEET_TO }),
    note: (t) =>
      t < LISTEN_TO
        ? [L('1. The stations listen', '1. Las estaciones escuchan'), L(`${Math.round(quakeSecond(t))} seconds after the break`, `${Math.round(quakeSecond(t))} segundos después de la ruptura`)]
        : t < REACH_TO
          ? [L('2. The wait gives a distance', '2. La espera da una distancia'), L('The start lies somewhere on the skin of each ball', 'El inicio está en algún punto de la piel de cada bola')]
          : t < MEET_TO
            ? [L('3. Where do the balls meet?', '3. ¿Dónde se cruzan las bolas?'), L('White: two balls agree', 'Blanco: dos bolas coinciden')]
            : [L('Found', 'Encontrado'), L(`All three agree in one point, ${depth} km down`, `Las tres coinciden en un punto, a ${depth} km`)],
    label: L('3D block with three earthquake stations. A see-through ball grows around each station. All three meet in one point, the start of the break. The epicentre is the place on the ground straight above it.', 'Bloque 3D con tres estaciones sísmicas. Alrededor de cada estación crece una bola transparente. Las tres se cruzan en un punto, el inicio de la ruptura. El epicentro es el lugar del suelo justo encima.'),
    legend: (
      <>
        <Key look={COLORS.p}>{L('quick wave', 'onda rápida')}</Key>
        <Key look={COLORS.s}>{L('strong wave', 'onda fuerte')}</Key>
        <Key look={{ width: 40, background: `linear-gradient(90deg, ${world.block.stations.map((q, i) => `${q.color} ${i * 33.4}% ${(i + 1) * 33.3}%`).join(',')})` }}>{L('a station and its ball: how far away the start is', 'una estación y su bola: a qué distancia está el inicio')}</Key>
        <Key look={{ background: '#fff', border: '1.5px solid #131A22', height: 6 }}>{L('where two balls cross', 'donde se cruzan dos bolas')}</Key>
        <Key look={{ background: '#FFD166', border: '2px solid #741A10', borderRadius: '50%' }}>{L('where all three cross: the start', 'donde se cruzan las tres: el inicio')}</Key>
        <Key look={{ background: '#fff', border: '2px solid #741A10', borderRadius: '50%' }}>{L('epicentre: the ground above it', 'epicentro: el suelo encima')}</Key>
        {nextPiece}
      </>
    ),
  };

  /* ---- The two cities ---- */
  const damageLegend = <>{[...LEVELS].reverse().map((l) => <Key key={l.color} look={l.color}>{l[lang]}</Key>)}<Key look={LEVEL_NONE}>{L('nobody looked', 'nadie miró')}</Key></>;
  const seen = [...new Set(data.relief.city.group)].filter((g) => g >= 0).map((g) => u.groups[g]);
  const stretch = own.stretch ?? 2;
  const cities = (damage: boolean): Shot => ({
    level: 3,
    home: clear(cityHome, room),
    set: () => ({ damage, cut: false, stretch, pin: null }),
    label: L(`3D block of the hills around Pereira and Dosquebradas, heights ${stretch === 1 ? 'as they are' : `stretched ${stretch} times`}, coloured by ${damage ? 'recorded damage' : 'the rock at the surface'}.`, `Bloque 3D de las colinas de Pereira y Dosquebradas, con alturas ${stretch === 1 ? 'reales' : `estiradas ${stretch} veces`} y colores según ${damage ? 'el daño registrado' : 'la roca de la superficie'}.`),
    legend: damage ? damageLegend : <>{seen.map((g) => <Key key={g.id} look={g.color}>{g[lang]}</Key>)}</>,
  });
  const heights = (v: number) => <div className="stage-options"><Heights value={v} onChange={(k) => change({ stretch: k, look: own.look })} /></div>;

  const look = own.look;
  const groundShot: Shot = {
    level: 3,
    home: clear(look === 'slice' ? sliceHome : geoHome, room),
    run: look ? undefined : { end: 2.4, speed: 1, still: 2.4 },
    set: (t) => ({ damage: false, pin: own.pin, stretch: own.stretch ?? (look === 'slice' ? 4 : !look && t < 0.3 ? 1 : 2), cut: look ? look !== 'hills' : t > 1.1 }),
    label: L('3D block of the hills around Pereira and Dosquebradas, cut open from west to east.', 'Bloque 3D de las colinas de Pereira y Dosquebradas, cortado de oeste a este.'),
    legend: look === 'hills' ? (
      <>{seen.map((g) => <Key key={g.id} look={g.color}>{g[lang]}</Key>)}</>
    ) : (
      <>
        {seen.filter((g) => ['loose', 'reshaped'].includes(g.id)).map((g) => <Key key={g.id} look={g.color}>{g[lang]}</Key>)}
        <Key look={{ background: SLICE.ash, height: 5 }}>{L('volcanic ash, 10 to 25 m', 'ceniza volcánica, 10 a 25 m')}</Key>
        <Key look={SLICE.debris}>{L('old volcanic debris', 'antiguos escombros volcánicos')}</Key>
        <Key look={SLICE.layers}>{L('layers of clay and sandstone', 'capas de arcilla y arenisca')}</Key>
        <Key look={SLICE.seafloor}>{L('old sea-floor lava', 'lava antigua del fondo del mar')}</Key>
        <Key look={SLICE.magma}>{L('cooled magma', 'magma enfriado')}</Key>
        <Key look={{ background: SLICE.fault, height: 3 }}>{L('fault, its way down is a guess', 'falla, su camino hacia abajo es supuesto')}</Key>
        <Key look={{ height: 0, borderRadius: 0, borderTop: `2px dashed ${SLICE.edge}` }}>{L('edge not measured', 'borde sin medir')}</Key>
      </>
    ),
  };
  const place = GROUND.find((g) => g.id === own.pin)!;
  const looks: Array<[Look, string]> = [['hills', L('The hills', 'Las colinas')], ['cut', L('Cut open', 'Cortadas')], ['slice', L('Straight at the cut', 'El corte de frente')]];

  /* ---- The street ---- */
  const match: Record<Mix, [string, string]> = {
    quake: L(['Each building answers in its own rhythm', 'On ash the 6-floor building sways most, on deep mud the 12-floor one. When ground and building swing at the same pace, every push adds to the last.'], ['Cada edificio responde a su propio ritmo', 'Sobre ceniza se mece más el de 6 pisos; sobre lodo hondo, el de 12. Cuando el suelo y el edificio van al mismo ritmo, cada empujón se suma al anterior.']),
    quick: L(['Quick shaking suits low houses badly', 'They rock quickly by nature, so they bend most. The tall buildings hardly follow.'], ['La sacudida rápida castiga a las casas bajas', 'Por naturaleza se mecen rápido, así que son las que más se doblan. Los edificios altos casi no la siguen.']),
    slow: L(['Slow shaking suits tall buildings badly', 'They swing slowly by nature, so every push adds to the last. Low houses mostly just ride along.'], ['La sacudida lenta castiga a los edificios altos', 'Por naturaleza se mecen despacio, así que cada empujón se suma al anterior. Las casas bajas casi solo se dejan llevar.']),
  };
  const moments: Array<[number, string, string]> = [
    [0, L('Two waves climb towards the city', 'Dos ondas suben hacia la ciudad'), L('The quick one is ahead', 'La rápida va adelante')],
    [P_AT, L('The quick wave knocks', 'La onda rápida da el aviso'), L('Up and down, seldom harmful', 'De arriba abajo, rara vez hace daño')],
    [S_AT, L('The strong wave enters soft ground', 'La onda fuerte entra al suelo blando'), L('It slows down and swings wider', 'Se frena y se mece más')],
    [5, own.mix === 'quake' ? L('Each has its own rhythm', 'Cada uno a su ritmo') : match[own.mix][0], L('Compare the same building on the three grounds', 'Compara el mismo edificio en los tres suelos')],
    [8, L('Firm ground rests, soft ground swings on', 'El suelo firme descansa, el blando sigue'), L('The longer it swings, the more damage can build up', 'Cuanto más dura, más daño se puede acumular')],
  ];
  const street: Shot = {
    level: 4,
    home: clear(shakeHome, (H) => [room(H)[0], room(H)[1] / 3]),
    aim: [0.5, 0.3],
    run: { end: END_S, speed: SHAKE_PACE, loop: true, still: 6 },
    set: (t) => ({ street: t, model, scale, picked: own.picked }),
    note: (t) => { const m = moments.reduce((a, b) => (t >= b[0] ? b : a)); return [m[1], m[2]]; },
    label: L('Three 3D blocks side by side: firm ground, volcanic ash and lake mud. On each stand two low houses, a 6-floor and a 12-floor building that sway as the waves arrive.', 'Tres bloques 3D: suelo firme, ceniza volcánica y lodo de lago. Sobre cada uno hay dos casas bajas, un edificio de 6 pisos y uno de 12 que se mecen cuando llegan las ondas.'),
    legend: (
      <>
        <Key look={WAVE.quick}>{L('quick wave', 'onda rápida')}</Key>
        <Key look={WAVE.strong}>{L('strong wave', 'onda fuerte')}</Key>
        <Key look={{ width: 40, background: `linear-gradient(90deg, ${[0, 0.002, 0.0036, 0.0055].map(heatCss).join(',')})` }}>{L('walls: bent a little to a lot', 'muros: doblados poco a mucho')}</Key>
        <Key look={SITE_LOOK.deep}>{L('rock, drawn squeezed', 'roca, dibujada comprimida')}</Key>
      </>
    ),
  };
  const siteText: Record<SiteId, [string, string]> = {
    rock: L(['Firm ground', 'Waves rush through and hardly grow. We use it to compare.'], ['Suelo firme', 'Las ondas pasan rápido y casi no crecen. Lo usamos para comparar.']),
    ash: L(['Volcanic ash', 'Central Pereira stands on 20 to 25 metres of it, Cuba on 10 to 20. The strong wave drops to about a quarter of its speed. A layer like this likes to swing about twice a second.'], ['Ceniza volcánica', 'El centro de Pereira está sobre 20 a 25 metros de ceniza, y Cuba sobre 10 a 20. La onda fuerte baja a cerca de una cuarta parte de su velocidad. A una capa así le gusta mecerse unas dos veces por segundo.']),
    mud: L(['Lake mud and sand', 'It fills the Dosquebradas valley, up to about 70 metres deep. Such a deep layer likes to swing slowly, about once a second. No instrument recorded the valley on that day.'], ['Lodo y arena de lago', 'Rellena el valle de Dosquebradas, hasta unos 70 metros de fondo. A una capa tan honda le gusta mecerse despacio, cerca de una vez por segundo. Ningún instrumento registró el valle ese día.']),
  };
  const houseText: Record<HouseId, [string, string]> = {
    brick: L(['Old brick house without steel', 'It sways just like the house beside it. But bricks without steel can hardly bend, so cracks come early.'], ['Casa vieja de ladrillo sin acero', 'Se mece igual que la casa de al lado. Pero el ladrillo sin acero casi no puede doblarse, así que se agrieta pronto.']),
    house: L(['Low house with steel in its walls', 'It sways just like the brick house beside it. Steel holds the walls together, so it can bend further before it is damaged.'], ['Casa baja con acero en los muros', 'Se mece igual que la casa de ladrillo de al lado. El acero mantiene unidos los muros, así que aguanta más antes de dañarse.']),
    six: L(['Building with 6 floors', 'It swings back and forth in a little over half a second. The ash layer has nearly the same pace.'], ['Edificio de 6 pisos', 'Va y vuelve en poco más de medio segundo. La capa de ceniza tiene casi el mismo ritmo.']),
    tower: L(['Building with 12 floors', 'It swings back and forth in a little over a second. The deep mud has nearly the same pace.'], ['Edificio de 12 pisos', 'Va y vuelve en poco más de un segundo. El lodo hondo tiene casi el mismo ritmo.']),
  };
  const info = own.picked ? (own.picked.house ? houseText[own.picked.house] : siteText[own.picked.site]) : match[own.mix];

  const plateFold = { title: L('More about the plates: why it is sudden, how sure we are', 'Más sobre las placas: por qué es repentino y qué tan seguro es'), body: <>{timeBar}<PlateDetails /></> };
  const plateSources = [...data.tectonics.source_ids, 'SRC-024'];
  const damageSources = [...new Set([...checks.source_ids, 'SRC-067', 'SRC-068', 'SRC-006', 'SRC-007', 'SRC-023'])];

  const steps: Step[] = [
    {
      id: 'planet', group: 0,
      title: L('The shell of our planet is broken into plates', 'La cáscara de nuestro planeta está partida en placas'),
      text: L('The red lines are their edges. The arrows show which way each plate moves today: a few centimetres a year. Where plates meet, rock is squeezed and bent, and most earthquakes happen near there. Colombia lies where several of them meet.', 'Las líneas rojas son sus bordes. Las flechas muestran hacia dónde se mueve hoy cada placa: unos centímetros por año. Donde se encuentran, la roca se aprieta y se dobla, y cerca de allí ocurre la mayoría de los sismos. Colombia está donde se encuentran varias de ellas.'),
      look: L('the long arrows of the Nazca plate. They run straight at the west coast of South America. The continent moves much more slowly, so the two press together, and the Nazca plate slides under it.', 'las flechas largas de la placa de Nazca. Van directo hacia la costa oeste de Suramérica. El continente se mueve mucho más despacio, así que los dos se aprietan y la placa de Nazca se mete por debajo.'),
      shot: planet(false),
      fold: { title: L('More about the arrows: how sure we are', 'Más sobre las flechas: qué tan seguro es'), body: <PlanetDetails inside={false} /> },
      sources: ['SRC-080', 'SRC-079', 'SRC-052', 'SRC-048'],
    },
    {
      id: 'inside', group: 0,
      title: L('What moves the plates? Cold rock sinks and pulls', '¿Qué mueve las placas? La roca fría se hunde y jala'),
      text: L('Below the thin crust lies the mantle, solid rock so hot that it creeps a few centimetres a year. The plates are its cold lid. Old sea floor is cold and heavy. It sinks and pulls the rest of its plate behind it. Elsewhere warm rock slowly rises. Many studies find this pull to be the strongest engine.', 'Bajo la corteza delgada está el manto, roca sólida tan caliente que fluye unos centímetros por año. Las placas son su tapa fría. El fondo del mar viejo es frío y pesado. Se hunde y jala detrás al resto de su placa. En otras partes sube despacio la roca caliente. Muchos estudios encuentran que ese tirón es el motor más fuerte.'),
      look: L(`the dark plate sinking below Pereira. The rock that broke in 2026 lies near its upper end, ${depth} km down.`, `la placa oscura que se hunde bajo Pereira. La roca que se rompió en 2026 está cerca de su extremo de arriba, a ${depth} km de profundidad.`),
      shot: planet(true),
      fold: { title: L('More about the engine: push or pull, how sure we are', 'Más sobre el motor: empujar o jalar, qué tan seguro es'), body: <PlanetDetails inside /> },
      sources: ['SRC-081', 'SRC-079', 'SRC-052'],
    },
    {
      id: 'birth', group: 0,
      title: L('About 23 million years ago a new plate is born', 'Hace unos 23 millones de años nace una nueva placa'),
      text: L('A giant ocean plate splits. One piece becomes the Nazca plate. It sinks under South America, squeezes the edge of the continent upwards and feeds a line of volcanoes.', 'Se parte una placa oceánica gigante. Un pedazo pasa a ser la placa de Nazca. Se hunde bajo Suramérica, empuja hacia arriba el borde del continente y alimenta una línea de volcanes.'),
      look: L('the mountains. The Andes grow while the sea floor keeps sliding in from the left.', 'las montañas. Los Andes crecen mientras el fondo del mar sigue entrando por la izquierda.'),
      shot: region(-25, -9, 1.8),
      fold: plateFold, sources: plateSources,
    },
    {
      id: 'flat', group: 0,
      title: L('Then the plate slides in flat, and tears', 'Luego la placa entra casi plana y se rasga'),
      text: L('It stays close under the continent, and about 6 million years ago the volcanoes here fall silent. About 4 million years ago the plate tears. South of the tear it sinks steeply again. That clears the way for new volcanoes, which the next picture shows.', 'Se queda pegada bajo el continente, y hace unos 6 millones de años los volcanes de aquí se apagan. Hace unos 4 millones de años la placa se rasga. Al sur del desgarre vuelve a hundirse con fuerza. Eso abre el camino a nuevos volcanes, que muestra la siguiente imagen.'),
      look: L('the yellow dot. It is the rock that broke in 2026. It arrives with the old sea floor and rides down under the land.', 'el punto amarillo. Es la roca que se rompió en 2026. Llega con el antiguo fondo del mar y baja con él bajo la tierra.'),
      shot: region(-9, -2.4, 1),
      fold: plateFold, sources: plateSources,
    },
    {
      id: 'today', group: 0,
      title: L('The push goes on, about 5 cm a year', 'El empuje sigue, unos 5 cm por año'),
      text: L(`The volcanoes are back, and their mudflows built the ground under Pereira. Below, the plate keeps sinking. The rock that broke in 2026 was once part of the plate under the Pacific and is now ${depth} km down.`, `Los volcanes han vuelto, y sus flujos de lodo formaron el suelo bajo Pereira. Abajo, la placa se sigue hundiendo. La roca que se rompió en 2026 fue antes parte de la placa bajo el Pacífico y ahora está a ${depth} km de profundidad.`),
      look: L('the black frame. The next picture flies into that piece.', 'el marco negro. La siguiente imagen vuela hacia esa parte.'),
      shot: region(-2.4, 0, 0.5),
      ask: L('Up to today', 'Hasta hoy'),
      extras: [
        { ask: L('Lift the land', 'Levantar la tierra'), title: L('Look under the land', 'Una mirada bajo la tierra'), text: L('Without the land on top you see the whole plate and the tear in it. In reality nothing opens. It is only drawn this way.', 'Sin la tierra encima se ve toda la placa y su desgarre. En la realidad nada se abre. Solo se dibuja así.'), shot: region(0, 0, 1, { lift: true, frame: false }) },
        { ask: L('And the future?', '¿Y el futuro?'), title: L('If it goes on like this', 'Si todo sigue igual'), text: L(`In about ${Math.round(data.tectonics.derived.malpelo_in_ma)} million years Malpelo island reaches the trench. More earthquakes will come. Nobody can say when.`, `En unos ${Math.round(data.tectonics.derived.malpelo_in_ma)} millones de años la isla Malpelo llega a la fosa. Vendrán más sismos. Nadie puede decir cuándo.`), shot: region(0, 10, 1.6, { frame: false }) },
      ],
      fold: plateFold, sources: plateSources,
    },
    {
      id: 'break', group: 1,
      title: L('Then the rock snapped, deep down and far away', 'Entonces la roca se quebró, muy abajo y lejos de aquí'),
      text: L(`On 10 August 2026, at 7:34 in the morning, it broke ${depth} km below San José del Palmar. On the map that is ${far} km from Pereira. A quick, weak wave arrived after about ${p} seconds. The strong shaking came about ${s - p} seconds later.`, `El 10 de agosto de 2026, a las 7:34 de la mañana, se rompió a ${depth} km por debajo de San José del Palmar. En el mapa son ${far} km hasta Pereira. Una onda rápida y débil llegó tras unos ${p} segundos. La sacudida fuerte llegó unos ${s - p} segundos después.`),
      look: L('the blue ball. It grows faster than the red one. Red is the shaking that breaks buildings. After about 47 seconds a second, dark red ball follows. It comes from the patch that slid most.', 'la bola azul. Crece más rápido que la roja. La roja es la sacudida que rompe edificios. A los 47 segundos, más o menos, sale otra bola, de color rojo oscuro. Viene de la zona que más se deslizó.'),
      shot: breakShot(tour[0], seconds),
      ask: tour[0].ask,
      extras: [extra(tour[1]), extra(tour[4]), extra(tour[5]), extra(tour[6], true)],
      fold: { title: L('More about the break: switch parts on and off, questions, how sure we are', 'Más sobre la ruptura: activar partes, preguntas y qué tan seguro es'), body: <>{timeBar}<BreakLayers on={layers.on} surface={layers.surface} onChange={(on, surface) => change({ layers: { on, surface } })} /><BreakDetails part="break" /></> },
      sources: u.source_ids,
    },
    {
      id: 'crack', group: 1,
      title: tour[2].title,
      text: <>{tour[2].text} <More>{tour[2].more}</More></>,
      look: L('the flash, then the glowing crack. It is drawn, but its order comes from the squares. Each square is the result of a calculation. A computer tried out how far every square had to slide so that the recordings of distant stations came out right. For that it had to assume one flat sheet.', 'el destello y luego la grieta encendida. Está dibujada, pero su orden viene de los cuadros. Cada cuadro es el resultado de un cálculo. Una computadora probó cuánto tuvo que deslizarse cada cuadro para que salieran los registros de estaciones lejanas. Para eso tuvo que suponer una sola lámina plana.'),
      shot: breakShot(tour[2], (t) => [t < 2 ? L('The rock snaps', 'La roca se quiebra') : L(`${Math.floor(t)} seconds`, `${Math.floor(t)} segundos`), L('Calculated on one flat sheet, not seen by anyone', 'Calculado en una lámina plana, nadie lo vio')]),
      ask: tour[2].ask,
      extras: [extra(tour[3])],
      fold: { title: L('More about the crack: one flat sheet, how sure we are', 'Más sobre la grieta: una sola lámina y qué tan seguro es'), body: <>{timeBar}<BreakDetails part="crack" /></> },
      sources: ['SRC-027', ...u.source_ids.filter((id) => id !== 'SRC-027')],
    },
    {
      id: 'locate', group: 1,
      title: L('How stations find the place', 'Cómo encuentran el lugar las estaciones'),
      text: L('Nobody saw the break. But the quick wave runs ahead of the strong one, like lightning before thunder. The longer a station waits between the two, the farther away the start. That gives a distance but no direction, so the start can lie anywhere on a ball around the station. Three balls meet in only one point below the ground.', 'Nadie vio la ruptura. Pero la onda rápida se adelanta a la fuerte, como el relámpago al trueno. Cuanto más espera una estación entre las dos, más lejos está el inicio. Eso da una distancia, pero no una dirección, así que el inicio puede estar en cualquier punto de una bola alrededor de la estación. Tres bolas se cruzan en un solo punto bajo tierra.'),
      look: L('the signs on the balls: seconds of waiting and the distance they mean. Only the lower half of each ball is drawn, because the start lies below the ground. It is the point where all three meet. The epicentre is the place on the ground straight above it.', 'los letreros de las bolas: los segundos de espera y la distancia que significan. Solo se dibuja la mitad de abajo de cada bola, porque el inicio está bajo tierra. Es el punto donde se cruzan las tres. El epicentro es el lugar del suelo justo encima.'),
      shot: locateShot,
      body: <LocateBoard clock={clock} />,
      fold: {
        title: L('How sure is this?', '¿Qué tan seguro es?'),
        body: (
          <>
            {timeBar}
            <HowSure
              title={L('What is real here and what is simplified', 'Qué es real aquí y qué está simplificado')}
              items={en ? [
                ['#0F766E', 'Real: the three stations', `They belong to the Colombian network and stand where they are drawn (codes ${world.block.stations.map((q) => q.id).join(', ')}).`],
                ['#0E6BA8', 'Calculated by us: the waiting times', 'They come from the average wave speeds of this atlas, not from the recordings. That is why the balls meet perfectly. With real recordings they miss each other a little.'],
                ['#B45309', 'Simplified: the method', 'This is the classic textbook way, often drawn as three circles on a map. For a deep earthquake flat circles overlap in an area, so balls show it better. In reality a computer adjusts place and time until they fit many more stations, and the speed of the waves changes with depth. Whole balls would also meet at a mirror point above the ground. No earthquake can start there, so we draw only their lower halves.'],
                ['#64748B', 'What stays unknown', `USGS gives an error of about ${n(u.origin.horizontal_error_km)} km sideways and ${n(u.origin.vertical_error_km)} km in depth. The Colombian survey puts the start at 96 to 103 km down instead of ${depth}.`],
              ] : [
                ['#0F766E', 'Reales: las tres estaciones', `Son de la red colombiana y están donde se dibujan (códigos ${world.block.stations.map((q) => q.id).join(', ')}).`],
                ['#0E6BA8', 'Calculados por nosotros: los tiempos de espera', 'Salen de las velocidades medias de este atlas, no de los registros. Por eso las bolas se cruzan a la perfección. Con registros reales no coinciden del todo.'],
                ['#B45309', 'Simplificado: el método', 'Es la forma clásica de los libros, a menudo dibujada con tres círculos en un mapa. Con un sismo profundo los círculos planos se cruzan en un área, así que las bolas lo muestran mejor. En la realidad un computador ajusta el lugar y la hora hasta que encajan con muchas más estaciones, y la velocidad de las ondas cambia con la profundidad. Las bolas enteras también se cruzarían en un punto espejo sobre el suelo. Allí no puede empezar un sismo, así que solo dibujamos la mitad de abajo.'],
                ['#64748B', 'Lo que no se sabe', `El USGS da un error de unos ${n(u.origin.horizontal_error_km)} km hacia los lados y ${n(u.origin.vertical_error_km)} km en profundidad. El Servicio Geológico Colombiano ubica el inicio entre 96 y 103 km, en vez de ${depth}.`],
              ]}
            />
          </>
        ),
      },
      sources: ['SRC-001', 'SRC-002', 'SRC-005'],
    },
    {
      id: 'where', group: 2,
      title: L('This is where damage was found', 'Aquí se encontró daño'),
      text: L(`Four kinds of sources side by side: people who went there, the geographic institute, satellite experts and a computer. In ${sqP.heavy_twice} squares in Pereira and ${sqD.heavy_twice} in Dosquebradas, at least two of them recorded heavy damage.`, `Cuatro tipos de fuentes, una al lado de la otra: personas que fueron al lugar, el instituto geográfico, expertos en satélites y un computador. En ${sqP.heavy_twice} cuadros de Pereira y ${sqD.heavy_twice} de Dosquebradas, al menos dos registraron daño grave.`),
      look: L('the darkest squares, where the sources agree. A pale square is not a safe square. And Pereira has more sources than Dosquebradas, which alone can make it look worse.', 'los cuadros más oscuros, donde las fuentes coinciden. Un cuadro claro no es un cuadro a salvo. Y Pereira tiene más fuentes que Dosquebradas, y solo eso ya puede hacer que se vea peor.'),
      shot: cities(true),
      body: heights(stretch),
      fold: { title: L('How sure is this map?', '¿Qué tan seguro es este mapa?'), body: <><HowSureAll /><HowSureWide /></> },
      sources: damageSources,
      deeper: { label: L('Open the map, one source at a time', 'Abrir el mapa, fuente por fuente'), go: () => go.map('rate') },
    },
    {
      id: 'people', group: 2,
      title: L('Behind the squares are tens of thousands of homes', 'Detrás de los cuadros hay decenas de miles de hogares'),
      text: L(`The official damage survey counts ${n(hurt)} damaged or destroyed homes in both cities. In Dosquebradas the share is larger than in Pereira, although the map shows far fewer dark squares there. For many places in Dosquebradas no data is public.`, `El censo oficial de daños suma ${n(hurt)} viviendas dañadas o destruidas en las dos ciudades. En Dosquebradas el porcentaje es mayor que en Pereira, aunque el mapa muestra allí muchos menos cuadros oscuros. De muchos lugares de Dosquebradas no hay datos públicos.`),
      shot: cities(true),
      body: (
        <>
          <CitySurvey />
          <div className="facts story-facts">
            <div><strong>{n(per.rud_familias + dq.rud_familias)}</strong>{L('families on the official register of those affected, in both cities', 'familias en el registro oficial de damnificados, en las dos ciudades')}</div>
            <div><strong>{n(dq.men_students_enrolled ?? 0)}</strong>{L('pupils at three schools in Dosquebradas that collapsed fully or in part', 'estudiantes de tres colegios de Dosquebradas con colapso total o parcial')}</div>
            <div><strong>80</strong>{L('beds closed at San Jorge hospital on the 4th and 5th floors', 'camas cerradas en el hospital San Jorge, en los pisos 4 y 5')}</div>
          </div>
        </>
      ),
      sources: ['SRC-070', 'SRC-072', 'SRC-008', 'SRC-010', 'SRC-015'],
      deeper: { label: L('See who was affected', 'Ver a quiénes afectó'), go: () => go.tab('impact') },
    },
    {
      id: 'ground', group: 3,
      title: L('One reason may lie under the houses: soft ground', 'Una razón puede estar bajo las casas: el suelo blando'),
      text: L('The break was far away, yet damage differs from street to street. Pereira stands on old volcanic debris, topped by 20 to 25 metres of soft ash in the centre. The valley floor of Dosquebradas is filled with river and lake deposits, up to about 70 metres deep.', 'La ruptura fue lejos, pero el daño cambia de una calle a otra. Pereira está sobre antiguos escombros volcánicos, cubiertos en el centro por 20 a 25 metros de ceniza blanda. El fondo del valle de Dosquebradas está lleno de depósitos de río y de lago, de hasta unos 70 metros.'),
      look: L('the thin orange line at the top of the cut. That is the soft ash the city stands on. Dashed edges and question marks mean nobody measured it there.', 'la línea naranja delgada arriba del corte. Es la ceniza blanda sobre la que está la ciudad. Los bordes discontinuos y los signos de pregunta indican que nadie lo midió allí.'),
      shot: groundShot,
      body: (
        <>
          <div className="stage-options">
            <div className="seg" role="group" aria-label={L('View', 'Vista')}>
              {looks.map(([id, name]) => {
                const active = (look ?? 'cut') === id;
                return <button key={id} type="button" className={active ? 'active' : ''} aria-pressed={active} onClick={() => change({ look: id, stretch: null })}>{name}</button>;
              })}
            </div>
            <Heights value={own.stretch ?? (look === 'slice' ? 4 : 2)} onChange={(k) => change({ stretch: k, look: look ?? 'cut' })} />
          </div>
          <div className="stage-say" aria-live="polite">
            <strong>{look === 'slice' ? '' : `${GROUND.indexOf(place) + 1}. `}{place.name[lang]}</strong>
            <p>{place.plain[lang]}{look !== 'slice' && <> {L('Tap another number in the picture.', 'Toca otro número en la imagen.')}</>}</p>
          </div>
        </>
      ),
      fold: { title: L('More about the ground: place by place, how sure we are', 'Más sobre el suelo: lugar por lugar y qué tan seguro es'), body: <GroundDetails picked={own.pin} onPick={(pin) => change({ pin, look: look ?? 'cut' })} /> },
      sources: ['SRC-011', 'SRC-012', 'SRC-077', 'SRC-024', 'SRC-026', 'SRC-030', 'SRC-049'],
    },
    {
      id: 'buildings', group: 3,
      title: L('Soft ground swings wider, and buildings with it', 'El suelo blando se mece más, y los edificios con él'),
      text: L('The same wave arrives under three kinds of ground. Soft ground slows it down, the energy piles up, and the swing grows, much like jelly on a plate. This is the leading explanation. It has not been proven for this earthquake.', 'La misma onda llega bajo tres tipos de suelo. El suelo blando la frena, la energía se acumula y el vaivén crece, como una gelatina en un plato. Es la explicación principal. No está demostrada para este sismo.'),
      look: L('the lines below. They work like a seismograph. Compare the same building on firm and on soft ground.', 'las líneas de abajo. Funcionan como un sismógrafo. Compara el mismo edificio en suelo firme y en suelo blando.'),
      shot: street,
      body: (
        <>
          <SwayGauge model={model} clock={clock} picked={own.picked} onPick={(picked) => change({ picked })} />
          <div className="chip-row block3d-chips" id="shake-mix" role="group" aria-label={L('Kind of shaking', 'Tipo de sacudida')}>
            {([['quake', L('Mixed, like an earthquake', 'Mezclada, como un sismo')], ['quick', L('Only quick shaking', 'Solo sacudida rápida')], ['slow', L('Only slow shaking', 'Solo sacudida lenta')]] as Array<[Mix, string]>).map(([m, name]) => (
              <button key={m} type="button" className={`chip-btn ${own.mix === m ? 'active' : ''}`} aria-pressed={own.mix === m} onClick={() => { change({ mix: m, picked: null }); clock.play(S_AT - 0.6); }}>{name}</button>
            ))}
          </div>
          <div className="stage-say" id="shake-picked" aria-live="polite"><strong>{info[0]}</strong><p>{info[1]}</p></div>
        </>
      ),
      fold: { title: L('More about buildings: why neighbours differ, how sure we are', 'Más sobre los edificios: por qué varían y qué tan seguro es'), body: <>{timeBar}<ShakeDetails /></> },
      sources: ['SRC-011', 'SRC-012', 'SRC-031'],
    },
    {
      id: 'match', group: 3,
      title: L('Did the damage follow the ground? In part, perhaps', '¿El daño siguió al suelo? En parte, quizás'),
      text: L('On soft ground, inspectors found more unfit buildings. But they also went there far more often, and of the buildings they looked at, about the same share was unfit on both.', 'En suelo blando, los inspectores encontraron más edificios inhabitables. Pero también fueron allí con mucha más frecuencia, y de los edificios que miraron, casi la misma proporción era inhabitable en ambos suelos.'),
      look: L('the two pairs of bars. The first pair is far apart, the second almost equal. Neither is the whole answer.', 'los dos pares de barras. El primero es muy distinto y el segundo casi igual. Ninguno es la respuesta completa.'),
      shot: cities(true),
      body: <SoilDamage />,
      sources: [...new Set([...checks.source_ids, ...wide.source_ids])],
      deeper: { label: L('Compare on the map', 'Comparar en el mapa'), go: () => go.map('why') },
    },
    {
      id: 'height', group: 3,
      title: L('Buildings with four and five floors came off worst', 'Los edificios de cuatro y cinco pisos salieron peor'),
      text: L('Inspectors checked 9,593 buildings in Pereira. They found 44 of every 100 four-floor buildings unfit to live in, but only 13 of every 100 with twelve floors or more.', 'Los inspectores revisaron 9.593 edificios en Pereira. Encontraron inhabitables 44 de cada 100 edificios de cuatro pisos, pero solo 13 de cada 100 con doce pisos o más.'),
      look: L('the two red bars. Low and very tall buildings did better.', 'las dos barras rojas. Los edificios bajos y los muy altos salieron mejor.'),
      body: <HeightDamage />,
      sources: ['SRC-071'],
    },
    ...(shots.length ? [{
      id: 'photos', group: 3,
      title: L('What real buildings can teach us', 'Lo que nos enseñan los edificios reales'),
      text: L('Each example explains one thing about how buildings behave. They show single places, not the whole city. Two pictures come from other earthquakes and say so.', 'Cada ejemplo explica algo sobre cómo se comportan los edificios. Muestran lugares concretos, no toda la ciudad. Dos fotos son de otros sismos y lo indican.'),
      body: <div className="media-grid">{shots.map((m) => <MediaCard key={m.id} m={m} />)}</div>,
      sources: [...new Set(shots.map((m) => m.source))],
      deeper: { label: L('All news and social media reports', 'Todos los reportes de prensa y redes'), go: () => go.tab('impact') },
    }] : []),
    {
      id: 'unknown', group: 4,
      title: en ? 'What nobody knows yet' : 'Lo que nadie sabe todavía',
      text: en ? 'An honest map has holes. These are the biggest ones.' : 'Un mapa honesto tiene huecos. Estos son los más grandes.',
      body: (
        <>
        <ul className="story-gaps">
          {(en
            ? [
                ['How hard did it shake inside the cities?', 'USGS lists no trusted recording there. A new study shows three from Pereira, but other scientists have not checked it yet.'],
                ['Which parts of Dosquebradas were hit worst?', `The city counts ${n(survey.Dosquebradas.affected)} damaged homes but does not publish where. We found ${n(checks.gas.total)} notes by the gas company and areas marked by the geographic institute. They show some places, not the whole picture.`],
                ['Where exactly does each kind of ground begin?', 'For Pereira we use the city\'s own map, though it does not say how precisely it was surveyed. For Dosquebradas we found a copy of the zones from the study of 1999 to 2000. It does not name its origin, but it fits the study.'],
                ['Was it really the ground?', 'Buildings of four and five floors came off worst, wherever that comes from. A new study also links damage in Pereira to blocks with poorer basic services. We found no work that separates these effects.'],
              ]
            : [
                ['¿Qué tan fuerte se movió dentro de las ciudades?', 'El USGS no incluye allí ningún registro confiable. Un estudio nuevo muestra tres de Pereira, pero otros científicos aún no lo han revisado.'],
                ['¿Qué partes de Dosquebradas sufrieron más?', `La ciudad cuenta ${n(survey.Dosquebradas.affected)} viviendas dañadas, pero no publica dónde están. Encontramos ${n(checks.gas.total)} notas de la empresa de gas y áreas marcadas por el instituto geográfico. Muestran algunos lugares, no todo el panorama.`],
                ['¿Dónde empieza exactamente cada tipo de suelo?', 'Para Pereira usamos el mapa de la propia ciudad, que no indica con qué precisión se levantó. Para Dosquebradas encontramos una copia de las zonas del estudio de 1999 a 2000. No indica su origen, pero encaja con el estudio.'],
                ['¿De verdad fue el suelo?', 'Los edificios de cuatro y cinco pisos salieron peor, sea cual sea la razón. Un estudio nuevo relaciona además el daño en Pereira con manzanas con peores servicios básicos. No encontramos ningún trabajo que separe estos efectos.'],
              ]
          ).map(([q, a]) => <li key={q}><strong>{q}</strong><span>{a}</span></li>)}
        </ul>
        </>
      ),
      fold: { title: L('The few recordings there are', 'Los pocos registros que existen'), body: <><PereiraRecordings /><StationTable /></> },
      sources: ['SRC-002', 'SRC-031', 'SRC-006', 'SRC-067', 'SRC-069', 'SRC-070', 'SRC-071', 'SRC-075', 'SRC-076', 'SRC-077', 'SRC-066'],
      deeper: { label: en ? 'Five ideas that need proof' : 'Cinco ideas que necesitan pruebas', go: () => go.tab('hypotheses') },
    },
    {
      id: 'ready', group: 4,
      title: en ? 'What you can do' : 'Lo que puedes hacer tú',
      text: en ? 'Earthquakes cannot be predicted. Being ready for one can be learned.' : 'Los sismos no se pueden predecir. Prepararse para uno sí se puede aprender.',
      look: en ? 'the green zone. It shows the better place in a room.' : 'la zona verde. Muestra el mejor lugar dentro de una habitación.',
      body: (
        <div className="ready-scene card">
          <SituationArt id="inside" label={en ? 'A person curled up under a strong table, away from the window and the shelf' : 'Una persona encogida debajo de una mesa resistente, lejos de la ventana y del estante'} />
          <ol className="ready-steps">
            {(en
              ? ['While it shakes, do not run. Get under strong furniture and protect your neck.', 'When it stops, leave by the stairs and go to your meeting point.', 'Before the next one, fix tall furniture to the wall and pack a kit.']
              : ['Mientras tiembla, no corras. Métete debajo de un mueble resistente y protege la nuca.', 'Cuando pare, sal por las escaleras y ve al punto de encuentro.', 'Antes del próximo, fija los muebles altos a la pared y arma un kit.']
            ).map((x) => <li key={x}>{x}</li>)}
          </ol>
        </div>
      ),
      sources: ['SRC-059'],
      deeper: { label: en ? 'Every situation, house check, shelters' : 'Cada situación, revisión de la casa, refugios', go: () => go.tab('ready') },
    },
  ];
  return steps;
}

/** The hand-moved time bar reads the same words as the note on the picture. */
export const tellTime = { current: (_t: number) => '' };
