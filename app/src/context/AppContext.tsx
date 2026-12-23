import React, { createContext, useContext, useEffect, useState, useCallback, useMemo } from 'react';
import type {
  ActiveTab,
  AtlasData,
  GeoFeature,
  Language,
  LayerVisibility,
  SourceRecord,
} from '../types/atlas';

interface AppContextValue {
  data: AtlasData | null;
  loading: boolean;
  error: string | null;
  lang: Language;
  setLang: (l: Language) => void;
  activeTab: ActiveTab;
  setActiveTab: (t: ActiveTab) => void;
  auditMode: boolean;
  setAuditMode: (v: boolean) => void;
  splitMode: boolean;
  setSplitMode: (v: boolean) => void;
  visibleLayers: LayerVisibility;
  setVisibleLayers: React.Dispatch<React.SetStateAction<LayerVisibility>>;
  toggleLayer: (k: keyof LayerVisibility) => void;
  applyPreset: (preset: LayerPreset) => void;
  selectedFeature: GeoFeature | null;
  setSelectedFeature: (f: GeoFeature | null) => void;
  activeSourceIds: string[] | null;
  openVerifySources: (ids: string[]) => void;
  closeVerifySources: () => void;
  sourceMap: Record<string, SourceRecord>;
  flyTarget: { lng: number; lat: number; zoom: number; ts: number } | null;
  flyToOnMap: (lng: number, lat: number, zoom?: number, enableHyp?: boolean) => void;
}

export type LayerPreset = 'damage' | 'rate' | 'felt' | 'why' | 'gaps' | 'hypotheses';

const DEFAULT_LAYERS: LayerVisibility = {
  satelliteDamage: true,
  citizenReports: true,
  infrastructure: true,
  microzonationPereira: true,
  microzonationDosquebradas: true,
  comunas: false,
  coverageAndGaps: true,
  seismicStations: false,
  mmiContours: false,
  hillshade: true,
  hypotheses: false,
  damageGrid: false,
  feltIntensity: false,
};

const NO_LAYERS = Object.fromEntries(Object.keys(DEFAULT_LAYERS).map((k) => [k, false])) as unknown as LayerVisibility;

const PRESETS: Record<Exclude<LayerPreset, 'hypotheses'>, Partial<LayerVisibility>> = {
  damage: { satelliteDamage: true, citizenReports: true, infrastructure: true, comunas: true, coverageAndGaps: true },
  rate: { damageGrid: true, coverageAndGaps: true },
  felt: { feltIntensity: true, seismicStations: true, mmiContours: true },
  why: {
    satelliteDamage: true,
    infrastructure: true,
    microzonationPereira: true,
    microzonationDosquebradas: true,
    seismicStations: true,
    mmiContours: true,
    hillshade: true,
  },
  gaps: { satelliteDamage: true, citizenReports: true, infrastructure: true, coverageAndGaps: true, seismicStations: true },
};

const DATA_FILES = {
  sources: 'sources.json',
  eventSummary: 'event_summary.json',
  municipalComparison: 'municipal_comparison.json',
  impactsPoints: 'impacts_points.geojson',
  infrastructureNodes: 'infrastructure_nodes.geojson',
  satelliteCoverage: 'satellite_coverage.geojson',
  shakemapMmi: 'shakemap_mmi.geojson',
  shakemapStations: 'shakemap_stations.geojson',
  microzonationPereira: 'microzonation_pereira.geojson',
  microzonationDosquebradas: 'microzonation_dosquebradas.geojson',
  comunasApprox: 'comunas_approx.geojson',
  hypothesesGeo: 'hypotheses.geojson',
  hypothesesList: 'hypotheses.json',
  damageGrid: 'damage_grid.geojson',
  feltIntensity: 'felt_intensity.geojson',
  pressInventory: 'press_inventory.json',
  terrainTransect: 'terrain_transect.json',
} satisfies Record<keyof AtlasData, string>;

const AppContext = createContext<AppContextValue | null>(null);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [data, setData] = useState<AtlasData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lang, setLang] = useState<Language>('en');
  const [activeTab, setActiveTab] = useState<ActiveTab>('map');
  const [auditMode, setAuditMode] = useState(false);
  const [splitMode, setSplitMode] = useState(false);
  const [visibleLayers, setVisibleLayers] = useState<LayerVisibility>(DEFAULT_LAYERS);
  const [selectedFeature, setSelectedFeature] = useState<GeoFeature | null>(null);
  const [activeSourceIds, setActiveSourceIds] = useState<string[] | null>(null);
  const [flyTarget, setFlyTarget] = useState<{ lng: number; lat: number; zoom: number; ts: number } | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function loadAll() {
      try {
        const preloaded = (window as unknown as { __ATLAS_DATA__?: AtlasData }).__ATLAS_DATA__;
        if (preloaded && preloaded.sources && preloaded.impactsPoints) {
          if (!cancelled) setData(preloaded);
          return;
        }
        const entries = await Promise.all(
          Object.entries(DATA_FILES).map(async ([key, f]) => {
            const res = await fetch(`./data/${f}`);
            if (!res.ok) throw new Error(`Failed to fetch ./data/${f} (${res.status})`);
            const doc = await res.json();
            return [key, key === 'hypothesesList' ? doc.hypotheses : doc];
          })
        );
        if (cancelled) return;
        setData(Object.fromEntries(entries) as AtlasData);
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : String(e));
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    loadAll();
    return () => {
      cancelled = true;
    };
  }, []);

  const sourceMap = useMemo(() => {
    const m: Record<string, SourceRecord> = {};
    if (data) {
      for (const s of data.sources.sources) {
        m[s.source_id] = s;
      }
    }
    return m;
  }, [data]);

  const toggleLayer = useCallback((k: keyof LayerVisibility) => {
    setVisibleLayers((prev) => ({ ...prev, [k]: !prev[k] }));
  }, []);

  const applyPreset = useCallback((preset: LayerPreset) => {
    if (preset === 'hypotheses') {
      setVisibleLayers((prev) => ({
        ...prev,
        hypotheses: true,
        microzonationPereira: true,
        microzonationDosquebradas: true,
        coverageAndGaps: true,
      }));
      return;
    }
    setVisibleLayers({ ...NO_LAYERS, ...PRESETS[preset] });
    setAuditMode(preset === 'gaps');
  }, []);

  const openVerifySources = useCallback((ids: string[]) => {
    setActiveSourceIds(ids.length > 0 ? ids : null);
  }, []);

  const closeVerifySources = useCallback(() => setActiveSourceIds(null), []);

  const flyToOnMap = useCallback((lng: number, lat: number, zoom = 12.6, enableHyp = false) => {
    if (enableHyp) {
      setVisibleLayers((prev) => ({ ...prev, hypotheses: true }));
    }
    setActiveTab('map');
    setFlyTarget({ lng, lat, zoom, ts: Date.now() });
  }, []);

  return (
    <AppContext.Provider
      value={{
        data,
        loading,
        error,
        lang,
        setLang,
        activeTab,
        setActiveTab,
        auditMode,
        setAuditMode,
        splitMode,
        setSplitMode,
        visibleLayers,
        setVisibleLayers,
        toggleLayer,
        applyPreset,
        selectedFeature,
        setSelectedFeature,
        activeSourceIds,
        openVerifySources,
        closeVerifySources,
        sourceMap,
        flyTarget,
        flyToOnMap,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export function useAtlas(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useAtlas must be used inside AppProvider');
  return ctx;
}
