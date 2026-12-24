import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Compass, Layers, Maximize2, Minus, Move, Pause, Play, Plus, RotateCcw, ShieldCheck, X } from 'lucide-react';
import { useAtlas } from '../context/AppContext';
import { UI_TEXT } from '../i18n/translations';
import { prefersReducedMotion, useClock } from '../lib/hooks';
import { GUESSED_DEPTH_KM, CLOUD_KM, COLORS, KX, KY, SLIP_RAMP, TEAR_LAT, buildScene, camera, drawScene, drawSurface, pick, type LayerId, type Surface, type View3D } from '../lib/block3d';
import { VIEWS, buildTour3d, openTour3d } from '../lib/tour3d';
import { Answer, HowSure, TechDetails } from './Plain';

const END_S = 90;
const SPEED = 5;
const START_LAYERS: LayerId[] = ['waves', 'break', 'plate', 'faults', 'crust', 'names'];
const LAYER_IDS: LayerId[] = ['waves', 'break', 'cloud', 'plane2', 'plate', 'tear', 'before', 'after', 'faults', 'sgc', 'crust', 'damage', 'names'];
const only = (ids: LayerId[]) => Object.fromEntries(LAYER_IDS.map((id) => [id, ids.includes(id)])) as Record<LayerId, boolean>;
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const wrap = (deg: number) => ((((deg + 180) % 360) + 360) % 360) - 180;

/** Keeps the block reachable: no turning past the poles, no zooming or sliding it out of sight. */
const tame = (v: View3D): View3D => ({
  yaw: wrap(v.yaw),
  pitch: clamp(v.pitch, -60, 89),
  zoom: clamp(v.zoom, 0.6, 40),
  focus: [clamp(v.focus[0], -120, 120), clamp(v.focus[1], -100, 100), clamp(v.focus[2], -150, 20)],
});
const slide = (v: View3D, dx: number, dy: number, W: number, H: number): View3D => {
  const c = camera(v, W, H);
  return { ...v, focus: v.focus.map((f, k) => f - (dx * c.right[k] - dy * c.up[k]) / c.s) as View3D['focus'] };
};
/** Zoom that keeps the point under the finger or the mouse where it is. */
const zoomAt = (v: View3D, factor: number, x: number, y: number, W: number, H: number): View3D => {
  const next = tame({ ...v, zoom: v.zoom * factor });
  const k = 1 - next.zoom / v.zoom;
  return slide(next, (x - W / 2) * k, (y - H / 2) * k, W, H);
};

function newCanvas(W: number, H: number, dpr: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = W * dpr;
  c.height = H * dpr;
  const x = c.getContext('2d')!;
  x.scale(dpr, dpr);
  return [c, x];
}

type Picked = NonNullable<ReturnType<typeof pick>>;

export const UndergroundView: React.FC = () => {
  const { data, lang, openVerifySources } = useAtlas();
  const { ref: stage, t, playing, toggle, seek, play } = useClock(END_S, SPEED);
  const [size, setSize] = useState({ W: 640, H: 420 });
  const [view, setView] = useState<View3D>(VIEWS.region);
  const [on, setOn] = useState(() => only(START_LAYERS));
  const [surface, setSurface] = useState<Surface>('rock');
  const [moving, setMoving] = useState(false);
  const [free, setFree] = useState(false);
  const [full, setFull] = useState(false);
  const [panel, setPanel] = useState(false);
  const [step, setStep] = useState<number | null>(null);
  const [picked, setPicked] = useState<Picked | null>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const card = useRef<HTMLElement>(null);
  const shell = useRef<HTMLDivElement>(null);
  const fingers = useRef(new Map<number, { x: number; y: number }>());
  const travelled = useRef(0);
  const anim = useRef(0);
  const settle = useRef(0);
  const en = lang === 'en';
  const u = data?.underground;
  const { W, H } = size;
  const loose = free || full;
  const dpr = typeof window === 'undefined' ? 1 : Math.min(2, window.devicePixelRatio || 1);
  const scene = useMemo(() => (data ? buildScene(data) : null), [data]);
  const tour = useMemo(() => (u ? buildTour3d(u, lang) : []), [u, lang]);

  useEffect(() => {
    const el = stage.current;
    if (!el) return;
    const measure = () => el.clientWidth > 0 && el.clientHeight > 0 && setSize({ W: el.clientWidth, H: el.clientHeight });
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [stage, scene]);

  /** While things move the hills are drawn coarsely; the full picture follows as soon as they rest. */
  const touchMotion = useCallback(() => {
    setMoving(true);
    window.clearTimeout(settle.current);
    settle.current = window.setTimeout(() => setMoving(false), 160);
  }, []);
  const change = useCallback((f: (v: View3D) => View3D) => {
    cancelAnimationFrame(anim.current);
    touchMotion();
    setView((v) => tame(f(v)));
  }, [touchMotion]);
  const flyTo = useCallback((to: View3D) => {
    cancelAnimationFrame(anim.current);
    if (prefersReducedMotion()) return setView(to);
    let from: View3D | null = null;
    const t0 = performance.now();
    const tick = (now: number) => {
      const k = clamp((now - t0) / 1100, 0, 1);
      const e = k < 0.5 ? 2 * k * k : 1 - (2 - 2 * k) ** 2 / 2;
      touchMotion();
      setView((v) => {
        from ??= v;
        const mix = (a: number, b: number) => a + (b - a) * e;
        return k >= 1 ? to : { yaw: wrap(from.yaw + wrap(to.yaw - from.yaw) * e), pitch: mix(from.pitch, to.pitch), zoom: from.zoom * (to.zoom / from.zoom) ** e, focus: from.focus.map((f, i) => mix(f, to.focus[i])) as View3D['focus'] };
      });
      if (k < 1) anim.current = requestAnimationFrame(tick);
    };
    anim.current = requestAnimationFrame(tick);
  }, [touchMotion]);
  useEffect(() => () => {
    cancelAnimationFrame(anim.current);
    window.clearTimeout(settle.current);
  }, []);

  const goTo = useCallback((i: number | null) => {
    setPicked(null);
    setStep(i);
    if (i === null) return;
    const s = tour[i];
    setOn(only(s.layers));
    setSurface(s.surface);
    setPanel(false);
    flyTo(s.view);
    if (s.play && !prefersReducedMotion()) play(s.clock);
    else seek(s.still ?? s.clock);
  }, [tour, flyTo, play, seek]);

  // The guided tour on the map can hand over to this one
  useEffect(() => {
    if (!scene || !openTour3d.wanted) return;
    openTour3d.wanted = false;
    card.current?.scrollIntoView({ block: 'start' });
    goTo(0);
  }, [scene, goTo]);

  // Full screen: Escape and the phone's back button close it, and the page behind stays still
  const openFull = () => {
    window.history.pushState({ block3d: true }, '');
    setFull(true);
  };
  const closeFull = useCallback(() => {
    if (window.history.state?.block3d) window.history.back();
    else setFull(false);
  }, []);
  useEffect(() => {
    if (!full) return;
    const leave = () => setFull(false);
    const key = (e: KeyboardEvent) => e.key === 'Escape' && closeFull();
    window.addEventListener('popstate', leave);
    window.addEventListener('keydown', key);
    document.body.classList.add('block3d-open');
    shell.current?.focus({ preventScroll: true });
    return () => {
      window.removeEventListener('popstate', leave);
      window.removeEventListener('keydown', key);
      document.body.classList.remove('block3d-open');
    };
  }, [full, closeFull]);

  // React listens to the wheel passively, which would scroll the page along with the zoom
  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    const wheel = (e: WheelEvent) => {
      if (!loose && !e.ctrlKey) return;
      e.preventDefault();
      const r = el.getBoundingClientRect();
      change((v) => zoomAt(v, Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015)), e.clientX - r.left, e.clientY - r.top, r.width, r.height));
    };
    el.addEventListener('wheel', wheel, { passive: false });
    return () => el.removeEventListener('wheel', wheel);
  }, [loose, change, scene]);

  // The hills have thousands of pieces and change only when the block moves, so they are kept as a picture
  const cover = useMemo(() => {
    if (!scene || surface === 'off') return null;
    const [c, x] = newCanvas(W, H, moving ? 1 : dpr);
    drawSurface(x, scene, camera(view, W, H), surface, moving ? 2 : 1, W, H, view.zoom);
    return c;
  }, [scene, W, H, dpr, view, surface, moving]);

  const second = Math.round(t * 5) / 5;
  useEffect(() => {
    const cv = canvas.current;
    const ctx = cv?.getContext('2d');
    if (!cv || !ctx || !scene) return;
    if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) {
      cv.width = Math.round(W * dpr);
      cv.height = Math.round(H * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    drawScene(ctx, scene, { view, W, H, on, t: second, cover, lang });
  }, [scene, W, H, dpr, view, on, second, cover, lang]);

  if (!data || !u || !scene) return null;
  const m = u.model;
  const top = u.plate.at_start;
  const share = Math.floor(m.main_band_share * 100);
  const phase = second < m.t05_s ? 0 : second < m.t95_s ? 1 : 2;
  const apart = Math.round(Math.hypot((u.origin.lon - m.lon) * KX, (u.origin.lat - m.lat) * KY));
  const tearKm = Math.round(Math.abs(TEAR_LAT - u.origin.lat) * KY);
  const tilts = scene.faults.map((f) => f.props);
  const need = tilts.map((p) => Number(p.needed_dip_deg));
  const before = u.quakes.filter((q) => q.date < u.event_date).length;
  const later = u.quakes.length - before;
  const twin = u.quakes.find((q) => q.date === '1979-11-23');
  const armenia = u.quakes.find((q) => q.date === '1999-01-25' && q.mag >= 6);
  const depth = Math.round(u.origin.depth_km);
  const num = (v: number) => (en ? String(v) : String(v).replace('.', ','));

  const onDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    if (!fingers.current.size) travelled.current = 0;
    fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
  };
  const onMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const was = fingers.current.get(e.pointerId);
    if (!was) return;
    const [dx, dy] = [e.clientX - was.x, e.clientY - was.y];
    const other = [...fingers.current].find(([id]) => id !== e.pointerId)?.[1];
    fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    travelled.current += Math.abs(dx) + Math.abs(dy);
    if (travelled.current < 6) return;
    if (other) {
      // two fingers: spread to zoom around the point between them, move together to slide
      const r = e.currentTarget.getBoundingClientRect();
      const gap = (p: { x: number; y: number }) => Math.max(20, Math.hypot(p.x - other.x, p.y - other.y));
      const factor = gap({ x: e.clientX, y: e.clientY }) / gap(was);
      change((v) => slide(zoomAt(v, factor, (e.clientX + other.x) / 2 - r.left, (e.clientY + other.y) / 2 - r.top, W, H), dx / 2, dy / 2, W, H));
    } else if (e.shiftKey || e.buttons === 2 || e.buttons === 4) change((v) => slide(v, dx, dy, W, H));
    // on touch screens an up-down swipe scrolls the page, unless the block may move freely
    else change((v) => ({ ...v, yaw: v.yaw - dx * 0.4, pitch: v.pitch + (loose || e.pointerType === 'mouse' ? dy * 0.3 : 0) }));
  };
  const onUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    fingers.current.delete(e.pointerId);
    if (e.type === 'pointerup' && travelled.current < 6) {
      const r = e.currentTarget.getBoundingClientRect();
      setPicked(pick(scene, view, W, H, on, e.clientX - r.left, e.clientY - r.top));
    }
  };
  const onKey = (e: React.KeyboardEvent) => {
    const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (step) change((v) => (e.shiftKey ? slide(v, step[0] * -30, step[1] * -30, W, H) : { ...v, yaw: v.yaw - step[0] * 8, pitch: v.pitch - step[1] * 6 }));
    else if (e.key === '+' || e.key === '=') change((v) => ({ ...v, zoom: v.zoom * 1.3 }));
    else if (e.key === '-') change((v) => ({ ...v, zoom: v.zoom / 1.3 }));
    else return;
    e.preventDefault();
  };

  const captions: Array<[string, string]> = en
    ? [
        ['The rock starts to break', `Deep below San José del Palmar, about ${depth} km down.`],
        [`The main break, about ${Math.round(m.t05_s)} to ${Math.round(m.t95_s)} seconds later`, `It runs southwest. In the darkest patches the two sides slid up to ${m.max_slip_m} metres.`],
        ['The break has stopped, the waves run on', 'None of the break came near the surface.'],
      ]
    : [
        ['La roca empieza a romperse', `Muy por debajo de San José del Palmar, a unos ${depth} km de profundidad.`],
        [`La ruptura principal, unos ${Math.round(m.t05_s)} a ${Math.round(m.t95_s)} segundos después`, `Avanza hacia el suroeste. En las zonas más oscuras, los dos lados se deslizaron hasta ${num(m.max_slip_m)} metros.`],
        ['La ruptura paró, las ondas siguen', 'La ruptura no llegó cerca de la superficie.'],
      ];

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
        ['plate', { background: 'rgba(14,107,168,0.35)' }, en ? 'Sinking plate' : 'Placa que se hunde', 'model'],
        ['tear', dash(COLORS.tear), en ? 'Possible tear in the plate' : 'Posible desgarre de la placa', 'study'],
        ['crust', { background: 'rgba(138,112,84,0.45)' }, en ? 'Base of the crust' : 'Base de la corteza', 'model'],
      ],
    },
    {
      head: en ? 'On the surface' : 'En la superficie',
      rows: [
        ['faults', { background: COLORS.fault }, en ? 'Active faults' : 'Fallas activas', 'mapped'],
        ['sgc', { height: 2, background: COLORS.sgc }, en ? 'Other faults on the national map' : 'Otras fallas del mapa nacional', 'mapped'],
        ['damage', { background: 'linear-gradient(90deg,#F2C3B6,#C2432F,#8A94A0)' }, en ? 'Damage seen by satellite (grey: not checked)' : 'Daño visto por satélite (gris: sin revisar)', 'mapped'],
        ['names', { background: '#3E4A59', borderRadius: '50%' }, en ? 'Place names' : 'Nombres de lugares', 'mapped'],
      ],
    },
  ];
  const zooms: Array<[string, View3D, string]> = [
    ['region', VIEWS.region, en ? 'Region' : 'Región'],
    ['break', VIEWS.break, en ? 'The break' : 'La ruptura'],
    ['city', VIEWS.city, en ? 'City' : 'Ciudad'],
    ['side', VIEWS.side, en ? 'From the side' : 'De lado'],
    ['above', VIEWS.above, en ? 'From above' : 'Desde arriba'],
  ];
  const same = (a: View3D) => Math.abs(a.yaw - view.yaw) < 1 && Math.abs(a.pitch - view.pitch) < 1 && Math.abs(a.zoom - view.zoom) < 0.05 && a.focus.every((f, i) => Math.abs(f - view.focus[i]) < 1);
  const jump = (id: string, v: View3D) => {
    if (id === 'city') {
      setOn((o) => ({ ...o, damage: true, names: true }));
      setSurface('plain');
    }
    flyTo(v);
  };
  const flip = (id: LayerId) => {
    // the damage squares are 250 m wide, far too small to see from afar
    if (id === 'damage' && !on.damage && view.zoom < 4) return jump('city', VIEWS.city);
    setOn((o) => ({ ...o, [id]: !o[id] }));
  };
  const s = step === null ? null : tour[step];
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

  return (
    <section className="card illo" id="underground-view" ref={card}>
      <div className="card-header">
        <div>
          <h2 className="card-title">{en ? 'Look under the ground in 3D' : 'Mira bajo la tierra en 3D'}</h2>
          <p className="card-subtitle">{en ? 'Drag to turn it. Tap a dot or a dark line to see what it is.' : 'Arrastra para girarlo. Toca un punto o una línea oscura para saber qué es.'}</p>
        </div>
        <button type="button" className="verify-btn" onClick={() => openVerifySources(u.source_ids)}>
          <ShieldCheck size={12} /> {UI_TEXT[lang].verifySource}
        </button>
      </div>

      <div ref={shell} className={`block3d-shell ${full ? 'full' : ''}`} tabIndex={-1} {...(full ? { role: 'dialog', 'aria-modal': true, 'aria-label': en ? '3D view, full screen' : 'Vista 3D, pantalla completa' } : {})}>
        <div ref={stage} className="block3d">
          <canvas
            ref={canvas}
            className={loose ? 'loose' : ''}
            role="img"
            tabIndex={0}
            aria-label={en ? `3D block: the break lies ${m.top_km} to ${m.bottom_km} km below the surface, far under the faults near Pereira. Arrow keys turn it, plus and minus zoom.` : `Bloque 3D: la ruptura está entre ${m.top_km} y ${m.bottom_km} km bajo la superficie, muy por debajo de las fallas cercanas a Pereira. Las flechas lo giran, más y menos acercan o alejan.`}
            onPointerDown={onDown}
            onPointerMove={onMove}
            onPointerUp={onUp}
            onPointerCancel={onUp}
            onContextMenu={(e) => e.preventDefault()}
            onKeyDown={onKey}
          />
          <div className="block3d-tools">
            {full ? (
              <button type="button" className="tool" onClick={closeFull} aria-label={en ? 'Close full screen' : 'Cerrar pantalla completa'}><X size={19} /></button>
            ) : (
              <button type="button" className="tool" id="block3d-full" onClick={openFull} aria-label={en ? 'Full screen' : 'Pantalla completa'}><Maximize2 size={18} /></button>
            )}
            <button type="button" className="tool" onClick={() => change((v) => ({ ...v, zoom: v.zoom * 1.5 }))} aria-label={en ? 'Zoom in' : 'Acercar'}><Plus size={19} /></button>
            <button type="button" className="tool" onClick={() => change((v) => ({ ...v, zoom: v.zoom / 1.5 }))} aria-label={en ? 'Zoom out' : 'Alejar'}><Minus size={19} /></button>
            <button type="button" className="tool" onClick={() => flyTo(VIEWS.region)} aria-label={en ? 'Back to the first view' : 'Volver a la vista inicial'}><RotateCcw size={17} /></button>
          </div>
          {pickedText && (
            <div className="block3d-picked" role="status">
              <strong>{pickedText[0]}</strong>
              <span>{pickedText[1]}</span>
              <button type="button" className="icon-btn" onClick={() => setPicked(null)} aria-label={en ? 'Close' : 'Cerrar'}><X size={15} /></button>
            </div>
          )}
        </div>

        <div className="block3d-dock">
          {s ? (
            <div className="block3d-tour" aria-live="polite">
              <div className="block3d-tour-top">
                <span>{en ? `Step ${step! + 1} of ${tour.length}` : `Paso ${step! + 1} de ${tour.length}`}</span>
                <button type="button" className="icon-btn" onClick={() => goTo(null)} aria-label={en ? 'Close the 3D tour' : 'Cerrar el recorrido 3D'}><X size={16} /></button>
              </div>
              <strong>{s.title}</strong>
              <p>{s.text}</p>
              {s.more && (
                <details key={step} className="more-inline">
                  <summary>{en ? 'More' : 'Más'}</summary>
                  <p>{s.more}</p>
                </details>
              )}
              <div className="block3d-tour-nav">
                <button type="button" className="btn-outline" disabled={step === 0} onClick={() => goTo(step! - 1)}>{en ? 'Back' : 'Atrás'}</button>
                <button type="button" className="btn-primary" id="tour3d-next" onClick={() => goTo(step! + 1 < tour.length ? step! + 1 : null)}>
                  {step! + 1 < tour.length ? (en ? 'Next' : 'Siguiente') : en ? 'Explore freely' : 'Explorar libremente'}
                </button>
              </div>
            </div>
          ) : (
            <p className="block3d-caption"><strong>{captions[phase][0]}.</strong> {captions[phase][1]}</p>
          )}

          <div className="illo-controls">
            <button type="button" className="btn-outline" onClick={toggle} aria-label={playing ? (en ? 'Pause' : 'Pausa') : en ? 'Play' : 'Reproducir'}>
              {playing ? <Pause size={16} /> : <Play size={16} />}
            </button>
            <input type="range" min={0} max={END_S} step={0.5} value={t} onChange={(e) => seek(Number(e.target.value))} aria-label={en ? 'Seconds after the start' : 'Segundos después del inicio'} />
            <span className="block3d-time mono">{Math.floor(t)} s</span>
          </div>

          <div className="chip-row block3d-chips">
            {step === null && (
              <button type="button" className="chip-btn lead" id="tour3d-start" onClick={() => goTo(0)}><Compass size={15} /> {en ? `Tour in ${tour.length} steps` : `Recorrido en ${tour.length} pasos`}</button>
            )}
            <button type="button" className={`chip-btn ${panel ? 'active' : ''}`} id="block3d-layers" aria-expanded={panel} onClick={() => setPanel((v) => !v)}><Layers size={15} /> {en ? 'Layers' : 'Capas'}</button>
            {!full && (
              <button type="button" className={`chip-btn ${free ? 'active' : ''}`} id="block3d-free" aria-pressed={free} onClick={() => setFree((v) => !v)}><Move size={15} /> {en ? 'Move freely' : 'Mover libremente'}</button>
            )}
            {zooms.map(([id, v, name]) => (
              <button key={id} type="button" className={`chip-btn ${same(v) ? 'active' : ''}`} aria-pressed={same(v)} onClick={() => jump(id, v)}>{name}</button>
            ))}
          </div>
          {loose && <p className="block3d-hint">{en ? 'One finger turns. Two fingers zoom and slide. With a mouse: drag, wheel, and Shift + drag.' : 'Un dedo gira. Dos dedos acercan y desplazan. Con ratón: arrastrar, rueda y Mayús + arrastrar.'}</p>}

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
        </div>
      </div>

      <ul className="block3d-key">
        {on.break && [...SLIP_RAMP].reverse().map(([v, c], i, all) => (
          <li key={c}><i style={{ background: c }} />{i === all.length - 1 ? `${v}+ m` : `${num(v)}–${all[i + 1][0]} m`}{i === 0 && (en ? ' of sliding' : ' de deslizamiento')}</li>
        ))}
        {on.waves && <li><i style={{ background: COLORS.p }} />{en ? 'Quick, weak wave' : 'Onda rápida y débil'}</li>}
        {on.waves && <li><i style={{ background: COLORS.s }} />{en ? 'Strong shaking' : 'Sacudida fuerte'}</li>}
        {on.waves && <li><i style={{ background: '#7A1022', height: 4 }} />{en ? 'Strong shaking from the darkest patch' : 'Sacudida fuerte desde la zona más oscura'}</li>}
        {on.plate && <li><i style={{ background: 'rgba(14,107,168,0.3)' }} />{en ? 'Top of the sinking plate' : 'Techo de la placa que se hunde'}</li>}
        {on.faults && <li><i style={{ background: COLORS.fault }} />{en ? 'Active fault' : 'Falla activa'}</li>}
        {on.faults && <li><i style={{ background: 'rgba(79,70,229,0.13)', border: '1.5px dashed #4F46E5' }} />{en ? 'Fault with a known tilt, depth is our guess' : 'Falla con inclinación conocida, profundidad supuesta'}</li>}
        {on.faults && <li><i style={{ background: '#fff', border: `2px solid ${COLORS.fault}`, borderRadius: '50%' }} />{en ? 'The record ends here' : 'El registro termina aquí'}</li>}
        {on.before && <li><i style={{ background: COLORS.beforeShallow, borderRadius: '50%' }} />{en ? 'Earlier earthquake less than 60 km deep' : 'Sismo anterior a menos de 60 km'}</li>}
        {surface === 'rock' && u.groups.map((g) => <li key={g.id}><i style={{ background: g.color }} />{en ? g.en : g.es}</li>)}
      </ul>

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
      </TechDetails>
    </section>
  );
};
