import React, { useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowRight, Eye, Map as MapIcon, ShieldCheck } from 'lucide-react';
import { CitySurvey, HeightDamage } from './FieldSurvey';
import { HowSureAll, HowSureWide, SoilDamage } from './SoilDamage';
import { useAtlas } from '../context/AppContext';
import { prefersReducedMotion } from '../lib/hooks';
import { P_SPEED_KM_S, S_SPEED_KM_S, arrival } from '../lib/waves';
import { DamageHills, GeologyBlock } from './GeologyBlock';
import { Credit, MediaCard, mediaUrl } from './Media';
import { PereiraRecordings } from './PereiraRecordings';
import { ChapterFold } from './Plain';
import { PlateDrift } from './PlateDrift';
import { SituationArt } from './SafetyArt';
import { ScaleTrail } from './ScaleTrail';
import { ShakeBlock } from './ShakeBlock';
import { StationTable } from './StationTable';
import { UndergroundView } from './UndergroundView';

/** Mounts its content shortly before it scrolls into view, so a phone never draws five 3D scenes at once. */
const Near: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const ref = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || near) return;
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) setNear(true); }, { rootMargin: '70% 0px' });
    io.observe(el);
    return () => io.disconnect();
  }, [near]);
  return <div ref={ref} className={near ? '' : 'story-wait'}>{near && children}</div>;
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
  const { data, lang, setActiveTab, applyPreset, openVerifySources } = useAtlas();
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
  const checks = data.municipalComparison.ground_checks;
  const { Pereira: sqP, Dosquebradas: sqD } = checks.squares;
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
      id: 'plates',
      title: en ? 'The push behind it is millions of years old' : 'El empuje que hay detrás lleva millones de años',
      text: en
        ? 'The floor of the Pacific slides under South America, about 5 cm a year. That push raised the Andes and feeds the volcanoes. The rock that broke in 2026 was once sea floor.'
        : 'El fondo del Pacífico se mete bajo Suramérica, unos 5 cm por año. Ese empuje levantó los Andes y alimenta los volcanes. La roca que se rompió en 2026 fue alguna vez fondo del mar.',
      look: en ? 'the yellow dot. It is the rock that broke in 2026. Watch it arrive with the old sea floor and ride down under the land.' : 'el punto amarillo. Es la roca que se rompió en 2026. Mira cómo llega con el antiguo fondo del mar y baja con él bajo la tierra.',
      body: <><ScaleTrail at={1} /><PlateDrift /></>,
      sources: [...data.tectonics.source_ids, 'SRC-024'],
    },
    {
      id: 'break',
      title: en ? 'Then the rock snapped, deep down and far away' : 'Entonces la roca se quebró, muy abajo y lejos de aquí',
      text: en
        ? `At 7:34 in the morning it broke, ${depth} km below San José del Palmar and ${far} km from Pereira on the map. A quick, weak wave arrived after about ${p} seconds. The strong shaking came about ${s - p} seconds later.`
        : `A las 7:34 de la mañana se rompió, ${depth} km por debajo de San José del Palmar y a ${far} km de Pereira en el mapa. Una onda rápida y débil llegó tras unos ${p} segundos. La sacudida fuerte llegó unos ${s - p} segundos después.`,
      look: en ? 'the blue ball. It grows faster than the red one. Red is the shaking that breaks buildings.' : 'la bola azul. Crece más rápido que la roja. La roja es la sacudida que rompe edificios.',
      body: <><ScaleTrail at={2} /><UndergroundView /></>,
      sources: data.underground.source_ids,
    },
    {
      id: 'ground',
      title: en ? 'The waves met soft ground' : 'Las ondas encontraron suelo blando',
      text: en
        ? 'Pereira stands on old volcanic debris, topped by 20 to 25 metres of soft ash in the centre. The valley floor of Dosquebradas is filled with river and lake deposits, up to about 70 metres deep.'
        : 'Pereira está sobre antiguos escombros volcánicos, cubiertos en el centro por 20 a 25 metros de ceniza blanda. El fondo del valle de Dosquebradas está lleno de depósitos de río y de lago, de hasta unos 70 metros.',
      look: en ? 'the thin orange line at the top of the cut. That is the soft ash the city stands on. Dashed edges and question marks mean nobody measured it there.' : 'la línea naranja delgada arriba del corte. Es la ceniza blanda sobre la que está la ciudad. Los bordes discontinuos y los signos de pregunta indican que nadie lo midió allí.',
      body: <><ScaleTrail at={3} /><GeologyBlock /></>,
      sources: ['SRC-011', 'SRC-012', 'SRC-077', 'SRC-024', 'SRC-026', 'SRC-030', 'SRC-049'],
    },
    {
      id: 'buildings',
      title: en ? 'Soft ground swings wider, and buildings with it' : 'El suelo blando se mece más, y los edificios con él',
      text: en
        ? 'The same wave arrives under three kinds of ground. Soft ground slows it down, the energy piles up, and the swing grows, much like jelly on a plate. This is the leading explanation. It has not been proven for this earthquake.'
        : 'La misma onda llega bajo tres tipos de suelo. El suelo blando la frena, la energía se acumula y el vaivén crece, como una gelatina en un plato. Es la explicación principal. No está demostrada para este sismo.',
      look: en ? 'the lines below the picture. They work like a seismograph. Compare the same building on firm and on soft ground.' : 'las líneas bajo la imagen. Funcionan como un sismógrafo. Compara el mismo edificio en suelo firme y en suelo blando.',
      body: <><ScaleTrail at={4} /><ShakeBlock /></>,
      sources: ['SRC-011', 'SRC-012', 'SRC-031'],
    },
    ...(shots.length
      ? [{
          id: 'photos',
          title: en ? 'What real buildings can teach us' : 'Lo que nos enseñan los edificios reales',
          text: en ? 'Each example explains one thing about how buildings behave. They show single places, not the whole city. Two pictures come from other earthquakes and say so.' : 'Cada ejemplo explica algo sobre cómo se comportan los edificios. Muestran lugares concretos, no toda la ciudad. Dos fotos son de otros sismos y lo indican.',
          body: <div className="media-grid">{shots.map((m) => <MediaCard key={m.id} m={m} />)}</div>,
          sources: [...new Set(shots.map((m) => m.source))],
          deeper: { label: en ? 'All news and social media reports' : 'Todos los reportes de prensa y redes', go: () => setActiveTab('impact') },
        }]
      : []),
    {
      id: 'where',
      title: en ? 'Where the damage was found' : 'Dónde se encontró el daño',
      text: en
        ? `Four kinds of sources side by side: people who went there, the geographic institute, satellite experts and a computer. In ${sqP.heavy_twice} squares in Pereira and ${sqD.heavy_twice} in Dosquebradas, at least two of them recorded heavy damage.`
        : `Cuatro tipos de fuentes, una al lado de la otra: personas que fueron al lugar, el instituto geográfico, expertos en satélites y un computador. En ${sqP.heavy_twice} cuadros de Pereira y ${sqD.heavy_twice} de Dosquebradas, al menos dos registraron daño grave.`,
      look: en
        ? 'the darkest squares, where the sources agree. A pale square is not a safe square. And Pereira has more sources than Dosquebradas, which alone can make it look worse.'
        : 'los cuadros más oscuros, donde las fuentes coinciden. Un cuadro claro no es un cuadro a salvo. Y Pereira tiene más fuentes que Dosquebradas, y solo eso ya puede hacer que se vea peor.',
      body: <><DamageHills /><HowSureAll /><HowSureWide /></>,
      sources: [...new Set([...checks.source_ids, 'SRC-067', 'SRC-068', 'SRC-006', 'SRC-007', 'SRC-023'])],
      deeper: { label: en ? 'Open the map, one source at a time' : 'Abrir el mapa, fuente por fuente', go: map('rate') },
    },
    {
      id: 'match',
      title: en ? 'Did the damage follow the ground? In part, perhaps' : '¿El daño siguió al suelo? En parte, quizás',
      text: en
        ? 'On soft ground, inspectors found more unfit buildings. But they also went there far more often, and of the buildings they looked at, about the same share was unfit on both.'
        : 'En suelo blando, los inspectores encontraron más edificios inhabitables. Pero también fueron allí con mucha más frecuencia, y de los edificios que miraron, casi la misma proporción era inhabitable en ambos suelos.',
      look: en ? 'the two pairs of bars. The first pair is far apart, the second almost equal. Neither is the whole answer.' : 'los dos pares de barras. El primero es muy distinto y el segundo casi igual. Ninguno es la respuesta completa.',
      body: <SoilDamage />,
      sources: [...new Set([...checks.source_ids, ...wide.source_ids])],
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
    },
    {
      id: 'people',
      title: en ? 'Behind the squares are tens of thousands of homes' : 'Detrás de los cuadros hay decenas de miles de hogares',
      text: en ? `The official damage survey counts ${n(hurt)} damaged homes in both cities. In Dosquebradas a larger share of homes is damaged than in Pereira, although far fewer places there were checked in public view.` : `El censo oficial de daños suma ${n(hurt)} viviendas dañadas en las dos ciudades. En Dosquebradas el porcentaje de viviendas dañadas es mayor que en Pereira, aunque allí hay muchos menos lugares con datos públicos.`,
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
        <ChapterFold id="records" title={en ? 'The few recordings there are' : 'Los pocos registros que existen'}><PereiraRecordings /><StationTable /></ChapterFold>
        </>
      ),
      sources: ['SRC-002', 'SRC-031', 'SRC-006', 'SRC-067', 'SRC-069', 'SRC-070', 'SRC-071', 'SRC-075', 'SRC-076', 'SRC-077', 'SRC-066'],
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
            [() => setActiveTab('ready'), en ? 'Be ready' : 'Prepárate', en ? 'What to do when it shakes, and what to check at home.' : 'Qué hacer cuando tiembla y qué revisar en casa.'],
            [() => setActiveTab('audit'), en ? 'Evidence' : 'Pruebas', en ? 'Every record with its source and date.' : 'Cada registro con su fuente y fecha.'],
          ] as Array<[() => void, string, string]>).map(([go, a, b]) => (
            <button key={a} type="button" onClick={go}><strong>{a} <ArrowRight size={16} /></strong><span>{b}</span></button>
          ))}
        </div>
      </section>
    </div>
  );
};
