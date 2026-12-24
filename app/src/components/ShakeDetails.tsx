import React, { useMemo } from 'react';
import { useAtlas } from '../context/AppContext';
import { HOUSES, ROCK_PUSH_G, SITES, shake } from '../lib/shake';
import { exaggeration } from '../lib/shakeScene';
import { P_SPEED_KM_S, S_SPEED_KM_S, arrival } from '../lib/waves';
import { Answer, HowSure, TechDetails, Term } from './Plain';
import { ResonanceChart } from './ResonanceChart';

/** Slower than life, so the eye can follow. */
export const SHAKE_PACE = 0.4;

/** Behind the picture of the swaying buildings: why neighbours differ, how sure we are, the model. */
export const ShakeDetails: React.FC = () => {
  const { data, lang } = useAtlas();
  const typical = useMemo(() => shake('quake'), []);
  const larger = useMemo(() => Math.round(exaggeration(typical).side / 5) * 5, [typical]);
  if (!data) return null;
  const en = lang === 'en';
  const num = (v: number, digits = 1) => v.toLocaleString(en ? 'en-US' : 'es-CO', { maximumFractionDigits: digits });
  const hypo = data.eventSummary.distance_to_pereira.hypocentral_km;
  const wait = Math.round(arrival(hypo, S_SPEED_KM_S) - arrival(hypo, P_SPEED_KM_S));
  const thickness = SITES.map((s) => num(s.soft));
  return (
    <>
        <p className="illo-aside">
          {en ? 'The biggest numbers in the chart show ' : 'Los números más altos del gráfico muestran la '}
          <Term id="resonance" />
          {en ? ': ground and building swing at nearly the same pace.' : ': suelo y edificio se mecen casi al mismo ritmo.'}
        </p>
      <div className="answers">
        <Answer title={en ? 'Why can one building crack and its neighbour not?' : '¿Por qué un edificio se agrieta y el de al lado no?'} lead={en ? 'Ground, height and material work together.' : 'El suelo, la altura y el material actúan juntos.'}>
          <p>{en ? 'The two low houses on each block sway exactly the same. Only the brick one without steel cracks, because it can hardly bend. In real life the shape, the age, earlier damage and the quality of the work also count.' : 'Las dos casas bajas de cada bloque se mecen igual. Solo se agrieta la de ladrillo sin acero, porque casi no puede doblarse. En la vida real también cuentan la forma, la edad, los daños anteriores y la calidad de la obra.'}</p>
        </Answer>
        <Answer title={en ? 'Does this tell me if my building is safe?' : '¿Me dice esto si mi edificio es seguro?'} lead={en ? 'No. It explains a pattern. It does not check any real building or street.' : 'No. Explica un patrón. No evalúa ningún edificio ni calle real.'}>
          <p>{en ? 'A calm colour in the drawing does not mean safe. If you see cracks, leaning walls or doors that suddenly stick, have a qualified engineer or your local risk office look at it.' : 'Un color tranquilo en el dibujo no significa seguro. Si ves grietas, muros inclinados o puertas que de pronto se traban, pide que lo revise un ingeniero o la oficina local de gestión del riesgo.'}</p>
        </Answer>
      </div>

      <HowSure
        title={en ? 'How sure is this animation?' : '¿Qué tan segura es esta animación?'}
        items={en
          ? [
              ['#0F766E', 'Well established: the principle', 'Soft ground slows waves and makes them swing wider. Matching rhythms add up. Both have been measured in many earthquakes.'],
              ['#0E6BA8', 'Published: how thick the ground is', 'The ash and mud depths come from official ground studies. We use one middle or maximum value for each.'],
              ['#D97706', 'Calculated: who sways most', 'A small physics model works out every movement. Real ground has many layers and real buildings differ, so read the numbers as a pattern. We repeated it with 60 random shakings: the same building came out worst on each soft ground every time, and most numbers changed by less than about a fifth.'],
              ['#8A5A2B', 'Chosen by us: the incoming shaking', 'It is a made-up mix of quick and slow swings, not a recording. The points where cracks appear are also our choice.'],
              ['#4F46E5', 'Not to scale: movement and time', `In the mixed shaking, sideways movement is drawn about ${larger} times too large and up-and-down movement even more. The traces below the picture each use the largest swing in their row as full height. Time runs ${num(1 / SHAKE_PACE)} times slower. The deep rock is squeezed. The wait between the waves is shortened: in Pereira it was about ${wait} seconds, by our calculation.`],
            ]
          : [
              ['#0F766E', 'Bien establecido: el principio', 'El suelo blando frena las ondas y hace que se mezan más. Los ritmos iguales se suman. Ambas cosas se han medido en muchos sismos.'],
              ['#0E6BA8', 'Publicado: el espesor del suelo', 'Las profundidades de ceniza y lodo vienen de estudios oficiales del suelo. Usamos un solo valor, medio o máximo, para cada uno.'],
              ['#D97706', 'Calculado: quién se mece más', 'Un modelo físico pequeño calcula cada movimiento. El suelo real tiene muchas capas y los edificios reales son distintos, así que lee los números como un patrón. Lo repetimos con 60 sacudidas al azar: en cada suelo blando siempre salió peor el mismo edificio, y casi todos los números cambiaron menos de una quinta parte.'],
              ['#8A5A2B', 'Elegido por nosotros: la sacudida que llega', 'Es una mezcla inventada de vaivenes rápidos y lentos, no un registro. El punto en que aparecen las grietas también lo elegimos nosotros.'],
              ['#4F46E5', 'Sin escala: movimiento y tiempo', `En la sacudida mezclada, el movimiento lateral se dibuja unas ${larger} veces más grande, y el vertical aún más. Los trazos bajo la imagen usan como altura completa el mayor vaivén de su fila. El tiempo va ${num(1 / SHAKE_PACE)} veces más lento. La roca profunda está comprimida. La espera entre las ondas está acortada: en Pereira fue de unos ${wait} segundos, según nuestro cálculo.`],
            ]}
      />

      <TechDetails title={en ? 'Technical details of the model' : 'Detalles técnicos del modelo'}>
        <p>
          {en
            ? `Ground: one-dimensional linear shear column on an elastic half-space (Vs 800 m/s), explicit time stepping, 5% damping at 3 Hz. Ash ${thickness[1]} m, Vs ${SITES[1].vs.join(' to ')} m/s from bottom to top (published: 20 to 25 m, below 280 m/s). Lake deposits ${thickness[2]} m, Vs ${SITES[2].vs.join(' to ')} m/s (depth published as a maximum, speeds assumed). The quick wave uses the same column with speeds 2.2 times higher. Input: eight sine swings from 0.16 to 1.5 s, scaled to ${num(ROCK_PUSH_G, 2)} g on firm ground.`
            : `Suelo: columna de corte lineal en una dimensión sobre semiespacio elástico (Vs 800 m/s), integración explícita en el tiempo, 5% de amortiguamiento a 3 Hz. Ceniza ${thickness[1]} m, Vs de ${SITES[1].vs.join(' a ')} m/s de abajo arriba (publicado: 20 a 25 m, menos de 280 m/s). Depósitos de lago ${thickness[2]} m, Vs de ${SITES[2].vs.join(' a ')} m/s (la profundidad publicada es un máximo; las velocidades son supuestas). La onda rápida usa la misma columna con velocidades 2,2 veces mayores. Entrada: ocho vaivenes sinusoidales de 0,16 a 1,5 s, escalados a ${num(ROCK_PUSH_G, 2)} g en suelo firme.`}
        </p>
        <p>
          {en
            ? `Buildings: linear single-degree-of-freedom oscillators, 5% damping, periods ${HOUSES.slice(1).map((h) => `${h.floors} floors ${h.T} s`).join(', ')}, 3 m per floor. "Sways" compares roof movement against the ground. Cracks are drawn at a bend (roof shift divided by height) of 0.12% for brick without steel and 0.4% for the others. These limits are illustrative. No soil yielding, no valley edges, no twisting, no feedback of the building on the ground.`
            : `Edificios: osciladores lineales de un grado de libertad, 5% de amortiguamiento, periodos ${HOUSES.slice(1).map((h) => `${h.floors} pisos ${num(h.T, 2)} s`).join(', ')}, 3 m por piso. «Se mece» compara el movimiento del techo respecto al suelo. Las grietas se dibujan desde una deriva (desplazamiento del techo entre altura) de 0,12% para ladrillo sin acero y 0,4% para los demás. Estos límites son ilustrativos. Sin fluencia del suelo, sin bordes de valle, sin torsión y sin efecto del edificio sobre el suelo.`}
        </p>
        <p>
          {en
            ? `Check against reality: in the mixed shaking the model pushes the 6-floor building on ash with ${num(typical.sites[1].push.six)} g. The strongest value recorded in Pereira at a similar rhythm was 1.08 g (station CPER5, preprint). Part of that agreement is luck, because we chose the strength of the shaking.`
            : `Comparación con la realidad: en la sacudida mezclada, el modelo empuja el edificio de 6 pisos sobre ceniza con ${num(typical.sites[1].push.six)} g. El valor más alto registrado en Pereira a un ritmo parecido fue 1,08 g (estación CPER5, estudio preliminar). Parte de esa coincidencia es suerte, porque nosotros elegimos la fuerza de la sacudida.`}
        </p>
        <ResonanceChart />
      </TechDetails>
    </>
  );
};
