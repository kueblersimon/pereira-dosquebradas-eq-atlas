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
  applyPreset: (preset: 'damage' | 'why' | 'gaps' | 'hypotheses') => void;
  selectedFeature: GeoFeature | null;
  setSelectedFeature: (f: GeoFeature | null) => void;
  activeSourceIds: string[] | null;
  openVerifySources: (ids: string[]) => void;
  closeVerifySources: () => void;
  sourceMap: Record<string, SourceRecord>;
  flyTarget: { lng: number; lat: number; zoom: number; ts: number } | null;
  flyToOnMap: (lng: number, lat: number, zoom?: number, enableHyp?: boolean) => void;
}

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
};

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
        const files = [
          'sources.json',
          'event_summary.json',
          'municipal_comparison.json',
          'impacts_points.geojson',
          'infrastructure_nodes.geojson',
          'satellite_coverage.geojson',
          'shakemap_mmi.geojson',
          'shakemap_stations.geojson',
          'microzonation_pereira.geojson',
          'microzonation_dosquebradas.geojson',
          'comunas_approx.geojson',
          'hypotheses.geojson',
          'hypotheses.json',
        ];
        const results = await Promise.all(
          files.map(async (f) => {
            const res = await fetch(`./data/${f}`);
            if (!res.ok) throw new Error(`Failed to fetch ./data/${f} (${res.status})`);
            return res.json();
          })
        );
        if (cancelled) return;
        setData({
          sources: results[0],
          eventSummary: results[1],
          municipalComparison: results[2],
          impactsPoints: results[3],
          infrastructureNodes: results[4],
          satelliteCoverage: results[5],
          shakemapMmi: results[6],
          shakemapStations: results[7],
          microzonationPereira: results[8],
          microzonationDosquebradas: results[9],
          comunasApprox: results[10],
          hypothesesGeo: results[11],
          hypothesesList: results[12].hypotheses,
        });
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

  const applyPreset = useCallback((preset: 'damage' | 'why' | 'gaps' | 'hypotheses') => {
    if (preset === 'damage') {
      setVisibleLayers({
        satelliteDamage: true,
        citizenReports: true,
        infrastructure: true,
        microzonationPereira: false,
        microzonationDosquebradas: false,
        comunas: true,
        coverageAndGaps: true,
        seismicStations: false,
        mmiContours: false,
        hillshade: false,
        hypotheses: false,
      });
      setAuditMode(false);
    } else if (preset === 'why') {
      setVisibleLayers({
        satelliteDamage: true,
        citizenReports: false,
        infrastructure: true,
        microzonationPereira: true,
        microzonationDosquebradas: true,
        comunas: false,
        coverageAndGaps: false,
        seismicStations: true,
        mmiContours: true,
        hillshade: true,
        hypotheses: false,
      });
    } else if (preset === 'gaps') {
      setVisibleLayers({
        satelliteDamage: true,
        citizenReports: true,
        infrastructure: true,
        microzonationPereira: false,
        microzonationDosquebradas: false,
        comunas: false,
        coverageAndGaps: true,
        seismicStations: true,
        mmiContours: false,
        hillshade: false,
        hypotheses: false,
      });
      setAuditMode(true);
    } else {
      setVisibleLayers((prev) => ({
        ...prev,
        hypotheses: true,
        microzonationPereira: true,
        microzonationDosquebradas: true,
        coverageAndGaps: true,
      }));
    }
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
