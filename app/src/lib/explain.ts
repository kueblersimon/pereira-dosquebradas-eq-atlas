import type { AtlasData, GeoFeature, Language } from '../types/atlas';

export interface Plain {
  title: string;
  text: string;
}

const DAMAGE_ES: Record<string, string> = {
  'Major Damage (~COP $32B)': 'Daño grave, con reparaciones por unos 32.000 millones de pesos',
  'Temporary Closure / Ceiling Damage': 'Cierre temporal y daños en el techo',
  'Post-Quake Inspection (Critical Link)': 'Inspeccionado después del sismo',
  'Building Collapse (Fac. Ambiental)': 'Colapso de un edificio de la Facultad de Ciencias Ambientales',
  'Severe Wall Damage': 'Daño grave en los muros',
  'Affected / Inspection': 'Afectado y en inspección',
};
const DAMAGE_EN: Record<string, string> = {
  'Major Damage (~COP $32B)': 'Badly damaged, with repairs estimated at about 32 billion pesos',
  'Temporary Closure / Ceiling Damage': 'Closed for a time, with damage to the ceiling',
  'Post-Quake Inspection (Critical Link)': 'Inspected after the earthquake. It is the main link between the two cities',
  'Building Collapse (Fac. Ambiental)': 'One building of the environmental sciences faculty collapsed',
  'Severe Wall Damage': 'Serious damage to the walls',
  'Affected / Inspection': 'Affected and under inspection',
  'Colapso total': 'Total collapse',
  'Colapso parcial': 'Partial collapse',
};

/** One or two everyday sentences about whatever was tapped. The technical record stays below it. */
export function explain(f: GeoFeature, lang: Language, data: AtlasData | null): Plain | null {
  const p = f.properties;
  const en = lang === 'en';
  const n = (v: unknown) => Number(v).toLocaleString(en ? 'en-US' : 'es-CO');
  const name = String((!en && p.name_es) || p.name);
  const T = (title: string, text: string): Plain => ({ title, text });

  switch (p.category) {
    case 'all_damage': {
      const k = (v: unknown) => Number(v ?? 0);
      if (typeof p.level !== 'number')
        return T(en ? 'Nobody looked here' : 'Nadie miró aquí', en ? 'None of the sources we found covers this square. So we cannot say whether buildings here were damaged.' : 'Ninguna de las fuentes que encontramos cubre este cuadro. Así que no podemos decir si aquí hubo edificios dañados.');
      const seen: string[] = [];
      if (k(p.insp_n)) seen.push(en ? `City inspectors: ${n(p.insp_unfit)} unfit and ${n(p.insp_limited)} with limits, of ${n(p.insp_n)} visited.` : `Inspectores de la ciudad: ${n(p.insp_unfit)} inhabitables y ${n(p.insp_limited)} con restricciones, de ${n(p.insp_n)} visitados.`);
      if (k(p.gas_n)) seen.push(en ? `Gas company: ${n(p.gas_heavy)} with heavy damage, ${n(p.gas_light)} with lighter damage, of ${n(p.gas_n)} noted.` : `Empresa de gas: ${n(p.gas_heavy)} con daño grave y ${n(p.gas_light)} con daño menor, de ${n(p.gas_n)} anotados.`);
      if (k(p.igac_destroyed) + k(p.igac_affected) + k(p.igac_unconfirmed)) seen.push(en ? `Geographic institute, small areas: ${n(p.igac_destroyed)} destroyed, ${n(p.igac_affected)} affected, ${n(p.igac_unconfirmed)} to be confirmed.` : `Instituto geográfico, áreas pequeñas: ${n(p.igac_destroyed)} destruidas, ${n(p.igac_affected)} afectadas, ${n(p.igac_unconfirmed)} por confirmar.`);
      if (k(p.pc_clear)) seen.push(en ? `Computer, from space: ${n(p.pc_marked)} broken roofs of ${n(p.pc_clear)} it could see.` : `Computador, desde el espacio: ${n(p.pc_marked)} techos rotos de ${n(p.pc_clear)} que pudo ver.`);
      if (p.ex_assessed) seen.push(en ? `Experts, from space: ${n(p.ex_damaged)} damaged and ${n(p.ex_possible)} possibly damaged.` : `Expertos, desde el espacio: ${n(p.ex_damaged)} dañados y ${n(p.ex_possible)} posiblemente dañados.`);
      return T(
        [en ? 'Looked at, no damage recorded' : 'Mirado, sin daño registrado', en ? 'Lighter or unclear damage only' : 'Solo daño menor o dudoso', en ? 'Heavy damage, recorded by one source' : 'Daño grave, registrado por una fuente', en ? 'Heavy damage, recorded by several sources' : 'Daño grave, registrado por varias fuentes'][p.level],
        `${seen.join(' ')} ${en ? 'The same building can be in several lists, so do not add them up.' : 'El mismo edificio puede estar en varias listas, así que no las sumes.'}`
      );
    }
    case 'wide_damage':
      if (!p.assessed)
        return T(
          en ? 'No clear view from space' : 'Sin vista clara desde el espacio',
          (p.why_not === 'cloud'
            ? en ? 'Clouds covered this square on the satellite picture.' : 'Las nubes cubrían este cuadro en la imagen satelital.'
            : p.why_not === 'outside_picture'
              ? en ? 'This square lies outside the satellite picture.' : 'Este cuadro queda fuera de la imagen satelital.'
              : en ? 'Too few roofs could be seen in this square.' : 'En este cuadro se veían muy pocos techos.') +
            (en ? ' So this map does not say whether buildings here were damaged.' : ' Así que este mapa no dice si aquí hubo edificios dañados.')
        );
      return T(
        Number(p.marked) === 0
          ? en ? 'No broken roofs marked here' : 'Aquí no se marcaron techos rotos'
          : en ? `${n(p.marked)} of ${n(p.roofs_clear)} roofs look broken` : `${n(p.marked)} de ${n(p.roofs_clear)} techos se ven rotos`,
        en
          ? 'A computer searched a satellite picture of 13 August for broken roofs. It misses a lot, and some marks could not be confirmed: cracked walls do not show from above. This says nothing certain about a single house.'
          : 'Un computador buscó techos rotos en una imagen satelital del 13 de agosto. Se le escapa mucho, y algunas marcas no se pudieron confirmar: los muros agrietados no se ven desde arriba. No dice nada seguro sobre una casa en particular.'
      );
    case 'exposure_grid':
      if (!p.assessed)
        return T(
          en ? 'Not checked by the satellite team' : 'Sin revisión del equipo satelital',
          en
            ? `This square holds about ${n(p.footprints)} buildings. The Copernicus experts did not study it. The other damage map, marked by a computer, covers most of these squares.`
            : `Este cuadro tiene unos ${n(p.footprints)} edificios. Los expertos de Copernicus no lo estudiaron. El otro mapa de daños, marcado por un computador, cubre la mayoría de estos cuadros.`
        );
      return T(
        Number(p.copernicus_buildings) === 0
          ? en ? 'No damage seen from space' : 'Sin daño visible desde el espacio'
          : en ? `${n(p.copernicus_buildings)} of ${n(p.footprints)} buildings look damaged` : `${n(p.copernicus_buildings)} de ${n(p.footprints)} edificios se ven dañados`,
        en
          ? 'Experts compared satellite photos for this 250 by 250 metre square. From above you mostly see roofs, so cracked walls can be missed.'
          : 'Expertos compararon fotos satelitales de este cuadro de 250 por 250 metros. Desde arriba se ven sobre todo techos, así que pueden faltar muros agrietados.'
      );
    case 'felt_intensity':
      return T(
        en ? `People here rated the shaking ${p.cdi} out of 10` : `Aquí la gente calificó la sacudida con ${p.cdi} de 10`,
        (Number(p.cdi) >= 7.5
          ? en ? 'At 8, ordinary buildings can be badly damaged and heavy furniture falls over. ' : 'Con 8, los edificios corrientes pueden sufrir daños graves y los muebles pesados se caen. '
          : '') +
          (en
            ? `Based on ${n(p.nresp)} online answer${p.nresp === 1 ? '' : 's'}${Number(p.nresp) < 3 ? ', so take it as a hint, not a measurement' : ''}.`
            : `Basado en ${n(p.nresp)} respuesta${p.nresp === 1 ? '' : 's'} en línea${Number(p.nresp) < 3 ? ', así que es un indicio y no una medición' : ''}.`)
      );
    case 'fault_context': {
      const depth = n(Math.round(data?.eventSummary.usgs_final.depth_km ?? 0));
      if (p.depth_km !== undefined)
        return T(
          en ? 'The earthquake started below this point' : 'El sismo empezó debajo de este punto',
          en ? `The rock broke ${depth} km down. The spot is worked out from many stations and can be off by several kilometres.` : `La roca se quebró a ${depth} km de profundidad. El punto se calcula con muchas estaciones y puede variar varios kilómetros.`
        );
      const km = n(Math.max(1, Math.round(Number(p.distance_km))));
      const near = en ? `At its closest, this line passes about ${km} km from the centre of Pereira. ` : `En su punto más cercano, esta línea pasa a unos ${km} km del centro de Pereira. `;
      if (p.catalog === 'sgc_mapped')
        return T(
          name,
          (en ? 'A crack in the rock, drawn on the official geological map. ' : 'Una grieta en la roca, dibujada en el mapa geológico oficial. ') +
            near +
            (p.covered ? (en ? 'Here it is hidden under younger ground, so its position is inferred. ' : 'Aquí está oculta bajo suelo más joven, así que su posición es inferida. ') : '') +
            (en ? 'The map does not say whether it is still active.' : 'El mapa no dice si sigue activa.')
        );
      const m = data?.underground.model;
      const tilt =
        typeof p.dip_deg !== 'number'
          ? en ? 'How it tilts below ground is not recorded. ' : 'No está registrado cómo se inclina bajo tierra. '
          : p.dip_deg === 90
            ? en ? `It goes straight down and ends about ${n(Math.round(Number(p.lower_depth_km)))} km deep. ` : `Baja recta y termina a unos ${n(Math.round(Number(p.lower_depth_km)))} km. `
            : en ? `Below ground it slopes east, away from where this earthquake started, and ends about ${n(Math.round(Number(p.lower_depth_km)))} km deep. ` : `Bajo tierra se inclina hacia el este, alejándose de donde empezó este sismo, y termina a unos ${n(Math.round(Number(p.lower_depth_km)))} km. `;
      return T(
        en ? `${name}: known to be active` : `${name}: se sabe que está activa`,
        near + tilt + (en ? `The break of this earthquake is modelled much deeper, ${m?.top_km} to ${m?.bottom_km} km down.` : `La ruptura de este sismo se modela mucho más abajo, entre ${m?.top_km} y ${m?.bottom_km} km.`)
      );
    }
    case 'geology': {
      const soft = ['flow', 'ash', 'loose'].includes(String(p.group));
      return T(
        name,
        (soft
          ? en ? 'Young, loose material on top of the bedrock. Ground like this can make shaking stronger. ' : 'Material joven y suelto sobre la roca firme. Un suelo así puede aumentar la sacudida. '
          : en ? 'Solid rock from long ago, often with a softer weathered skin on top. ' : 'Roca firme muy antigua, a menudo con una capa blanda y meteorizada encima. ') +
          (en ? 'This is a map of the whole country, so do not use it for a single street. The ash on top of Pereira is too thin to be drawn.' : 'Es un mapa de todo el país, así que no sirve para una sola calle. La ceniza que cubre a Pereira es muy delgada para dibujarse.')
      );
    }
    case 'satellite_coverage':
      return p.coverage_status === 'unmapped_gap'
        ? T(
            en ? 'Outside the experts\' satellite survey. That does not mean undamaged' : 'Fuera del estudio satelital de los expertos. Eso no significa sin daños',
            en
              ? `${n(p.buildings_not_assessed)} of ${n(p.buildings_total)} buildings in Dosquebradas were outside the area the satellite team studied. Official records still list ${n(Number(p.rud_destroyed) + Number(p.rud_uninhabitable))} homes here that people cannot live in.`
              : `${n(p.buildings_not_assessed)} de ${n(p.buildings_total)} edificios de Dosquebradas quedaron fuera del área que estudió el equipo satelital. Aun así, los registros oficiales suman aquí ${n(Number(p.rud_destroyed) + Number(p.rud_uninhabitable))} viviendas en las que no se puede vivir.`
          )
        : T(
            en ? 'The area satellites checked' : 'El área que revisaron los satélites',
            en ? 'Experts looked for damaged buildings inside this outline, in photos taken after the earthquake.' : 'Los expertos buscaron edificios dañados dentro de este contorno, en fotos tomadas después del sismo.'
          );
    case 'comuna': {
      const c = p.copernicus_per_1000;
      return T(
        name,
        (typeof c === 'number'
          ? en ? `Satellite photos show about ${n(c)} damaged buildings in every 1,000 here. ` : `Las fotos satelitales muestran aquí unos ${n(c)} edificios dañados por cada 1.000. `
          : en ? 'This neighbourhood was not checked by the Copernicus satellite team, so we have no damage rate for it. ' : 'El equipo satelital de Copernicus no revisó esta zona, así que no hay tasa de daño. ') +
          (p.curfew_zone ? (en ? 'A night curfew was declared here after the earthquake.' : 'Aquí se declaró toque de queda nocturno después del sismo.') : '')
      );
    }
    case 'microzonation': {
      const s = p.spectral as { Fv?: number } | null | undefined;
      if (!s)
        return T(
          (en ? p.soil_summary_en : p.soil_summary_es) as string,
          en ? 'From a copy of the study made for the city in 1999 and 2000. The copy does not name its origin, but it fits the study. How much shaking grows here is in a table that is not public.' : 'De una copia del estudio hecho para la ciudad en 1999 y 2000. La copia no indica su origen, pero encaja con el estudio. Cuánto crece aquí la sacudida está en una tabla que no es pública.'
        );
      const fv = Math.round(Number(s?.Fv ?? 0) * 10) / 10;
      return T(
        en ? (fv >= 2 ? 'Soft ground: slow shaking grows here' : 'Firmer ground: slow shaking grows less here') : fv >= 2 ? 'Suelo blando: aquí crece la sacudida lenta' : 'Suelo más firme: aquí crece menos la sacudida lenta',
        (en
          ? `Building rules assume slow, rolling shaking gets about ${n(fv)} times stronger on this ground than on rock. That matters most for taller buildings.`
          : `Las normas suponen que la sacudida lenta se hace unas ${n(fv)} veces más fuerte en este suelo que en roca. Eso afecta sobre todo a los edificios más altos.`) +
          (p.confidence_tier === 'verified_official'
            ? en ? ' The outline comes from the city\'s own map. The ground under one house can still differ.' : ' El contorno viene del mapa de la propia ciudad. Aun así, el suelo bajo una casa puede ser distinto.'
            : '')
      );
    }
    case 'infrastructure': {
      const st = String(p.damage_status ?? '');
      return T(
        name.replace(/^IE (MEGACOLEGIO )?/, en ? 'School: ' : 'Colegio: '),
        `${(en ? DAMAGE_EN[st] : DAMAGE_ES[st]) ?? st}.` +
          (p.enrolled_students ? (en ? ` ${n(p.enrolled_students)} students were enrolled here.` : ` Aquí estudiaban ${n(p.enrolled_students)} estudiantes.`) : '')
      );
    }
    case 'planned_shelter':
      return T(
        en ? `Planned shelter: ${name}` : `Refugio previsto: ${name}`,
        en
          ? 'The city plan sets this place aside to house people after a disaster. It is not a meeting point, and the plan dates from 2018. Ask the authorities whether it is open.'
          : 'El plan de la ciudad reserva este lugar para alojar personas después de un desastre. No es un punto de encuentro y el plan es de 2018. Pregunta a las autoridades si está abierto.'
      );
    case 'news_report': {
      const r = (p.reports as string[]).length;
      const c = (p.press_codes as string[]).length;
      const read = en ? `${r} report${r === 1 ? '' : 's'} we read` : `${r} reporte${r === 1 ? '' : 's'} que leímos`;
      const list = en ? `${c} entr${c === 1 ? 'y' : 'ies'} in a list compiled from the press` : `${c} entrada${c === 1 ? '' : 's'} de una lista recopilada de la prensa`;
      return T(
        en ? `${name}: named in the news` : `${name}: nombrado en las noticias`,
        (en ? `This comes from ${[r && read, c && list].filter(Boolean).join(' and ')}. Several can describe the same damage. ` : `Proviene de ${[r && read, c && list].filter(Boolean).join(' y ')}. Varios pueden describir el mismo daño. `) +
          (en ? 'The pin marks the middle of the neighbourhood, not a building.' : 'El marcador señala el centro del barrio, no un edificio.')
      );
    }
    case 'impact_point':
      if (p.dataset === 'landmark_incident')
        return T(
          name,
          p.geometry_precision === 'comuna_approx'
            ? en ? 'Reported in this neighbourhood. The exact building is not known to us, so the pin only marks the area.' : 'Reportado en este barrio. No conocemos el edificio exacto, así que el marcador solo señala el sector.'
            : en ? 'Placed from its street address.' : 'Ubicado a partir de su dirección.'
        );
      if (p.dataset === 'chatmap_osm')
        return T(
          en ? 'A resident sent this report' : 'Un habitante envió este reporte',
          en ? 'It came in by WhatsApp and nobody has checked it on site. Places with more phones and more helpers get more reports.' : 'Llegó por WhatsApp y nadie lo ha verificado en el lugar. Donde hay más teléfonos y voluntarios llegan más reportes.'
        );
      return T(
        p.severity === 'Destroyed'
          ? en ? 'This building looks destroyed' : 'Este edificio se ve destruido'
          : p.severity === 'Road interruption'
            ? en ? 'The road looks blocked' : 'La vía se ve bloqueada'
            : p.severity === 'Possibly damaged'
              ? en ? 'This building may be damaged' : 'Este edificio podría estar dañado'
              : en ? 'This building looks damaged' : 'Este edificio se ve dañado',
        en ? 'Seen in satellite photos taken after the earthquake. Nobody has confirmed it on the ground for this map.' : 'Visto en fotos satelitales tomadas después del sismo. Para este mapa, nadie lo ha confirmado en el lugar.'
      );
    default:
      if (p.channel_max_pga_pct_g !== undefined) {
        const flagged = p.flagged_in_shakemap === true;
        return T(
          en ? 'A station that measures shaking' : 'Una estación que mide la sacudida',
          flagged
            ? en ? 'Its reading was set aside by the US Geological Survey, possibly because of a fault. Do not read it as weak shaking.' : 'El Servicio Geológico de EE. UU. descartó su lectura, quizá por una falla. No debe leerse como sacudida débil.'
            : en ? `At its strongest, the ground here pushed sideways with ${n(Math.round(Number(p.channel_max_pga_pct_g)))}% of the force of gravity.` : `En el momento más fuerte, el suelo empujó de lado con el ${n(Math.round(Number(p.channel_max_pga_pct_g)))}% de la fuerza de la gravedad.`
        );
      }
      if (p.confidence_tier === 'scientific_hypothesis') {
        const h = data?.hypothesesList.find((x) => x.id === p.id);
        return h ? T(en ? 'An idea, not a proven fact' : 'Una idea, no un hecho comprobado', en ? h.title_en : h.title_es) : null;
      }
      return null;
  }
}
