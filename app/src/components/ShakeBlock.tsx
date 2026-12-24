import React, { useMemo, useRef, useState } from 'react';
import { useAtlas } from '../context/AppContext';
import { prefersReducedMotion, useClock } from '../lib/hooks';
import { END_S, HOUSES, P_AT, ROCK_PUSH_G, SITES, S_AT, shake, type HouseId, type Mix, type SiteId } from '../lib/shake';
import { GROUND, SHAKE_LIMITS, WAVE, drawShake, exaggeration, heatCss, pickAt, shakeHome, type Hit, type Picked } from '../lib/shakeScene';
import { P_SPEED_KM_S, S_SPEED_KM_S, arrival } from '../lib/waves';
import { ClockBar } from './ClockBar';
import { Answer, ChapterFold, HowSure, TechDetails, Term } from './Plain';
import { ResonanceChart } from './ResonanceChart';
import { Key, Stage3D } from './Stage3D';
import { SwayGauge } from './SwayGauge';

/** Slower than life, so the eye can follow. */
const PACE = 0.4;

/** Waves, ground and buildings in one 3D scene: the same earthquake under three kinds of ground. */
export const ShakeBlock: React.FC = () => {
  const { data, lang } = useAtlas();
  const en = lang === 'en';
  const clock = useClock(END_S, PACE, { initial: prefersReducedMotion() ? END_S : 0 });
  const { t, seek, play } = clock;
  const [mix, setMix] = useState<Mix>('quake');
  const [picked, setPicked] = useState<Picked | null>(null);
  const hits = useRef<Hit[]>([]);
  const model = useMemo(() => shake(mix), [mix]);
  const scale = useMemo(() => exaggeration(model), [model]);
  const typical = useMemo(() => shake('quake'), []);
  const larger = useMemo(() => Math.round(exaggeration(typical).side / 5) * 5, [typical]);
  const depthKm = Math.round(data?.eventSummary.usgs_final.depth_km ?? 0);

  if (!data) return null;

  const run = (from: number) => (prefersReducedMotion() ? seek(from) : play(from));
  const choose = (m: Mix) => {
    setMix(m);
    run(S_AT - 0.6);
  };
  const num = (v: number, digits = 1) => v.toLocaleString(en ? 'en-US' : 'es-CO', { maximumFractionDigits: digits });
  const hypo = data.eventSummary.distance_to_pereira.hypocentral_km;
  const wait = Math.round(arrival(hypo, S_SPEED_KM_S) - arrival(hypo, P_SPEED_KM_S));
  const more = (site: number, h: HouseId) => model.sites[site].peak[h] / model.sites[0].peak[h];
  const thickness = SITES.map((s) => num(s.soft));

  const match: Record<Mix, [string, string]> = en
    ? {
        quake: ['Each building answers in its own rhythm', 'On ash the 6-floor building sways most, on deep mud the 12-floor one. When ground and building swing at the same pace, every push adds to the last.'],
        quick: ['Quick shaking suits low houses badly', 'They rock quickly by nature, so they bend most. The tall buildings hardly follow.'],
        slow: ['Slow shaking suits tall buildings badly', 'They swing slowly by nature, so every push adds to the last. Low houses mostly just ride along.'],
      }
    : {
        quake: ['Cada edificio responde a su propio ritmo', 'Sobre ceniza se mece más el de 6 pisos; sobre lodo hondo, el de 12. Cuando el suelo y el edificio van al mismo ritmo, cada empujón se suma al anterior.'],
        quick: ['La sacudida rápida castiga a las casas bajas', 'Por naturaleza se mecen rápido, así que son las que más se doblan. Los edificios altos casi no la siguen.'],
        slow: ['La sacudida lenta castiga a los edificios altos', 'Por naturaleza se mecen despacio, así que cada empujón se suma al anterior. Las casas bajas casi solo se dejan llevar.'],
      };
  const steps: Array<[number, string, string, string]> = [
    en ? [0, '#8D9AA8', 'Two waves climb towards the city', `They left the same break, ${depthKm} km down. The quick one is ahead, the strong one follows.`]
       : [0, '#8D9AA8', 'Dos ondas suben hacia la ciudad', `Salieron de la misma ruptura, a ${depthKm} km de profundidad. La rápida va adelante y la fuerte la sigue.`],
    en ? [P_AT, WAVE.quick, 'The quick wave knocks', 'It pushes mostly up and down. You feel a jolt or a rattle. It seldom does much harm.']
       : [P_AT, WAVE.quick, 'La onda rápida da el aviso', 'Empuja sobre todo de arriba abajo. Se siente un golpe o un traqueteo. Rara vez causa mucho daño.'],
    en ? [S_AT, WAVE.strong, 'The strong wave enters soft ground', 'It moves from side to side. Soft ground slows it down. The energy piles up and the ground swings wider.']
       : [S_AT, WAVE.strong, 'La onda fuerte entra al suelo blando', 'Mueve todo de lado a lado. El suelo blando la frena. La energía se acumula y el suelo se mece más.'],
    [5, '#E08A3A', ...match[mix]],
    en ? [8, '#8D9AA8', 'Firm ground rests, soft ground swings on', 'Like jelly on a plate. The longer it swings, the more damage can build up.']
       : [8, '#8D9AA8', 'El suelo firme descansa, el blando sigue', 'Como gelatina en un plato. Cuanto más dura, más daño se puede acumular.'],
  ];
  const now = steps.reduce((a, [from], i) => (t >= from ? i : a), 0);

  const ground: Record<SiteId, [string, string]> = en
    ? {
        rock: ['Firm ground', 'Waves rush through and hardly grow. We use it to compare.'],
        ash: ['Volcanic ash', `Central Pereira stands on 20 to 25 metres of it, Cuba on 10 to 20. The strong wave drops to about a quarter of its speed. A layer like this likes to swing about twice a second.`],
        mud: ['Lake mud and sand', 'It fills the Dosquebradas valley, up to about 70 metres deep. Such a deep layer likes to swing slowly, about once a second. No instrument recorded the valley on that day.'],
      }
    : {
        rock: ['Suelo firme', 'Las ondas pasan rápido y casi no crecen. Lo usamos para comparar.'],
        ash: ['Ceniza volcánica', `El centro de Pereira está sobre 20 a 25 metros de ceniza, y Cuba sobre 10 a 20. La onda fuerte baja a cerca de una cuarta parte de su velocidad. A una capa así le gusta mecerse unas dos veces por segundo.`],
        mud: ['Lodo y arena de lago', 'Rellena el valle de Dosquebradas, hasta unos 70 metros de fondo. A una capa tan honda le gusta mecerse despacio, cerca de una vez por segundo. Ningún instrumento registró el valle ese día.'],
      };
  const house: Record<HouseId, [string, string]> = en
    ? {
        brick: ['Old brick house without steel', 'It sways just like the house beside it. But bricks without steel can hardly bend, so cracks come early.'],
        house: ['Low house with steel in its walls', 'It sways just like the brick house beside it. Steel holds the walls together, so it can bend further before it is damaged.'],
        six: ['Building with 6 floors', 'It swings back and forth in a little over half a second. The ash layer has nearly the same pace.'],
        tower: ['Building with 12 floors', 'It swings back and forth in a little over a second. The deep mud has nearly the same pace.'],
      }
    : {
        brick: ['Casa vieja de ladrillo sin acero', 'Se mece igual que la casa de al lado. Pero el ladrillo sin acero casi no puede doblarse, así que se agrieta pronto.'],
        house: ['Casa baja con acero en los muros', 'Se mece igual que la casa de ladrillo de al lado. El acero mantiene unidos los muros, así que aguanta más antes de dañarse.'],
        six: ['Edificio de 6 pisos', 'Va y vuelve en poco más de medio segundo. La capa de ceniza tiene casi el mismo ritmo.'],
        tower: ['Edificio de 12 pisos', 'Va y vuelve en poco más de un segundo. El lodo hondo tiene casi el mismo ritmo.'],
      };
  const site = picked ? SITES.findIndex((s) => s.id === picked.site) : 0;
  const info = picked && (picked.house ? house[picked.house] : ground[picked.site]);
  const compare = picked?.house && site > 0
    ? en ? ` On ${picked.site === 'ash' ? 'ash' : 'lake mud'} it sways about ${num(more(site, picked.house))} times as much as on firm ground.` : ` Sobre ${picked.site === 'ash' ? 'ceniza' : 'lodo de lago'} se mece unas ${num(more(site, picked.house))} veces lo que en suelo firme.`
    : '';

  return (
    <div className="illo" ref={clock.ref}>
      <Stage3D
        className="shake-stage"
        home={shakeHome}
        limits={SHAKE_LIMITS}
        aim={[0.5, 0.3]}
        label={en ? 'Three 3D blocks side by side: firm ground, volcanic ash and lake mud. On each stand two low houses, a 6-floor and a 12-floor building that sway as the waves arrive.' : 'Tres bloques 3D: suelo firme, ceniza volcánica y lodo de lago. Sobre cada uno hay dos casas bajas, un edificio de 6 pisos y uno de 12 que se mecen cuando llegan las ondas.'}
        onTap={(x, y) => setPicked(pickAt(hits.current, x, y))}
        draw={(ctx, { W, H, view }) => {
          hits.current = drawShake(ctx, model, scale, { view, W, H, t, picked, en });
        }}
        legend={(
          <>
            <Key look={WAVE.quick}>{en ? 'quick wave' : 'onda rápida'}</Key>
            <Key look={WAVE.strong}>{en ? 'strong wave' : 'onda fuerte'}</Key>
            <Key look={{ width: 40, background: `linear-gradient(90deg, ${[0, 0.002, 0.0036, 0.0055].map(heatCss).join(',')})` }}>{en ? 'walls: bent a little to a lot' : 'muros: doblados poco a mucho'}</Key>
            <Key look={GROUND.deep}>{en ? 'rock, drawn squeezed' : 'roca, dibujada comprimida'}</Key>
          </>
        )}
        dock={(
          <>
            <ClockBar clock={clock} end={END_S} now={steps[now][2]} label={en ? 'Moment in the shaking' : 'Momento de la sacudida'} />
            <SwayGauge model={model} t={t} picked={picked} onPick={setPicked} />
            <div className="stage-say" id="shake-picked" aria-live="polite">
              <strong>{info ? info[0] : steps[now][2]}</strong>
              <p>{info ? <>{info[1]}{compare}</> : steps[now][3]}</p>
            </div>
            <div className="chip-row block3d-chips" id="shake-mix" role="group" aria-label={en ? 'Kind of shaking' : 'Tipo de sacudida'}>
              {([['quake', en ? 'Mixed, like an earthquake' : 'Mezclada, como un sismo'], ['quick', en ? 'Only quick shaking' : 'Solo sacudida rápida'], ['slow', en ? 'Only slow shaking' : 'Solo sacudida lenta']] as Array<[Mix, string]>).map(([m, label]) => (
                <button key={m} type="button" className={`chip-btn ${mix === m ? 'active' : ''}`} aria-pressed={mix === m} onClick={() => choose(m)}>{label}</button>
              ))}
            </div>
          </>
        )}
      />

      <ChapterFold id="buildings" title={en ? 'More about buildings: why neighbours differ, how sure we are' : 'Más sobre los edificios: por qué varían y qué tan seguro es'}>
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
              ['#4F46E5', 'Not to scale: movement and time', `In the mixed shaking, sideways movement is drawn about ${larger} times too large and up-and-down movement even more. The traces below the picture each use the largest swing in their row as full height. Time runs ${num(1 / PACE)} times slower. The deep rock is squeezed. The wait between the waves is shortened: in Pereira it was about ${wait} seconds, by our calculation.`],
            ]
          : [
              ['#0F766E', 'Bien establecido: el principio', 'El suelo blando frena las ondas y hace que se mezan más. Los ritmos iguales se suman. Ambas cosas se han medido en muchos sismos.'],
              ['#0E6BA8', 'Publicado: el espesor del suelo', 'Las profundidades de ceniza y lodo vienen de estudios oficiales del suelo. Usamos un solo valor, medio o máximo, para cada uno.'],
              ['#D97706', 'Calculado: quién se mece más', 'Un modelo físico pequeño calcula cada movimiento. El suelo real tiene muchas capas y los edificios reales son distintos, así que lee los números como un patrón. Lo repetimos con 60 sacudidas al azar: en cada suelo blando siempre salió peor el mismo edificio, y casi todos los números cambiaron menos de una quinta parte.'],
              ['#8A5A2B', 'Elegido por nosotros: la sacudida que llega', 'Es una mezcla inventada de vaivenes rápidos y lentos, no un registro. El punto en que aparecen las grietas también lo elegimos nosotros.'],
              ['#4F46E5', 'Sin escala: movimiento y tiempo', `En la sacudida mezclada, el movimiento lateral se dibuja unas ${larger} veces más grande, y el vertical aún más. Los trazos bajo la imagen usan como altura completa el mayor vaivén de su fila. El tiempo va ${num(1 / PACE)} veces más lento. La roca profunda está comprimida. La espera entre las ondas está acortada: en Pereira fue de unos ${wait} segundos, según nuestro cálculo.`],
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
      </ChapterFold>
    </div>
  );
};
