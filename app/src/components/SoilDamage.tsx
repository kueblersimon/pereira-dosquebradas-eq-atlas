import React from 'react';
import { useAtlas } from '../context/AppContext';
import { ChapterFold, HowSure } from './Plain';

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

const Pair: React.FC<{ title: string; soft: number; firm: number; most: number; digits?: number }> = ({ title, soft, firm, most, digits = 0 }) => {
  const en = useAtlas().lang === 'en';
  const show = (v: number) => v.toLocaleString(en ? 'en-US' : 'es-CO', { minimumFractionDigits: digits, maximumFractionDigits: digits });
  return (
    <div className="soil-pair">
      <strong>{title}</strong>
      {([[en ? 'Soft ground' : 'Suelo blando', soft, SOFT], [en ? 'Firmer ground' : 'Suelo más firme', firm, FIRM]] as const).map(([name, v, color]) => (
        <div key={name} className="soil-bar">
          <span>{name}</span>
          <span className="soil-track"><i style={{ width: `${(v / most) * 100}%`, background: color }} /></span>
          <b className="mono">{show(v)}</b>
        </div>
      ))}
    </div>
  );
};

/** Does the damage follow the ground? Two honest comparisons on top, every zone and the satellite count in the fold. */
export const SoilDamage: React.FC = () => {
  const { data, lang } = useAtlas();
  if (!data) return null;
  const en = lang === 'en';
  const w = data.municipalComparison.wide_damage;
  const g = data.municipalComparison.ground_checks;
  const t = w.soil_test;
  const q = g.soil_test;
  const f = w.soil_test_fine;
  const d1 = (v: number) => v.toLocaleString(en ? 'en-US' : 'es-CO', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const n = (v: number) => v.toLocaleString(en ? 'en-US' : 'es-CO');
  const r0 = (v: number) => n(Math.round(v));
  const zones = [...g.zones].sort((a, b) => a.fv - b.fv);
  const max = Math.max(...zones.map((z) => z.unfit_per_1000));
  const districts = t.hottest_districts.map((k) => ({ 'Bostón': 'Boston', 'El Rocio': 'El Rocío' })[k] ?? k);
  const list = districts.slice(0, -1).join(', ') + (en ? ' and ' : ' y ') + districts[districts.length - 1];
  const dq = g.dosquebradas_zones.filter((z) => z.zone !== '4');
  const DQ: Record<string, [string, string]> = {
    1: ['Volcanic ash, 10 to 20 m', 'Ceniza volcánica, 10 a 20 m'], 2: ['Slopes with 8 m of ash', 'Laderas con 8 m de ceniza'], 3: ['Valley floor, river and lake deposits', 'Fondo del valle, depósitos de río y lago'], 5: ['Man-made fill', 'Rellenos'],
  };

  return (
    <div className="soil-damage card">
      <p className="soil-unit">{en ? 'Pereira, buildings that inspectors found unfit to live in' : 'Pereira, edificios que los inspectores encontraron inhabitables'}</p>
      <div className="soil-pairs">
        <Pair title={en ? 'Of every 1,000 buildings standing there' : 'De cada 1.000 edificios que hay allí'} soft={q.soft.unfit_per_1000} firm={q.firm.unfit_per_1000} most={50} />
        <Pair title={en ? 'Of every 100 buildings they inspected' : 'De cada 100 edificios que inspeccionaron'} soft={q.soft.unfit_pct} firm={q.firm.unfit_pct} most={50} />
      </div>
      <p className="soil-note">
        {en
          ? `Per building, soft ground looks ${d1(q.ratio_per_building)} times worse. But inspectors also went there ${d1(q.ratio_visits)} times as often. We do not know how much of that is because there was more to see, and how much because of who asked for a visit.`
          : `Por edificio, el suelo blando parece ${d1(q.ratio_per_building)} veces peor. Pero los inspectores también fueron allí ${d1(q.ratio_visits)} veces más. No sabemos cuánto se debe a que había más daño y cuánto a quién pidió la visita.`}
      </p>

      <ChapterFold id="soil" title={en ? 'Every kind of ground, the view from space, and Dosquebradas' : 'Cada tipo de suelo, la vista desde el espacio y Dosquebradas'}>
        <h3>{en ? 'Every kind of ground, from firmest to softest' : 'Cada tipo de suelo, del más firme al más blando'}</h3>
        <p>{en ? 'Unfit buildings per 1,000. If the ground alone decided, the bars would get longer from top to bottom. They do not. The deepest ash has one of the shorter bars.' : 'Edificios inhabitables por cada 1.000. Si solo el suelo decidiera, las barras crecerían de arriba hacia abajo. No es así. La ceniza más profunda tiene una de las barras más cortas.'}</p>
        <ul className="soil-zones">
          {zones.map((z) => (
            <li key={z.zone}>
              <span className="soil-name"><i style={{ background: GROUNDS[z.zone].color }} />{GROUNDS[z.zone][lang]}</span>
              <span className="soil-track"><i style={{ width: `${(z.unfit_per_1000 / max) * 100}%`, background: '#C2432F' }} /></span>
              <b className="mono">{r0(z.unfit_per_1000)}</b>
              <small>{en ? `${n(z.unfit)} unfit of ${n(z.inspected)} inspected, ${n(z.buildings)} buildings in all` : `${n(z.unfit)} inhabitables de ${n(z.inspected)} inspeccionados, ${n(z.buildings)} edificios en total`}</small>
            </li>
          ))}
        </ul>

        <h3>{en ? 'Without the four hardest-hit districts' : 'Sin las cuatro comunas más golpeadas'}</h3>
        <p>{en ? `${list} have most of the damage. Without them, 1,000 buildings on soft ground include ${r0(q.without_hottest.soft.unfit_per_1000)} unfit ones, against ${r0(q.without_hottest.firm.unfit_per_1000)} on firmer ground. Among inspected buildings the order even turns around: ${r0(q.without_hottest.soft.unfit_pct)} against ${r0(q.without_hottest.firm.unfit_pct)} of every 100.` : `${list} concentran la mayor parte del daño. Sin ellas, de 1.000 edificios en suelo blando ${r0(q.without_hottest.soft.unfit_per_1000)} son inhabitables, frente a ${r0(q.without_hottest.firm.unfit_per_1000)} en suelo más firme. Entre los inspeccionados el orden incluso se invierte: ${r0(q.without_hottest.soft.unfit_pct)} frente a ${r0(q.without_hottest.firm.unfit_pct)} de cada 100.`}</p>

        <h3>{en ? 'Same height, different ground' : 'Misma altura, distinto suelo'}</h3>
        <p>{en ? 'Unfit, of every 100 inspected. Buildings with four and five floors do worst on both kinds of ground.' : 'Inhabitables, de cada 100 inspeccionados. Los de cuatro y cinco pisos salen peor en los dos tipos de suelo.'}</p>
        <div className="table-scroll">
          <table className="audit-table">
            <thead><tr><th>{en ? 'Floors' : 'Pisos'}</th><th>{en ? 'Soft ground' : 'Suelo blando'}</th><th>{en ? 'Firmer ground' : 'Suelo más firme'}</th></tr></thead>
            <tbody>{q.by_floors.map((k) => <tr key={k.from}><td>{k.to === null ? `${k.from}+` : k.from === k.to ? k.from : `${k.from}–${k.to}`}</td><td className="mono">{d1(k.soft.unfit_pct)} ({k.soft.unfit}/{k.soft.inspected})</td><td className="mono">{d1(k.firm.unfit_pct)} ({k.firm.unfit}/{k.firm.inspected})</td></tr>)}</tbody>
          </table>
        </div>

        <h3>{en ? 'Seen from space: broken roofs per 1,000' : 'Visto desde el espacio: techos rotos por cada 1.000'}</h3>
        <div className="soil-pairs">
          <Pair digits={1} title={en ? 'All of Pereira' : 'Todo Pereira'} soft={t.soft.per_1000} firm={t.firm.per_1000} most={t.soft.per_1000} />
          <Pair digits={1} title={en ? 'Without the four districts' : 'Sin las cuatro comunas'} soft={t.without_hottest.soft.per_1000} firm={t.without_hottest.firm.per_1000} most={t.soft.per_1000} />
        </div>

        <h3>{en ? 'And Dosquebradas?' : '¿Y Dosquebradas?'}</h3>
        <p>{en ? 'Each source points to a different kind of ground. So we cannot say that the soft valley floor was hit harder, or that it was not. All numbers are per 1,000 buildings.' : 'Cada fuente señala un tipo de suelo distinto. Así que no podemos decir que el fondo blando del valle sufriera más, ni que no. Todos los números son por cada 1.000 edificios.'}</p>
        <div className="table-scroll">
          <table className="audit-table">
            <thead><tr><th>{en ? 'Ground' : 'Suelo'}</th><th>{en ? 'Heavy damage noted by the gas company' : 'Daño grave anotado por la empresa de gas'}</th><th>{en ? 'Areas marked by IGAC' : 'Áreas marcadas por el IGAC'}</th><th>{en ? 'Broken roofs, computer' : 'Techos rotos, computador'}</th></tr></thead>
            <tbody>{dq.map((z) => <tr key={z.zone}><td>{DQ[z.zone][en ? 0 : 1]}</td><td className="mono">{d1(z.gas_heavy_per_1000)} ({z.gas_heavy})</td><td className="mono">{d1(z.igac_per_1000)} ({z.igac_areas})</td><td className="mono">{d1(z.computer_per_1000)} ({z.computer_marked})</td></tr>)}</tbody>
          </table>
        </div>
        <p className="soil-note">{en ? 'In brackets: the counts behind the rates. Many are small. The small Zone 4 is left out, because hardly anyone looked there.' : 'Entre paréntesis: los conteos detrás de las tasas. Muchos son pequeños. Falta la pequeña Zona 4, porque casi nadie miró allí.'}</p>

        <HowSure
          title={en ? 'How sure is this comparison?' : '¿Qué tan segura es esta comparación?'}
          items={en ? [
            ['#0F766E', 'From the city: the kinds of ground', 'The outlines are the city\'s own. We call a zone soft if the building decree expects slow shaking to at least double there: zones 3, 4, 6 and 7. We made that choice without looking at the damage.'],
            ['#B45309', 'Inspected is not the same as all', `The city lists ${n(g.inspections.total)} inspections. ${n(g.inspections.placed)} have a position we can trust, and the rest are not counted here. A building without a visit may still be damaged.`],
            ['#B45309', 'Rough: where a zone ends', `Moving the outlines by up to ${q.shift_m} metres changes the gap between soft and firm from ${d1(q.ratio_per_building)} times to anything between ${d1(q.ratio_moved[0])} and ${d1(q.ratio_moved[1])} times.`],
            ['#B45309', 'From space only collapse shows', `Broken roofs mean collapse or very heavy damage. With three maps of roofs the gap is ${d1(t.ratio_versions[0])} to ${d1(t.ratio_versions[1])} times, without the four districts ${d1(t.ratio_without_hottest_versions[0])} to ${d1(t.ratio_without_hottest_versions[1])} times. A finer ground map gives ${d1(f.ratio)} and ${d1(f.ratio_without_hottest)} times.`],
            ['#64748B', 'Not known: the buildings', 'The centre also has older buildings. We have no open data on the age or material of each one, so we cannot separate buildings from ground.'],
          ] : [
            ['#0F766E', 'De la ciudad: los tipos de suelo', 'Los contornos son los de la propia ciudad. Llamamos blanda a una zona si el decreto de construcción espera que allí la sacudida lenta al menos se duplique: zonas 3, 4, 6 y 7. Lo decidimos sin mirar el daño.'],
            ['#B45309', 'Inspeccionado no es lo mismo que todo', `La ciudad registra ${n(g.inspections.total)} inspecciones. ${n(g.inspections.placed)} tienen una posición confiable y el resto no se cuenta aquí. Un edificio sin visita también puede estar dañado.`],
            ['#B45309', 'Aproximado: dónde termina una zona', `Al mover los contornos hasta ${q.shift_m} metros, la diferencia entre blando y firme pasa de ${d1(q.ratio_per_building)} veces a cualquier valor entre ${d1(q.ratio_moved[0])} y ${d1(q.ratio_moved[1])} veces.`],
            ['#B45309', 'Desde el espacio solo se ve el colapso', `Un techo roto significa colapso o daño muy grave. Con tres mapas de techos la diferencia va de ${d1(t.ratio_versions[0])} a ${d1(t.ratio_versions[1])} veces; sin las cuatro comunas, de ${d1(t.ratio_without_hottest_versions[0])} a ${d1(t.ratio_without_hottest_versions[1])} veces. Un mapa de suelos más fino da ${d1(f.ratio)} y ${d1(f.ratio_without_hottest)} veces.`],
            ['#64748B', 'No se sabe: los edificios', 'En el centro también hay edificios más antiguos. No tenemos datos abiertos sobre la edad o el material de cada uno, así que no podemos separar los edificios del suelo.'],
          ]}
        />
      </ChapterFold>
    </div>
  );
};

/** What each source of the joined damage map is, and what it cannot tell. */
export const HowSureAll: React.FC = () => {
  const { data, lang } = useAtlas();
  if (!data) return null;
  const en = lang === 'en';
  const g = data.municipalComparison.ground_checks;
  const n = (v: number) => v.toLocaleString(en ? 'en-US' : 'es-CO');
  const both = (k: 'destroyed' | 'affected' | 'unconfirmed') => g.igac.Pereira[k] + g.igac.Dosquebradas[k];
  return (
    <HowSure
      title={en ? 'Where do these squares come from?' : '¿De dónde salen estos cuadros?'}
      items={en ? [
        ['#0F766E', 'City inspectors, Pereira only', `${n(g.inspections.total)} buildings visited up to 25 November 2026. We show the ${n(g.inspections.on_map)} with a reliable position. "Unfit to live in" counts as heavy damage, "restricted use" as lighter.`],
        ['#0E6BA8', 'Gas company, Dosquebradas only', `${n(g.gas.total)} notes from the first week. Nobody explains how the places were chosen. It is the only list with positions we found for Dosquebradas.`],
        ['#B45309', 'Geographic institute (IGAC), both cities', `${n(both('destroyed') + both('affected') + both('unconfirmed'))} small areas marked destroyed, affected or to be confirmed. We found no description of the method.`],
        ['#B45309', 'Computer and experts, from space', 'A computer read one satellite picture of both cities. Experts marked other pictures, mostly of central Pereira. From above, only collapse and very heavy damage show.'],
        ['#64748B', 'Never added up', 'The sources count different things, and the same house can be in several. So a square takes the worst thing any source saw, not a sum. Pereira has more sources than Dosquebradas, which alone can make it look darker.'],
        ['#64748B', 'Pale does not mean undamaged', 'It means someone looked and recorded nothing there. Do not judge a single house by this map.'],
      ] : [
        ['#0F766E', 'Inspectores de la ciudad, solo Pereira', `${n(g.inspections.total)} edificios visitados hasta el 25 de noviembre de 2026. Mostramos los ${n(g.inspections.on_map)} con posición confiable. "No habitable" cuenta como daño grave y "uso restringido" como menor.`],
        ['#0E6BA8', 'Empresa de gas, solo Dosquebradas', `${n(g.gas.total)} notas de la primera semana. Nadie explica cómo se eligieron los lugares. Es la única lista con posiciones que encontramos para Dosquebradas.`],
        ['#B45309', 'Instituto geográfico (IGAC), las dos ciudades', `${n(both('destroyed') + both('affected') + both('unconfirmed'))} áreas pequeñas marcadas como destruidas, afectadas o por confirmar. No encontramos una descripción del método.`],
        ['#B45309', 'Computador y expertos, desde el espacio', 'Un computador leyó una imagen satelital de las dos ciudades. Los expertos marcaron otras imágenes, sobre todo del centro de Pereira. Desde arriba solo se ven colapsos y daños muy graves.'],
        ['#64748B', 'Nunca se suman', 'Las fuentes cuentan cosas distintas, y la misma casa puede estar en varias. Por eso cada cuadro toma lo peor que vio alguna fuente, no una suma. Pereira tiene más fuentes que Dosquebradas, y solo eso ya puede oscurecerla.'],
        ['#64748B', 'Claro no significa sin daño', 'Significa que alguien miró y no registró nada allí. No juzgues una casa con este mapa.'],
      ]}
    />
  );
};

/** Where the wider damage data comes from and how far to trust it. Used wherever it is shown. */
export const HowSureWide: React.FC = () => {
  const { data, lang } = useAtlas();
  if (!data) return null;
  const en = lang === 'en';
  const { checks: c, cities } = data.municipalComparison.wide_damage;
  const n = (v: number) => v.toLocaleString(en ? 'en-US' : 'es-CO');
  const roofs = cities.Pereira.marked + cities.Dosquebradas.marked;
  const survey = data.municipalComparison.field_survey.homes.cities;
  const [gone, hurt] = [survey.Pereira.destroyed + survey.Dosquebradas.destroyed, survey.Pereira.affected + survey.Dosquebradas.affected];
  const look = c.our_look;
  const sum = (k: { rubble: number; unclear: number; nothing: number }) => k.rubble + k.unclear + k.nothing;
  const hit = c.found_of_expert_points;
  return (
    <HowSure
      title={en ? 'How sure is this damage map?' : '¿Qué tan seguro es este mapa de daños?'}
      items={en ? [
        ['#0F766E', 'What it is', 'A computer model by Microsoft searched one satellite picture, taken three days after the earthquake, for broken roofs. The file shows that the marks were then reviewed. We count only the ones they did not label "unsure".'],
        ['#B45309', 'Most damage is invisible from above', `It marks ${n(roofs)} roofs in both cities. The official survey on the ground counts ${n(hurt)} damaged homes, ${n(gone)} of them destroyed. Cracked walls do not show in the picture, and one roof can cover many homes.`],
        ['#B45309', 'We could not confirm every mark', `We looked at ${sum(look.sure) + sum(look.unsure) + sum(look.not_marked)} random roofs in the same picture before seeing the marks. Of ${sum(look.sure)} marked roofs, ${look.sure.rubble} had rubble on or beside them, ${look.sure.unclear} were unclear and ${look.sure.nothing} showed no damage from above. Those buildings can still be damaged inside. None of the ${sum(look.not_marked)} unmarked roofs showed rubble, which does not prove them sound either. That is why we show squares and never single homes.`],
        ['#B45309', 'It also misses some', `Of ${hit.sertit_destroyed.points} buildings that experts called destroyed, ${hit.sertit_destroyed.near_a_mark} have a mark within ${c.distance_m} metres. Of ${hit.copernicus.points} buildings on the main expert map, ${hit.copernicus.near_a_mark} do.`],
        ['#64748B', 'Nobody checked it on the ground', 'The publisher gives no accuracy figure. Do not use this map to judge a single house.'],
      ] : [
        ['#0F766E', 'Qué es', 'Un modelo de computador de Microsoft buscó techos rotos en una imagen satelital tomada tres días después del sismo. El archivo muestra que después se revisaron las marcas. Contamos solo las que no etiquetaron como "inseguras".'],
        ['#B45309', 'La mayor parte del daño no se ve desde arriba', `Marca ${n(roofs)} techos en las dos ciudades. El censo oficial en el lugar cuenta ${n(hurt)} viviendas dañadas, ${n(gone)} de ellas destruidas. Los muros agrietados no se ven en la imagen, y un techo puede cubrir muchas viviendas.`],
        ['#B45309', 'No pudimos confirmar todas las marcas', `Miramos ${sum(look.sure) + sum(look.unsure) + sum(look.not_marked)} techos al azar en la misma imagen antes de ver las marcas. De ${sum(look.sure)} techos marcados, ${look.sure.rubble} tenían escombros encima o al lado, ${look.sure.unclear} no eran claros y ${look.sure.nothing} no mostraban daño desde arriba. Esos edificios igual pueden estar dañados por dentro. Ninguno de los ${sum(look.not_marked)} techos sin marca mostraba escombros, lo que tampoco prueba que estén sanos. Por eso mostramos cuadros y nunca viviendas sueltas.`],
        ['#B45309', 'También se le escapan algunos', `De ${hit.sertit_destroyed.points} edificios que los expertos dieron por destruidos, ${hit.sertit_destroyed.near_a_mark} tienen una marca a menos de ${c.distance_m} metros. De ${hit.copernicus.points} edificios del mapa principal de expertos, ${hit.copernicus.near_a_mark}.`],
        ['#64748B', 'Nadie lo verificó en el lugar', 'Quien lo publica no da una cifra de precisión. No uses este mapa para juzgar una casa en particular.'],
      ]}
    />
  );
};
