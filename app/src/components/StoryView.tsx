import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDown, ArrowRight, Eye, Map as MapIcon, Pause, Play, ShieldCheck } from 'lucide-react';
import { CitySurvey, HeightDamage } from './FieldSurvey';
import { HowSureWide, SoilDamage } from './SoilDamage';
import { useAtlas } from '../context/AppContext';
import { buildScene, camera, drawScene, drawSurface, type LayerId, type View3D } from '../lib/block3d';
import { autoLift } from '../lib/drift3d';
import { prefersReducedMotion, useClock } from '../lib/hooks';
import { END_S, P_AT, S_AT } from '../lib/shake';
import { VIEWS } from '../lib/tour3d';
import { P_SPEED_KM_S, S_SPEED_KM_S, arrival } from '../lib/waves';
import { GEO_COLORS } from '../lib/geo3d';
import { GeologyStage } from './GeologyBlock';
import { Credit, MediaCard, mediaUrl } from './Media';
import { DriftStage, whenText } from './PlateDrift';
import { SituationArt } from './SafetyArt';
import { ShakeStage } from './ShakeBlock';
import { Stage3D, useBaked } from './Stage3D';
import { RATE_STEPS } from './mapScales';

/** Mounts its content shortly before it scrolls into view, so a phone never draws five 3D scenes at once. */
const Near: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const ref = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || near) return;
    const io = new IntersectionObserver(([e]) => e.isIntersecting && setNear(true), { rootMargin: '70% 0px' });
    io.observe(el);
    return () => io.disconnect();
  }, [near]);
  return <div ref={ref} className={near ? '' : 'story-wait'}>{near && children}</div>;
};

type Clock = ReturnType<typeof useClock>;
const Bar: React.FC<{ clock: Clock; end: number; now: string; label: string }> = ({ clock, end, now, label }) => {
  const { lang } = useAtlas();
  const en = lang === 'en';
  return (
    <div className="story-bar">
      <button type="button" className="btn-outline" onClick={clock.toggle} aria-label={clock.playing ? (en ? 'Pause' : 'Pausa') : en ? 'Play' : 'Reproducir'}>{clock.playing ? <Pause size={17} /> : <Play size={17} />}</button>
      <input type="range" min={0} max={end} step={end / 200} value={clock.t} onChange={(e) => clock.seek(Number(e.target.value))} aria-label={label} aria-valuetext={now} />
      <strong>{now}</strong>
    </div>
  );
};

const LAYERS: LayerId[] = ['waves', 'break', 'plate', 'crust', 'names'];
const ON = Object.fromEntries((['waves', 'break', 'cloud', 'plane2', 'plate', 'tear', 'before', 'after', 'faults', 'sgc', 'crust', 'names'] as LayerId[]).map((k) => [k, LAYERS.includes(k)])) as Record<LayerId, boolean>;
const WAVES_END = 45;
const BreakScene: React.FC = () => {
  const { data, lang } = useAtlas();
  const en = lang === 'en';
  const clock = useClock(WAVES_END, 4, { initial: prefersReducedMotion() ? 20 : 0 });
  const baked = useBaked();
  const scene = useMemo(() => (data ? buildScene(data) : null), [data]);
  if (!data || !scene) return null;
  const hypo = data.eventSummary.distance_to_pereira.hypocentral_km;
  const [p, s] = [arrival(hypo, P_SPEED_KM_S), arrival(hypo, S_SPEED_KM_S)];
  const t = clock.t;
  const now = t < 1
    ? en ? 'The rock snaps' : 'La roca se quiebra'
    : `${Math.floor(t)} s: ${t < p ? (en ? 'nobody feels it yet' : 'nadie siente nada aún') : t < s ? (en ? 'the quick wave is here' : 'llega la onda rápida') : en ? 'the strong shaking is here' : 'llega la sacudida fuerte'}`;
  return (
    <div ref={clock.ref}>
      <Stage3D<View3D>
        className="story-stage"
        home={() => VIEWS.region}
        limits={{ yaw: [-80, 80], pitch: [4, 80], zoom: [0.8, 3] }}
        label={en ? '3D block of the Earth below Pereira. Waves spread in every direction from the break deep below.' : 'Bloque 3D de la Tierra bajo Pereira. Las ondas salen en todas las direcciones desde la ruptura profunda.'}
        draw={(ctx, { W, H, view, dpr }) => {
          const cover = baked(`${view.yaw},${view.pitch},${view.zoom}`, W, H, dpr, (c) => drawSurface(c, scene, camera(view, W, H), 'plain', 1, W, H, view.zoom));
          drawScene(ctx, scene, { view, W, H, on: ON, t: Math.round(t * 5) / 5, cover, lang });
        }}
      />
      <Bar clock={clock} end={WAVES_END} now={now} label={en ? 'Seconds after the start' : 'Segundos después del inicio'} />
    </div>
  );
};

const [START, SOON] = [-8, 2];
const PlateScene: React.FC = () => {
  const { lang } = useAtlas();
  const en = lang === 'en';
  // Starts when the rock of 2026 enters the picture; the full 24 million years are on the "In 3D" page
  const clock = useClock(SOON - START, 0.75, { initial: prefersReducedMotion() ? -START : 0 });
  const T = clock.t + START;
  return (
    <div ref={clock.ref}>
      <DriftStage T={T} lift={autoLift(T)} className="story-stage" />
      <Bar clock={clock} end={SOON - START} now={whenText(T, en)} label={en ? 'Millions of years' : 'Millones de años'} />
    </div>
  );
};

const GroundScene: React.FC = () => {
  const { lang } = useAtlas();
  const en = lang === 'en';
  const clock = useClock(3, 0.45, { initial: prefersReducedMotion() ? 3 : 0 });
  const phase = clock.t < 0.6 ? 0 : clock.t < 1.8 ? 1 : 2;
  return (
    <div ref={clock.ref}>
      <GeologyStage className="story-stage" stretch={phase ? 5 : 1} open={phase === 2} paint="rock" picked="centro" />
      <div className="seg story-seg" role="group" aria-label={en ? 'View' : 'Vista'}>
        {[en ? 'Real height' : 'Altura real', en ? '5 times taller' : '5 veces más alto', en ? 'Cut open' : 'Cortado'].map((name, i) => (
          <button key={name} type="button" className={phase === i ? 'active' : ''} aria-pressed={phase === i} onClick={() => clock.seek([0, 1.2, 3][i])}>{name}</button>
        ))}
      </div>
    </div>
  );
};

const ShakeScene: React.FC = () => {
  const { lang } = useAtlas();
  const en = lang === 'en';
  const clock = useClock(END_S, 0.4, { initial: prefersReducedMotion() ? 6.2 : 0 });
  const t = clock.t;
  const now = t < P_AT ? (en ? 'Waves climb' : 'Las ondas suben') : t < S_AT ? (en ? 'Quick wave: a jolt' : 'Onda rápida: un golpe') : t < 8 ? (en ? 'Strong wave: sideways' : 'Onda fuerte: de lado a lado') : en ? 'Soft ground swings on' : 'El suelo blando sigue';
  return (
    <div ref={clock.ref}>
      <ShakeStage t={t} />
      <Bar clock={clock} end={END_S} now={now} label={en ? 'Moment in the shaking' : 'Momento de la sacudida'} />
    </div>
  );
};

interface Chapter {
  id: string;
  title: string;
  text: React.ReactNode;
  look?: string;
  body: React.ReactNode;
  sources: string[];
  deeper?: { label: string; go: () => void };
}

/** The whole atlas told once, from the break to the open questions. One idea and one picture per chapter. */
export const StoryView: React.FC = () => {
  const { data, lang, openLab, setActiveTab, applyPreset, openVerifySources } = useAtlas();
  const en = lang === 'en';
  const scroller = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState(0);

  useEffect(() => {
    const root = scroller.current;
    if (!root) return;
    const spy = () => {
      const line = root.getBoundingClientRect().top + root.clientHeight * 0.4;
      const list = [...root.querySelectorAll<HTMLElement>('.chapter')];
      const i = list.reduce((k, el, j) => (el.getBoundingClientRect().top <= line ? j + 1 : k), 0);
      setAt(root.scrollTop + root.clientHeight >= root.scrollHeight - 4 ? list.length : i);
    };
    spy();
    root.addEventListener('scroll', spy, { passive: true });
    return () => root.removeEventListener('scroll', spy);
  }, [data]);

  if (!data) return null;
  const n = (v: number) => v.toLocaleString(en ? 'en-US' : 'es-CO');
  const ev = data.eventSummary;
  const { Pereira: per, Dosquebradas: dq } = data.municipalComparison.municipalities;
  const depth = Math.round(ev.usgs_final.depth_km);
  const far = Math.round(ev.distance_to_pereira.epicentral_km);
  const hypo = ev.distance_to_pereira.hypocentral_km;
  const [p, s] = [P_SPEED_KM_S, S_SPEED_KM_S].map((v) => Math.round(arrival(hypo, v)));
  const wide = data.municipalComparison.wide_damage;
  const [marks, visible] = (['marked', 'roofs_clear'] as const).map((k) => wide.cities.Pereira[k] + wide.cities.Dosquebradas[k]);
  const packed = wide.soil_test.hottest_marked + wide.dosquebradas_hotspot.marked;
  const survey = data.municipalComparison.field_survey.homes.cities;
  const hurt = survey.Pereira.affected + survey.Dosquebradas.affected;
  const media = data.media.items;
  const hero = media.find((m) => m.chapter === 'hero' && m.kind === 'photo');
  const shots = media.filter((m) => m !== hero);
  const map = (preset: 'rate' | 'gaps' | 'why') => () => {
    applyPreset(preset);
    setActiveTab('map');
  };

  const chapters: Chapter[] = [
    {
      id: 'break',
      title: en ? 'It began deep down and far away' : 'Empezó muy abajo y lejos de aquí',
      text: en
        ? `At 7:34 in the morning a piece of rock snapped, ${depth} km below San José del Palmar and ${far} km from Pereira on the map. A quick, weak wave arrived after about ${p} seconds. The strong shaking came about ${s - p} seconds later.`
        : `A las 7:34 de la mañana se quebró un trozo de roca, ${depth} km por debajo de San José del Palmar y a ${far} km de Pereira en el mapa. Una onda rápida y débil llegó tras unos ${p} segundos. La sacudida fuerte llegó unos ${s - p} segundos después.`,
      look: en ? 'The blue ball grows faster than the red one. Red is the shaking that breaks buildings.' : 'La bola azul crece más rápido que la roja. La roja es la sacudida que rompe edificios.',
      body: <BreakScene />,
      sources: ['SRC-001', 'SRC-027'],
      deeper: { label: en ? 'Explore the break in 3D' : 'Explorar la ruptura en 3D', go: () => openLab('break') },
    },
    {
      id: 'plates',
      title: en ? 'The push behind it is millions of years old' : 'El empuje que hay detrás lleva millones de años',
      text: en
        ? 'The floor of the Pacific slides under South America, about 5 cm a year. The rock that broke in 2026 was once sea floor. It has been sinking and bending ever since it went under.'
        : 'El fondo del Pacífico se mete bajo Suramérica, unos 5 cm por año. La roca que se rompió en 2026 fue alguna vez fondo del mar. Desde que se hundió, sigue bajando y doblándose.',
      look: en ? 'The yellow dot is the rock that broke in 2026. Watch it arrive with the striped sea floor and ride down under the land.' : 'El punto amarillo es la roca que se rompió en 2026. Mira cómo llega con el fondo del mar a franjas y baja con él bajo la tierra.',
      body: <PlateScene />,
      sources: data.tectonics.source_ids,
      deeper: { label: en ? 'Go through the ages step by step' : 'Recorrer las épocas paso a paso', go: () => openLab('plates') },
    },
    {
      id: 'ground',
      title: en ? 'Then the waves met soft ground' : 'Luego las ondas encontraron suelo blando',
      text: en
        ? 'Pereira stands on old volcanic debris, topped by 20 to 25 metres of soft ash in the centre. Dosquebradas fills a valley of lake mud and sand, up to about 70 metres deep.'
        : 'Pereira está sobre antiguos escombros volcánicos, cubiertos en el centro por 20 a 25 metros de ceniza blanda. Dosquebradas llena un valle de lodo y arena de lago, de hasta unos 70 metros.',
      look: en ? 'The hills are stretched upwards so you can see them. In the cut, a blurred edge means nobody knows exactly where the layer ends.' : 'Las colinas están estiradas hacia arriba para que se vean. En el corte, un borde borroso significa que nadie sabe exactamente dónde termina la capa.',
      body: <GroundScene />,
      sources: ['SRC-011', 'SRC-012', 'SRC-024', 'SRC-026', 'SRC-030'],
      deeper: { label: en ? 'Compare the ground place by place' : 'Comparar el suelo lugar por lugar', go: () => openLab('ground') },
    },
    {
      id: 'buildings',
      title: en ? 'Soft ground swings wider, and buildings with it' : 'El suelo blando se mece más, y los edificios con él',
      text: en
        ? 'The same wave arrives under three kinds of ground. Soft ground slows it down, the energy piles up, and the swing grows, much like jelly on a plate. This is the leading explanation. It has not been proven for this earthquake.'
        : 'La misma onda llega bajo tres tipos de suelo. El suelo blando la frena, la energía se acumula y el vaivén crece, como una gelatina en un plato. Es la explicación principal. No está demostrada para este sismo.',
      look: en ? 'Walls turn from yellow to red the more they bend. Compare the same building on firm and on soft ground.' : 'Los muros pasan de amarillo a rojo cuanto más se doblan. Compara el mismo edificio en suelo firme y en suelo blando.',
      body: <ShakeScene />,
      sources: ['SRC-011', 'SRC-012', 'SRC-031'],
      deeper: { label: en ? 'Try quick and slow shaking' : 'Probar sacudidas rápidas y lentas', go: () => openLab('buildings') },
    },
    ...(shots.length
      ? [{
          id: 'photos',
          title: en ? 'What real buildings can teach us' : 'Lo que nos enseñan los edificios reales',
          text: en ? 'Each example explains one thing about how buildings behave. They show single places, not the whole city.' : 'Cada ejemplo explica algo sobre cómo se comportan los edificios. Muestran lugares concretos, no toda la ciudad.',
          body: <div className="media-grid">{shots.map((m) => <MediaCard key={m.id} m={m} />)}</div>,
          sources: [...new Set(shots.map((m) => m.source))],
          deeper: { label: en ? 'All news and social media reports' : 'Todos los reportes de prensa y redes', go: () => setActiveTab('impact') },
        }]
      : []),
    {
      id: 'where',
      title: en ? 'The collapses were packed into a few neighbourhoods' : 'Los colapsos se concentraron en unos pocos barrios',
      text: en
        ? `A computer searched a satellite picture of both cities for broken roofs. It marked ${n(marks)} of about ${n(Math.round(visible / 1000) * 1000)}. ${Math.round((100 * packed) / marks)}% of them lie in four districts of Pereira and around ${wide.dosquebradas_hotspot.name} in Dosquebradas.`
        : `Un computador buscó techos rotos en una imagen satelital de las dos ciudades. Marcó ${n(marks)} de unos ${n(Math.round(visible / 1000) * 1000)}. El ${Math.round((100 * packed) / marks)}% está en cuatro comunas de Pereira y alrededor de ${wide.dosquebradas_hotspot.name}, en Dosquebradas.`,
      look: en
        ? `dark red squares, where most roofs broke. Pale squares are not safe squares: cracked walls do not show from above, and most damaged homes are still standing.`
        : `los cuadros rojo oscuro, donde se rompieron más techos. Un cuadro claro no es un cuadro a salvo: los muros agrietados no se ven desde arriba, y la mayoría de las viviendas dañadas sigue en pie.`,
      body: (
        <>
          <GeologyStage className="story-stage" stretch={3} open={false} paint="damage" picked={null} />
          <div className="soil-key">
            <strong>{en ? 'Broken roofs per 1,000' : 'Techos rotos por cada 1.000'}</strong>
            {RATE_STEPS.map((k) => <span key={k.min}><i style={{ background: k.color }} />{k.label}</span>)}
            <span><i style={{ background: GEO_COLORS.unchecked }} />{en ? 'no clear view' : 'sin vista clara'}</span>
          </div>
          <HowSureWide />
        </>
      ),
      sources: ['SRC-067', 'SRC-068', 'SRC-070', 'SRC-023'],
      deeper: { label: en ? 'Open the damage map' : 'Abrir el mapa de daños', go: map('rate') },
    },
    {
      id: 'match',
      title: en ? 'Do the collapses follow the ground? Only partly' : '¿Los colapsos siguen al suelo? Solo en parte',
      text: en
        ? 'Broken roofs were more common on soft ground. But most of that comes from four districts. In the rest of Pereira, soft and firm ground look alike.'
        : 'Los techos rotos fueron más comunes en suelo blando. Pero casi todo viene de cuatro comunas. En el resto de Pereira, el suelo blando y el firme se parecen.',
      look: en ? 'the two upper bars are far apart, the two lower ones are almost equal. So the ground alone does not explain where buildings collapsed.' : 'las dos barras de arriba son muy distintas y las dos de abajo casi iguales. Así que el suelo por sí solo no explica dónde colapsaron los edificios.',
      body: <SoilDamage />,
      sources: wide.source_ids,
      deeper: { label: en ? 'See every kind of ground' : 'Ver cada tipo de suelo', go: () => openLab('ground') },
    },
    {
      id: 'height',
      title: en ? 'Buildings with four and five floors came off worst' : 'Los edificios de cuatro y cinco pisos salieron peor',
      text: en
        ? 'Inspectors checked 9,593 buildings in Pereira. They found 44 of every 100 four-floor buildings unfit to live in, but only 13 of every 100 with twelve floors or more.'
        : 'Los inspectores revisaron 9.593 edificios en Pereira. Encontraron inhabitables 44 de cada 100 edificios de cuatro pisos, pero solo 13 de cada 100 con doce pisos o más.',
      look: en ? 'the two red bars. Low and very tall buildings did better.' : 'las dos barras rojas. Los edificios bajos y los muy altos salieron mejor.',
      body: <HeightDamage />,
      sources: ['SRC-071'],
      deeper: { label: en ? 'See how height changes the shaking' : 'Ver cómo la altura cambia la sacudida', go: () => openLab('buildings') },
    },
    {
      id: 'people',
      title: en ? 'On the ground, the damage is far bigger' : 'En el lugar, el daño es mucho mayor',
      text: en ? `The official damage survey counts ${n(hurt)} damaged homes in both cities. Dosquebradas was hit harder than the satellite pictures suggest: a larger share of its homes is damaged than in Pereira.` : `El censo oficial de daños suma ${n(hurt)} viviendas dañadas en las dos ciudades. Dosquebradas sufrió más de lo que sugieren las imágenes satelitales: tiene un porcentaje mayor de viviendas dañadas que Pereira.`,
      body: (
        <>
        <CitySurvey />
        <div className="facts story-facts">
          <div><strong>{n(per.rud_familias + dq.rud_familias)}</strong>{en ? 'families on the official register of those affected, in both cities' : 'familias en el registro oficial de damnificados, en las dos ciudades'}</div>
          <div><strong>{n(dq.men_students_enrolled ?? 0)}</strong>{en ? 'pupils at three schools in Dosquebradas that collapsed fully or in part' : 'estudiantes de tres colegios de Dosquebradas con colapso total o parcial'}</div>
          <div><strong>80</strong>{en ? 'beds closed at San Jorge hospital on the 4th and 5th floors' : 'camas cerradas en el hospital San Jorge, en los pisos 4 y 5'}</div>
        </div>
        </>
      ),
      sources: ['SRC-070', 'SRC-072', 'SRC-008', 'SRC-010', 'SRC-015'],
      deeper: { label: en ? 'See who was affected' : 'Ver a quiénes afectó', go: () => setActiveTab('impact') },
    },
    {
      id: 'unknown',
      title: en ? 'What nobody knows yet' : 'Lo que nadie sabe todavía',
      text: en ? 'An honest map has holes. These are the biggest ones.' : 'Un mapa honesto tiene huecos. Estos son los más grandes.',
      body: (
        <ul className="story-gaps">
          {(en
            ? [
                ['How hard did it shake inside the cities?', 'USGS lists no trusted recording there. A new study shows three from Pereira, but other scientists have not checked it yet.'],
                ['Which parts of Dosquebradas were hit?', 'We know how many homes are damaged, but not where. The survey is published for the whole city only, and from above a computer sees roofs, not cracked walls.'],
                ['Where exactly does each kind of ground begin?', 'For Pereira we use the city\'s own map, though it does not say how precisely it was surveyed. For Dosquebradas we found no public map, so its outlines are placed by hand.'],
                ['Was it really the ground?', 'Buildings of four and five floors came off worst, wherever that comes from. A new study also links damage in Pereira to blocks with poorer basic services. We found no work that separates these effects.'],
              ]
            : [
                ['¿Qué tan fuerte se movió dentro de las ciudades?', 'El USGS no incluye allí ningún registro confiable. Un estudio nuevo muestra tres de Pereira, pero otros científicos aún no lo han revisado.'],
                ['¿Qué partes de Dosquebradas sufrieron más?', 'Sabemos cuántas viviendas están dañadas, pero no dónde. El censo solo se publica para toda la ciudad, y desde arriba un computador ve techos, no muros agrietados.'],
                ['¿Dónde empieza exactamente cada tipo de suelo?', 'Para Pereira usamos el mapa de la propia ciudad, que no indica con qué precisión se levantó. Para Dosquebradas no encontramos un mapa público, así que sus contornos están puestos a mano.'],
                ['¿De verdad fue el suelo?', 'Los edificios de cuatro y cinco pisos salieron peor, sea cual sea la razón. Un estudio nuevo relaciona además el daño en Pereira con manzanas con peores servicios básicos. No encontramos ningún trabajo que separe estos efectos.'],
              ]
          ).map(([q, a]) => <li key={q}><strong>{q}</strong><span>{a}</span></li>)}
        </ul>
      ),
      sources: ['SRC-002', 'SRC-031', 'SRC-006', 'SRC-067', 'SRC-069', 'SRC-070', 'SRC-071', 'SRC-011', 'SRC-066'],
      deeper: { label: en ? 'Five ideas that need proof' : 'Cinco ideas que necesitan pruebas', go: () => setActiveTab('hypotheses') },
    },
    {
      id: 'ready',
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
            ).map((s) => <li key={s}>{s}</li>)}
          </ol>
        </div>
      ),
      sources: ['SRC-059'],
      deeper: { label: en ? 'Every situation, house check, shelters' : 'Cada situación, revisión de la casa, refugios', go: () => setActiveTab('ready') },
    },
  ];

  const jump = (i: number) => {
    const el = scroller.current?.querySelectorAll('.chapter')[i];
    el?.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'start' });
  };

  return (
    <div className="panel-scroll-view story" id="story-panel" ref={scroller}>
      <header className={`story-hero ${hero ? 'with-photo' : ''}`}>
        {hero && <img src={mediaUrl(hero.file!)} width={hero.width} height={hero.height} alt={hero.title[lang]} />}
        <div className="story-hero-text">
          <h1>{en ? 'What did the earthquake do here, and why?' : '¿Qué hizo aquí el terremoto y por qué?'}</h1>
          <p>{en ? `On 10 August 2026 a magnitude ${ev.magnitude} earthquake shook Pereira and Dosquebradas. Scroll through what happened, in ${chapters.length} short chapters.` : `El 10 de agosto de 2026 un terremoto de magnitud ${String(ev.magnitude).replace('.', ',')} sacudió Pereira y Dosquebradas. Recorre lo que pasó en ${chapters.length} capítulos cortos.`}</p>
          <div className="story-hero-actions">
            <button type="button" className="btn-primary" id="story-start" onClick={() => jump(0)}><ArrowDown size={17} /> {en ? 'Start the story' : 'Empezar la historia'}</button>
            <button type="button" className="btn-outline" id="story-map" onClick={() => setActiveTab('map')}><MapIcon size={16} /> {en ? 'Straight to the map' : 'Ir al mapa'}</button>
          </div>
          {hero && <Credit m={hero} />}
        </div>
      </header>

      <nav className="story-steps" aria-label={en ? 'Chapters' : 'Capítulos'}>
        {chapters.map((c, i) => (
          <button key={c.id} type="button" className={i + 1 === at ? 'on' : i + 1 < at ? 'done' : ''} aria-current={i + 1 === at ? 'step' : undefined} aria-label={`${i + 1}. ${c.title}`} title={c.title} onClick={() => jump(i)}><i /></button>
        ))}
      </nav>

      {chapters.map((c, i) => (
        <section key={c.id} className="chapter" id={`chapter-${c.id}`} aria-labelledby={`title-${c.id}`}>
          <div className="chapter-text">
            <span className="chapter-n">{i + 1}<small>/{chapters.length}</small></span>
            <h2 id={`title-${c.id}`}>{c.title}</h2>
            <p>{c.text}</p>
            {c.look && <p className="chapter-look"><Eye size={18} /><span><strong>{en ? 'Look for: ' : 'Fíjate: '}</strong>{c.look}</span></p>}
          </div>
          <div className="chapter-body"><Near>{c.body}</Near></div>
          <div className="chapter-foot">
            {c.deeper && <button type="button" className="btn-outline" onClick={c.deeper.go}>{c.deeper.label} <ArrowRight size={15} /></button>}
            <button type="button" className="story-link" onClick={() => openVerifySources(c.sources)}><ShieldCheck size={14} /> {en ? 'Sources' : 'Fuentes'}</button>
            {i + 1 < chapters.length && <button type="button" className="btn-primary story-next" onClick={() => jump(i + 1)}>{en ? 'Next' : 'Siguiente'} <ArrowDown size={16} /></button>}
          </div>
        </section>
      ))}

      <section className="story-doors" aria-label={en ? 'Where to next' : 'Y ahora'}>
        <h2>{en ? 'Now look for yourself' : 'Ahora míralo tú'}</h2>
        <div>
          {([
            [() => setActiveTab('map'), en ? 'Map' : 'Mapa', en ? 'Tap your neighbourhood and see what is known.' : 'Toca tu barrio y mira qué se sabe.'],
            [() => openLab('break'), en ? 'In 3D' : 'En 3D', en ? 'Turn the scenes, change the settings, read the details.' : 'Gira las escenas, cambia los ajustes, lee los detalles.'],
            [() => setActiveTab('audit'), en ? 'Evidence' : 'Pruebas', en ? 'Every record with its source and date.' : 'Cada registro con su fuente y fecha.'],
          ] as Array<[() => void, string, string]>).map(([go, a, b]) => (
            <button key={a} type="button" onClick={go}><strong>{a} <ArrowRight size={16} /></strong><span>{b}</span></button>
          ))}
        </div>
      </section>
    </div>
  );
};
