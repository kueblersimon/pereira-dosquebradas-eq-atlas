import React, { useMemo, useState } from 'react';
import { useAtlas } from '../context/AppContext';
import { prefersReducedMotion, useClock } from '../lib/hooks';
import { BASALT, DRIFT_LIMITS, EARTH, FIRST, INTRO, LAST, RELIEF, autoLift, buildDrift, drawDrift, driftHome, speedAt } from '../lib/drift3d';
import { Answer, ChapterFold, HowSure, TechDetails } from './Plain';
import { Key, Stage3D } from './Stage3D';
import { ClockBar } from './ClockBar';

/** Million years per second, after the opening on the planet. */
const SPEED = 1.8;
const END = INTRO + (LAST - FIRST) / SPEED;
const clockAt = (T: number) => INTRO + (T - FIRST) / SPEED;
/** Rounded, so that today is hit exactly. */
const timeAt = (t: number) => (t < INTRO ? FIRST : Math.round((FIRST + (t - INTRO) * SPEED) * 100) / 100);

export function whenText(T: number, en: boolean) {
  const age = Math.abs(T);
  const num = (v: number, digits = 0) => v.toLocaleString(en ? 'en-US' : 'es-CO', { maximumFractionDigits: digits });
  if (age < 0.05) return en ? 'Today' : 'Hoy';
  if (T < 0) return en ? `${num(age, age < 10 ? 1 : 0)} million years ago` : `Hace ${num(age, age < 10 ? 1 : 0)} millones de años`;
  return en ? `In ${num(age, 1)} million years` : `En ${num(age, 1)} millones de años`;
}

/** The slow collision: from the whole planet down to the block below Colombia, then 25 million years in fast motion. */
export const PlateDrift: React.FC = () => {
  const { data, lang } = useAtlas();
  const clock = useClock(END, 1, { initial: prefersReducedMotion() ? clockAt(0) : 0 });
  const [open, setOpen] = useState<boolean | null>(null);
  const scene = useMemo(() => (data ? buildDrift(data) : null), [data]);
  const en = lang === 'en';
  if (!data || !scene) return null;
  const q = clock.t;
  const intro = q < INTRO;
  const T = timeAt(q);
  const x = data.tectonics;
  const d = x.derived;
  const thick = data.underground.plate.at_start.thickness_km;
  const lift = intro ? 0 : open === null ? autoLift(T) : open ? 1 : 0;
  const age = Math.abs(T);
  const num = (v: number, digits = 0) => v.toLocaleString(en ? 'en-US' : 'es-CO', { maximumFractionDigits: digits });
  const tag = intro
    ? null
    : age < 0.05
      ? { c: '#0F766E', t: en ? 'from measurements and models' : 'con mediciones y modelos' }
      : T < 0
        ? { c: '#8A5A2B', t: en ? 'simplified reconstruction' : 'reconstrucción simplificada' }
        : { c: '#4F46E5', t: en ? 'extrapolation: if nothing changes' : 'extrapolación: si nada cambia' };

  const life = (x.speed_mm_yr * 75) / 1000;
  const chapters: Array<[number, number, string, string]> = en
    ? [
        [-99, 0, 'Our planet is hot inside', 'The hard crust we live on is thin. Below it lies the mantle, solid rock so hot that it creeps a few centimetres a year. We fly down to Colombia.'],
        [-25, -23, 'A new plate is born', 'About 23 million years ago a giant ocean plate splits. One piece becomes the Nazca plate.'],
        [-14, -12, 'Volcanoes line the growing Andes', 'The plate sinks steeply and squeezes the edge of the continent upwards. In the north, a block with Panamá joins South America.'],
        [-9, -6, 'The plate slides in flat', 'It stays close under the continent. About 6 million years ago the volcanoes here fall silent and the plate slows down.'],
        [-4, -3.8, 'The plate tears', 'South of the tear it starts to sink steeply again. The first volcanoes return.'],
        [-3.5, -d.rock_in_trench_ma, 'The rock of 2026 goes under', 'About 3 to 4 million years ago, the rock that later broke slips into the trench.'],
        [-2, -1.5, 'Volcanoes build the land', 'Their mudflows pile up and form the ground under Pereira.'],
        [0, 0, '10 August 2026', `The rock is now ${x.start.depth_km} km down. It breaks.`],
        [0.1, LAST, 'If it goes on like this', `In about ${Math.round(d.malpelo_in_ma)} million years Malpelo island reaches the trench. More earthquakes will come. Nobody can say when.`],
      ]
    : [
        [-99, 0, 'Nuestro planeta es caliente por dentro', 'La corteza dura en la que vivimos es delgada. Debajo está el manto, roca sólida tan caliente que fluye unos centímetros por año. Bajamos hasta Colombia.'],
        [-25, -23, 'Nace una nueva placa', 'Hace unos 23 millones de años se parte una placa oceánica gigante. Un pedazo pasa a ser la placa de Nazca.'],
        [-14, -12, 'Volcanes sobre los Andes que crecen', 'La placa se hunde con fuerza y empuja hacia arriba el borde del continente. En el norte, un bloque con Panamá se une a Suramérica.'],
        [-9, -6, 'La placa entra casi plana', 'Se queda pegada bajo el continente. Hace unos 6 millones de años los volcanes de aquí se apagan y la placa frena.'],
        [-4, -3.8, 'La placa se rasga', 'Al sur del desgarre empieza a hundirse con fuerza otra vez. Regresan los primeros volcanes.'],
        [-3.5, -d.rock_in_trench_ma, 'La roca de 2026 entra', 'Hace unos 3 a 4 millones de años, la roca que después se rompió entra en la fosa.'],
        [-2, -1.5, 'Los volcanes forman el terreno', 'Sus flujos de lodo se acumulan y forman el suelo bajo Pereira.'],
        [0, 0, '10 de agosto de 2026', `La roca está ahora a ${x.start.depth_km} km de profundidad. Se rompe.`],
        [0.1, LAST, 'Si todo sigue igual', `En unos ${Math.round(d.malpelo_in_ma)} millones de años la isla Malpelo llega a la fosa. Vendrán más sismos. Nadie puede decir cuándo.`],
      ];
  const [today, future] = [7, 8];
  const now = intro ? 0 : age < 0.05 ? today : T > 0 ? future : T < -14 ? 1 : T < -9 ? 2 : T < -4 ? 3 : T < -3.6 ? 4 : T < -2 ? 5 : 6;
  const go = (i: number) => { setOpen(null); clock.seek(i === 0 ? 3.9 : clockAt(i === 1 ? -24.5 : i === future ? d.malpelo_in_ma - 0.4 : chapters[i][1])); };

  return (
    <div ref={clock.ref} className="illo">
      <Stage3D
        className="story-stage"
        home={driftHome(scene, q)}
        limits={DRIFT_LIMITS}
        label={intro
          ? en ? '3D view of the planet, cut open below Pereira: thin crust, hot mantle, core.' : 'Vista 3D del planeta, cortado bajo Pereira: corteza delgada, manto caliente, núcleo.'
          : en ? `3D block, ${whenText(T, en)}: the Nazca plate slides east and sinks under South America.` : `Bloque 3D, ${whenText(T, en)}: la placa de Nazca se mueve al este y se hunde bajo Suramérica.`}
        draw={(ctx, f) => drawDrift(ctx, scene, { ...f, q, T, lift, en })}
        legend={intro ? (
          <>
            <Key look="#3F2A20">{en ? 'crust' : 'corteza'}</Key>
            <Key look="#B9502F">{en ? 'mantle' : 'manto'}</Key>
            <Key look="linear-gradient(90deg,#F9C04E,#EE8E2E)">{en ? 'outer core' : 'núcleo externo'}</Key>
            <Key look={EARTH.inner}>{en ? 'inner core' : 'núcleo interno'}</Key>
          </>
        ) : (
          <>
            <Key look={`linear-gradient(90deg, ${BASALT.dark} 50%, ${BASALT.light} 50%)`}>{en ? 'Nazca plate: old sea floor, stripes are paint' : 'placa de Nazca: antiguo fondo del mar, franjas pintadas'}</Key>
            <Key look={EARTH.crust}>{en ? 'South American plate' : 'placa Suramericana'}</Key>
            <Key look={EARTH.sea}>{en ? 'ocean' : 'océano'}</Key>
            <Key look="linear-gradient(#F4E2C8,#E08F58)">{en ? 'hot mantle' : 'manto caliente'}</Key>
            <Key look={EARTH.magma}>{en ? 'rising magma' : 'magma que sube'}</Key>
            <Key look={{ background: '#FFD166', border: '2px solid #741A10', borderRadius: '50%' }}>{en ? 'the rock of 2026' : 'la roca de 2026'}</Key>
          </>
        )}
        dock={(
          <>
            <ClockBar clock={clock} end={END} now={intro ? (en ? 'Our planet today' : 'Nuestro planeta hoy') : whenText(T, en)} label={en ? 'Millions of years' : 'Millones de años'} />
            <div className="stage-say" aria-live="off">
              <strong>{chapters[now][2]}</strong>
              <p>{chapters[now][3]}{tag && <> <em style={{ color: tag.c }}>{en ? 'This part is' : 'Esta parte es'} {tag.t}.</em></>}</p>
            </div>
            <div className="chip-row block3d-chips">
              {chapters.map(([, , title], i) => (
                <button key={title} type="button" className={`chip-btn ${i === now ? 'active' : ''}`} aria-pressed={i === now} onClick={() => go(i)}>{title}</button>
              ))}
              {!intro && <button type="button" className="chip-btn" aria-pressed={lift > 0.5} onClick={() => setOpen(!(lift > 0.5))}>{lift > 0.5 ? (en ? 'Lower the land' : 'Bajar la tierra') : en ? 'Lift the land' : 'Levantar la tierra'}</button>}
            </div>
          </>
        )}
      />

      <ChapterFold id="plates" title={en ? 'More about the plates: why it is sudden, how sure we are' : 'Más sobre las placas: por qué es repentino y qué tan seguro es'}>
      <div className="facts">
        <div><strong>{en ? '5 cm a year' : '5 cm por año'}</strong>{en ? 'Speed of the sea floor today. A little faster than fingernails grow.' : 'Velocidad del fondo del mar hoy. Un poco más rápido de lo que crecen las uñas.'}</div>
        <div><strong>{en ? `${num(life)} metres in 75 years` : `${num(life)} metros en 75 años`}</strong>{en ? `In the earthquake, rock slid up to ${data.underground.model.max_slip_m} metres in seconds.` : `En el sismo, la roca se deslizó hasta ${num(data.underground.model.max_slip_m, 1)} metros en segundos.`}</div>
        <div><strong>{en ? `${Math.round(d.sunk_km / 10) * 10} km underway` : `${Math.round(d.sunk_km / 10) * 10} km de viaje`}</strong>{en ? 'How far the rock of 2026 had slid down since it left the sea floor.' : 'Lo que la roca de 2026 había bajado desde que dejó el fondo del mar.'}</div>
      </div>

      <div className="answers">
        <Answer title={en ? 'Why does slow movement cause sudden earthquakes?' : '¿Por qué un movimiento lento causa sismos repentinos?'} lead={en ? 'The plate keeps moving, but rock does not flow like honey. It holds, strains, and then snaps.' : 'La placa no para, pero la roca no fluye como la miel. Aguanta, se tensa y de pronto se quiebra.'}>
          <p>
            {en
              ? 'There are three kinds here. Where the plates rub at the coast, as in Tumaco in 1979. In the crust near the surface, as in Armenia in 1999. And inside the sinking plate itself, as on 10 August 2026. The deep kind is felt over a wide area.'
              : 'Aquí hay tres tipos. Donde las placas se rozan en la costa, como en Tumaco en 1979. En la corteza, cerca de la superficie, como en Armenia en 1999. Y dentro de la propia placa que se hunde, como el 10 de agosto de 2026. Los profundos se sienten en una zona amplia.'}
          </p>
        </Answer>
        <Answer title={en ? 'Does this tell us when the next one comes?' : '¿Nos dice esto cuándo viene el próximo?'} lead={en ? 'No. It shows the direction of travel, not a date.' : 'No. Muestra hacia dónde va todo, no una fecha.'}>
          <p>
            {en
              ? 'The push has gone on for millions of years and will go on, so more earthquakes are certain. Nobody can predict the day, the place or the size. What does help is known: sturdy buildings, good soil studies and practised emergency plans.'
              : 'El empuje lleva millones de años y va a seguir, así que es seguro que habrá más sismos. Nadie puede predecir el día, el lugar ni el tamaño. Sí se sabe qué ayuda: edificios firmes, buenos estudios de suelo y planes de emergencia practicados.'}
          </p>
        </Answer>
      </div>

      <HowSure
        title={en ? 'How sure is this animation?' : '¿Qué tan segura es esta animación?'}
        items={en
          ? [
              ['#0F766E', 'Measured: the speed today', `GPS stations give about ${num(x.speed_mm_yr)} mm a year here. Other models give up to ${num(x.speed_range_mm_yr[1])}.`],
              ['#0E6BA8', "Model: today's shape of the plate", 'From a USGS model built on many earthquakes. It can be off by about 20 km.'],
              ['#D97706', 'Good evidence: when the volcanoes stopped and returned', 'Rocks were dated in laboratories. The silence began about 6 million years ago. One study finds the first new volcanoes at 3.8 and 3.5 million years ago, a newer one at 2.1. We let the plate drop between 4 and 2. Few rocks from just south of Pereira have been dated, so details there are less certain.'],
              ['#9B2819', 'Disputed: when Panamá joined', 'The studies we follow say before 12 million years ago. Others date the last closing of the sea between the Americas to about 3 million years ago.'],
              ['#8A5A2B', 'Simplified: the past', 'The past speeds come from magnetic stripes on the sea floor. They are averages over long steps, so the jumps look sharper than they were. The coast and the continents are drawn as they are today, so you can find your way. For the flat plate we use the shape it has farther north today.'],
              ['#8A5A2B', 'Simplified: how the Andes grow', "That they grew in this time is agreed. How high each range stood at each moment is not something we could look up, so every mountain simply grows from about a third of today's height."],
              ['#8A5A2B', 'Drawn as an idea: the magma', 'Melted rock forms above the sinking plate and rises to the volcanoes. Its real paths under these volcanoes are not known to us. The chamber and the pipes are only there to show the way.'],
              ['#64748B', 'Drawn for the eye: stripes, lid, colours and mountains', `The stripes are paint, there only so you can see the movement. The land does not really lift. Mountains are drawn ${RELIEF} times taller than they are, and the volcano cones are larger than life. Paler cones stand for old volcanoes whose exact places are not given. On the planet the crust is drawn thicker than it is. The tear is drawn as a clean cut at 5 degrees north. The real one is rougher, and its place can be off by tens of kilometres.`],
              ['#4F46E5', 'Extrapolated: the future', 'We simply let today\'s movement run on. Over millions of years the speed, the direction and the shape can all change.'],
            ]
          : [
              ['#0F766E', 'Medido: la velocidad de hoy', `Las estaciones GPS dan aquí unos ${num(x.speed_mm_yr)} mm por año. Otros modelos dan hasta ${num(x.speed_range_mm_yr[1])}.`],
              ['#0E6BA8', 'Modelo: la forma actual de la placa', 'Viene de un modelo del USGS hecho con muchos sismos. Puede variar unos 20 km.'],
              ['#D97706', 'Buena evidencia: cuándo se apagaron y volvieron los volcanes', 'Las rocas se fecharon en laboratorio. El silencio empezó hace unos 6 millones de años. Un estudio encuentra los primeros volcanes nuevos hace 3,8 y 3,5 millones de años; uno más reciente, hace 2,1. Hacemos caer la placa entre hace 4 y 2. Se han fechado pocas rocas justo al sur de Pereira, así que allí los detalles son menos seguros.'],
              ['#9B2819', 'En discusión: cuándo se unió Panamá', 'Los estudios que seguimos dicen que antes de hace 12 millones de años. Otros ubican el último cierre del mar entre las Américas hace unos 3 millones de años.'],
              ['#8A5A2B', 'Simplificado: el pasado', 'Las velocidades del pasado vienen de franjas magnéticas del fondo del mar. Son promedios de etapas largas, así que los saltos parecen más bruscos de lo que fueron. La costa y los continentes se dibujan como son hoy, para que te ubiques. Para la placa plana usamos la forma que hoy tiene más al norte.'],
              ['#8A5A2B', 'Simplificado: cómo crecen los Andes', 'Que crecieron en este tiempo es algo aceptado. No pudimos consultar qué altura tenía cada cordillera en cada momento, así que todas crecen de forma pareja desde un tercio de la altura de hoy.'],
              ['#8A5A2B', 'Dibujado como idea: el magma', 'La roca fundida se forma encima de la placa que se hunde y sube a los volcanes. No conocemos sus caminos reales bajo estos volcanes. La cámara y los conductos solo muestran la idea.'],
              ['#64748B', 'Dibujado para el ojo: franjas, tapa, colores y montañas', `Las franjas son pintura, solo están para que se vea el movimiento. La tierra no se levanta de verdad. Las montañas se dibujan ${RELIEF} veces más altas y los conos de los volcanes son más grandes que en la realidad. Los conos más claros son volcanes antiguos cuya posición exacta no se da. En el planeta, la corteza se dibuja más gruesa de lo que es. El desgarre se dibuja como un corte limpio a 5 grados norte. El real es más irregular y puede estar corrido decenas de kilómetros.`],
              ['#4F46E5', 'Extrapolado: el futuro', 'Solo dejamos correr el movimiento de hoy. En millones de años pueden cambiar la velocidad, la dirección y la forma.'],
            ]}
      />

      <TechDetails title={en ? 'Technical details and studies' : 'Detalles técnicos y estudios'}>
        <p>
          {en
            ? `Past speed: Nazca against South America at ${x.cut_lat.here}° N on the trench, calculated from the stage rotations in Table 2 of Wilson & DeMets (2025). They find that the plate slowed by about 30 mm/yr in the north 5.9 million years ago and link this to the flat plate under northern Colombia. Speed today and in the future: ${num(x.speed_mm_yr, 1)} mm/yr towards N${x.bearing_deg}°E, Nazca against the North Andean Block at 4° N, 78° W (Mora-Páez et al. 2019, in Sagiya & Mora-Páez 2020). Eastward part ${num(x.east_mm_yr, 1)} mm/yr. Plate shape: top of Slab2 at ${x.cut_lat.here}° N, used for everything south of 5° N and hung from the trench at each latitude, true scale, plate drawn ${Math.round(thick)} km thick. The flat stage uses the Slab2 profile at ${x.cut_lat.north}° N as a stand-in, blended in from 9 to 6 and, south of the tear only, out from 4 to 2 million years ago. Relief: Terrarium elevation tiles, about 5.5 km apart. World outlines: Natural Earth.`
            : `Velocidad en el pasado: Nazca respecto a Suramérica en la fosa a ${num(x.cut_lat.here, 2)}° N, calculada con las rotaciones por etapas de la Tabla 2 de Wilson y DeMets (2025). Ellos encuentran que la placa frenó unos 30 mm/año en el norte hace 5,9 millones de años y lo relacionan con la placa plana bajo el norte de Colombia. Velocidad de hoy y del futuro: ${num(x.speed_mm_yr, 1)} mm/año hacia N${x.bearing_deg}°E, Nazca respecto al Bloque Norandino en 4° N, 78° O (Mora-Páez et al. 2019, en Sagiya y Mora-Páez 2020). Parte hacia el este: ${num(x.east_mm_yr, 1)} mm/año. Forma de la placa: techo de Slab2 a ${num(x.cut_lat.here, 2)}° N, usado para todo lo que está al sur de 5° N y colgado de la fosa en cada latitud, a escala real, con la placa dibujada de ${Math.round(thick)} km de espesor. La etapa plana usa el perfil de Slab2 a ${num(x.cut_lat.north, 1)}° N como sustituto, mezclado entre hace 9 y 6 millones de años y, solo al sur del desgarre, retirado entre hace 4 y 2. Relieve: teselas de elevación Terrarium, cada 5,5 km aproximadamente. Contornos del mundo: Natural Earth.`}
        </p>
        <p>
          {en
            ? `The rock of 2026: the USGS starting point lies ${num(d.inside_km)} km inside the plate, ${num(d.sunk_km)} km along it from the trench. With the past speeds that took ${num(d.rock_in_trench_ma, 1)} million years, or ${num(d.rock_in_trench_late_ma, 1)} if the northern Andes always drifted away as they do today (SRC-047). At today's slower speed it would have been ${num(d.sunk_km / x.east_mm_yr, 1)}. Malpelo: ${num(d.malpelo_km)} km to the trench along the direction of travel.`
            : `La roca de 2026: el punto de inicio del USGS está ${num(d.inside_km)} km dentro de la placa y a ${num(d.sunk_km)} km de la fosa a lo largo de ella. Con las velocidades del pasado tardó ${num(d.rock_in_trench_ma, 1)} millones de años, o ${num(d.rock_in_trench_late_ma, 1)} si los Andes del norte siempre se alejaron como hoy (SRC-047). A la velocidad de hoy, más lenta, serían ${num(d.sunk_km / x.east_mm_yr, 1)}. Malpelo: ${num(d.malpelo_km)} km hasta la fosa en la dirección del movimiento.`}
        </p>
        <p>
          {en
            ? 'Volcanoes: Wagner et al. (2017) compiled about 125 rock ages. They find a nearly continuous arc from 1.5° to 7° N between 14 and 9 million years ago, a shorter and weaker one until 6, none north of 3° N from 5.9 to 4, first returns at 3.8 and 3.5, and the whole modern arc from 3. Between 3° and 4.5° N the gap before 6 may only reflect missing samples. They propose that the plate tore along the Sandra Ridge, an extinct spreading ridge on the sea floor. Ishimwe et al. (2024, conference abstract) date the silence from 6.4 to 2.1. The pale cones show how far the old arc reached, not where each volcano stood. First Ruiz volcano: from about 1.8 million years ago. The Quindío-Risaralda fan under Pereira grew during most of the Pleistocene, which began 2.6 million years ago. Plate split: Lonsdale (2005).'
            : 'Volcanes: Wagner et al. (2017) reunieron unas 125 edades de rocas. Encuentran un arco casi continuo de 1,5° a 7° N entre hace 14 y 9 millones de años, uno más corto y débil hasta los 6, ninguno al norte de 3° N entre 5,9 y 4, los primeros regresos a los 3,8 y 3,5 y todo el arco moderno desde los 3. Entre 3° y 4,5° N, el vacío anterior a los 6 puede deberse solo a falta de muestras. Proponen que la placa se rasgó por la dorsal de Sandra, una dorsal extinta del fondo del mar. Ishimwe et al. (2024, resumen de congreso) fechan el silencio entre 6,4 y 2,1. Los conos claros muestran hasta dónde llegaba el arco antiguo, no dónde estaba cada volcán. Primer volcán Ruiz: desde hace unos 1,8 millones de años. El abanico Quindío-Risaralda bajo Pereira creció durante casi todo el Pleistoceno, que empezó hace 2,6 millones de años. División de la placa: Lonsdale (2005).'}
        </p>
      </TechDetails>
      </ChapterFold>
    </div>
  );
};
