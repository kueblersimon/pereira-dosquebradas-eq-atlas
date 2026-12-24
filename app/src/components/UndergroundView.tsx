import React, { useMemo, useState } from 'react';
import { Layers, X } from 'lucide-react';
import { useAtlas } from '../context/AppContext';
import { prefersReducedMotion, useClock } from '../lib/hooks';
import { P_SPEED_KM_S, S_SPEED_KM_S, arrival } from '../lib/waves';
import { GUESSED_DEPTH_KM, CLOUD_KM, COLORS, KX, KY, SLIP_RAMP, TEAR_LAT, buildScene, drawScene, pick, type LayerId, type Surface } from '../lib/block3d';
import { buildTour3d } from '../lib/tour3d';
import { ClockBar } from './ClockBar';
import { Answer, ChapterFold, HowSure, More, TechDetails } from './Plain';
import { Key, Stage3D, type Limits } from './Stage3D';

const END_S = 90;
const SPEED = 5;
const LAYER_IDS: LayerId[] = ['waves', 'break', 'cloud', 'plane2', 'plate', 'tear', 'before', 'after', 'faults', 'sgc', 'crust', 'names'];
const only = (ids: LayerId[]) => Object.fromEntries(LAYER_IDS.map((id) => [id, ids.includes(id)])) as Record<LayerId, boolean>;
const LIMITS: Limits = { zoom: [0.5, 40], box: [[-120, 120], [-100, 100], [-150, 20]] };
const PLATE = 'linear-gradient(90deg, #6E5F55 50%, #A39588 50%)';

type Picked = NonNullable<ReturnType<typeof pick>>;

export const UndergroundView: React.FC = () => {
  const { data, lang } = useAtlas();
  const clock = useClock(END_S, SPEED);
  const [on, setOn] = useState(() => only(['waves', 'break', 'crust']));
  const [surface, setSurface] = useState<Surface>('plain');
  const [panel, setPanel] = useState(false);
  const [step, setStep] = useState(0);
  const [picked, setPicked] = useState<Picked | null>(null);
  const en = lang === 'en';
  const u = data?.underground;
  const scene = useMemo(() => (data ? buildScene(data) : null), [data]);
  const tour = useMemo(() => (u ? buildTour3d(u, lang) : []), [u, lang]);
  if (!data || !u || !scene) return null;
  const second = Math.round(clock.t * 5) / 5;
  const goTo = (i: number) => {
    setPicked(null);
    setStep(i);
    const s = tour[i];
    setOn(only(s.layers));
    setSurface(s.surface);
    setPanel(false);
    if (s.play && !prefersReducedMotion()) clock.play(s.clock);
    else clock.seek(s.still ?? s.clock);
  };
  const m = u.model;
  const top = u.plate.at_start;
  const share = Math.floor(m.main_band_share * 100);
  const apart = Math.round(Math.hypot((u.origin.lon - m.lon) * KX, (u.origin.lat - m.lat) * KY));
  const tearKm = Math.round(Math.abs(TEAR_LAT - u.origin.lat) * KY);
  const tilts = scene.faults.map((f) => f.props);
  const need = tilts.map((p) => Number(p.needed_dip_deg));
  const before = u.quakes.filter((q) => q.date < u.event_date).length;
  const later = u.quakes.length - before;
  const twin = u.quakes.find((q) => q.date === '1979-11-23');
  const armenia = u.quakes.find((q) => q.date === '1999-01-25' && q.mag >= 6);
  const depth = Math.round(u.origin.depth_km);
  const ev = data.eventSummary;
  const hypo = ev.distance_to_pereira.hypocentral_km;
  const [tP, tS] = [P_SPEED_KM_S, S_SPEED_KM_S].map((v) => Math.round(arrival(hypo, v)));
  const num = (v: number) => (en ? String(v) : String(v).replace('.', ','));

  const KIND = {
    measured: { c: '#0F766E', en: 'measured', es: 'medido' },
    mapped: { c: '#9B2819', en: 'from maps, rough', es: 'de mapas, aproximado' },
    model: { c: '#B45309', en: 'computer model', es: 'modelo de computadora' },
    calc: { c: '#0E6BA8', en: 'calculated', es: 'calculado' },
    idea: { c: '#4F46E5', en: 'our extrapolation', es: 'extrapolación nuestra' },
    study: { c: '#4F46E5', en: 'idea from two studies', es: 'idea de dos estudios' },
  };
  const dash = (c: string) => ({ height: 0, borderRadius: 0, borderTop: `3px dashed ${c}` });
  const layerRows: Array<{ head: string; rows: Array<[LayerId, React.CSSProperties, string, keyof typeof KIND]> }> = [
    {
      head: en ? 'The earthquake' : 'El sismo',
      rows: [
        ['break', { background: `linear-gradient(90deg, ${[...SLIP_RAMP].reverse().map(([, c]) => c).join(',')})` }, en ? 'The break' : 'La ruptura', 'model'],
        ['waves', { background: `linear-gradient(90deg, ${COLORS.p} 50%, ${COLORS.s} 50%)` }, en ? 'Waves in all directions' : 'Ondas en todas las direcciones', 'calc'],
        ['cloud', { background: 'rgba(228,99,58,0.4)', borderRadius: '50%' }, en ? `The break in 3D, ${CLOUD_KM} km around` : `La ruptura en 3D, ${CLOUD_KM} km alrededor`, 'idea'],
        ['plane2', dash('#B45309'), en ? 'Second sheet that also fits' : 'Segunda lámina que también encaja', 'model'],
        ['after', { background: COLORS.after, borderRadius: '50%' }, en ? `${later} earthquakes since then` : `${later} sismos posteriores`, 'measured'],
        ['before', { background: COLORS.before, borderRadius: '50%' }, en ? `${before} earlier earthquakes` : `${before} sismos anteriores`, 'measured'],
      ],
    },
    {
      head: en ? 'Inside the Earth' : 'Dentro de la Tierra',
      rows: [
        ['plate', { background: PLATE }, en ? 'Sinking plate' : 'Placa que se hunde', 'model'],
        ['tear', dash(COLORS.tear), en ? 'Possible tear in the plate' : 'Posible desgarre de la placa', 'study'],
        ['crust', { background: 'rgba(138,112,84,0.45)' }, en ? 'Base of the crust' : 'Base de la corteza', 'model'],
      ],
    },
    {
      head: en ? 'On the surface' : 'En la superficie',
      rows: [
        ['faults', { background: COLORS.fault }, en ? 'Active faults' : 'Fallas activas', 'mapped'],
        ['sgc', { height: 2, background: COLORS.sgc }, en ? 'Other faults on the national map' : 'Otras fallas del mapa nacional', 'mapped'],
        ['names', { background: '#3E4A59', borderRadius: '50%' }, en ? 'Place names' : 'Nombres de lugares', 'mapped'],
      ],
    },
  ];
  const flip = (id: LayerId) => {
    setOn((o) => ({ ...o, [id]: !o[id] }));
  };
  const s = tour[step];
  const pickedText = picked?.quake
    ? [
        `${en ? 'Magnitude' : 'Magnitud'} ${num(picked.quake.mag)}`,
        `${new Date(`${picked.quake.date}T12:00:00Z`).toLocaleDateString(en ? 'en-GB' : 'es-CO', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })}, ${picked.quake.p[2]} km ${en ? 'down. The position can be 10 km or more off.' : 'de profundidad. La posición puede variar 10 km o más.'}`,
      ]
    : picked?.fault
      ? [
          String(en ? picked.fault.name : picked.fault.name_es),
          picked.fault.dip_deg == null
            ? picked.fault.report_dip_deg == null
              ? en ? 'Active fault. Nobody knows for sure which way it leans, so we draw only the line.' : 'Falla activa. No se sabe con certeza hacia dónde se inclina, así que solo dibujamos la línea.'
              : en ? `Active fault. Tilt in a USGS report: ${picked.fault.report_tilt_en}. Its depth is not recorded, so the dashed sheet stops at ${GUESSED_DEPTH_KM} km by our choice.` : `Falla activa. Inclinación según un informe del USGS: ${picked.fault.report_tilt_es}. No hay registro de su profundidad, así que la lámina punteada termina a ${GUESSED_DEPTH_KM} km por decisión nuestra.`
            : `${en ? `Active fault, recorded down to ${picked.fault.lower_depth_km} km.` : `Falla activa, registrada hasta ${num(Number(picked.fault.lower_depth_km))} km de profundidad.`}${
                picked.fault.report_dip_dir ? (en ? ' Sources disagree on which way it leans. We draw it leaning east.' : ' Las fuentes no coinciden en hacia dónde se inclina. La dibujamos hacia el este.') : ''
              }`,
        ]
      : null;

  const sure: Array<[string, string, string]> = en
    ? [
        ['#0F766E', 'Well measured: hills and valleys', 'From satellite and radar height data. They are drawn 3 times taller than they are.'],
        ['#0F766E', 'Certain: it was deep', `The exact number is not. The US Geological Survey (USGS) says ${depth} km, with an error of about ${u.origin.vertical_error_km} km. The Colombian survey (SGC) says 96 to 103 km. We draw the USGS point.`],
        ['#0E6BA8', 'Very likely: it broke inside the sinking plate', 'Not in a fault near the surface. USGS says "likely".'],
        ['#D97706', 'Models that can be wrong: the plate and the break', `The sinking plate can be off by about ${top.uncertainty_km} km, and single dots by 10 km or more. The same goes for the shape, direction and timing of the break. A computer worked those out from distant stations. USGS says a second plane at another angle also fits, and its two starting points lie ${apart} km apart.`],
        ['#9B2819', 'Rough: surface rocks and fault lines', 'They come from countrywide maps and can be off by hundreds of metres or more. Only three of the seven active faults have both a tilt and a depth on record. For two of those, Armenia and Montenegro, sources disagree on which way they lean.'],
        ['#4F46E5', 'Our own addition: the dashed fault sheets', `An older USGS report gives an average tilt for the Garrapatas and Romeral faults, but no depth. We stop the sheets at ${GUESSED_DEPTH_KM} km. That number is our choice and only shows which way they lean.`],
        ['#4F46E5', 'Our own addition: the soft cloud', `It reaches ${CLOUD_KM} km around the patches that slid 1 metre or more. We chose that distance because positions down there can be off by about as much. It is not a measurement.`],
      ]
    : [
        ['#0F766E', 'Bien medido: montañas y valles', 'Vienen de datos de altura de satélite y radar. Se dibujan 3 veces más altas de lo que son.'],
        ['#0F766E', 'Seguro: fue profundo', `El número exacto no lo es. El Servicio Geológico de EE. UU. (USGS) dice ${depth} km, con un error de unos ${num(u.origin.vertical_error_km)} km. El Servicio Geológico Colombiano (SGC) dice entre 96 y 103 km. Dibujamos el punto del USGS.`],
        ['#0E6BA8', 'Muy probable: se rompió dentro de la placa que se hunde', 'No en una falla cercana a la superficie. El USGS dice "probablemente".'],
        ['#D97706', 'Modelos que pueden fallar: la placa y la ruptura', `La placa que se hunde puede variar unos ${top.uncertainty_km} km, y cada punto 10 km o más. También la forma, la dirección y los tiempos de la ruptura: una computadora los calculó con estaciones lejanas. El USGS dice que también encaja un segundo plano con otro ángulo, y sus dos puntos de inicio están a ${apart} km entre sí.`],
        ['#9B2819', 'Aproximado: rocas de la superficie y líneas de falla', 'Vienen de mapas de todo el país y pueden variar cientos de metros o más. Solo tres de las siete fallas activas tienen inclinación y profundidad registradas. En dos de ellas, Armenia y Montenegro, las fuentes no coinciden en hacia dónde se inclinan.'],
        ['#4F46E5', 'Añadido nuestro: las láminas de falla punteadas', `Un informe antiguo del USGS da una inclinación media para las fallas Garrapatas y Romeral, pero no la profundidad. Cortamos las láminas a ${GUESSED_DEPTH_KM} km. Ese número es decisión nuestra y solo muestra hacia dónde se inclinan.`],
        ['#4F46E5', 'Añadido nuestro: la nube suave', `Llega a ${CLOUD_KM} km alrededor de las zonas que se deslizaron 1 metro o más. Elegimos esa distancia porque allá abajo las posiciones pueden variar más o menos eso. No es una medición.`],
      ];

  const now = clock.t < 1
    ? en ? 'The rock snaps' : 'La roca se quiebra'
    : `${Math.floor(clock.t)} s: ${clock.t < tP ? (en ? 'nobody in Pereira feels it yet' : 'en Pereira nadie siente nada aún') : clock.t < tS ? (en ? 'the quick wave is there' : 'llega la onda rápida') : en ? 'the strong shaking is there' : 'llega la sacudida fuerte'}`;

  return (
    <div className="illo" ref={clock.ref}>
      <Stage3D
        className="story-stage"
        home={() => s.view}
        homeKey={String(step)}
        limits={LIMITS}
        label={en ? `3D block: the break lies ${m.top_km} to ${m.bottom_km} km below the surface, far under the faults near Pereira.` : `Bloque 3D: la ruptura está entre ${m.top_km} y ${m.bottom_km} km bajo la superficie, muy por debajo de las fallas cercanas a Pereira.`}
        draw={(ctx, f) => drawScene(ctx, scene, { ...f, on, surface, t: second, lang })}
        onTap={(x, y, f) => setPicked(pick(scene, f.view, f.W, f.H, on, x, y))}
        legend={(
          <>
            {on.waves && <Key look={COLORS.p}>{en ? 'quick, weak wave' : 'onda rápida y débil'}</Key>}
            {on.waves && <Key look={COLORS.s}>{en ? 'strong shaking' : 'sacudida fuerte'}</Key>}
            {on.break && <Key look={{ width: 40, background: `linear-gradient(90deg, ${[...SLIP_RAMP].reverse().map(([, c]) => c).join(',')})` }}>{en ? 'the break: slid 0.3 to over 3 m' : 'la ruptura: se deslizó de 0,3 a más de 3 m'}</Key>}
            {on.plate && <Key look={PLATE}>{en ? 'top of the sinking plate' : 'techo de la placa que se hunde'}</Key>}
            {on.after && <Key look={{ background: COLORS.after, borderRadius: '50%' }}>{en ? 'earthquakes since then' : 'sismos posteriores'}</Key>}
            {on.before && <Key look={{ background: COLORS.before, borderRadius: '50%' }}>{en ? 'earlier earthquake, deep' : 'sismo anterior, profundo'}</Key>}
            {on.before && <Key look={{ background: COLORS.beforeShallow, borderRadius: '50%' }}>{en ? 'earlier, less than 60 km deep' : 'anterior, a menos de 60 km'}</Key>}
            {on.faults && <Key look={COLORS.fault}>{en ? 'active fault' : 'falla activa'}</Key>}
            {on.faults && <Key look={{ background: 'rgba(79,70,229,0.13)', border: '1.5px dashed #4F46E5' }}>{en ? 'tilt known, depth is our guess' : 'inclinación conocida, profundidad supuesta'}</Key>}
            {on.faults && <Key look={{ background: '#fff', border: `2px solid ${COLORS.fault}`, borderRadius: '50%' }}>{en ? 'the record ends here' : 'el registro termina aquí'}</Key>}
            {surface === 'rock' && u.groups.map((g) => <Key key={g.id} look={g.color}>{en ? g.en : g.es}</Key>)}
            <Key look={{ background: 'transparent', border: '1.5px dashed #131A22' }}>{en ? 'the piece shown in the next chapter' : 'la parte que muestra el próximo capítulo'}</Key>
          </>
        )}
        dock={(
          <>
            <ClockBar clock={clock} end={END_S} now={now} label={en ? 'Seconds after the start' : 'Segundos después del inicio'} />
            <div className="chip-row block3d-chips" id="ask-3d">
              {tour.map((q, i) => (
                <button key={q.ask} type="button" className={`chip-btn ${i === step ? 'active' : ''}`} aria-pressed={i === step} onClick={() => goTo(i)}>{q.ask}</button>
              ))}
              <button type="button" className={`chip-btn ${panel ? 'active' : ''}`} id="block3d-layers" aria-expanded={panel} onClick={() => setPanel((v) => !v)}><Layers size={15} /> {en ? 'Layers' : 'Capas'}</button>
            </div>
            <div className="stage-say" aria-live="polite">
              <strong>{s.title}</strong>
              <p>
                {s.text}
                {s.more && <More key={step}>{s.more}</More>}
              </p>
            </div>
            {panel && (
              <div className="block3d-layers" role="group" aria-label={en ? 'Layers' : 'Capas'}>
                {layerRows.map((g) => (
                  <fieldset key={g.head}>
                    <legend>{g.head}</legend>
                    {g.rows.map(([id, look, name, kind]) => (
                      <label key={id}>
                        <input type="checkbox" checked={on[id]} onChange={() => flip(id)} />
                        <i style={look} />
                        <span>{name}<small style={{ color: KIND[kind].c }}>{KIND[kind][lang]}</small></span>
                      </label>
                    ))}
                    {g === layerRows[2] && (
                      <div className="chip-row">
                        {(['rock', 'plain', 'off'] as Surface[]).map((v) => (
                          <button key={v} type="button" className={`chip-btn ${surface === v ? 'active' : ''}`} aria-pressed={surface === v} onClick={() => setSurface(v)}>
                            {{ rock: en ? 'Rocks' : 'Rocas', plain: en ? 'Plain hills' : 'Solo relieve', off: en ? 'No surface' : 'Sin superficie' }[v]}
                          </button>
                        ))}
                      </div>
                    )}
                  </fieldset>
                ))}
              </div>
            )}
          </>
        )}
      >
        {pickedText && (
          <div className="block3d-picked" role="status">
            <strong>{pickedText[0]}</strong>
            <span>{pickedText[1]}</span>
            <button type="button" className="icon-btn" onClick={() => setPicked(null)} aria-label={en ? 'Close' : 'Cerrar'}><X size={15} /></button>
          </div>
        )}
      </Stage3D>

      <ChapterFold id="break" title={en ? 'More about the break: common questions, how sure we are' : 'Más sobre la ruptura: preguntas frecuentes y qué tan seguro es'}>
      <div className="answers">
      <Answer
        id="flat-sheet"
        title={en ? 'Did it really break in one flat plane?' : '¿De verdad se rompió en un solo plano?'}
        lead={en ? 'Probably not that neatly. The flat sheet is an assumption that makes the calculation possible. It was not recorded that way.' : 'Probablemente no tan limpio. La lámina plana es un supuesto que permite hacer el cálculo. No se registró así.'}
      >
        <p>
          {en
            ? `The coloured sheet is also not a shock wave. It shows where rock slid, how far, and when. The waves are separate: they leave in all directions, like ripples but in 3D. Turn them on under "Layers".`
            : `La lámina de colores tampoco es una onda de choque. Muestra dónde se deslizó la roca, cuánto y cuándo. Las ondas son otra cosa: salen en todas las direcciones, como en el agua pero en 3D. Se activan en "Capas".`}
        </p>
        <p>
          {en
            ? `Three layers show the wider picture. "The break in 3D" is our extrapolation. "Second sheet that also fits" comes from USGS. And the ${later} earthquakes since 10 August are real measurements: the deep ones lie typically ${m.later_quakes_off_km} km to the side of the sheet, most of them near its southwestern end.`
            : `Tres capas muestran el panorama más amplio. "La ruptura en 3D" es una extrapolación nuestra. La "segunda lámina que también encaja" viene del USGS. Y los ${later} sismos desde el 10 de agosto son mediciones reales: los profundos están normalmente a ${m.later_quakes_off_km} km de la lámina, la mayoría cerca de su extremo suroeste.`}
        </p>
      </Answer>

      <Answer
        id="fault-lines-stop"
        title={en ? 'Why do some fault lines suddenly stop?' : '¿Por qué algunas líneas de falla se cortan?'}
        lead={en ? 'Because the record stops, not necessarily the fault. A white ring marks each of those ends.' : 'Porque se corta el registro, no necesariamente la falla. Un anillo blanco marca cada uno de esos finales.'}
      >
        <p>
          {en
            ? 'The dark lines come from a world database of active faults. It holds only stretches that someone studied. Fields, towns and young volcanic deposits can hide the rest. Other lines are simply cut at the edge of our block and go on outside it.'
            : 'Las líneas oscuras vienen de una base de datos mundial de fallas activas. Solo contiene tramos que alguien estudió. Los cultivos, los pueblos y los depósitos volcánicos jóvenes pueden ocultar el resto. Otras líneas solo se cortan en el borde de nuestro bloque y siguen por fuera.'}
        </p>
        <p>
          {en
            ? 'The brown sheets going down are the three faults with a recorded tilt and depth. The dashed violet ones have a recorded tilt but no depth, so we chose where they stop. For the Toro fault even the tilt is unknown. The layer "Other faults on the national map" adds hundreds of thinner lines. That map does not say here whether they are active.'
            : 'Las láminas marrones hacia abajo son las tres fallas con inclinación y profundidad registradas. Las violetas punteadas tienen inclinación registrada pero no profundidad, así que elegimos dónde terminan. De la falla Toro no se conoce ni la inclinación. La capa "Otras fallas del mapa nacional" añade cientos de líneas más finas. Ese mapa no indica aquí si son activas.'}
        </p>
      </Answer>

      <Answer
        id="past-quakes"
        title={en ? 'Older earthquakes work like a scan of the Earth' : 'Los sismos anteriores funcionan como una ecografía de la Tierra'}
        lead={en ? 'The deep ones line up along the sinking plate. That is how we know it is there.' : 'Los profundos se alinean a lo largo de la placa que se hunde. Así sabemos que está ahí.'}
      >
        <p>
          {en
            ? `The blue and brown dots are ${before} earthquakes of magnitude 4 or more between 1970 and this one. Many of the deep blue ones form a band that gets deeper towards the east. This earthquake most likely started inside it. A USGS model from 2018 puts the top of the plate about ${top.top_km} km down here, give or take ${top.uncertainty_km} km. This earthquake started below that.`
            : `Los puntos azules y marrones son ${before} sismos de magnitud 4 o más entre 1970 y este. Muchos de los azules, los profundos, forman una banda que se hunde hacia el este. Lo más probable es que este sismo empezara dentro de ella. Un modelo del USGS de 2018 ubica aquí el techo de la placa a unos ${top.top_km} km, con un margen de ${top.uncertainty_km} km. Este sismo empezó por debajo.`}
        </p>
        <p>
          {en
            ? `It has happened here before. The earthquake of 23 November 1979 is listed only about ${twin?.km} km away from this one, ${twin?.p[2]} km down. Both positions can be off by more than that. The 1999 Armenia earthquake was the other kind: only ${armenia?.p[2]} km deep, in the crust.`
            : `Aquí ya había pasado. El sismo del 23 de noviembre de 1979 figura a solo unos ${twin?.km} km de este, a ${twin?.p[2]} km de profundidad. Ambas posiciones pueden variar más que eso. El sismo de Armenia de 1999 fue del otro tipo: a solo ${armenia?.p[2]} km, en la corteza.`}
        </p>
      </Answer>

      <Answer
        id="plate-tear"
        title={en ? 'Is the sinking plate torn here?' : '¿Está rasgada aquí la placa que se hunde?'}
        lead={en ? 'Probably, somewhere near here. Whether that played a part in this earthquake is not known.' : 'Probablemente, en algún lugar cercano. No se sabe si eso tuvo algo que ver con este sismo.'}
      >
        <p>
          {en
            ? 'Two studies used the waves of many earthquakes to look inside the Earth, much like an ultrasound. Both find that the plate is torn at about 5 degrees north. South of the tear it sinks steeply. North of it, it lies much flatter, and there are no volcanoes above it.'
            : 'Dos estudios usaron las ondas de muchos sismos para mirar dentro de la Tierra, como en una ecografía. Ambos encuentran que la placa está rasgada a unos 5 grados norte. Al sur del desgarre se hunde con fuerza. Al norte queda mucho más plana, y encima no hay volcanes.'}
        </p>
        <p>
          {en
            ? `This earthquake started close to that line: about 1 km from it by the Colombian position, about ${tearKm} km by the USGS one. The line itself can be off by tens of kilometres. Both studies are older than the earthquake.`
            : `Este sismo empezó cerca de esa línea: a cerca de 1 km según la posición colombiana y a unos ${tearKm} km según la del USGS. La línea misma puede variar decenas de kilómetros. Los dos estudios son anteriores al sismo.`}
        </p>
      </Answer>

      <Answer
        id="fault-question"
        title={en ? 'Could one of the faults at the surface have reached that deep?' : '¿Pudo una falla de la superficie llegar tan hondo?'}
        lead={en ? `Very unlikely. The crust ends about ${m.crust_base_km} km down here, and the break begins at ${m.top_km} km.` : `Muy improbable. Aquí la corteza termina a unos ${m.crust_base_km} km y la ruptura empieza a ${m.top_km} km.`}
      >
        <p>
          {en
            ? `A line on the map only shows where a fault meets the surface. Below that it tilts. To hit the starting point, these faults would have to slope west at ${Math.min(...need)} to ${Math.max(...need)} degrees and stay one crack for more than ${Math.floor(u.origin.depth_km / 10) * 10} km. None of the recorded tilts fits. In the database two faults slope east, away from it, and one goes straight down. They end 23 to 32 km down.`
            : `La línea del mapa solo muestra dónde la falla toca la superficie. Más abajo se inclina. Para llegar al punto de inicio, estas fallas tendrían que inclinarse hacia el oeste entre ${Math.min(...need)} y ${Math.max(...need)} grados y seguir como una sola grieta por más de ${Math.floor(u.origin.depth_km / 10) * 10} km. Ninguna inclinación registrada encaja. En la base de datos, dos se inclinan hacia el este, alejándose, y una baja recta. Terminan entre 23 y 32 km de profundidad.`}
        </p>
        <p>
          {en ? 'An older USGS report says something different for Armenia and Montenegro: steep, to the west. It gives no number, so the angle alone cannot rule them out. The same goes for the Toro fault, whose tilt is unknown. Garrapatas leans too gently (50 degrees) and Romeral leans east. For all of them, depth is the strongest argument.' : 'Un informe antiguo del USGS dice otra cosa de Armenia y Montenegro: inclinación fuerte hacia el oeste. No da un número, así que el ángulo por sí solo no las descarta. Lo mismo vale para la falla Toro, cuya inclinación no se conoce. Garrapatas se inclina muy poco (50 grados) y Romeral lo hace hacia el este. Para todas, la profundidad es el argumento más fuerte.'}
        </p>
      </Answer>
      </div>

      <HowSure title={en ? 'How sure is this picture?' : '¿Qué tan segura es esta imagen?'} items={sure} />

      <TechDetails title={en ? 'Technical details' : 'Detalles técnicos'}>
        <p>
          {en
            ? `USGS finite-fault model, version 1, reviewed: one plane, strike ${m.strike}°, dip ${m.dip}°, ${m.length_km} × ${m.width_km} km, 275 patches of 6 × 6 km, 76 distant body-wave records and no local stations. Peak slip ${m.max_slip_m} m at ${m.strongest.depth_km} km depth. ${share}% of the moment lies between ${m.main_band_km[0]} and ${m.main_band_km[1]} km; 90% of it was released between ${m.t05_s} and ${m.t95_s} s. The crust base (${m.crust_base_km} km) is the layer boundary in the Earth model USGS used, not a local measurement.`
            : `Modelo de falla finita del USGS, versión 1, revisado: un plano, rumbo ${m.strike}°, buzamiento ${m.dip}°, ${m.length_km} × ${m.width_km} km, 275 parches de 6 × 6 km, 76 registros lejanos de ondas de cuerpo y ninguna estación local. Deslizamiento máximo de ${m.max_slip_m} m a ${m.strongest.depth_km} km. El ${share}% del momento está entre ${m.main_band_km[0]} y ${m.main_band_km[1]} km; el 90% se liberó entre ${m.t05_s} y ${m.t95_s} s. La base de la corteza (${m.crust_base_km} km) es el límite de capa del modelo de Tierra que usó el USGS, no una medición local.`}
        </p>
        <p>
          {en
            ? 'If the modelled plane were extended straight up, it would meet the surface along a line that starts a few kilometres from Pereira and runs southwest. The model gives no sign that it did: sliding fades to about 0.1 m at its upper edge. Below ground the block has the same scale in all directions. Hills are drawn 3 times taller. Fault planes assume one constant tilt. The report (Paris et al., 2000) calls Armenia and Montenegro normal faults with the west side up, which fits an east tilt better than the west tilt it states, so we kept the tilt from the database. It also gives slower rates for both, under 0.2 mm a year against 0.5.'
            : 'Si el plano modelado se prolongara hacia arriba, tocaría la superficie en una línea que empieza a pocos kilómetros de Pereira y va hacia el suroeste. El modelo no da señales de que haya ocurrido: el deslizamiento baja a unos 0,1 m en su borde superior. Bajo tierra el bloque tiene la misma escala en todas las direcciones. Las montañas se dibujan 3 veces más altas. Los planos de falla suponen una inclinación constante. El informe (Paris et al., 2000) describe Armenia y Montenegro como fallas normales con el lado oeste levantado, lo que encaja mejor con una inclinación al este que con la del oeste que indica, así que mantuvimos la de la base de datos. También da tasas más lentas para ambas: menos de 0,2 mm por año frente a 0,5.'}
        </p>
        <p>
          {en
            ? 'Plate tear: Syracuse et al. (2016, peer reviewed) invert body waves, surface waves and gravity on a 0.5° grid and find deep seismicity shifted by about 250 km across 5° N. They measure a 40° dip at 100 km depth to the south. Seccia (2012, doctoral thesis) infers the same tear from 1,405 earthquakes, and a possible second one at 3° N. Slab2, the surface drawn here, is continuous and shows no tear. The dashed line only marks the latitude on it.'
            : 'Desgarre de la placa: Syracuse et al. (2016, con revisión de pares) invierten ondas de cuerpo, ondas superficiales y gravedad en una malla de 0,5° y encuentran la sismicidad profunda desplazada unos 250 km a través de los 5° N. Miden un buzamiento de 40° a 100 km de profundidad hacia el sur. Seccia (2012, tesis doctoral) infiere el mismo desgarre con 1.405 sismos, y un posible segundo a 3° N. Slab2, la superficie dibujada aquí, es continua y no muestra ningún desgarre. La línea discontinua solo marca la latitud sobre ella.'}
        </p>
        <p>
          {en
            ? `Waves: straight paths at assumed average speeds of 7.7 km/s (P) and 4.4 km/s (S). The dark red front is an S wave leaving the patch with the most slip at its modelled time, ${m.strongest_t_s} s. Second plane: strike ${m.other_plane.strike}°, dip ${m.other_plane.dip}°, from the USGS moment tensor, drawn as a 100 × 50 km frame because its size is not published. Cloud: ${CLOUD_KM} km around patches with at least 1 m of slip. Later earthquakes: median distance to the modelled plane for those 50 km or deeper. Fault ends within 3 km of another recorded active fault get no ring.`
            : `Ondas: caminos rectos con velocidades medias supuestas de 7,7 km/s (P) y 4,4 km/s (S). El frente rojo oscuro es una onda S que sale del parche con más deslizamiento en su tiempo modelado, ${num(m.strongest_t_s)} s. Segundo plano: rumbo ${m.other_plane.strike}°, buzamiento ${m.other_plane.dip}°, del tensor de momento del USGS, dibujado como un marco de 100 × 50 km porque su tamaño no está publicado. Nube: ${CLOUD_KM} km alrededor de los parches con al menos 1 m de deslizamiento. Sismos posteriores: distancia mediana al plano modelado de los que están a 50 km o más. Los finales de falla a menos de 3 km de otra falla activa registrada no llevan anillo.`}
        </p>
        <div style={{ overflowX: 'auto' }}>
          <table className="audit-table">
            <thead>
              <tr>
                {(en ? ['Active fault', 'Tilt in the database', 'Tilt in the USGS report', 'Ends at', 'Tilt needed to reach the start'] : ['Falla activa', 'Inclinación en la base de datos', 'Inclinación en el informe del USGS', 'Termina a', 'Inclinación necesaria para llegar al inicio']).map((h) => <th key={h}>{h}</th>)}
              </tr>
            </thead>
            <tbody>
              {tilts.map((p) => (
                <tr key={String(p.id)}>
                  <td>{String(en ? p.name : p.name_es)}</td>
                  <td className="mono">{p.dip_deg == null ? (en ? 'not recorded' : 'sin registro') : Number(p.dip_deg) === 90 ? (en ? '90° (straight down)' : '90° (vertical)') : `${p.dip_deg}° ${p.dip_dir}`}</td>
                  <td>{String(en ? p.report_tilt_en : p.report_tilt_es)}</td>
                  <td className="mono">{p.lower_depth_km == null ? (en ? 'not recorded' : 'sin registro') : `${p.lower_depth_km} km`}</td>
                  <td className="mono">{`${p.needed_dip_deg}° ${!en && p.needed_dip_dir === 'W' ? 'O' : p.needed_dip_dir}`}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p>
          {en
            ? `Arrival in Pereira is calculated, not recorded: about ${tP} s after the start for the quick P wave and ${tS} s for the S wave, on a straight path of ${hypo} km. Real paths bend and speeds change with depth, so expect errors of a few seconds. The rupture lasted about ${ev.moment_tensor.source_duration_s} s. The model puts most of the movement ${Math.round(m.t05_s)} to ${Math.round(m.t95_s)} s after the start and farther southwest, so the strongest shaking may have come later. The clock runs ${SPEED} times faster than real time.`
            : `La llegada a Pereira es calculada, no registrada: unos ${tP} s después del inicio para la onda P, la rápida, y ${tS} s para la onda S, en un camino recto de ${num(hypo)} km. Los caminos reales se curvan y la velocidad cambia con la profundidad, así que puede haber errores de unos segundos. La ruptura duró unos ${ev.moment_tensor.source_duration_s} s. El modelo ubica la mayor parte del movimiento entre ${Math.round(m.t05_s)} y ${Math.round(m.t95_s)} s después del inicio y más al suroeste, así que la sacudida más fuerte pudo llegar más tarde. El reloj va ${SPEED} veces más rápido que la realidad.`}
        </p>
        <div className="grid-4">
          {[
            ['USGS (us6000tjl2)', `M ${ev.magnitude}`, `${ev.usgs_final.depth_km.toFixed(1)} km · PAGER ${ev.usgs_final.pager_alert.toUpperCase()}`],
            ['SGC Colombia', `M ${ev.sgc_reported.revised_mag}`, `${ev.sgc_reported.revised_depth_km_range} km (${en ? 'first' : 'inic.'} M ${ev.sgc_reported.preliminary_mag} / 82 km)`],
            [en ? 'Source duration' : 'Duración de la fuente', `${ev.moment_tensor.source_duration_s} s`, `M₀ = ${ev.moment_tensor.scalar_moment_nm} N·m`],
            [en ? 'Straight-line distance' : 'Distancia hipocentral', `${hypo} km`, `${ev.distance_to_pereira.epicentral_km} km ${en ? 'on the map (epicentral)' : 'en el mapa (epicentral)'}`],
          ].map(([a, b, c]) => (
            <div className="kpi-card" key={a}>
              <span className="kpi-label">{a}</span>
              <span className="kpi-value mono">{b}</span>
              <span className="kpi-note">{c}</span>
            </div>
          ))}
        </div>
      </TechDetails>
      </ChapterFold>
    </div>
  );
};
