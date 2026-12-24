import React from 'react';
import { useAtlas } from '../context/AppContext';
import { HowSure } from './Plain';

/** Pereira's official zones, from the firmest to the softest in the building decree. */
const GROUNDS: Record<string, { en: string; es: string; color: string }> = {
  '1': { en: 'Thin ash (San Jorge)', es: 'Ceniza delgada (San Jorge)', color: '#2E7D6F' },
  '2': { en: 'Medium ash (Cuba, airport)', es: 'Ceniza media (Cuba, aeropuerto)', color: '#3A86A8' },
  '3': { en: 'Deep ash (centre)', es: 'Ceniza profunda (centro)', color: '#D97706' },
  '4': { en: 'Deepest ash (Perla del Otún)', es: 'Ceniza más profunda (Perla del Otún)', color: '#C83E2B' },
  '5': { en: 'River gravel (Otún, Consota)', es: 'Grava de río (Otún, Consota)', color: '#1E847F' },
  '6': { en: 'Man-made fill', es: 'Rellenos', color: '#6D2A56' },
  '7': { en: 'Slopes (Villa Santana)', es: 'Laderas (Villa Santana)', color: '#8A7F6D' },
};
const SOFT = '#D97706';
const FIRM = '#2E7D6F';

/** Does the damage follow the ground? Short in the story, with every zone in the lab. */
export const SoilDamage: React.FC<{ full?: boolean }> = ({ full = false }) => {
  const { data, lang } = useAtlas();
  if (!data) return null;
  const en = lang === 'en';
  const w = data.municipalComparison.wide_damage;
  const t = w.soil_test;
  const d1 = (v: number) => v.toLocaleString(en ? 'en-US' : 'es-CO', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const n = (v: number) => v.toLocaleString(en ? 'en-US' : 'es-CO');
  const zones = [...w.soil.Pereira].sort((a, b) => a.fv - b.fv);
  const max = Math.max(...zones.map((z) => z.high));
  const districts = t.hottest_districts.map((k) => ({ 'Bostón': 'Boston', 'El Rocio': 'El Rocío' })[k] ?? k);
  const list = districts.slice(0, -1).join(', ') + (en ? ' and ' : ' y ') + districts[districts.length - 1];
  const spot = w.dosquebradas_hotspot;
  const dq = (z: string) => w.soil.Dosquebradas.find((k) => k.zone === z)!;

  const pair = (title: string, soft: number, firm: number) => (
    <div className="soil-pair">
      <strong>{title}</strong>
      {([[en ? 'Soft ground' : 'Suelo blando', soft, SOFT], [en ? 'Firmer ground' : 'Suelo más firme', firm, FIRM]] as const).map(([name, v, color]) => (
        <div key={name} className="soil-bar">
          <span>{name}</span>
          <span className="soil-track"><i style={{ width: `${(v / t.soft.per_1000) * 100}%`, background: color }} /></span>
          <b className="mono">{d1(v)}</b>
        </div>
      ))}
    </div>
  );

  return (
    <div className="soil-damage card">
      <p className="soil-unit">{en ? 'Broken roofs marked on the satellite picture, for every 1,000 roofs in Pereira' : 'Techos rotos marcados en la imagen satelital, por cada 1.000 techos de Pereira'}</p>
      <div className="soil-pairs">
        {pair(en ? 'All of Pereira' : 'Todo Pereira', t.soft.per_1000, t.firm.per_1000)}
        {pair(en ? 'Without the four hardest-hit districts' : 'Sin las cuatro comunas más golpeadas', t.without_hottest.soft.per_1000, t.without_hottest.firm.per_1000)}
      </div>
      <p className="soil-note">{en ? `The four districts are ${list}.` : `Las cuatro comunas son ${list}.`}</p>

      {full && (
        <>
          <h3>{en ? 'Every kind of ground, from firmest to softest' : 'Cada tipo de suelo, del más firme al más blando'}</h3>
          <p>{en ? 'If the ground alone decided, the bars would get longer from top to bottom. They do not. The deepest ash has one of the shortest bars.' : 'Si solo el suelo decidiera, las barras crecerían de arriba hacia abajo. No es así. La ceniza más profunda tiene una de las barras más cortas.'}</p>
          <ul className="soil-zones">
            {zones.map((z) => (
              <li key={z.zone}>
                <span className="soil-name"><i style={{ background: GROUNDS[z.zone].color }} />{GROUNDS[z.zone][lang]}</span>
                <span className="soil-track">
                  <i style={{ width: `${(z.per_1000 / max) * 100}%`, background: '#C2432F' }} />
                  <em style={{ left: `${(z.low / max) * 100}%`, width: `${((z.high - z.low) / max) * 100}%` }} />
                </span>
                <b className="mono">{d1(z.per_1000)}</b>
                <small>{en ? `${n(z.marked)} of ${n(z.roofs_clear)} roofs` : `${n(z.marked)} de ${n(z.roofs_clear)} techos`}</small>
              </li>
            ))}
          </ul>
          <p className="soil-note">{en ? 'The thin line shows how the result moves when another map of roofs is used.' : 'La línea delgada muestra cuánto cambia el resultado con otro mapa de techos.'}</p>
          <h3>{en ? 'And Dosquebradas?' : '¿Y Dosquebradas?'}</h3>
          <p>
            {en
              ? `${n(spot.marked)} of the ${n(spot.marked_in_city)} marked roofs lie within ${spot.radius_m} metres of ${spot.name}. The deep, muddy valley floor shows ${d1(dq('3').per_1000)} per 1,000, much like the city as a whole (${d1(w.cities.Dosquebradas.per_1000)}). So this picture does not show that the valley was hit harder. It cannot rule it out either: we placed the outlines of the ground there by hand, and cracked houses do not show from above.`
              : `${n(spot.marked)} de los ${n(spot.marked_in_city)} techos marcados están a menos de ${spot.radius_m} metros de ${spot.name}. El fondo hondo y lodoso del valle muestra ${d1(dq('3').per_1000)} por cada 1.000, parecido a toda la ciudad (${d1(w.cities.Dosquebradas.per_1000)}). Así que esta imagen no muestra que el valle haya sufrido más. Tampoco lo descarta: allí pusimos a mano los contornos del suelo, y las casas agrietadas no se ven desde arriba.`}
          </p>
        </>
      )}

      <HowSure
        title={en ? 'How sure is this comparison?' : '¿Qué tan segura es esta comparación?'}
        items={en ? [
          ['#0F766E', 'From the city: the kinds of ground', 'The outlines are the city\'s own. We call a zone soft if the building decree expects slow shaking to at least double there: zones 3, 4, 6 and 7. We made that choice without looking at the damage.'],
          ['#B45309', 'Rough: where a zone ends', `Moving the outlines by up to ${t.shift_m} metres changes the gap from ${d1(t.ratio)} times to anything between ${d1(t.ratio_moved[0])} and ${d1(t.ratio_moved[1])} times.`],
          ['#B45309', 'Depends on the map of roofs', `With three different maps of roofs the gap is ${d1(t.ratio_versions[0])} to ${d1(t.ratio_versions[1])} times. Without the four districts it is ${d1(t.ratio_without_hottest_versions[0])} to ${d1(t.ratio_without_hottest_versions[1])} times.`],
          ['#64748B', 'Not known: the buildings', 'The centre also has older and taller buildings. No open data gives us age, height or material, so we cannot separate buildings from ground.'],
        ] : [
          ['#0F766E', 'De la ciudad: los tipos de suelo', 'Los contornos son los de la propia ciudad. Llamamos blanda a una zona si el decreto de construcción espera que allí la sacudida lenta al menos se duplique: zonas 3, 4, 6 y 7. Lo decidimos sin mirar el daño.'],
          ['#B45309', 'Aproximado: dónde termina una zona', `Al mover los contornos hasta ${t.shift_m} metros, la diferencia pasa de ${d1(t.ratio)} veces a cualquier valor entre ${d1(t.ratio_moved[0])} y ${d1(t.ratio_moved[1])} veces.`],
          ['#B45309', 'Depende del mapa de techos', `Con tres mapas de techos distintos, la diferencia va de ${d1(t.ratio_versions[0])} a ${d1(t.ratio_versions[1])} veces. Sin las cuatro comunas, de ${d1(t.ratio_without_hottest_versions[0])} a ${d1(t.ratio_without_hottest_versions[1])} veces.`],
          ['#64748B', 'No se sabe: los edificios', 'En el centro también hay edificios más antiguos y altos. Ningún dato abierto nos da la edad, la altura o el material, así que no podemos separar los edificios del suelo.'],
        ]}
      />
    </div>
  );
};

/** Where the wider damage data comes from and how far to trust it. Used wherever it is shown. */
export const HowSureWide: React.FC = () => {
  const { data, lang } = useAtlas();
  if (!data) return null;
  const en = lang === 'en';
  const { checks: c, cities } = data.municipalComparison.wide_damage;
  const m = data.municipalComparison.municipalities;
  const n = (v: number) => v.toLocaleString(en ? 'en-US' : 'es-CO');
  const roofs = cities.Pereira.marked + cities.Dosquebradas.marked;
  const homes = m.Pereira.rud_viv_destruidas + m.Pereira.rud_nohabitables + m.Dosquebradas.rud_unusable_total;
  const look = c.our_look;
  const sum = (k: { rubble: number; unclear: number; nothing: number }) => k.rubble + k.unclear + k.nothing;
  const hit = c.found_of_expert_points;
  return (
    <HowSure
      title={en ? 'How sure is this damage map?' : '¿Qué tan seguro es este mapa de daños?'}
      items={en ? [
        ['#0F766E', 'What it is', 'A computer model by Microsoft searched one satellite picture, taken three days after the earthquake, for broken roofs. The file shows that the marks were then reviewed. We count only the ones they did not label "unsure".'],
        ['#B45309', 'Most damage is invisible from above', `It marks ${n(roofs)} roofs in both cities. The official register lists ${n(homes)} homes destroyed or unfit to live in. Cracked walls do not show in the picture, and one roof can cover many homes.`],
        ['#B45309', 'Some marks are wrong', `We looked at ${sum(look.sure) + sum(look.unsure) + sum(look.not_marked)} random roofs in the same picture before seeing the marks. Of ${sum(look.sure)} marked roofs, ${look.sure.rubble} had rubble on or beside them, ${look.sure.unclear} were unclear and ${look.sure.nothing} looked fine. None of the ${sum(look.not_marked)} unmarked roofs showed rubble. That is why we show squares and never single homes.`],
        ['#B45309', 'It also misses some', `Of ${hit.sertit_destroyed.points} buildings that experts called destroyed, ${hit.sertit_destroyed.near_a_mark} have a mark within ${c.distance_m} metres. Of ${hit.copernicus.points} buildings on the main expert map, ${hit.copernicus.near_a_mark} do.`],
        ['#64748B', 'Nobody checked it on the ground', 'The publisher gives no accuracy figure. Do not use this map to judge a single house.'],
      ] : [
        ['#0F766E', 'Qué es', 'Un modelo de computador de Microsoft buscó techos rotos en una imagen satelital tomada tres días después del sismo. El archivo muestra que después se revisaron las marcas. Contamos solo las que no etiquetaron como "inseguras".'],
        ['#B45309', 'La mayor parte del daño no se ve desde arriba', `Marca ${n(roofs)} techos en las dos ciudades. El registro oficial suma ${n(homes)} viviendas destruidas o inhabitables. Los muros agrietados no se ven en la imagen, y un techo puede cubrir muchas viviendas.`],
        ['#B45309', 'Algunas marcas están equivocadas', `Miramos ${sum(look.sure) + sum(look.unsure) + sum(look.not_marked)} techos al azar en la misma imagen antes de ver las marcas. De ${sum(look.sure)} techos marcados, ${look.sure.rubble} tenían escombros encima o al lado, ${look.sure.unclear} no eran claros y ${look.sure.nothing} se veían bien. Ninguno de los ${sum(look.not_marked)} techos sin marca mostraba escombros. Por eso mostramos cuadros y nunca viviendas sueltas.`],
        ['#B45309', 'También se le escapan algunos', `De ${hit.sertit_destroyed.points} edificios que los expertos dieron por destruidos, ${hit.sertit_destroyed.near_a_mark} tienen una marca a menos de ${c.distance_m} metros. De ${hit.copernicus.points} edificios del mapa principal de expertos, ${hit.copernicus.near_a_mark}.`],
        ['#64748B', 'Nadie lo verificó en el lugar', 'Quien lo publica no da una cifra de precisión. No uses este mapa para juzgar una casa en particular.'],
      ]}
    />
  );
};
