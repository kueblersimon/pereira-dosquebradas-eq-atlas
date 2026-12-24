import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Minus, Pause, Play, Plus, RotateCcw, ShieldCheck } from 'lucide-react';
import { useAtlas } from '../context/AppContext';
import { UI_TEXT } from '../i18n/translations';
import { prefersReducedMotion, useClock } from '../lib/hooks';
import { END_S, HOUSES, P_AT, ROCK_PUSH_G, SITES, S_AT, shake, type HouseId, type Mix, type SiteId } from '../lib/shake';
import { GROUND, HOME, WAVE, drawShake, exaggeration, heatCss, pickAt, type Hit, type Picked, type ShakeView } from '../lib/shakeScene';
import { P_SPEED_KM_S, S_SPEED_KM_S, arrival } from '../lib/waves';
import { Answer, HowSure, TechDetails, Term } from './Plain';

/** Slower than life, so the eye can follow. */
const PACE = 0.4;
const ROWS: HouseId[] = ['house', 'six', 'tower'];
const SOURCES = ['SRC-011', 'SRC-012', 'SRC-031', 'SRC-001'];
const tame = (v: ShakeView): ShakeView => ({ yaw: Math.max(-70, Math.min(70, v.yaw)), pitch: Math.max(6, Math.min(60, v.pitch)), zoom: Math.max(1, Math.min(3, v.zoom)) });

/** Waves, ground and buildings in one 3D scene: the same earthquake under three kinds of ground. */
export const ShakeBlock: React.FC = () => {
  const { data, lang, openVerifySources } = useAtlas();
  const en = lang === 'en';
  const clock = useClock(END_S, PACE, { initial: prefersReducedMotion() ? 6.2 : 0 });
  const { t, playing, toggle, seek, play } = clock;
  const [mix, setMix] = useState<Mix>('quake');
  const [picked, setPicked] = useState<Picked | null>(null);
  const [inTable, setInTable] = useState(false);
  const [view, setView] = useState<ShakeView>(HOME);
  const [size, setSize] = useState({ W: 0, H: 0 });
  const stage = clock.ref; // starts when the picture itself is on screen, the whole card is taller than a phone
  const canvas = useRef<HTMLCanvasElement>(null);
  const hits = useRef<Hit[]>([]);
  const finger = useRef<{ id: number; x: number; y: number; far: number } | null>(null);
  const model = useMemo(() => shake(mix), [mix]);
  const scale = useMemo(() => exaggeration(model), [model]);
  const typical = useMemo(() => shake('quake'), []);
  const larger = useMemo(() => Math.round(exaggeration(typical).side / 5) * 5, [typical]);
  const ready = !!data;
  const depthKm = Math.round(data?.eventSummary.usgs_final.depth_km ?? 0);

  useEffect(() => {
    const el = stage.current;
    if (!el) return;
    const measure = () => el.clientWidth > 0 && setSize({ W: el.clientWidth, H: el.clientHeight });
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [ready, stage]);

  useEffect(() => {
    const cv = canvas.current;
    const ctx = cv?.getContext('2d');
    const { W, H } = size;
    if (!cv || !ctx || !W) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) {
      cv.width = Math.round(W * dpr);
      cv.height = Math.round(H * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    hits.current = drawShake(ctx, model, scale, { view, W, H, t, picked, en });
  }, [size, model, scale, view, t, picked, en]);

  const change = useCallback((f: (v: ShakeView) => ShakeView) => setView((v) => tame(f(v))), []);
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

  const onDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (finger.current) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    finger.current = { id: e.pointerId, x: e.clientX, y: e.clientY, far: 0 };
  };
  const onMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const p = finger.current;
    if (p?.id !== e.pointerId) return;
    const [dx, dy] = [e.clientX - p.x, e.clientY - p.y];
    finger.current = { ...p, x: e.clientX, y: e.clientY, far: p.far + Math.abs(dx) + Math.abs(dy) };
    // on touch screens an up-down swipe scrolls the page
    if (finger.current.far >= 6) change((v) => ({ ...v, yaw: v.yaw - dx * 0.35, pitch: v.pitch + (e.pointerType === 'mouse' ? dy * 0.3 : 0) }));
  };
  const onUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const p = finger.current;
    if (p?.id !== e.pointerId) return;
    finger.current = null;
    if (e.type !== 'pointerup' || p.far >= 6) return;
    const r = e.currentTarget.getBoundingClientRect();
    setInTable(false);
    setPicked(pickAt(hits.current, e.clientX - r.left, e.clientY - r.top));
  };
  const onKey = (e: React.KeyboardEvent) => {
    const by = { ArrowLeft: [8, 0], ArrowRight: [-8, 0], ArrowUp: [0, 6], ArrowDown: [0, -6] }[e.key];
    if (by) change((v) => ({ ...v, yaw: v.yaw + by[0], pitch: v.pitch + by[1] }));
    else if (e.key === '+' || e.key === '=') change((v) => ({ ...v, zoom: v.zoom * 1.25 }));
    else if (e.key === '-') change((v) => ({ ...v, zoom: v.zoom / 1.25 }));
    else return;
    e.preventDefault();
  };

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
  const floors: Record<string, string> = en ? { house: 'Low house', six: '6 floors', tower: '12 floors' } : { house: 'Casa baja', six: '6 pisos', tower: '12 pisos' };

  const explain = info && (
    <div className="illo-answer" id="shake-picked" aria-live="polite">
      <strong>{info[0]}</strong>
      <p>{info[1]}{compare}</p>
    </div>
  );

  return (
    <section className="card illo" id="shake-block">
      <div className="card-header">
        <div>
          <h2 className="card-title">{en ? 'From the waves to your walls' : 'De las ondas a tus paredes'}</h2>
          <p className="card-subtitle">{en ? 'The same earthquake under three kinds of ground. Drag to turn it, tap a building or the ground.' : 'El mismo sismo bajo tres tipos de suelo. Arrastra para girar, toca un edificio o el suelo.'}</p>
        </div>
        <button type="button" className="verify-btn" onClick={() => openVerifySources(SOURCES)}>
          <ShieldCheck size={12} /> {UI_TEXT[lang].verifySource}
        </button>
      </div>

      <div className="illo-split shake-split">
        <div style={{ minWidth: 0 }}>
          <div ref={stage} className="block3d shake-stage">
            <canvas
              ref={canvas}
              role="img"
              tabIndex={0}
              aria-label={en ? 'Three 3D blocks side by side: firm ground, volcanic ash and lake mud. On each stand two low houses, a 6-floor and a 12-floor building that sway as the waves arrive. Arrow keys turn it, plus and minus zoom.' : 'Tres bloques 3D: suelo firme, ceniza volcánica y lodo de lago. Sobre cada uno hay dos casas bajas, un edificio de 6 pisos y uno de 12 que se mecen cuando llegan las ondas. Las flechas lo giran; más y menos acercan y alejan.'}
              onPointerDown={onDown}
              onPointerMove={onMove}
              onPointerUp={onUp}
              onPointerCancel={onUp}
              onKeyDown={onKey}
            />
            <div className="block3d-tools">
              <button type="button" className="tool" onClick={() => change((v) => ({ ...v, zoom: v.zoom * 1.4 }))} aria-label={en ? 'Zoom in on the buildings' : 'Acercar los edificios'}><Plus size={19} /></button>
              <button type="button" className="tool" onClick={() => change((v) => ({ ...v, zoom: v.zoom / 1.4 }))} aria-label={en ? 'Zoom out' : 'Alejar'}><Minus size={19} /></button>
              <button type="button" className="tool" onClick={() => setView(HOME)} aria-label={en ? 'Back to the first view' : 'Volver a la vista inicial'}><RotateCcw size={17} /></button>
            </div>
          </div>
          <ul className="block3d-key shake-key">
            <li><i style={{ background: WAVE.quick }} />{en ? 'quick wave' : 'onda rápida'}</li>
            <li><i style={{ background: WAVE.strong }} />{en ? 'strong wave' : 'onda fuerte'}</li>
            <li><i style={{ background: GROUND.deep }} />{en ? 'rock, drawn squeezed' : 'roca, dibujada comprimida'}</li>
            <li><i style={{ width: 44, background: `linear-gradient(90deg, ${[0, 0.002, 0.0036, 0.0055].map(heatCss).join(',')})` }} />{en ? 'walls: how far they have bent' : 'muros: cuánto se han doblado'}</li>
          </ul>
          {!inTable && explain}
        </div>

        <div className="illo-side">
          <div className="illo-controls">
            <button type="button" className="btn-primary" onClick={toggle}>
              {playing ? <Pause size={15} /> : <Play size={15} />}
              {playing ? (en ? 'Pause' : 'Pausa') : t >= END_S ? (en ? 'Play again' : 'Repetir') : en ? 'Play' : 'Reproducir'}
            </button>
            <input type="range" min={0} max={END_S} step={0.05} value={t} onChange={(e) => seek(Number(e.target.value))} aria-label={en ? 'Moment in the shaking' : 'Momento de la sacudida'} aria-valuetext={steps[now][2]} />
          </div>
          <ol className="illo-steps">
            {steps.map(([from, colour, title, text], i) => (
              <li key={i} className={i === now ? 'on' : ''}>
                <button type="button" onClick={() => run(from + 0.01)}>
                  <i style={{ background: colour }} />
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

      <div>
        <h3 className="block3d-h">{en ? 'Try another kind of shaking' : 'Prueba otro tipo de sacudida'}</h3>
        <div className="chip-row" id="shake-mix">
          {([['quake', en ? 'Mixed, like an earthquake' : 'Mezclada, como un sismo'], ['quick', en ? 'Only quick' : 'Solo rápida'], ['slow', en ? 'Only slow' : 'Solo lenta']] as Array<[Mix, string]>).map(([m, label]) => (
            <button key={m} type="button" className={`chip-btn ${mix === m ? 'active' : ''}`} aria-pressed={mix === m} onClick={() => choose(m)}>{label}</button>
          ))}
        </div>
      </div>

      <div>
        <h3 className="block3d-h">{en ? 'How much more does it sway than on firm ground?' : '¿Cuánto más se mece que en suelo firme?'}</h3>
        <table className="shake-table">
          <thead>
            <tr>
              <th scope="col"><span className="sr-only">{en ? 'Building' : 'Edificio'}</span></th>
              {SITES.slice(1).map((s) => <th key={s.id} scope="col"><i style={{ background: GROUND[s.id] }} />{ground[s.id][0]}</th>)}
            </tr>
          </thead>
          <tbody>
            {ROWS.map((h) => (
              <tr key={h}>
                <th scope="row">{floors[h]}</th>
                {[1, 2].map((i) => {
                  const v = more(i, h);
                  const on = picked?.house === h && site === i;
                  return (
                    <td key={i}>
                      <button type="button" className={on ? 'on' : ''} aria-pressed={on} onClick={() => { setInTable(true); setPicked(on ? null : { site: SITES[i].id, house: h }); }} style={{ borderLeftColor: heatCss(model.sites[i].peak[h]) }}>
                        <strong>{num(v)}×</strong>
                      </button>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
        {inTable && explain}
        <p className="illo-aside">
          {en ? 'Calculated with our simple model. The biggest numbers show ' : 'Calculado con nuestro modelo sencillo. Los números más altos muestran la '}
          <Term id="resonance" />
          {en ? ': ground and building at nearly the same pace.' : ': suelo y edificio casi al mismo ritmo.'}
        </p>
      </div>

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
              ['#4F46E5', 'Not to scale: movement and time', `In the mixed shaking, sideways movement is drawn about ${larger} times too large and up-and-down movement even more. Time runs ${num(1 / PACE)} times slower. The deep rock is squeezed. The wait between the waves is shortened: in Pereira it was about ${wait} seconds, by our calculation.`],
            ]
          : [
              ['#0F766E', 'Bien establecido: el principio', 'El suelo blando frena las ondas y hace que se mezan más. Los ritmos iguales se suman. Ambas cosas se han medido en muchos sismos.'],
              ['#0E6BA8', 'Publicado: el espesor del suelo', 'Las profundidades de ceniza y lodo vienen de estudios oficiales del suelo. Usamos un solo valor, medio o máximo, para cada uno.'],
              ['#D97706', 'Calculado: quién se mece más', 'Un modelo físico pequeño calcula cada movimiento. El suelo real tiene muchas capas y los edificios reales son distintos, así que lee los números como un patrón. Lo repetimos con 60 sacudidas al azar: en cada suelo blando siempre salió peor el mismo edificio, y casi todos los números cambiaron menos de una quinta parte.'],
              ['#8A5A2B', 'Elegido por nosotros: la sacudida que llega', 'Es una mezcla inventada de vaivenes rápidos y lentos, no un registro. El punto en que aparecen las grietas también lo elegimos nosotros.'],
              ['#4F46E5', 'Sin escala: movimiento y tiempo', `En la sacudida mezclada, el movimiento lateral se dibuja unas ${larger} veces más grande, y el vertical aún más. El tiempo va ${num(1 / PACE)} veces más lento. La roca profunda está comprimida. La espera entre las ondas está acortada: en Pereira fue de unos ${wait} segundos, según nuestro cálculo.`],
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
      </TechDetails>
    </section>
  );
};
