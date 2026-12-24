import React from 'react';
import { AlertTriangle, Satellite, ShieldCheck } from 'lucide-react';
import { useAtlas } from '../context/AppContext';
import { More, TechDetails } from './Plain';
import { UI_TEXT } from '../i18n/translations';

export const DataAsymmetryBanner: React.FC = () => {
  const { data, lang, openVerifySources } = useAtlas();
  const t = UI_TEXT[lang];
  if (!data) return null;

  const per = data.municipalComparison.municipalities.Pereira;
  const dq = data.municipalComparison.municipalities.Dosquebradas;
  const cov = data.municipalComparison.exposure_analysis.coverage;
  const wide = data.municipalComparison.wide_damage.cities.Dosquebradas;
  const survey = data.municipalComparison.field_survey.homes.cities.Dosquebradas;
  const checks = data.municipalComparison.ground_checks;
  const igac = Object.values(checks.igac.Dosquebradas).reduce((a, b) => a + b, 0);
  const en = lang === 'en';
  const n = (v: number) => v.toLocaleString(en ? 'en-US' : 'es-CO');
  const cc = data.municipalComparison.cross_correlations;

  return (
    <div className="banner-asymmetry" id="data-asymmetry-banner">
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <AlertTriangle size={18} color="var(--tier-approx)" />
          <strong style={{ fontSize: '0.94rem', color: '#5A3400' }}>
            {lang === 'en'
              ? 'Not checked does not mean not damaged'
              : 'Sin revisar no significa sin daño'}
          </strong>
        </div>
        <button type="button" className="verify-btn" onClick={() => openVerifySources(['SRC-006', 'SRC-007', 'SRC-008', 'SRC-023', 'SRC-067', 'SRC-070', 'SRC-072', 'SRC-075', 'SRC-076'])}>
          <ShieldCheck size={12} /> {t.verifySource}
        </button>
      </div>

      <p style={{ fontSize: '0.95rem' }}>
        {en
          ? `The satellite experts left out most of Dosquebradas. Other sources fill part of the gap: ${n(checks.gas.total)} notes by the gas company, ${n(igac)} areas marked by the geographic institute, and a computer that marked ${n(wide.marked)} broken roofs. The city's own inspections are not public. The official damage survey counts ${n(survey.affected)} damaged homes there, ${n(survey.destroyed)} of them destroyed.`
          : `Los expertos satelitales dejaron por fuera casi todo Dosquebradas. Otras fuentes llenan parte del vacío: ${n(checks.gas.total)} notas de la empresa de gas, ${n(igac)} áreas marcadas por el instituto geográfico y un computador que marcó ${n(wide.marked)} techos rotos. Las inspecciones de la ciudad no son públicas. El censo oficial de daños cuenta allí ${n(survey.affected)} viviendas dañadas, ${n(survey.destroyed)} de ellas destruidas.`}
        <More>
          {en
            ? `${n(cov.Dosquebradas.footprints_unassessed)} of its ${n(cov.Dosquebradas.footprints)} buildings were outside the area Copernicus studied, which was mainly central Pereira. Later, the regional government warned that about 3,000 families in Dosquebradas may be missing from the register. The records also list ${dq.men_schools_affected} damaged schools with ${n(dq.men_students_enrolled)} students.`
            : `${n(cov.Dosquebradas.footprints_unassessed)} de sus ${n(cov.Dosquebradas.footprints)} edificios quedaron fuera del área que estudió Copernicus, sobre todo el centro de Pereira. Más tarde, la Gobernación advirtió que cerca de 3.000 familias de Dosquebradas podrían faltar en el registro. Los registros suman además ${dq.men_schools_affected} colegios dañados con ${n(dq.men_students_enrolled)} estudiantes.`}
        </More>
      </p>
      <TechDetails title={en ? 'Compare the data for both cities' : 'Comparar los datos de las dos ciudades'}>
      <div className="grid-2">
        <div style={{ background: '#fff', border: '1px solid #E9C484', borderRadius: 8, padding: 11 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
            <span style={{ fontWeight: 700, fontSize: '0.88rem' }}>Pereira (DANE {per.dane_code})</span>
            <span className="badge badge-satellite_unvalidated">
              <Satellite size={10} /> {en ? '2 services' : '2 servicios'}
            </span>
          </div>
          <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginTop: 6, display: 'grid', gap: 3 }}>
            <div>Copernicus EMSR916: <strong className="mono">{per.satellite_copernicus}</strong> {en ? 'points' : 'puntos'} ({per.satellite_copernicus_buildings} {en ? 'buildings' : 'edificios'} + {per.satellite_copernicus_roads} {en ? 'roads' : 'vías'})</div>
            <div>ICube-SERTIT (Charter 1048): <strong className="mono">{per.satellite_sertit}</strong> {en ? 'points' : 'puntos'} ({per.satellite_sertit_destroyed} {en ? 'destroyed' : 'destruidos'})</div>
            <div>{en ? 'Both services within 20 m' : 'Ambos servicios a menos de 20 m'}: <strong className="mono">{cc.cop_sertit_20m_matches_computed}</strong>, {en ? 'severity differs in' : 'con severidad distinta en'} <strong className="mono">{cc.cop_sertit_severity_disagreements_computed}</strong>*</div>
            <div>{en ? 'Buildings in Copernicus area' : 'Edificios en el área Copernicus'}: <strong className="mono">{n(cov.Pereira.footprints_in_copernicus_aoi)}</strong>. {en ? 'Cuba, San Joaquín, Villa Santana and other comunas were not covered' : 'Cuba, San Joaquín, Villa Santana y otras comunas no fueron cubiertas'}</div>
            <div>{en ? 'RUD oddity' : 'Rareza del RUD'}: <strong className="mono">{per.rud_viv_averiadas}</strong> {en ? 'homes "damaged" against' : 'viviendas "averiadas" frente a'} <strong className="mono">{n(per.rud_nohabitables)}</strong> {en ? 'uninhabitable' : 'no habitables'}</div>
          </div>
        </div>

        <div style={{ background: '#EDF0F3', border: '1.5px dashed #526071', borderRadius: 8, padding: 11 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
            <span style={{ fontWeight: 700, fontSize: '0.88rem' }}>Dosquebradas (DANE {dq.dane_code})</span>
            <span className="badge badge-unverified_gap">{Math.round((100 * cov.Dosquebradas.footprints_unassessed) / cov.Dosquebradas.footprints)}% {en ? 'not assessed by experts' : 'sin evaluar por expertos'}</span>
          </div>
          <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginTop: 6, display: 'grid', gap: 3 }}>
            <div>{en ? 'Buildings outside the Copernicus area' : 'Edificios fuera del área Copernicus'}: <strong className="mono">{n(cov.Dosquebradas.footprints_unassessed)}</strong> {en ? 'of' : 'de'} <strong className="mono">{n(cov.Dosquebradas.footprints)}</strong></div>
            <div>{en ? 'Copernicus points on the Dosquebradas riverbank' : 'Puntos Copernicus en la ribera de Dosquebradas'}: <strong className="mono">{dq.copernicus_points_on_river_edge}</strong></div>
            <div>{en ? 'RUD destroyed + uninhabitable' : 'RUD destruidas + no habitables'}: <strong className="mono">{n(dq.rud_unusable_total)}</strong> {en ? 'homes' : 'viviendas'} ({dq.rud_viv_destruidas} {en ? 'destroyed' : 'destruidas'})</div>
            <div>{en ? 'Schools affected (MEN)' : 'Colegios afectados (MEN)'}: <strong className="mono">{dq.men_schools_affected}</strong> (<strong className="mono">{n(dq.men_students_enrolled)}</strong> {en ? 'students' : 'estudiantes'})</div>
            <div>{en ? 'Citizen reports inside the municipal boundary' : 'Reportes ciudadanos dentro del límite municipal'}: <strong className="mono">{dq.chatmap_reports_in_boundary}</strong></div>
          </div>
        </div>
      </div>

      <p style={{ fontSize: '0.7rem', color: '#7C4700' }}>
        {lang === 'en'
          ? '*Computed directly from archived raw GeoJSON coordinates (≤20 m). Official datosdelterremoto.org monitor uses building-footprint snapping (108 overlaps / 48–49 severity disagreements).'
          : '*Calculado directamente desde los GeoJSON originales (≤20 m). El monitor oficial datosdelterremoto.org usa polígonos de tejado (108 solapes / 48–49 desacuerdos).'}
      </p>
      </TechDetails>
    </div>
  );
};
