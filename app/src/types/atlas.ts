export type ConfidenceTier =
  | 'verified_official'
  | 'satellite_unvalidated'
  | 'citizen_reported'
  | 'approximate_digitized'
  | 'unverified_gap'
  | 'scientific_hypothesis';

export type GeometryPrecision =
  | 'exact_coords'
  | 'reported_coords'
  | 'address_interpolated'
  | 'landmark_centroid'
  | 'comuna_approx'
  | 'digitized_polygon'
  | 'digitized_line'
  | 'missing_geometry';

export type Language = 'en' | 'es';
export type ActiveTab = 'story' | 'map' | 'impact' | 'ready' | 'hypotheses' | 'audit';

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
  shakemap_flags: string[];
  hypocentral_km: number;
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
      hypocentral_km: number;
      pager_mmi: number;
    }>;
    source_ids: string[];
  };
  source_ids: string[];
}

export interface RudDay {
  date: string;
  pereira_familias: number | null;
  pereira_personas: number | null;
  pereira_destruidas: number | null;
  pereira_nohabitables: number | null;
  dosq_familias: number | null;
  dosq_personas: number | null;
  dosq_destruidas: number | null;
  dosq_nohabitables: number | null;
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

export interface DamageRate {
  footprints: number;
  copernicus_buildings: number;
  per_1000: number | null;
}

export interface ComunaExposure {
  id: string;
  name: string;
  municipality: string;
  area_km2: number;
  footprints: number;
  copernicus_aoi_pct: number;
  copernicus_per_1000: number | null;
  copernicus_footprints_assessed: number;
  copernicus: number;
  sertit: number;
  ciudadanos: number;
}

/** Counted from Microsoft's roof-by-roof marks. `low` and `high` span three maps of roofs. */
export interface RoofCount {
  roofs: number;
  roofs_clear: number;
  marked: number;
  unsure: number;
  per_1000: number;
}

export interface RoofRate extends RoofCount {
  low: number;
  high: number;
}

interface Look {
  rubble: number;
  unclear: number;
  nothing: number;
}

/** Damage counted by people on the ground: homes per city, and inspected buildings by height in Pereira. */
export interface FieldSurvey {
  homes: { source_id: string; cutoff_date: string; cities: Record<'Pereira' | 'Dosquebradas', { damaged: number; destroyed: number; affected: number; homes: number; affected_pct: number }> };
  inspections: { source_id: string; cutoff_date: string; total: number; by_storeys: Array<{ storeys: string; habitable: number; restricted: number; unfit: number; inspected: number; unfit_pct: number }> };
}

export interface WideDamage {
  source_ids: string[];
  picture_date: string;
  squares: { total: number; experts: number; computer: number; new: number };
  cities: Record<'Pereira' | 'Dosquebradas', RoofRate & { buildings: number; buildings_in_assessed_squares: number; covered_pct: number }>;
  soil: { Pereira: Array<RoofRate & { zone: string; fv: number }>; Dosquebradas: Array<RoofRate & { zone: string }> };
  soil_test_fine: { ratio: number; ratio_versions: [number, number]; ratio_without_hottest: number; ratio_without_hottest_versions: [number, number] };
  soil_test: {
    soft_zones: string[];
    soft: RoofCount;
    firm: RoofCount;
    ratio: number;
    ratio_versions: [number, number];
    shift_m: number;
    ratio_moved: [number, number];
    hottest_districts: string[];
    hottest_marked: number;
    ratio_without_hottest: number;
    ratio_without_hottest_versions: [number, number];
    without_hottest: { soft: RoofCount; firm: RoofCount };
  };
  dosquebradas_hotspot: { name: string; radius_m: number; marked: number; marked_in_city: number };
  districts: Array<RoofRate & { name: string }>;
  checks: {
    distance_m: number;
    found_of_expert_points: Record<'sertit_destroyed' | 'sertit_damaged' | 'copernicus', { points: number; near_a_mark: number }>;
    our_look: Record<'sure' | 'unsure' | 'not_marked', Look>;
  };
}

export interface ExposureAnalysis {
  source_ids: string[];
  coverage: Record<
    'Pereira' | 'Dosquebradas',
    { footprints: number; footprints_in_copernicus_aoi: number; footprints_unassessed: number; copernicus_building_points: number }
  >;
  comunas: ComunaExposure[];
  soil_zones: Array<DamageRate & { zone: string }>;
  soil_tests: Record<
    'deep_ash' | 'deep_ash_and_fill',
    { zones: string[]; inside: DamageRate; rest_of_aoi: DamageRate; ratio: number; shift_m: number; ratio_min: number; ratio_max: number }
  >;
}

export interface PressItem {
  code: string;
  municipality: string;
  severity: 'Colapso' | 'Grave' | 'Moderado' | 'Leve' | 'Sin evaluar';
  kind: string;
  title: string;
  sector: string | null;
  status: 'Confirmado' | 'Reportado' | 'Verificando';
  n_sources: number;
  withheld: boolean;
  cutoff_date: string;
}

export interface PressInventory {
  source_ids: string[];
  note: string;
  excluded: { not_physical: number; retracted: number; names_withheld: number };
  items: PressItem[];
}

export interface NewsReport {
  id: string;
  source: string;
  outlet: string;
  date: string;
  kind: 'press' | 'authority' | 'social';
  en: string;
  es: string;
  /** Only for reports without a pin */
  where_en?: string;
  where_es?: string;
  /** Another report says something different about the same place */
  disputed: boolean;
  pinned: boolean;
  places: Array<{ municipality: string; name: string }>;
}

export interface NewsList {
  source_ids: string[];
  reports: NewsReport[];
}

/** Data for the 3D view: relief with surface geology, and the USGS rupture model. */
export interface Tectonics {
  source_ids: string[];
  window: [number, number, number, number];
  land: number[][][];
  /** Rough outlines of all continents, for the planet. */
  globe: number[][][];
  /** Edges of the plates on the whole planet (PB2002). */
  plate_edges: number[][][];
  /** Points spread over the Earth: longitude, latitude, movement east and north in mm a year, code of the plate. */
  plate_moves: Array<[number, number, number, number, string]>;
  trench: Array<[number, number]>;
  malpelo: [number, number];
  volcanoes: Array<{ name: string; lon: number; lat: number }>;
  speed_mm_yr: number;
  bearing_deg: number;
  east_mm_yr: number;
  speed_range_mm_yr: [number, number];
  /** Past speed at the trench, step by step back in time. mm a year equals km per million years. */
  history: Array<{ from_ma: number; to_ma: number; east: number; north: number }>;
  /** Top of the sinking plate today, km from the trench and km deep, at two latitudes. */
  cuts: { here: Array<[number, number]>; north: Array<[number, number]> };
  cut_lat: { here: number; north: number };
  start: { x_km: number; depth_km: number };
  pereira_x_km: number;
  ruiz_x_km: number;
  coast_x_km: number;
  derived: { rock_in_trench_ma: number; rock_in_trench_late_ma: number; sunk_km: number; inside_km: number; malpelo_km: number; malpelo_in_ma: number };
}

export interface ReliefGrid {
  bounds: [number, number, number, number];
  nx: number;
  ny: number;
  elevation_m: number[];
}
export interface Relief {
  source_ids: string[];
  region: ReliefGrid;
  /** `group` is the surface rock, an index into underground.groups, or -1. */
  city: ReliefGrid & { group: number[] };
}
export interface Underground {
  source_ids: string[];
  groups: Array<{ id: string; color: string; en: string; es: string }>;
  block: { bounds: [number, number, number, number]; nx: number; ny: number; elevation_m: number[]; group: number[] };
  city: { bounds: [number, number, number, number]; nx: number; ny: number; elevation_m: number[]; group: number[] };
  event_date: string;
  origin: { lon: number; lat: number; depth_km: number; horizontal_error_km: number; vertical_error_km: number };
  model: {
    lon: number;
    lat: number;
    depth_km: number;
    strike: number;
    dip: number;
    length_km: number;
    width_km: number;
    top_km: number;
    bottom_km: number;
    max_slip_m: number;
    strongest: { lon: number; lat: number; depth_km: number };
    strongest_t_s: number;
    later_quakes_off_km: number;
    other_plane: { strike: number; dip: number };
    main_band_km: [number, number];
    main_band_share: number;
    t05_s: number;
    t95_s: number;
    crust_base_km: number;
  };
  plate: {
    bounds: [number, number, number, number];
    nx: number;
    ny: number;
    top_km: Array<number | null>;
    at_start: { top_km: number; uncertainty_km: number; thickness_km: number };
  };
  section: {
    source_ids: string[];
    lat: number;
    points: Array<[number, number]>;
    strips: Array<{ from: number; to: number; group: string; symbol: string }>;
    rock_from: number;
    anchors: Array<{ id: string; from: number; to: number; low: number; high: number | null; source: string }>;
  };
  quakes: Array<{ p: [number, number, number]; mag: number; date: string; km: number }>;
  patches: Array<{ c: Array<[number, number, number]>; slip: number; t: number }>;
}

export interface TerrainTransect {
  columns: string[];
  waypoints: Array<{ name: string; km: number }>;
  points: Array<[number, number, number, number]>;
  source_ids: string[];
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
      chatmap_reports_in_boundary: number;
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
      copernicus_points_on_river_edge: number;
      chatmap_reports_raw_radius: number;
      chatmap_reports_in_boundary: number;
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
  exposure_analysis: ExposureAnalysis;
  wide_damage: WideDamage;
  field_survey: FieldSurvey;
  ground_checks: GroundChecks;
  rud_daily_series: RudDay[];
  unlocated_records: UnlocatedRecord[];
}

export interface InspectedGroup { inspected: number; unfit: number; unfit_pct: number }
export interface InspectedGround extends InspectedGroup { buildings: number; unfit_per_1000: number; inspected_per_1000: number }
/** What people saw on the ground: city inspections, notes of the gas company, areas marked by IGAC. */
export interface GroundChecks {
  source_ids: string[];
  inspections: { total: number; verdicts: Record<'HABITABLE' | 'USO RESTRINGIDO' | 'NO HABITABLE', number>; placed: number; on_map: number };
  gas: { total: number; rated: number; heavy: number; on_map: number };
  igac: Record<'Dosquebradas' | 'Pereira', { destroyed: number; affected: number; unconfirmed: number }>;
  squares: Record<'Dosquebradas' | 'Pereira', { total: number; looked_at: number; heavy: number; heavy_twice: number }>;
  soil_test: {
    soft: InspectedGround;
    firm: InspectedGround;
    ratio_per_building: number;
    ratio_moved: [number, number];
    shift_m: number;
    ratio_visits: number;
    without_hottest: { soft: InspectedGround; firm: InspectedGround };
    ratio_without_hottest: number;
    by_floors: Array<{ from: number; to: number | null; soft: InspectedGroup; firm: InspectedGroup }>;
  };
  zones: Array<InspectedGround & { zone: string; fv: number }>;
  dosquebradas_zones: Array<{ zone: string; buildings: number; gas_visits: number; gas_heavy: number; gas_heavy_per_1000: number; igac_areas: number; igac_per_1000: number; computer_per_1000: number; computer_marked: number }>;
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
  /** All sources side by side, or only the one picked in `source`. */
  allDamage: boolean;
  inspections: boolean;
  igacAreas: boolean;
  wideDamage: boolean;
  damageGrid: boolean;
  feltIntensity: boolean;
  activeFaults: boolean;
  geologyUnits: boolean;
  newsReports: boolean;
  plannedShelters: boolean;
  satellitePhoto: boolean;
  /** The everyday street map of OpenStreetMap in place of the plain grey one. */
  streetMap: boolean;
}

export interface FlyTarget {
  lng: number;
  lat: number;
  zoom: number;
  pitch?: number;
  bearing?: number;
  ts: number;
}

export interface PereiraRecords {
  source_ids: string[];
  quantity: string;
  periods_s: number[];
  usgs_expected_rock_pga_g: number;
  stations: Array<{ id: string; ground: 'volcanic' | 'fill' | 'rock'; sa_g: Array<number | null> }>;
}

/** A photo we may show, or a video that only loads when tapped. */
export interface MediaItem {
  id: string;
  /** photo and clip are freely licensed copies, video is a newsroom's own upload on YouTube */
  kind: 'photo' | 'clip' | 'video';
  /** File under media/. Videos have none: their preview picture is not ours to copy. */
  file?: string;
  poster?: string;
  /** Filmed upright, like most phone videos */
  upright?: boolean;
  width?: number;
  height?: number;
  youtube?: string;
  chapter: 'hero' | 'buildings' | 'city' | 'after';
  title: { en: string; es: string };
  text: { en: string; es: string };
  date?: string;
  /** What the date and place rest on. */
  basis: { en: string; es: string };
  credit: string;
  licence?: string;
  licence_url?: string;
  page: string;
  source: string;
}
export interface MediaList {
  source_ids: string[];
  items: MediaItem[];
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
  allDamage: GeoFeatureCollection;
  wideDamage: GeoFeatureCollection;
  damageGrid: GeoFeatureCollection;
  feltIntensity: GeoFeatureCollection;
  activeFaults: GeoFeatureCollection;
  geologyUnits: GeoFeatureCollection;
  underground: Underground;
  tectonics: Tectonics;
  relief: Relief;
  media: MediaList;
  pereiraRecords: PereiraRecords;
  pressInventory: PressInventory;
  newsReports: GeoFeatureCollection;
  newsList: NewsList;
  sheltersPlanned: GeoFeatureCollection;
  terrainTransect: TerrainTransect;
}
