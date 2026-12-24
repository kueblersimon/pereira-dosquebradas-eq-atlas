import React, { useState } from 'react';
import { ArrowRight, ExternalLink, MapPin, Phone, ShieldCheck } from 'lucide-react';
import { NO_LAYERS, useAtlas } from '../context/AppContext';
import { prefersReducedMotion } from '../lib/hooks';
import { Answer } from './Plain';
import { HousePair, SituationArt, type HouseCheck, type Situation } from './SafetyArt';

type Two = { en: string; es: string };
const two = (en: string, es: string): Two => ({ en, es });

const NAMES: Record<string, string> = { 'SRC-059': 'UNGRD 2024', 'SRC-060': 'SGC 2019', 'SRC-061': 'AIS', 'SRC-062': 'USGS' };
/** Where a line of advice comes from, with the page. Tapping opens the source record. */
const From: React.FC<{ refs: Array<[string, string?]> }> = ({ refs }) => {
  const { openVerifySources } = useAtlas();
  return (
    <button type="button" className="story-link" onClick={() => openVerifySources(refs.map((r) => r[0]))}>
      <ShieldCheck size={14} /> {refs.map(([id, p]) => `${NAMES[id] ?? id}${p ? `, p. ${p}` : ''}`).join(' · ')}
    </button>
  );
};

const SITUATIONS: Array<{ id: Situation; name: Two; does: Two[]; refs: Array<[string, string?]> }> = [
  {
    id: 'inside', name: two('Indoors', 'En un edificio'), refs: [['SRC-059', '18, 32-33'], ['SRC-060']],
    does: [
      two('Do not run. Protect yourself where you are until the shaking stops.', 'No corras. Protégete donde estás hasta que termine el sismo.'),
      two('Get under a heavy, strong table or desk. In a building made to resist earthquakes, next to a column also works.', 'Métete debajo de una mesa o un escritorio pesado y resistente. En una construcción sismo resistente también sirve ponerse al lado de una columna.'),
      two('Curl up, with your hands crossed behind your neck.', 'Encógete y cruza las manos por detrás de la nuca.'),
      two('Keep away from windows, tall shelves and anything that can fall. Never take the lift.', 'Aléjate de ventanas, estantes altos y todo lo que pueda caer. Nunca uses el ascensor.'),
    ],
  },
  {
    id: 'bed', name: two('In bed', 'En la cama'), refs: [['SRC-059', '33']],
    does: [
      two('Lie down on the floor next to the bed and curl up.', 'Túmbate en el piso al lado de la cama y encógete.'),
      two('Hold the pillow over your head and neck.', 'Protege la cabeza y la nuca con la almohada.'),
      two('Do not hang heavy or glass things near the bed. That is something you can fix today.', 'No cuelgues objetos pesados o de vidrio cerca de la cama. Eso lo puedes arreglar hoy.'),
    ],
  },
  {
    id: 'street', name: two('In the street', 'En la calle'), refs: [['SRC-059', '34']],
    does: [
      two('Cover your head and move away from façades, poles and signs.', 'Cúbrete la cabeza y aléjate de fachadas, postes y vallas.'),
      two('Go to the most open place nearby.', 'Busca el lugar más despejado que haya cerca.'),
      two('Watch the traffic. Drivers may not feel the earthquake, so do not cross or stand in the road.', 'Cuidado con los carros. Quien conduce puede no sentir el sismo, así que no cruces ni te quedes en la vía.'),
    ],
  },
  {
    id: 'car', name: two('Driving', 'Conduciendo'), refs: [['SRC-059', '35']],
    does: [
      two('Slow down little by little and stop away from buildings, poles and cables.', 'Reduce la velocidad poco a poco y detente lejos de edificios, postes y cables.'),
      two('Do not stop on a bridge. Drive off it slowly first.', 'No te detengas en un puente. Baja primero de él, despacio.'),
      two('Switch on the hazard lights and stay in the car until the shaking stops.', 'Prende las luces estacionarias y quédate en el carro hasta que termine el sismo.'),
    ],
  },
  {
    id: 'seat', name: two('Cinema, stadium', 'Cine, estadio'), refs: [['SRC-059', '32, 34']],
    does: [
      two('Stay at your seat and protect your head and neck.', 'Quédate en tu puesto y protege la cabeza y la nuca.'),
      two('Do not run, shout or push.', 'No corras, no grites, no empujes.'),
      two('Leave only after the shaking has stopped.', 'Sal solo cuando el sismo haya terminado.'),
    ],
  },
  {
    id: 'wheels', name: two('Wheelchair or walker', 'Silla de ruedas o caminador'), refs: [['SRC-059', '32-33'], ['SRC-060']],
    does: [
      two('Put on the brakes, away from windows. A column or another safe place beside you helps.', 'Pon los frenos, lejos de las ventanas. Ayuda estar junto a una columna u otro lugar seguro.'),
      two('Cover your head with your arms and bend forward as far as you can.', 'Cubre la cabeza con los brazos e inclínate hacia adelante todo lo que puedas.'),
      two('With a walker: brake, hold on to it and lower yourself towards the floor.', 'Con caminador: frénalo, apóyate en él y baja hacia el piso.'),
      two('If someone near you needs help, bring them into the safe place with you.', 'Si alguien cerca necesita ayuda, llévalo contigo al lugar seguro.'),
    ],
  },
];

const CHECKS: Array<{ id: HouseCheck; page: string; title: Two; text: Two; worse: Two; better: Two }> = [
  { id: 'ground', page: '2-9', title: two('Is the ground floor only columns?', '¿El primer piso es solo columnas?'), text: two('Walls upstairs that stand on bare columns, often to make room for a garage or a shop. The walls should run from the foundation to the roof.', 'Muros arriba que se apoyan solo en columnas, a menudo para dejar un garaje o un local. Los muros deberían ir desde la cimentación hasta el techo.'), worse: two('Only columns', 'Solo columnas'), better: two('Walls all the way', 'Muros continuos') },
  { id: 'frame', page: '2-13', title: two('Do the brick walls have a concrete frame?', '¿Los muros de ladrillo tienen marco de concreto?'), text: two('Brick alone breaks easily. Concrete columns and beams around each wall, about every 4 metres, hold it together.', 'El ladrillo solo se rompe con facilidad. Columnas y vigas de concreto alrededor de cada muro, más o menos cada 4 metros, lo mantienen unido.'), worse: two('Brick alone', 'Solo ladrillo'), better: two('Framed', 'Con marco') },
  { id: 'top', page: '2-15', title: two('What holds the edges on top?', '¿Qué sujeta los bordes de arriba?'), text: two('Low walls on the roof edge and pointed end walls need a concrete beam on top. Without it they can fall into the street.', 'Los parapetos, las culatas y las fachadas necesitan una viga de concreto encima. Sin ella pueden caer a la calle.'), worse: two('Loose wall', 'Muro suelto'), better: two('Tied by a beam', 'Con viga') },
  { id: 'openings', page: '2-16', title: two('Is there more window than wall?', '¿Hay más ventana que muro?'), text: two('In a wall that carries the house, doors and windows should take up less than about a third of the area (35%).', 'En un muro que sostiene la casa, puertas y ventanas deberían ocupar menos de una tercera parte, más o menos (35%).'), worse: two('Mostly openings', 'Casi todo aberturas'), better: two('Mostly wall', 'Casi todo muro') },
  { id: 'directions', page: '2-8', title: two('Do walls run both ways?', '¿Hay muros en las dos direcciones?'), text: two('Seen from above. An earthquake can push from any side. If more than 70% of the walls run the same way, the house is weak from the other side.', 'Vista desde arriba. Un sismo puede empujar desde cualquier lado. Si más del 70% de los muros va en la misma dirección, la casa es débil hacia el otro lado.'), worse: two('One way', 'Una dirección'), better: two('Both ways', 'Dos direcciones') },
  { id: 'shape', page: '2-7', title: two('Is the shape simple?', '¿La forma es sencilla?'), text: two('Seen from above. Long, narrow or angled houses twist. Better: compact, and less than three times as long as wide.', 'Vista desde arriba. Las casas largas, angostas o con entradas y salidas se tuercen. Mejor compacta y con un largo menor a tres veces el ancho.'), worse: two('Long, with corners', 'Larga, con esquinas'), better: two('Compact', 'Compacta') },
  { id: 'roof', page: '2-18', title: two('Is the roof light and tied down?', '¿El techo es liviano y está amarrado?'), text: two('A heavy roof pushes harder on the walls. Screws, wire or similar should fasten it to them.', 'Un techo pesado empuja más los muros. Debe estar sujeto a ellos con tornillos, alambre o algo similar.'), worse: two('Heavy, loose', 'Pesado y suelto'), better: two('Light, tied', 'Liviano y amarrado') },
  { id: 'bricks', page: '2-10 – 2-12', title: two('Do the bricks overlap?', '¿Los ladrillos están trabados?'), text: two('Bricks should overlap from row to row. If the mortar crumbles when you scratch it with a nail, it is poor.', 'Los ladrillos deben cruzarse de una hilada a otra. Si el mortero se desmorona al rayarlo con un clavo, es malo.'), worse: two('Straight joints', 'Juntas alineadas'), better: two('Overlapping', 'Trabados') },
  { id: 'slope', page: '2-20 – 2-21', title: two('What does the house stand on?', '¿Sobre qué está la casa?'), text: two('Slopes steeper than 30 degrees raise the danger. So does ground that has sunk, or that trembles when a truck goes by.', 'Las laderas de más de 30 grados aumentan el peligro. También el suelo que se ha hundido o que tiembla cuando pasa un camión.'), worse: two('Steep slope', 'Ladera empinada'), better: two('Flat ground', 'Terreno plano') },
];

/** Width classes for cracks from the national guide, annex 1. */
const CrackCheck: React.FC = () => {
  const { lang } = useAtlas();
  const en = lang === 'en';
  const [mm, setMm] = useState(2);
  const [concrete, setConcrete] = useState(false);
  const limit = concrete ? 2 : 3;
  const level = mm < 0.2 ? 0 : mm < 1 ? 1 : mm <= limit ? 2 : 3;
  const verdict = [
    two('No visible crack', 'Sin grieta visible'),
    two('Light damage', 'Daño leve'),
    two('Moderate damage', 'Daño moderado'),
    concrete ? two('More than moderate', 'Más que moderado') : two('Severe damage', 'Daño fuerte'),
  ][level][lang];
  const width = mm.toLocaleString(en ? 'en-US' : 'es-CO', { minimumFractionDigits: 1 });
  return (
    <div className="crack">
      <svg viewBox="0 0 320 170" role="img" aria-label={en ? `Wall with a ${width} mm crack, drawn 5 times larger. ${verdict}.` : `Muro con una grieta de ${width} mm, dibujada 5 veces más grande. ${verdict}.`}>
        <defs>
          <pattern id="crackbrick" width="64" height="44" patternUnits="userSpaceOnUse">
            <rect width="64" height="44" fill="#D9A184" />
            <path d="M0 0H64M0 22H64M16 0V22M48 22V44" stroke="#EADCCB" strokeWidth="4" />
          </pattern>
        </defs>
        <rect width="320" height="170" fill={concrete ? '#B8BEC5' : 'url(#crackbrick)'} />
        {mm >= 0.2 && <path d="M22 160L70 128L98 122L146 84L176 80L222 46L252 38L300 8" fill="none" stroke="#1B1410" strokeWidth={mm * 5} strokeLinejoin="round" />}
      </svg>
      <div className="crack-side">
        <div className="seg" role="group" aria-label={en ? 'Material' : 'Material'}>
          {[en ? 'Brick wall' : 'Muro de ladrillo', en ? 'Concrete column or beam' : 'Columna o viga de concreto'].map((n, i) => (
            <button key={n} type="button" className={concrete === !!i ? 'active' : ''} aria-pressed={concrete === !!i} onClick={() => setConcrete(!!i)}>{n}</button>
          ))}
        </div>
        <label>
          {en ? 'Width of the crack' : 'Ancho de la grieta'}: <strong>{width} mm</strong>
          <input type="range" min={0} max={5} step={0.1} value={mm} onChange={(e) => setMm(Number(e.target.value))} />
        </label>
        <p className={`crack-verdict l${level}`} aria-live="polite">
          <strong>{verdict}</strong>
          {level >= 2
            ? en ? 'Stay out. Report it to your city’s risk office and wait for a professional.' : 'No entres. Repórtalo a la oficina de gestión del riesgo de tu ciudad y espera a un profesional.'
            : en ? 'Go on checking the other parts. One light crack does not prove that the building is safe.' : 'Sigue revisando las demás partes. Una grieta leve no demuestra que el edificio sea seguro.'}
        </p>
        <small>{en ? 'Drawn 5 times larger than life. For scale: a bank card is about 0.8 mm thick.' : 'Dibujada 5 veces más grande. Como referencia, una tarjeta bancaria tiene unos 0,8 mm de grosor.'}</small>
      </div>
    </div>
  );
};

const LINKS: Array<{ url: string; name: Two; text: Two }> = [
  { url: 'https://diger.dosquebradas.gov.co', name: two('Dosquebradas risk office (DIGER)', 'Gestión del Riesgo de Dosquebradas (DIGER)'), text: two('Notices and contact. Phone (606) 351 5333, extension 108, as listed there on 24 December 2026.', 'Avisos y contacto. Teléfono (606) 351 5333, extensión 108, según el sitio el 24 de diciembre de 2026.') },
  { url: 'https://dosquebradas.gov.co/web/dosquebradas/ciudad/dosquebradas-se-levanta-contigo', name: two('Dosquebradas: help after the earthquake', 'Dosquebradas se Levanta Contigo'), text: two('City page on aid and recovery after 10 August 2026.', 'Página de la Alcaldía sobre ayudas y recuperación tras el 10 de agosto de 2026.') },
  { url: 'https://www.pereira.gov.co', name: two('City of Pereira', 'Alcaldía de Pereira'), text: two('The risk office DIGER belongs to the city government. Notices appear on this site.', 'La DIGER, encargada de la gestión del riesgo, es parte de la Alcaldía. Sus avisos salen en este sitio.') },
  { url: 'https://mapas-pereira.opendata.arcgis.com', name: two('Pereira’s official map portal', 'Portal Geográfico de Pereira'), text: two('Open maps of the city, among them planned shelters and types of ground.', 'Mapas abiertos de la ciudad, entre ellos refugios previstos y tipos de suelo.') },
  { url: 'https://portal.gestiondelriesgo.gov.co/Documents/Guias/Guia-sismos-digital-f%20(5)%20(2).pdf', name: two('National earthquake guide (PDF, 31 MB)', 'Guía de preparativos ante sismo (PDF, 31 MB)'), text: two('By the national risk agency UNGRD, in Spanish. Most of this page comes from it.', 'De la UNGRD. La mayor parte de esta página sale de ahí.') },
  { url: 'https://portal.gestiondelriesgo.gov.co/magma/Documents/FORMATO-PLAN-FAMILIAR.pdf', name: two('Family emergency plan to fill in (PDF)', 'Plan familiar de emergencias para llenar (PDF)'), text: two('Official form by UNGRD, 4 pages, in Spanish.', 'Formato oficial de la UNGRD, 4 páginas.') },
  { url: 'https://www2.sgc.gov.co', name: two('Geological survey (SGC)', 'Servicio Geológico Colombiano (SGC)'), text: two('Home page, with its earthquake section.', 'Página principal, con su sección de sismos.') },
  { url: 'https://www.pseau.org/outils/ouvrages/ais_mamposteria_fraccionado_es.pdf', name: two('Manual for safer brick houses (PDF)', 'Manual de viviendas sismo resistentes (PDF)'), text: two('By Colombia’s earthquake engineers (AIS), in Spanish, with drawings.', 'De la Asociación Colombiana de Ingeniería Sísmica (AIS), con dibujos.') },
];

/** What to do in an earthquake, what to look for in a house, where to turn. Every line follows an official text we opened ourselves; the page is given. */
export const ReadyView: React.FC = () => {
  const { data, lang, openVerifySources, setVisibleLayers, flyToOnMap } = useAtlas();
  const en = lang === 'en';
  const [now, setNow] = useState<Situation>('inside');
  const [allChecks, setAllChecks] = useState(false);
  if (!data) return null;
  const s = SITUATIONS.find((x) => x.id === now)!;
  const shelters = data.sheltersPlanned.features;
  const show = (lng: number, lat: number, zoom: number) => {
    setVisibleLayers({ ...NO_LAYERS, hillshade: true, plannedShelters: true });
    flyToOnMap(lng, lat, zoom);
  };
  const jump = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'start' });
  const list = (items: Two[]) => <ul className="ready-list">{items.map((i) => <li key={i.en}>{i[lang]}</li>)}</ul>;

  return (
    <div className="panel-scroll-view ready" id="ready-panel">
      <header className="ready-head">
        <h1>{en ? 'Ready for the next one' : 'Prepárate para el próximo sismo'}</h1>
        <p>{en ? 'Nobody can say when the ground will shake again. But everyone can know what to do.' : 'Nadie puede decir cuándo volverá a temblar. Pero todos podemos saber qué hacer.'}</p>
        <a className="ready-call" href="tel:123"><Phone size={18} /> <strong>123</strong> {en ? 'Emergency number in Colombia' : 'Línea de emergencias'}</a>
        <nav className="ready-jump" aria-label={en ? 'On this page' : 'En esta página'}>
          {([['ready-during', en ? 'While it shakes' : 'Mientras tiembla'], ['ready-after', en ? 'Afterwards' : 'Después'], ['ready-house', en ? 'Check a house' : 'Revisar una casa'], ['ready-before', en ? 'Prepare' : 'Prepararse'], ['ready-where', en ? 'Where to go' : 'Adónde ir']] as const).map(([id, n]) => (
            <button key={id} type="button" className="btn-outline" onClick={() => jump(id)}>{n}</button>
          ))}
        </nav>
        <p className="ready-note">{en ? 'A summary of official guides, not an official page. In an emergency, follow the authorities.' : 'Resumen de guías oficiales, no una página oficial. En una emergencia, sigue a las autoridades.'}</p>
      </header>

      <section id="ready-during">
        <h2>{en ? 'While it shakes: where are you?' : 'Mientras tiembla: ¿dónde estás?'}</h2>
        <div className="ready-pick" role="group" aria-label={en ? 'Where are you?' : '¿Dónde estás?'}>
          {SITUATIONS.map((x) => <button key={x.id} type="button" className={x.id === now ? 'active' : ''} aria-pressed={x.id === now} onClick={() => setNow(x.id)}>{x.name[lang]}</button>)}
        </div>
        <div className="ready-scene card" aria-live="polite">
          <div>
            <SituationArt id={now} label={s.name[lang]} />
            <div className="ready-key"><span><i className="good" />{en ? 'better place' : 'mejor lugar'}</span><span><i className="bad" />{en ? 'keep away' : 'aléjate'}</span></div>
          </div>
          <div>{list(s.does)}<From refs={s.refs} /></div>
        </div>
        <div className="ready-folds">
          <Answer title={en ? 'Two myths: the door frame and the “triangle of life”' : 'Dos mitos: el marco de la puerta y el «triángulo de la vida»'} lead={en ? 'The national guide warns against both.' : 'La guía nacional advierte contra los dos.'}>
            <p>{en ? 'A door is a hole in the wall and so a weak spot. The idea comes from pictures of collapsed adobe houses where only the solid wooden frames were left standing.' : 'Una puerta es un hueco en el muro y por eso un punto débil. La idea viene de imágenes de casas de adobe caídas en las que solo quedaron en pie los marcos de madera maciza.'}</p>
            <p>{en ? 'The “triangle” says to lie next to a large piece of furniture, an idea from places where houses are built of light wood. In Latin America buildings are of concrete and brick, whose weight can crush the furniture. The guide adds that no study by a recognised body supports the idea.' : 'El «triángulo» propone ubicarse al lado de un mueble grande, una idea de lugares donde se construye con madera liviana. En Latinoamérica se construye con concreto y ladrillo, y ese peso puede aplastar el mueble. La guía añade que ningún estudio de una organización reconocida respalda la idea.'}</p>
            <From refs={[['SRC-059', '18-19']]} />
          </Answer>
          <Answer title={en ? 'Where official advice does not agree' : 'Donde los consejos oficiales no coinciden'} lead={en ? 'We follow the national guide of 2024, the newest one. These are the differences.' : 'Seguimos la guía nacional de 2024, la más reciente. Estas son las diferencias.'}>
            <p>{en ? 'Leaving a house that was built without engineers: the geological survey said in 2019 to try to get out at once. The 2024 guide says to take cover under strong furniture and not to run. The U.S. survey also says not to rush outside while the building shakes.' : 'Salir de una construcción informal: el Servicio Geológico decía en 2019 que se intentara salir de inmediato. La guía de 2024 pide protegerse bajo un mueble resistente y no correr. El servicio geológico de Estados Unidos también dice que no se salga corriendo mientras el edificio se mueve.'}</p>
            <p>{en ? 'In bed: the 2019 text allows staying in it. In the street: it sends people to the middle of the road with care, while the 2024 guide warns against standing there.' : 'En la cama: el texto de 2019 permite quedarse en ella. En la calle: indica ir con precaución al centro de la vía, mientras la guía de 2024 advierte que no hay que quedarse ahí.'}</p>
            <From refs={[['SRC-059', '18, 32-34'], ['SRC-060'], ['SRC-062']]} />
          </Answer>
        </div>
      </section>

      <section id="ready-after">
        <h2>{en ? 'When the shaking stops' : 'Cuando deja de temblar'}</h2>
        <ol className="ready-steps">
          {[
            two('Check yourself for injuries. Then help those next to you.', 'Revisa si estás herido. Luego ayuda a quien esté a tu lado.'),
            two('Leave calmly by the stairs, never the lift. Shut off water, power and gas on the way and take your kit.', 'Sal con calma por las escaleras, nunca en ascensor. Al salir, cierra agua, luz y gas y lleva tu kit.'),
            two('Do not light a fire or plug anything in. There may be a gas leak.', 'No enciendas fuego ni conectes aparatos. Puede haber fugas de gas.'),
            two('Go straight to the meeting point and stay there until the authorities say otherwise. Do not go back for anything.', 'Ve directo al punto de encuentro y quédate ahí hasta que las autoridades indiquen otra cosa. No regreses por nada.'),
            two('Expect more shaking. A later earthquake can even be stronger than the first.', 'Pueden venir réplicas. Un sismo posterior incluso puede ser más fuerte que el primero.'),
            two('Send text messages instead of calling, so the lines stay free.', 'Envía mensajes de texto en vez de llamar, para dejar libres las líneas.'),
          ].map((i) => <li key={i.en}>{i[lang]}</li>)}
        </ol>
        <From refs={[['SRC-059', '38-44']]} />
        <div className="ready-folds">
          <Answer title={en ? 'If you are trapped' : 'Si quedas atrapado'} lead={en ? 'Do not shout. Use a whistle or tap on metal.' : 'No grites. Usa un silbato o golpea algo de metal.'}>
            <p>{en ? 'Cover your mouth and nose against the dust and breathe slowly. Press a cloth on a bleeding wound. Listen for rescuers and make yourself heard when they are near.' : 'Cubre boca y nariz contra el polvo y respira despacio. Presiona con un trapo una herida que sangre. Presta atención a los rescatistas y hazte oír cuando estén cerca.'}</p>
            <From refs={[['SRC-059', '40-41'], ['SRC-060']]} />
          </Answer>
          <Answer title={en ? 'If you see someone trapped' : 'Si ves a alguien atrapado'} lead={en ? 'Report it to the rescue teams. Do not try to pull anyone out of the rubble yourself.' : 'Avisa a los organismos de respuesta. No intentes sacar a nadie de los escombros por tu cuenta.'}>
            <p>{en ? 'You could put yourself and the other person in danger.' : 'Podrías ponerte en peligro a ti y a la otra persona.'}</p>
            <From refs={[['SRC-059', '40-41'], ['SRC-060']]} />
          </Answer>
        </div>

        <h3>{en ? 'Can I go back in?' : '¿Puedo volver a entrar?'}</h3>
        <p>{en ? 'In an apartment block, wait for the official inspection. For a house, look from a distance first. Stay out if the house or its neighbours lean, the pavement has sunk or broken, or poles and cables are down. Then look at the cracks:' : 'En un edificio de apartamentos, espera la revisión oficial. Si es una casa, mira primero desde lejos. No entres si la casa o las vecinas están inclinadas, si el andén se hundió o se rompió, o si hay postes o cables caídos. Luego mira las grietas:'}</p>
        <CrackCheck />
        <p className="ready-note">{en ? 'Diagonal cracks, or an X from corner to corner, point to moderate damage or worse. In concrete, visible steel or crushed concrete means severe damage.' : 'Las grietas diagonales, o en X de esquina a esquina, indican daño moderado o peor. En el concreto, si se ve el acero o el concreto está aplastado, el daño es fuerte.'}</p>
        <From refs={[['SRC-059', '44, 48-53']]} />
      </section>

      <section id="ready-house">
        <h2>{en ? 'What to look for in a house' : 'En qué fijarse en una casa'}</h2>
        <p>{en ? 'Questions for brick houses of one or two storeys, from the manual written after the 1999 earthquake in the coffee region. Red is the weaker build, green the better one.' : 'Preguntas para casas de ladrillo de uno o dos pisos, según el manual escrito tras el terremoto de 1999 en el Eje Cafetero. En rojo, lo más débil; en verde, lo mejor.'}</p>
        <div className="house-grid">
          {CHECKS.slice(0, allChecks ? undefined : 4).map((c) => (
            <article key={c.id} className="card">
              <HousePair id={c.id} worse={c.worse[lang]} better={c.better[lang]} />
              <h3>{c.title[lang]}</h3>
              <p>{c.text[lang]}</p>
              <From refs={[['SRC-061', c.page]]} />
            </article>
          ))}
        </div>
        {!allChecks && <button type="button" className="btn-outline ready-more" id="ready-more-checks" onClick={() => setAllChecks(true)}>{en ? `Show ${CHECKS.length - 4} more questions` : `Ver ${CHECKS.length - 4} preguntas más`}</button>}
        <div className="ready-folds">
          <Answer title={en ? 'What this check cannot do' : 'Lo que esta revisión no puede hacer'} lead={en ? 'It cannot tell you that a house is safe. Only an engineer who inspects it can judge that.' : 'No puede decirte que una casa es segura. Eso solo lo puede juzgar un ingeniero que la inspeccione.'}>
            <p>{en ? 'It does not apply to apartment blocks. Ask there for the year of construction: Colombia has had earthquake rules since 1984, with new versions in 1998 and 2010. Before you remove a wall or add a floor, ask an engineer.' : 'No sirve para edificios de apartamentos. En ellos pregunta por el año de construcción: Colombia tiene normas sismo resistentes desde 1984, con versiones nuevas en 1998 y 2010. Antes de quitar un muro o agregar un piso, consulta a un ingeniero.'}</p>
            <p>{en ? 'The manual follows the rules of 1998. We use it for what to look at, not for how to build. The advice to ask an engineer before changes is ours.' : 'El manual sigue la norma de 1998. Lo usamos para saber en qué fijarse, no para construir. El consejo de consultar a un ingeniero antes de hacer cambios es nuestro.'}</p>
            <From refs={[['SRC-059', '10-13'], ['SRC-061']]} />
          </Answer>
        </div>
      </section>

      <section id="ready-before">
        <h2>{en ? 'What you can do this week' : 'Lo que puedes hacer esta semana'}</h2>
        <div className="ready-cards">
          {([
            [two('Fasten what can fall', 'Asegura lo que puede caer'), [two('Fix tall furniture to the wall.', 'Fija a la pared los muebles altos.'), two('Put heavy things and appliances low down.', 'Pon abajo los objetos pesados y los electrodomésticos.'), two('Hang nothing heavy or made of glass over the bed.', 'No cuelgues nada pesado o de vidrio sobre la cama.'), two('Keep the way out clear.', 'Mantén libre la salida.')], '20-21, 24'],
            [two('Make a plan together', 'Hagan un plan en familia'), [two('Agree on an exact meeting point that everyone knows.', 'Acuerden un punto de encuentro exacto que todos conozcan.'), two('Decide who shuts off gas, water and power, and who helps children, older people and pets.', 'Decidan quién cierra gas, agua y luz, y quién ayuda a niños, personas mayores y mascotas.'), two('Agree how to reach each other if the phones fail.', 'Acuerden cómo comunicarse si fallan los teléfonos.')], '23-24'],
            [two('Pack a kit for 5 days', 'Arma un kit para 5 días'), [two('Sealed water, food that keeps, first aid and your medicines.', 'Agua sellada, alimentos no perecederos, botiquín y tus medicamentos.'), two('Torch, whistle, battery radio.', 'Linterna, silbato y radio con pilas.'), two('Copies of documents, some cash, spare keys.', 'Copias de documentos, algo de efectivo y copia de las llaves.'), two('Clothes, rainwear, hygiene items.', 'Ropa, impermeable y elementos de aseo.')], '22'],
          ] as Array<[Two, Two[], string]>).map(([t, items, p]) => (
            <article key={t.en} className="card"><h3>{t[lang]}</h3>{list(items)}<From refs={[['SRC-059', p]]} /></article>
          ))}
        </div>
      </section>

      <section id="ready-where">
        <h2>{en ? 'Where to go' : 'Adónde ir'}</h2>
        <p>{en ? 'A good meeting point is open ground, away from tall buildings, poles and big trees. It is not on a road, and everyone can reach it, also with a wheelchair.' : 'Un buen punto de encuentro es un lugar abierto, lejos de edificios altos, postes y árboles grandes. No está sobre una vía y cualquiera puede llegar, también en silla de ruedas.'}</p>
        <From refs={[['SRC-059', '19']]} />
        <div className="ready-gap">
          <strong>{en ? 'No official map of meeting points found' : 'No encontramos un mapa oficial de puntos de encuentro'}</strong>
          <span>{en ? 'We searched the official pages of both cities on 24 December 2026 and found no public list or map of meeting points. Ask your city’s risk office, and your school, workplace or building, which one applies to you.' : 'Buscamos en las páginas oficiales de las dos ciudades el 24 de diciembre de 2026 y no encontramos una lista ni un mapa público de puntos de encuentro. Pregunta cuál te corresponde en la oficina de gestión del riesgo, el colegio, el trabajo o tu edificio.'}</span>
        </div>
        <div className="card ready-shelters">
          <h3>{en ? 'Pereira: planned emergency shelters' : 'Pereira: refugios temporales previstos'}</h3>
          <p>{en ? 'The city’s official map sets aside these places to house people after a disaster. The list dates from 2018 and does not say that a place is open or undamaged today.' : 'El mapa oficial de la ciudad reserva estos lugares para alojar personas después de un desastre. La lista es de 2018 y no dice que un lugar esté abierto o sin daños hoy.'}</p>
          <div className="ready-places">
            {shelters.map((f) => {
              const [x, y] = f.properties.pin as [number, number];
              return <button key={f.properties.id} type="button" className="btn-outline" onClick={() => show(x, y, 15.5)}><MapPin size={15} /> {f.properties.name}</button>;
            })}
          </div>
          <button type="button" className="btn-primary" id="ready-show-map" onClick={() => show(-75.717, 4.803, window.innerWidth < 720 ? 11.85 : 13.2)}>{en ? 'Show all on the map' : 'Ver todos en el mapa'} <ArrowRight size={15} /></button>
          <Answer title={en ? 'Which shelters were used in August 2026?' : '¿Qué albergues se usaron en agosto de 2026?'} lead={en ? 'Partly others than planned.' : 'En parte, otros distintos a los previstos.'}>
            <p>{en ? 'In Pereira a newspaper names Parque El Oso, which is on the plan, and three places that are not: Parque Olaya, the Mora Mora stadium and the Coliseo Mayor.' : 'En Pereira, un periódico nombra el Parque El Oso, que está en el plan, y tres lugares que no están: el Parque Olaya, el estadio Mora Mora y el Coliseo Mayor.'}</p>
            <p>{en ? 'In Dosquebradas the city opened the Campestre B sports centre and two community centres, Violetas in Frailes and José Argemiro Cárdenas in Bosques de la Acuarela. They were temporary. Ask the city before you set out.' : 'En Dosquebradas, la Alcaldía abrió el Polideportivo del Campestre B y dos centros vida: Violetas, en Frailes, y José Argemiro Cárdenas, en Bosques de la Acuarela. Eran temporales. Pregunta a la Alcaldía antes de ir.'}</p>
          </Answer>
          <button type="button" className="story-link" onClick={() => openVerifySources(['SRC-063', 'SRC-064', 'SRC-065'])}><ShieldCheck size={14} /> {en ? 'Sources' : 'Fuentes'}</button>
        </div>
        <h3>{en ? 'Official pages' : 'Páginas oficiales'}</h3>
        <div className="ready-links">
          {LINKS.map((l) => (
            <a key={l.url} href={l.url} target="_blank" rel="noreferrer"><strong>{l.name[lang]} <ExternalLink size={14} /></strong><span>{l.text[lang]}</span></a>
          ))}
        </div>
      </section>
    </div>
  );
};
