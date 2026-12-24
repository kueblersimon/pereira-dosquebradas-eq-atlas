import React, { useMemo, useState } from 'react';
import { Pause, Play, ShieldCheck } from 'lucide-react';
import { useAtlas } from '../context/AppContext';
import { UI_TEXT } from '../i18n/translations';
import { prefersReducedMotion, useClock } from '../lib/hooks';
import { FIRST, LAST, RELIEF, autoLift, buildDrift, drawDrift, drawLand, driftHome, speedAt } from '../lib/drift3d';
import type { View3D } from '../lib/block3d';
import { Answer, HowSure, TechDetails } from './Plain';
import { Stage3D, useBaked, type Limits } from './Stage3D';

const SPEED = 1.8;
const LIMITS: Limits = { yaw: [-62, 40], pitch: [6, 82], zoom: [0.7, 3] };

/** The plates at time T, in million years from today. `lift` 0 to 1 raises the land to show what is below. */
export const DriftStage: React.FC<{ T: number; lift: number; className?: string }> = ({ T, lift, className }) => {
  const { data, lang } = useAtlas();
  const baked = useBaked();
  const scene = useMemo(() => (data ? buildDrift(data) : null), [data]);
  const en = lang === 'en';
  if (!scene) return null;
  return (
    <Stage3D<View3D>
      className={`drift-stage ${className ?? ''}`}
      home={driftHome}
      limits={LIMITS}
      label={en ? `3D block, ${whenText(T, en)}: the Nazca plate slides east and sinks under South America. Arrow keys turn it, plus and minus zoom.` : `Bloque 3D, ${whenText(T, en)}: la placa de Nazca se mueve al este y se hunde bajo Suramérica. Las flechas lo giran; más y menos acercan y alejan.`}
      draw={(ctx, { W, H, view, dpr }) => {
        const land = baked(`${view.yaw},${view.pitch},${view.zoom}`, W, H, dpr, (c) => drawLand(c, scene, view, W, H));
        drawDrift(ctx, scene, { view, W, H, T, lift, land, en });
      }}
    />
  );
};

export function whenText(T: number, en: boolean) {
  const age = Math.abs(T);
  const num = (v: number, digits = 0) => v.toLocaleString(en ? 'en-US' : 'es-CO', { maximumFractionDigits: digits });
  if (age < 0.05) return en ? 'Today' : 'Hoy';
  if (T < 0) return en ? `${num(age, age < 10 ? 1 : 0)} million years ago` : `Hace ${num(age, age < 10 ? 1 : 0)} millones de años`;
  return en ? `In ${num(age, 1)} million years` : `En ${num(age, 1)} millones de años`;
}

export const PlateDrift: React.FC = () => {
  const { data, lang, openVerifySources } = useAtlas();
  const clock = useClock(LAST - FIRST, SPEED, { initial: prefersReducedMotion() ? -FIRST : 0 });
  const [open, setOpen] = useState<boolean | null>(null);
  const en = lang === 'en';
  const T = clock.t + FIRST;
  if (!data) return null;
  const x = data.tectonics;
  const d = x.derived;
  const thick = data.underground.plate.at_start.thickness_km;
  const lift = open === null ? autoLift(T) : open ? 1 : 0;
  const age = Math.abs(T);
  const num = (v: number, digits = 0) => v.toLocaleString(en ? 'en-US' : 'es-CO', { maximumFractionDigits: digits });
  const when = whenText(T, en);
  const tag = age < 0.05
    ? { c: '#0F766E', t: en ? 'From measurements and models' : 'Con mediciones y modelos' }
    : T < 0
      ? { c: '#8A5A2B', t: en ? 'Simplified reconstruction' : 'Reconstrucción simplificada' }
      : { c: '#4F46E5', t: en ? 'Extrapolation: if nothing changes' : 'Extrapolación: si nada cambia' };

  const life = (x.speed_mm_yr * 75) / 1000;
  const chapters: Array<[number, number, string, string]> = en
    ? [
        [-25, -23, 'A new plate is born', 'About 23 million years ago a giant ocean plate splits. One piece becomes the Nazca plate.'],
        [-14, -12, 'Volcanoes line the mountains', 'The plate sinks steeply. In the north, a block with Panamá joins South America.'],
        [-9, -6, 'The plate slides in flat', 'It stays close under the continent. About 6 million years ago the volcanoes here fall silent and the plate slows down.'],
        [-4, -3.8, 'The plate tears', 'South of the tear it starts to sink steeply again. The first volcanoes return.'],
        [-3.5, -d.rock_in_trench_ma, 'The rock of 2026 goes under', 'About 3 to 4 million years ago, the rock that later broke slips into the trench.'],
        [-2, -1.5, 'Volcanoes build the land', 'Their mudflows pile up and form the ground under Pereira.'],
        [0, 0, '10 August 2026', `The rock is now ${x.start.depth_km} km down. It breaks.`],
        [0.1, LAST, 'If it goes on like this', `In about ${Math.round(d.malpelo_in_ma)} million years Malpelo island reaches the trench. More earthquakes will come. Nobody can say when.`],
      ]
    : [
        [-25, -23, 'Nace una nueva placa', 'Hace unos 23 millones de años se parte una placa oceánica gigante. Un pedazo pasa a ser la placa de Nazca.'],
        [-14, -12, 'Volcanes a lo largo de la cordillera', 'La placa se hunde con fuerza. En el norte, un bloque con Panamá se une a Suramérica.'],
        [-9, -6, 'La placa entra casi plana', 'Se queda pegada bajo el continente. Hace unos 6 millones de años los volcanes de aquí se apagan y la placa frena.'],
        [-4, -3.8, 'La placa se rasga', 'Al sur del desgarre empieza a hundirse con fuerza otra vez. Regresan los primeros volcanes.'],
        [-3.5, -d.rock_in_trench_ma, 'La roca de 2026 entra', 'Hace unos 3 a 4 millones de años, la roca que después se rompió entra en la fosa.'],
        [-2, -1.5, 'Los volcanes forman el terreno', 'Sus flujos de lodo se acumulan y forman el suelo bajo Pereira.'],
        [0, 0, '10 de agosto de 2026', `La roca está ahora a ${x.start.depth_km} km de profundidad. Se rompe.`],
        [0.1, LAST, 'Si todo sigue igual', `En unos ${Math.round(d.malpelo_in_ma)} millones de años la isla Malpelo llega a la fosa. Vendrán más sismos. Nadie puede decir cuándo.`],
      ];
  const [today, future] = [6, 7];
  const now = age < 0.05 ? today : T > 0 ? future : T < -14 ? 0 : T < -9 ? 1 : T < -4 ? 2 : T < -3.6 ? 3 : T < -2 ? 4 : 5;

  return (
    <section className="card illo" id="plate-drift">
      <div className="card-header">
        <div>
          <h2 className="card-title">{en ? 'The slow collision behind it' : 'El choque lento que hay detrás'}</h2>
          <p className="card-subtitle">{en ? 'Follow the stripes: they are painted on the sea floor and ride down with it. Drag to turn.' : 'Sigue las franjas: están pintadas en el fondo del mar y bajan con él. Arrastra para girar.'}</p>
        </div>
        <button type="button" className="verify-btn" onClick={() => openVerifySources([...x.source_ids, 'SRC-024'])}>
          <ShieldCheck size={12} /> {UI_TEXT[lang].verifySource}
        </button>
      </div>

      <div className="illo-split wide">
        <div ref={clock.ref} style={{ minWidth: 0 }}>
          <DriftStage T={T} lift={lift} />
          <div className="illo-controls under-stage">
            <button type="button" className="btn-primary" onClick={clock.toggle}>
              {clock.playing ? <Pause size={15} /> : <Play size={15} />}
              {clock.playing ? (en ? 'Pause' : 'Pausa') : clock.t >= LAST - FIRST ? (en ? 'Play again' : 'Repetir') : en ? 'Play' : 'Reproducir'}
            </button>
            <input type="range" min={0} max={LAST - FIRST} step={0.1} value={clock.t} onChange={(e) => clock.seek(Number(e.target.value))} aria-label={en ? 'Millions of years' : 'Millones de años'} aria-valuetext={when} />
            <button type="button" className={`btn-outline ${lift > 0.5 ? 'active' : ''}`} aria-pressed={lift > 0.5} onClick={() => setOpen(!(lift > 0.5))}>
              {lift > 0.5 ? (en ? 'Lower the land' : 'Bajar la tierra') : en ? 'Lift the land' : 'Levantar la tierra'}
            </button>
          </div>
        </div>

        <div className="illo-side">
          <div>
            <div className="drift-when" aria-live="off">{when}</div>
            <p className="drift-speed"><span className="drift-tag" style={{ color: tag.c }}>{tag.t}</span> {en ? 'Plate speed' : 'Velocidad de la placa'}: <strong>{num(speedAt(x, T), 0)} {en ? 'cm a year' : 'cm por año'}</strong></p>
          </div>
          <ol className="illo-steps">
            {chapters.map(([from, at, title, text], i) => (
              <li key={title} className={i === now ? 'on' : ''}>
                <button type="button" onClick={() => { setOpen(null); clock.seek((i === 0 ? from + 0.5 : i === future ? d.malpelo_in_ma - 0.4 : at) - FIRST); }}>
                  <i style={{ background: i === today ? '#C83E2B' : i === future ? '#4F46E5' : '#8A5A2B' }} />
                  <span>
                    <strong>{title}</strong>
                    {i === now && <span>{text}</span>}
                  </span>
                </button>
              </li>
            ))}
          </ol>
        </div>
      </div>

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
              ['#8A5A2B', 'Simplified: the past', 'The past speeds come from magnetic stripes on the sea floor. They are averages over long steps, so the jumps look sharper than they were. The coast and the mountains are drawn as they are today, because they are only there to help you find your way. In reality the Andes grew during this time. For the flat plate we use the shape it has farther north today.'],
              ['#64748B', 'Drawn for the eye: stripes, lid and mountains', `The stripes are paint, there only so you can see the movement. The land does not really lift. Mountains are drawn ${RELIEF} times taller than they are, volcanoes are symbols. The tear is drawn as a clean cut at 5 degrees north. The real one is rougher, and its place can be off by tens of kilometres.`],
              ['#4F46E5', 'Extrapolated: the future', 'We simply let today\'s movement run on. Over millions of years the speed, the direction and the shape can all change.'],
            ]
          : [
              ['#0F766E', 'Medido: la velocidad de hoy', `Las estaciones GPS dan aquí unos ${num(x.speed_mm_yr)} mm por año. Otros modelos dan hasta ${num(x.speed_range_mm_yr[1])}.`],
              ['#0E6BA8', 'Modelo: la forma actual de la placa', 'Viene de un modelo del USGS hecho con muchos sismos. Puede variar unos 20 km.'],
              ['#D97706', 'Buena evidencia: cuándo se apagaron y volvieron los volcanes', 'Las rocas se fecharon en laboratorio. El silencio empezó hace unos 6 millones de años. Un estudio encuentra los primeros volcanes nuevos hace 3,8 y 3,5 millones de años; uno más reciente, hace 2,1. Hacemos caer la placa entre hace 4 y 2. Se han fechado pocas rocas justo al sur de Pereira, así que allí los detalles son menos seguros.'],
              ['#9B2819', 'En discusión: cuándo se unió Panamá', 'Los estudios que seguimos dicen que antes de hace 12 millones de años. Otros ubican el último cierre del mar entre las Américas hace unos 3 millones de años.'],
              ['#8A5A2B', 'Simplificado: el pasado', 'Las velocidades del pasado vienen de franjas magnéticas del fondo del mar. Son promedios de etapas largas, así que los saltos parecen más bruscos de lo que fueron. La costa y las montañas se dibujan como son hoy, porque solo sirven para ubicarse. En realidad los Andes crecieron durante este tiempo. Para la placa plana usamos la forma que hoy tiene más al norte.'],
              ['#64748B', 'Dibujado para el ojo: franjas, tapa y montañas', `Las franjas son pintura, solo están para que se vea el movimiento. La tierra no se levanta de verdad. Las montañas se dibujan ${RELIEF} veces más altas y los volcanes son símbolos. El desgarre se dibuja como un corte limpio a 5 grados norte. El real es más irregular y puede estar corrido decenas de kilómetros.`],
              ['#4F46E5', 'Extrapolado: el futuro', 'Solo dejamos correr el movimiento de hoy. En millones de años pueden cambiar la velocidad, la dirección y la forma.'],
            ]}
      />

      <TechDetails title={en ? 'Technical details and studies' : 'Detalles técnicos y estudios'}>
        <p>
          {en
            ? `Past speed: Nazca against South America at ${x.cut_lat.here}° N on the trench, calculated from the stage rotations in Table 2 of Wilson & DeMets (2025). They find that the plate slowed by about 30 mm/yr in the north 5.9 million years ago and link this to the flat plate under northern Colombia. Speed today and in the future: ${num(x.speed_mm_yr, 1)} mm/yr towards N${x.bearing_deg}°E, Nazca against the North Andean Block at 4° N, 78° W (Mora-Páez et al. 2019, in Sagiya & Mora-Páez 2020). Eastward part ${num(x.east_mm_yr, 1)} mm/yr. Plate shape: top of Slab2 at ${x.cut_lat.here}° N, used for everything south of 5° N and hung from the trench at each latitude, true scale, plate drawn ${Math.round(thick)} km thick. The flat stage uses the Slab2 profile at ${x.cut_lat.north}° N as a stand-in, blended in from 9 to 6 and, south of the tear only, out from 4 to 2 million years ago. Relief: Terrarium elevation tiles, about 9 km apart.`
            : `Velocidad en el pasado: Nazca respecto a Suramérica en la fosa a ${num(x.cut_lat.here, 2)}° N, calculada con las rotaciones por etapas de la Tabla 2 de Wilson y DeMets (2025). Ellos encuentran que la placa frenó unos 30 mm/año en el norte hace 5,9 millones de años y lo relacionan con la placa plana bajo el norte de Colombia. Velocidad de hoy y del futuro: ${num(x.speed_mm_yr, 1)} mm/año hacia N${x.bearing_deg}°E, Nazca respecto al Bloque Norandino en 4° N, 78° O (Mora-Páez et al. 2019, en Sagiya y Mora-Páez 2020). Parte hacia el este: ${num(x.east_mm_yr, 1)} mm/año. Forma de la placa: techo de Slab2 a ${num(x.cut_lat.here, 2)}° N, usado para todo lo que está al sur de 5° N y colgado de la fosa en cada latitud, a escala real, con la placa dibujada de ${Math.round(thick)} km de espesor. La etapa plana usa el perfil de Slab2 a ${num(x.cut_lat.north, 1)}° N como sustituto, mezclado entre hace 9 y 6 millones de años y, solo al sur del desgarre, retirado entre hace 4 y 2. Relieve: teselas de elevación Terrarium, cada 9 km aproximadamente.`}
        </p>
        <p>
          {en
            ? `The rock of 2026: the USGS starting point lies ${num(d.inside_km)} km inside the plate, ${num(d.sunk_km)} km along it from the trench. With the past speeds that took ${num(d.rock_in_trench_ma, 1)} million years, or ${num(d.rock_in_trench_late_ma, 1)} if the northern Andes always drifted away as they do today (SRC-047). At today's slower speed it would have been ${num(d.sunk_km / x.east_mm_yr, 1)}. Malpelo: ${num(d.malpelo_km)} km to the trench along the direction of travel.`
            : `La roca de 2026: el punto de inicio del USGS está ${num(d.inside_km)} km dentro de la placa y a ${num(d.sunk_km)} km de la fosa a lo largo de ella. Con las velocidades del pasado tardó ${num(d.rock_in_trench_ma, 1)} millones de años, o ${num(d.rock_in_trench_late_ma, 1)} si los Andes del norte siempre se alejaron como hoy (SRC-047). A la velocidad de hoy, más lenta, serían ${num(d.sunk_km / x.east_mm_yr, 1)}. Malpelo: ${num(d.malpelo_km)} km hasta la fosa en la dirección del movimiento.`}
        </p>
        <p>
          {en
            ? 'Volcanoes: Wagner et al. (2017) compiled about 125 rock ages. They find a nearly continuous arc from 1.5° to 7° N between 14 and 9 million years ago, a shorter and weaker one until 6, none north of 3° N from 5.9 to 4, first returns at 3.8 and 3.5, and the whole modern arc from 3. Between 3° and 4.5° N the gap before 6 may only reflect missing samples. They propose that the plate tore along the Sandra Ridge, an extinct spreading ridge on the sea floor. Ishimwe et al. (2024, conference abstract) date the silence from 6.4 to 2.1. The dashed triangles show how far the old arc reached, not where each volcano stood. First Ruiz volcano: from about 1.8 million years ago. The Quindío-Risaralda fan under Pereira grew during most of the Pleistocene, which began 2.6 million years ago. Plate split: Lonsdale (2005).'
            : 'Volcanes: Wagner et al. (2017) reunieron unas 125 edades de rocas. Encuentran un arco casi continuo de 1,5° a 7° N entre hace 14 y 9 millones de años, uno más corto y débil hasta los 6, ninguno al norte de 3° N entre 5,9 y 4, los primeros regresos a los 3,8 y 3,5 y todo el arco moderno desde los 3. Entre 3° y 4,5° N, el vacío anterior a los 6 puede deberse solo a falta de muestras. Proponen que la placa se rasgó por la dorsal de Sandra, una dorsal extinta del fondo del mar. Ishimwe et al. (2024, resumen de congreso) fechan el silencio entre 6,4 y 2,1. Los triángulos discontinuos muestran hasta dónde llegaba el arco antiguo, no dónde estaba cada volcán. Primer volcán Ruiz: desde hace unos 1,8 millones de años. El abanico Quindío-Risaralda bajo Pereira creció durante casi todo el Pleistoceno, que empezó hace 2,6 millones de años. División de la placa: Lonsdale (2005).'}
        </p>
      </TechDetails>
    </section>
  );
};
