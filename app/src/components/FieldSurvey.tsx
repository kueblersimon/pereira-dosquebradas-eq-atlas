import React from 'react';
import { useAtlas } from '../context/AppContext';
import { HowSure } from './Plain';

const DESTROYED = '#741A10';
const DAMAGED = '#E08B74';

/** Homes damaged in each city, from the official damage survey. */
export const CitySurvey: React.FC = () => {
  const { data, lang } = useAtlas();
  if (!data) return null;
  const en = lang === 'en';
  const n = (v: number) => v.toLocaleString(en ? 'en-US' : 'es-CO');
  const d1 = (v: number) => v.toLocaleString(en ? 'en-US' : 'es-CO', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const { cities } = data.municipalComparison.field_survey.homes;
  const max = Math.max(...Object.values(cities).map((c) => c.affected_pct));
  return (
    <div className="soil-damage card">
      <p className="soil-unit">{en ? 'Damaged homes out of every 100, official damage survey, 3 October 2026' : 'Viviendas dañadas de cada 100, censo oficial de daños, 3 de octubre de 2026'}</p>
      {(['Dosquebradas', 'Pereira'] as const).map((k) => {
        const c = cities[k];
        return (
          <div key={k} className="survey-city">
            <strong>{k}<b className="mono">{d1(c.affected_pct)}</b></strong>
            <span className="soil-track survey-track">
              <i style={{ width: `${(100 * c.destroyed / c.homes / max) * 100}%`, background: DESTROYED }} />
              <i style={{ width: `${(100 * c.damaged / c.homes / max) * 100}%`, background: DAMAGED }} />
            </span>
            <small>{en ? `${n(c.destroyed)} destroyed and ${n(c.damaged)} damaged, of ${n(c.homes)} homes` : `${n(c.destroyed)} destruidas y ${n(c.damaged)} averiadas, de ${n(c.homes)} viviendas`}</small>
          </div>
        );
      })}
      <div className="soil-key">
        <span><i style={{ background: DESTROYED }} />{en ? 'destroyed or beyond repair' : 'destruidas o sin reparación posible'}</span>
        <span><i style={{ background: DAMAGED }} />{en ? 'light or moderate damage' : 'daño leve o moderado'}</span>
      </div>
      <HowSure
        title={en ? 'How sure are these numbers?' : '¿Qué tan seguros son estos números?'}
        items={en ? [
          ['#0F766E', 'An official count, still being checked', 'The housing ministry collected the numbers for the national recovery plan (page 68). The plan says they are still being compared with other registers.'],
          ['#B45309', 'Other counts differ', 'The register of people affected lists 609 destroyed homes in Dosquebradas in mid September. This later survey has 1,991. The regional government also warned that about 3,000 families there may be missing from the register.'],
          ['#64748B', 'No neighbourhoods', 'The survey is published per city only. So it cannot be compared with the ground beneath.'],
        ] : [
          ['#0F766E', 'Un conteo oficial, aún en revisión', 'El Ministerio de Vivienda reunió los números para el plan nacional de recuperación (página 68). El plan dice que todavía se comparan con otros registros.'],
          ['#B45309', 'Otros conteos son distintos', 'El registro de damnificados suma 609 viviendas destruidas en Dosquebradas a mediados de septiembre. Este censo posterior tiene 1.991. La Gobernación advirtió además que cerca de 3.000 familias de allí podrían faltar en el registro.'],
          ['#64748B', 'Sin barrios', 'El censo solo se publica por ciudad. Por eso no se puede comparar con el suelo.'],
        ]}
      />
    </div>
  );
};

/** Inspected buildings in Pereira: how often each height was found unfit to live in. */
export const HeightDamage: React.FC = () => {
  const { data, lang } = useAtlas();
  if (!data) return null;
  const en = lang === 'en';
  const n = (v: number) => v.toLocaleString(en ? 'en-US' : 'es-CO');
  const { by_storeys: rows, total } = data.municipalComparison.field_survey.inspections;
  const max = Math.max(...rows.map((r) => r.unfit_pct));
  return (
    <div className="soil-damage card">
      <p className="soil-unit">{en ? 'Buildings found unfit to live in, out of every 100 inspected in Pereira' : 'Edificios declarados inhabitables, de cada 100 inspeccionados en Pereira'}</p>
      <ul className="soil-zones height-list">
        {rows.map((r) => (
          <li key={r.storeys}>
            <span className="soil-name">{r.storeys} {r.storeys === '1' ? (en ? 'floor' : 'piso') : en ? 'floors' : 'pisos'}</span>
            <span className="soil-track"><i style={{ width: `${(r.unfit_pct / max) * 100}%`, background: r.unfit_pct > 35 ? '#C2432F' : '#8FA0B3' }} /></span>
            <b className="mono">{Math.round(r.unfit_pct)}</b>
            <small>{en ? `${n(r.unfit)} of ${n(r.inspected)}` : `${n(r.unfit)} de ${n(r.inspected)}`}</small>
          </li>
        ))}
      </ul>
      <HowSure
        title={en ? 'How sure is this?' : '¿Qué tan seguro es esto?'}
        items={en ? [
          ['#0F766E', 'Checked by people', `${n(total)} building inspections by the city of Pereira, summed up by a team of engineers (GEER) in November 2026.`],
          ['#B45309', 'Only inspected buildings', 'Buildings without damage were probably inspected less often. So this is not the share of all buildings in the city.'],
          ['#B45309', 'Few tall buildings', `Only ${n(rows.slice(-3).reduce((a, r) => a + r.inspected, 0))} inspected buildings have eight floors or more.`],
          ['#64748B', 'Height is not the only difference', 'Buildings of four and five floors may also share an age, a way of building or a neighbourhood. The report could not separate these. It has no such data for Dosquebradas.'],
        ] : [
          ['#0F766E', 'Revisado por personas', `${n(total)} inspecciones de edificios de la ciudad de Pereira, resumidas por un equipo de ingenieros (GEER) en noviembre de 2026.`],
          ['#B45309', 'Solo edificios inspeccionados', 'Los edificios sin daño probablemente se inspeccionaron menos. Por eso no es el porcentaje de todos los edificios de la ciudad.'],
          ['#B45309', 'Pocos edificios altos', `Solo ${n(rows.slice(-3).reduce((a, r) => a + r.inspected, 0))} edificios inspeccionados tienen ocho pisos o más.`],
          ['#64748B', 'La altura no es la única diferencia', 'Los edificios de cuatro y cinco pisos también pueden compartir la edad, la forma de construir o el barrio. El informe no pudo separar esto. No hay datos así para Dosquebradas.'],
        ]}
      />
    </div>
  );
};
