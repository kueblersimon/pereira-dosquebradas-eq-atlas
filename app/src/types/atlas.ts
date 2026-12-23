export type ConfidenceTier =
  | 'verified_official'
  | 'satellite_unvalidated'
  | 'citizen_reported'
  | 'approximate_digitized'
  | 'unverified_gap'
  | 'scientific_hypothesis';

export type GeometryPrecision =
  | 'exact_coords'
  | 'landmark_centroid'
  | 'comuna_approx'
  | 'digitized_polygon'
  | 'missing_geometry';

export type Language = 'en' | 'es';
export type ActiveTab = 'map' | 'physics' | 'impact' | 'hypotheses' | 'audit';

export interface SourceRecord {
  source_id: string;
  title: string;
  publisher: string;
  url: string;
  publication_date: string;
  cutoff_date: string;
  access_date: string;
  spatial_precision: string;
  confidence_tier: ConfidenceTier;
  license: string;
  raw_file: string | null;
  sha256: string | null;
  notes: string;
}

export interface SourcesDoc {
  schema_version: string;
  generated_at: string;
  sources: SourceRecord[];
}

export interface BaseProperties {
  id: string;
  name: string;
  name_es?: string;
  category: string;
  municipality: 'Pereira' | 'Dosquebradas' | 'Regional';
  confidence_tier: ConfidenceTier;
  geometry_precision: GeometryPrecision;
  cutoff_date: string;
  source_ids: string[];
  source_notes: string;
  [key: string]: unknown;
}

export interface GeoFeature {
  type: 'Feature';
  geometry: {
    type: string;
    coordinates: unknown;
  } | null;
  properties: BaseProperties;
}

export interface GeoFeatureCollection {
  type: 'FeatureCollection';
  name?: string;
  metadata?: Record<string, unknown>;
  features: GeoFeature[];
}

export interface StationSummary {
  id: string;
  name: string;
  lat: number;
  lon: number;
  distance_pereira_km: number;
  reported_pga_pct_g: number | null;
  channel_max_pga_pct_g: number | null;
  channel_max_pgv_cm_s: number | null;
  sa_0p3_pct_g: number | null;
  sa_1p0_pct_g: number | null;
  sa_3p0_pct_g: number | null;
  flagged_in_shakemap: boolean;
  vs30_m_s: number | null;
  network: string;
}

export interface EventSummary {
  event_id: string;
  title: string;
  origin_time_utc: string;
  origin_time_local: string;
  magnitude: number;
  magnitude_type: string;
  usgs_final: {
    lat: number;
    lon: number;
    depth_km: number;
    mmi_max: number;
    cdi_max: number;
    felt_reports: number;
    pager_alert: string;
    source_ids: string[];
  };
  usgs_preliminary: { depth_km: number; lat: number; lon: number; source_ids: string[] };
  sgc_reported: {
    preliminary_mag: number;
    preliminary_depth_km: number;
    revised_mag: number;
    revised_depth_km_range: string;
    lat: number;
    lon: number;
    source_ids: string[];
  };
  moment_tensor: {
    nodal_plane_1: { strike: number; dip: number; rake: number };
    nodal_plane_2: { strike: number; dip: number; rake: number };
    scalar_moment_nm: string;
    source_duration_s: number;
    derived_depth_km: number;
    interpretation_en: string;
    interpretation_es: string;
    source_ids: string[];
  };
  distance_to_pereira: {
    epicentral_km: number;
    hypocentral_km: number;
    dosquebradas_epicentral_km: number;
  };
  regional_stations_130km: StationSummary[];
  dyfi_local_cells: Array<{ cdi: number; nresp: number; lat: number; lon: number }>;
  national_context: {
    affected_people_wfp_oct27: number;
    affected_departments: number;
    rud_municipalities: number;
    emsr916_comparison_table: Array<{
      aoi: string;
      population: number;
      damaged_buildings: number;
      per_10k: number;
      pct_of_emsr: number;
    }>;
    source_ids: string[];
  };
  source_ids: string[];
}

export interface RudDay {
  date: string;
  pereira_familias: number;
  pereira_personas: number;
  pereira_destruidas: number;
  pereira_nohabitables: number;
  dosq_familias: number;
  dosq_personas: number;
  dosq_destruidas: number;
  dosq_nohabitables: number;
}

export interface UnlocatedRecord {
  id: string;
  name: string;
  municipality: string;
  cod_dane: string;
  damage_status: string;
  enrolled_students: number;
  location_hint: string;
  reason: string;
  source_ids: string[];
  cutoff_date: string;
}

export interface MunicipalComparison {
  cutoff_date: string;
  rud_capture_note: { fecha?: string; ultima_captura?: string; motivo?: string };
  municipalities: {
    Pereira: {
      dane_code: string;
      population_2026_dane: number;
      rud_familias: number;
      rud_personas: number;
      rud_pct_population: number;
      rud_viv_destruidas: number;
      rud_viv_averiadas: number;
      rud_nohabitables: number;
      rud_habitables: number;
      rud_anomaly_note_en: string;
      rud_anomaly_note_es: string;
      satellite_copernicus: number;
      satellite_copernicus_buildings: number;
      satellite_copernicus_roads: number;
      satellite_sertit: number;
      satellite_sertit_destroyed: number;
      satellite_sertit_damaged: number;
      satellite_sertit_possible: number;
      satellite_unique_monitor_note: number;
      satellite_overlap_monitor_note: number;
      satellite_disagreement_monitor_note: number;
      chatmap_reports_raw_radius: number;
      chatmap_reports_otun_split: number;
      press_points_mapadelterremoto: number;
      fasecolda_payouts_cop_billions: number;
      fasecolda_rank_colombia: number;
      source_ids: string[];
    };
    Dosquebradas: {
      dane_code: string;
      population_2026_dane: number;
      rud_familias: number;
      rud_personas: number;
      rud_pct_population: number;
      rud_viv_destruidas: number;
      rud_viv_averiadas: number;
      rud_nohabitables: number;
      rud_habitables: number;
      rud_unusable_total: number;
      satellite_copernicus: number;
      satellite_sertit: number;
      satellite_status: string;
      chatmap_reports_raw_radius: number;
      chatmap_reports_otun_split: number;
      men_schools_affected: number;
      men_students_enrolled: number;
      press_points_mapadelterremoto: number;
      press_schools_damaged: number;
      press_health_damaged: number;
      fasecolda_payouts_cop_billions: number;
      fasecolda_rank_colombia: number;
      pot_adjustment_decree: string;
      rent_subsidy_cop_monthly: number;
      source_ids: string[];
    };
  };
  fasecolda_national_dec2_2026: {
    cutoff_date: string;
    total_payouts_cop_trillions: number;
    risaralda_payouts_cop_trillions: number;
    risaralda_share_pct: number;
    top_cities_cop_billions: Array<{ city: string; amount: number; weekly: number }>;
    by_asset_type_cop_billions: { copropiedades: number; vivienda_incl_hipotecario: number; servicios_esenciales: number };
    note_en: string;
    note_es: string;
    source_ids: string[];
  };
  cross_correlations: {
    chatmap_overlap_between_query_radii: number;
    chatmap_unique_union: number;
    cop_sertit_20m_matches_computed: number;
    cop_sertit_severity_disagreements_computed: number;
    note: string;
  };
  rud_daily_series: RudDay[];
  unlocated_records: UnlocatedRecord[];
}

export interface HypothesisRecord {
  id: string;
  title_en: string;
  title_es: string;
  confidence_level: 'moderate_hypothesis' | 'exploratory_hypothesis';
  municipality: string;
  summary_en: string;
  summary_es: string;
  causal_mechanism_en: string;
  causal_mechanism_es: string;
  verification_test_en: string;
  verification_test_es: string;
  source_ids: string[];
}

export interface LayerVisibility {
  satelliteDamage: boolean;
  citizenReports: boolean;
  infrastructure: boolean;
  microzonationPereira: boolean;
  microzonationDosquebradas: boolean;
  comunas: boolean;
  coverageAndGaps: boolean;
  seismicStations: boolean;
  mmiContours: boolean;
  hillshade: boolean;
  hypotheses: boolean;
}

export interface AtlasData {
  sources: SourcesDoc;
  eventSummary: EventSummary;
  municipalComparison: MunicipalComparison;
  impactsPoints: GeoFeatureCollection;
  infrastructureNodes: GeoFeatureCollection;
  satelliteCoverage: GeoFeatureCollection;
  shakemapMmi: GeoFeatureCollection;
  shakemapStations: GeoFeatureCollection;
  microzonationPereira: GeoFeatureCollection;
  microzonationDosquebradas: GeoFeatureCollection;
  comunasApprox: GeoFeatureCollection;
  hypothesesGeo: GeoFeatureCollection;
  hypothesesList: HypothesisRecord[];
}
