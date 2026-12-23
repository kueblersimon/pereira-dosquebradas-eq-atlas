import React, { useEffect, useRef, useState, useCallback } from 'react';
import maplibregl, { Map as MapLibreMap, type GeoJSONSource } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { Columns2, MoveHorizontal, Sparkles, ShieldAlert } from 'lucide-react';
import { useAtlas } from '../context/AppContext';
import { UI_TEXT } from '../i18n/translations';
import { LayerControlPanel } from './LayerControlPanel';
import { RegionalInset } from './RegionalInset';
import { FallbackCanvasMap } from './FallbackCanvasMap';
import { FELT_STEPS, RATE_STEPS, RampLegend, UNASSESSED_COLOR } from './mapScales';
import type { AtlasData, GeoFeature, LayerVisibility } from '../types/atlas';

const INITIAL_CENTER: [number, number] = [-75.695, 4.819];
const INITIAL_ZOOM = 12.15;

/** Soil-and-terrain view shown on the right half of the swipe comparison. */
const compareLayers = (hypotheses: boolean): LayerVisibility => ({
  satelliteDamage: false,
  citizenReports: false,
  infrastructure: true,
  microzonationPereira: true,
  microzonationDosquebradas: true,
  comunas: false,
  coverageAndGaps: false,
  seismicStations: true,
  mmiContours: true,
  hillshade: true,
  hypotheses,
  damageGrid: false,
  feltIntensity: false,
});

function canRunMapLibre(): boolean {
  try {
    const params = new URLSearchParams(window.location.search);
    if (params.get('fallback') === '1') return false;
    const testCanvas = document.createElement('canvas');
    const gl2 = testCanvas.getContext('webgl2');
    if (!gl2) return false;
    if (typeof Worker === 'undefined' || typeof URL?.createObjectURL !== 'function') return false;
    // Quick smoke-test to detect CSP/sandbox Blob Worker blocks
    const blob = new Blob([''], { type: 'application/javascript' });
    const url = URL.createObjectURL(blob);
    try {
      const w = new Worker(url);
      w.terminate();
    } finally {
      URL.revokeObjectURL(url);
    }
    return true;
  } catch {
    return false;
  }
}

function createHatchPattern(strokeColor: string, bgColor: string, size = 14, cross = false): ImageData {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = bgColor;
  ctx.fillRect(0, 0, size, size);
  ctx.strokeStyle = strokeColor;
  ctx.lineWidth = cross ? 1.6 : 1.5;
  ctx.beginPath();
  ctx.moveTo(-2, size + 2);
  ctx.lineTo(size + 2, -2);
  ctx.moveTo(-2, 2);
  ctx.lineTo(2, -2);
  ctx.moveTo(size - 2, size + 2);
  ctx.lineTo(size + 2, size - 2);
  ctx.stroke();
  if (cross) {
    ctx.beginPath();
    ctx.moveTo(-2, -2);
    ctx.lineTo(size + 2, size + 2);
    ctx.moveTo(size - 2, -2);
    ctx.lineTo(size + 2, 2);
    ctx.moveTo(-2, size - 2);
    ctx.lineTo(2, size + 2);
    ctx.stroke();
  }
  return ctx.getImageData(0, 0, size, size);
}

function createDotPattern(color: string, size = 12): ImageData {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = 'rgba(79, 70, 229, 0.08)';
  ctx.fillRect(0, 0, size, size);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, 1.3, 0, Math.PI * 2);
  ctx.fill();
  return ctx.getImageData(0, 0, size, size);
}

function buildBaseStyle(): maplibregl.StyleSpecification {
  return {
    version: 8,
    sources: {
      esriBase: {
        type: 'raster',
        tiles: [
          'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}',
        ],
        tileSize: 256,
        attribution: '&copy; Esri, HERE, Garmin, OpenStreetMap contributors',
      },
      esriRef: {
        type: 'raster',
        tiles: [
          'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Reference/MapServer/tile/{z}/{y}/{x}',
        ],
        tileSize: 256,
      },
      terrainDem: {
        type: 'raster-dem',
        tiles: ['https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'],
        tileSize: 256,
        encoding: 'terrarium',
        maxzoom: 14,
      },
    },
    layers: [
      {
        id: 'basemap-esri-base',
        type: 'raster',
        source: 'esriBase',
        paint: { 'raster-opacity': 0.96 },
      },
      {
        id: 'dem-hillshade',
        type: 'hillshade',
        source: 'terrainDem',
        layout: { visibility: 'visible' },
        paint: {
          'hillshade-exaggeration': 0.38,
          'hillshade-shadow-color': '#526071',
          'hillshade-highlight-color': '#ffffff',
          'hillshade-accent-color': '#9a8f7a',
        },
      },
      {
        id: 'basemap-esri-ref',
        type: 'raster',
        source: 'esriRef',
        paint: { 'raster-opacity': 0.9 },
      },
    ],
  };
}

function filterValidFeatures(fc: { type: 'FeatureCollection'; features: GeoFeature[] }) {
  return {
    type: 'FeatureCollection' as const,
    features: fc.features.filter((f) => f.geometry !== null),
  };
}

function registerAtlasLayers(
  map: MapLibreMap,
  data: AtlasData,
  onSelect: (f: GeoFeature) => void
) {
  if (!map.hasImage('hatch-approx')) {
    map.addImage('hatch-approx', createHatchPattern('rgba(184, 107, 0, 0.42)', 'rgba(253, 243, 225, 0.16)', 12));
  }
  if (!map.hasImage('hatch-gap')) {
    map.addImage('hatch-gap', createHatchPattern('rgba(82, 96, 113, 0.5)', 'rgba(237, 240, 243, 0.45)', 14, true));
  }
  if (!map.hasImage('stipple-hyp')) {
    map.addImage('stipple-hyp', createDotPattern('rgba(79, 70, 229, 0.42)', 12));
  }

  // Sources
  const sources: Record<string, object> = {
    mzPereira: filterValidFeatures(data.microzonationPereira),
    mzDosq: filterValidFeatures(data.microzonationDosquebradas),
    comunas: filterValidFeatures(data.comunasApprox),
    satCov: filterValidFeatures(data.satelliteCoverage),
    mmi: filterValidFeatures(data.shakemapMmi),
    hypotheses: filterValidFeatures(data.hypothesesGeo),
    satPoints: {
      type: 'FeatureCollection',
      features: data.impactsPoints.features.filter(
        (f) => f.geometry !== null && f.properties.confidence_tier === 'satellite_unvalidated'
      ),
    },
    citizenPoints: {
      type: 'FeatureCollection',
      features: data.impactsPoints.features.filter(
        (f) => f.geometry !== null && f.properties.dataset === 'chatmap_osm'
      ),
    },
    incidents: {
      type: 'FeatureCollection',
      features: data.impactsPoints.features.filter(
        (f) => f.geometry !== null && f.properties.dataset === 'landmark_incident'
      ),
    },
    infra: filterValidFeatures(data.infrastructureNodes),
    stations: filterValidFeatures(data.shakemapStations),
    damageGrid: filterValidFeatures(data.damageGrid),
    feltIntensity: filterValidFeatures(data.feltIntensity),
  };

  for (const [id, geo] of Object.entries(sources)) {
    if (!map.getSource(id)) {
      map.addSource(id, { type: 'geojson', data: geo as GeoJSON.GeoJSON });
    }
  }

  // 1. Satellite coverage vs. blind spot
  map.addLayer({
    id: 'sat-cov-fill',
    type: 'fill',
    source: 'satCov',
    paint: {
      'fill-color': ['case', ['==', ['get', 'coverage_status'], 'unmapped_gap'], '#64748B', '#0F766E'],
      'fill-opacity': ['case', ['==', ['get', 'coverage_status'], 'unmapped_gap'], 0.22, 0.08],
    },
  });
  map.addLayer({
    id: 'sat-cov-hatch',
    type: 'fill',
    source: 'satCov',
    filter: ['==', ['get', 'coverage_status'], 'unmapped_gap'],
    paint: { 'fill-pattern': 'hatch-gap', 'fill-opacity': 0.5 },
  });
  map.addLayer({
    id: 'sat-cov-line',
    type: 'line',
    source: 'satCov',
    paint: {
      'line-color': ['case', ['==', ['get', 'coverage_status'], 'unmapped_gap'], '#475569', '#0F766E'],
      'line-width': ['case', ['==', ['get', 'coverage_status'], 'unmapped_gap'], 2.4, 2.0],
      'line-dasharray': [5, 3],
    },
  });

  // Mapped damage per 1,000 buildings (250 m cells); cells Copernicus did not cover stay grey
  map.addLayer({
    id: 'grid-fill',
    type: 'fill',
    source: 'damageGrid',
    paint: {
      'fill-color': [
        'case',
        ['!', ['get', 'assessed']], UNASSESSED_COLOR,
        ['step', ['get', 'per_1000'], RATE_STEPS[0].color, ...RATE_STEPS.slice(1).flatMap((s) => [s.min, s.color])],
      ] as unknown as maplibregl.ExpressionSpecification,
      'fill-opacity': ['case', ['get', 'assessed'], 0.82, 0.3],
    },
  });
  map.addLayer({
    id: 'grid-line',
    type: 'line',
    source: 'damageGrid',
    paint: { 'line-color': '#FFFFFF', 'line-width': 0.6, 'line-opacity': 0.7 },
  });

  // Felt intensity (DYFI). Cells with fewer than 3 responses are faint and dashed
  map.addLayer({
    id: 'dyfi-fill',
    type: 'fill',
    source: 'feltIntensity',
    paint: {
      'fill-color': ['step', ['get', 'cdi'], FELT_STEPS[0].color, ...FELT_STEPS.slice(1).flatMap((s) => [s.min, s.color])] as unknown as maplibregl.ExpressionSpecification,
      'fill-opacity': ['case', ['>=', ['get', 'nresp'], 3], 0.75, 0.25],
    },
  });
  map.addLayer({
    id: 'dyfi-line',
    type: 'line',
    source: 'feltIntensity',
    filter: ['<', ['get', 'nresp'], 3],
    paint: { 'line-color': '#4A3AA7', 'line-width': 1, 'line-dasharray': [3, 3] },
  });

  // 2. Microzonation — Pereira (hatched approximate_digitized)
  map.addLayer({
    id: 'mz-per-fill',
    type: 'fill',
    source: 'mzPereira',
    paint: {
      'fill-color': ['coalesce', ['get', 'color'], '#B86B00'],
      'fill-opacity': 0.26,
    },
  });
  map.addLayer({
    id: 'mz-per-hatch',
    type: 'fill',
    source: 'mzPereira',
    paint: {
      'fill-pattern': 'hatch-approx',
      'fill-opacity': 0.52,
    },
  });
  map.addLayer({
    id: 'mz-per-line',
    type: 'line',
    source: 'mzPereira',
    paint: {
      'line-color': ['coalesce', ['get', 'color'], '#B86B00'],
      'line-width': 1.6,
      'line-dasharray': [3, 2],
    },
  });

  // 3. Microzonation — Dosquebradas
  map.addLayer({
    id: 'mz-dq-fill',
    type: 'fill',
    source: 'mzDosq',
    paint: {
      'fill-color': ['coalesce', ['get', 'color'], '#C83E2B'],
      'fill-opacity': 0.28,
    },
  });
  map.addLayer({
    id: 'mz-dq-hatch',
    type: 'fill',
    source: 'mzDosq',
    paint: {
      'fill-pattern': 'hatch-approx',
      'fill-opacity': 0.55,
    },
  });
  map.addLayer({
    id: 'mz-dq-line',
    type: 'line',
    source: 'mzDosq',
    paint: {
      'line-color': ['coalesce', ['get', 'color'], '#C83E2B'],
      'line-width': 1.8,
      'line-dasharray': [3, 2],
    },
  });

  // 4. Urban comunas & curfew sectors
  map.addLayer({
    id: 'comunas-fill',
    type: 'fill',
    source: 'comunas',
    paint: {
      'fill-color': ['case', ['==', ['get', 'curfew_zone'], true], '#C83E2B', '#0E6BA8'],
      'fill-opacity': 0.14,
    },
  });
  map.addLayer({
    id: 'comunas-line',
    type: 'line',
    source: 'comunas',
    paint: {
      'line-color': ['case', ['==', ['get', 'curfew_zone'], true], '#9B2819', '#0E6BA8'],
      'line-width': 1.6,
      'line-dasharray': [4, 2],
    },
  });

  // 5. ShakeMap MMI contours
  map.addLayer({
    id: 'mmi-line',
    type: 'line',
    source: 'mmi',
    paint: {
      'line-color': ['coalesce', ['get', 'color'], '#D97706'],
      'line-width': 1.8,
      'line-opacity': 0.85,
    },
  });

  // 6. Informed Scientific Hypotheses (strictly dashed indigo)
  map.addLayer({
    id: 'hyp-fill',
    type: 'fill',
    source: 'hypotheses',
    paint: {
      'fill-pattern': 'stipple-hyp',
      'fill-opacity': 0.9,
    },
  });
  map.addLayer({
    id: 'hyp-line',
    type: 'line',
    source: 'hypotheses',
    paint: {
      'line-color': '#4F46E5',
      'line-width': 2.5,
      'line-dasharray': [2, 3],
    },
  });

  // 7. ChatMap citizen reports
  map.addLayer({
    id: 'citizen-pts',
    type: 'circle',
    source: 'citizenPoints',
    paint: {
      'circle-radius': ['interpolate', ['linear'], ['zoom'], 10, 3, 13, 5, 16, 7],
      'circle-color': '#D97706',
      'circle-opacity': 0.72,
      'circle-stroke-color': '#FFFFFF',
      'circle-stroke-width': 0.8,
    },
  });

  // 8. Satellite damage points (Copernicus + SERTIT)
  map.addLayer({
    id: 'sat-pts',
    type: 'circle',
    source: 'satPoints',
    paint: {
      'circle-radius': ['match', ['get', 'severity'], 'Destroyed', 6.2, 'Damaged', 4.6, 3.6],
      'circle-color': [
        'match',
        ['get', 'severity'],
        'Destroyed', '#9B2819',
        'Road interruption', '#131A22',
        'Possibly damaged', '#E07A5F',
        '#C83E2B',
      ],
      'circle-opacity': 0.88,
      'circle-stroke-color': '#FFFFFF',
      'circle-stroke-width': 1.1,
    },
  });

  // 9. Official collapse incidents
  map.addLayer({
    id: 'official-inc-pts',
    type: 'circle',
    source: 'incidents',
    paint: {
      'circle-radius': 7,
      // Hollow = the pin marks an area, not a building
      'circle-color': ['match', ['get', 'geometry_precision'], 'comuna_approx', '#FFFFFF', '#9B2819'],
      'circle-stroke-color': ['match', ['get', 'geometry_precision'], 'comuna_approx', '#9B2819', '#FFFFFF'],
      'circle-stroke-width': 2.4,
    },
  });

  // 10. Infrastructure nodes (hospitals, airport, viaduct, schools)
  map.addLayer({
    id: 'infra-pts',
    type: 'circle',
    source: 'infra',
    paint: {
      'circle-radius': ['interpolate', ['linear'], ['zoom'], 10, 6, 13, 8.2, 16, 10],
      'circle-color': [
        'match',
        ['get', 'infra_type'],
        'hospital', '#0F766E',
        'school', '#B86B00',
        'airport', '#0E6BA8',
        'bridge', '#131A22',
        '#3E4A59',
      ],
      'circle-stroke-color': '#FFFFFF',
      'circle-stroke-width': 2.2,
    },
  });

  // 11. Seismic stations (CM network)
  map.addLayer({
    id: 'stations-pts',
    type: 'circle',
    source: 'stations',
    paint: {
      'circle-radius': 6.5,
      'circle-color': ['case', ['==', ['get', 'flagged_in_shakemap'], true], '#B86B00', '#0F766E'],
      'circle-stroke-color': '#131A22',
      'circle-stroke-width': 1.8,
    },
  });

  // Interactive click handlers (priority: points first, then polygons)
  const clickableLayers = [
    'infra-pts',
    'stations-pts',
    'official-inc-pts',
    'sat-pts',
    'citizen-pts',
    'hyp-fill',
    'grid-fill',
    'dyfi-fill',
    'comunas-fill',
    'mz-dq-fill',
    'mz-per-fill',
    'sat-cov-fill',
  ];

  for (const lid of clickableLayers) {
    map.on('mouseenter', lid, () => {
      map.getCanvas().style.cursor = 'pointer';
    });
    map.on('mouseleave', lid, () => {
      map.getCanvas().style.cursor = '';
    });
  }

  map.on('click', (e) => {
    const feats = map.queryRenderedFeatures(e.point, { layers: clickableLayers.filter((l) => map.getLayer(l)) });
    if (!feats.length) return;
    const raw = feats[0];
    const props = { ...(raw.properties ?? {}) } as Record<string, unknown>;
    // Parse JSON-serialized nested objects from MapLibre vector feature queries
    for (const k of ['source_ids', 'spectral', 'damage_counts', 't0_est_s', 'shakemap_flags']) {
      if (typeof props[k] === 'string') {
        try {
          props[k] = JSON.parse(props[k] as string);
        } catch {
          // leave as string
        }
      }
    }
    onSelect({
      type: 'Feature',
      geometry: raw.geometry as GeoFeature['geometry'],
      properties: props as GeoFeature['properties'],
    });
  });

  // Ensure source data stays fresh if needed
  void (map.getSource('infra') as GeoJSONSource);
}

function applyLayerVisibility(map: MapLibreMap, v: LayerVisibility, auditMode: boolean) {
  const setVis = (ids: string[], on: boolean) => {
    for (const id of ids) {
      if (map.getLayer(id)) {
        map.setLayoutProperty(id, 'visibility', on ? 'visible' : 'none');
      }
    }
  };

  setVis(['sat-pts'], v.satelliteDamage);
  setVis(['citizen-pts'], v.citizenReports);
  setVis(['infra-pts', 'official-inc-pts'], v.infrastructure);
  setVis(['mz-per-fill', 'mz-per-hatch', 'mz-per-line'], v.microzonationPereira);
  setVis(['mz-dq-fill', 'mz-dq-hatch', 'mz-dq-line'], v.microzonationDosquebradas);
  setVis(['comunas-fill', 'comunas-line'], v.comunas);
  setVis(['sat-cov-fill', 'sat-cov-hatch', 'sat-cov-line'], v.coverageAndGaps);
  setVis(['stations-pts'], v.seismicStations);
  setVis(['mmi-line'], v.mmiContours);
  setVis(['dem-hillshade'], v.hillshade);
  setVis(['hyp-fill', 'hyp-line'], v.hypotheses);
  setVis(['grid-fill', 'grid-line'], v.damageGrid);
  setVis(['dyfi-fill', 'dyfi-line'], v.feltIntensity);

  // Audit Mode: dim verified/satellite points & spotlight approximate, gap, and hypothesis layers
  if (map.getLayer('sat-pts')) {
    map.setPaintProperty('sat-pts', 'circle-opacity', auditMode ? 0.25 : 0.88);
  }
  if (map.getLayer('citizen-pts')) {
    map.setPaintProperty('citizen-pts', 'circle-opacity', auditMode ? 0.22 : 0.72);
  }
  if (map.getLayer('mz-per-line')) {
    map.setPaintProperty('mz-per-line', 'line-width', auditMode ? 3.2 : 1.6);
  }
  if (map.getLayer('mz-dq-line')) {
    map.setPaintProperty('mz-dq-line', 'line-width', auditMode ? 3.4 : 1.8);
  }
  if (map.getLayer('sat-cov-line')) {
    map.setPaintProperty('sat-cov-line', 'line-width', auditMode ? 3.5 : 2.2);
  }
  if (map.getLayer('hyp-line')) {
    map.setPaintProperty('hyp-line', 'line-width', auditMode ? 3.6 : 2.5);
  }
}

export const MapCanvas: React.FC = () => {
  const {
    data,
    lang,
    visibleLayers,
    auditMode,
    splitMode,
    setSplitMode,
    toggleLayer,
    setSelectedFeature,
    flyTarget,
  } = useAtlas();
  const t = UI_TEXT[lang];

  const mainContainerRef = useRef<HTMLDivElement>(null);
  const compareContainerRef = useRef<HTMLDivElement>(null);
  const mainMapRef = useRef<MapLibreMap | null>(null);
  const compareMapRef = useRef<MapLibreMap | null>(null);
  const [mapReady, setMapReady] = useState(false);
  const [compareReady, setCompareReady] = useState(false);
  const [useFallbackMap, setUseFallbackMap] = useState<boolean>(() => !canRunMapLibre());
  const [splitPct, setSplitPct] = useState(50);
  const draggingRef = useRef(false);

  // Initialize main map (WebGL2 MapLibre with automatic 2D Canvas fallback)
  useEffect(() => {
    if (useFallbackMap || !data || !mainContainerRef.current || mainMapRef.current) return;
    let map: MapLibreMap | null = null;
    try {
      map = new maplibregl.Map({
        container: mainContainerRef.current,
        style: buildBaseStyle(),
        center: INITIAL_CENTER,
        zoom: INITIAL_ZOOM,
        maxZoom: 18,
        minZoom: 7,
        attributionControl: { compact: true },
      });
      map.addControl(new maplibregl.NavigationControl({ showCompass: true }), 'top-right');
      map.addControl(new maplibregl.ScaleControl({ maxWidth: 110, unit: 'metric' }), 'top-right');
      map.on('error', (ev) => {
        const msg = String((ev as { error?: { message?: string } })?.error?.message || '');
        if (/webgl|context|worker|shader/i.test(msg)) {
          console.warn('[MapCanvas] Falling back to 2D Canvas map:', msg);
          setUseFallbackMap(true);
        }
      });
      // 'style.load', not 'load': 'load' waits for every basemap tile, so one stalled tile would hide all data layers
      map.on('style.load', () => {
        if (!map) return;
        try {
          registerAtlasLayers(map, data, setSelectedFeature);
          applyLayerVisibility(map, visibleLayers, auditMode);
          setMapReady(true);
        } catch (err) {
          console.warn('[MapCanvas] Layer init failed, switching to 2D Canvas:', err);
          setUseFallbackMap(true);
        }
      });
      mainMapRef.current = map;
    } catch (err) {
      console.warn('[MapCanvas] MapLibre init threw, switching to 2D Canvas:', err);
      setUseFallbackMap(true);
    }

    return () => {
      try {
        map?.remove();
      } catch {
        // ignore cleanup error
      }
      mainMapRef.current = null;
      setMapReady(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, useFallbackMap]);

  // Sync main layer visibility & audit mode
  useEffect(() => {
    if (!useFallbackMap && mapReady && mainMapRef.current) {
      applyLayerVisibility(mainMapRef.current, visibleLayers, auditMode);
    }
  }, [useFallbackMap, mapReady, visibleLayers, auditMode]);

  // Fly-to requests from Hypotheses / Audit Table
  useEffect(() => {
    if (!useFallbackMap && flyTarget && mainMapRef.current) {
      mainMapRef.current.flyTo({ center: [flyTarget.lng, flyTarget.lat], zoom: flyTarget.zoom, duration: 950 });
    }
  }, [useFallbackMap, flyTarget]);

  // Initialize secondary synchronized map for Split/Swipe Comparison Mode
  useEffect(() => {
    if (useFallbackMap || !splitMode || !data || !compareContainerRef.current || !mainMapRef.current) return;
    const mMain = mainMapRef.current;
    const cmp = new maplibregl.Map({
      container: compareContainerRef.current,
      style: buildBaseStyle(),
      center: mMain.getCenter(),
      zoom: mMain.getZoom(),
      bearing: mMain.getBearing(),
      pitch: mMain.getPitch(),
      attributionControl: false,
      interactive: true,
    });

    cmp.on('style.load', () => {
      registerAtlasLayers(cmp, data, setSelectedFeature);
      applyLayerVisibility(cmp, compareLayers(visibleLayers.hypotheses), auditMode);
      setCompareReady(true);
    });

    let syncing = false;
    const syncMainToCmp = () => {
      if (syncing) return;
      syncing = true;
      cmp.jumpTo({ center: mMain.getCenter(), zoom: mMain.getZoom(), bearing: mMain.getBearing(), pitch: mMain.getPitch() });
      syncing = false;
    };
    const syncCmpToMain = () => {
      if (syncing) return;
      syncing = true;
      mMain.jumpTo({ center: cmp.getCenter(), zoom: cmp.getZoom(), bearing: cmp.getBearing(), pitch: cmp.getPitch() });
      syncing = false;
    };

    mMain.on('move', syncMainToCmp);
    cmp.on('move', syncCmpToMain);
    compareMapRef.current = cmp;

    return () => {
      mMain.off('move', syncMainToCmp);
      cmp.off('move', syncCmpToMain);
      cmp.remove();
      compareMapRef.current = null;
      setCompareReady(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [useFallbackMap, splitMode, data]);

  // Keep compare map updated with Audit Mode / Hypotheses toggle
  useEffect(() => {
    if (!useFallbackMap && compareReady && compareMapRef.current) {
      applyLayerVisibility(
        compareMapRef.current,
        compareLayers(visibleLayers.hypotheses),
        auditMode
      );
    }
  }, [useFallbackMap, compareReady, auditMode, visibleLayers.hypotheses]);

  const handlePointerMove = useCallback((e: PointerEvent) => {
    if (!draggingRef.current || !mainContainerRef.current) return;
    const rect = mainContainerRef.current.getBoundingClientRect();
    const pct = ((e.clientX - rect.left) / rect.width) * 100;
    setSplitPct(Math.max(12, Math.min(88, pct)));
  }, []);

  const stopDrag = useCallback(() => {
    draggingRef.current = false;
  }, []);

  useEffect(() => {
    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', stopDrag);
    window.addEventListener('pointercancel', stopDrag);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', stopDrag);
      window.removeEventListener('pointercancel', stopDrag);
    };
  }, [handlePointerMove, stopDrag]);

  return (
    <div className="map-stage" id="atlas-map-stage">
      {auditMode && (
        <div className="audit-banner-strip" role="status">
          <ShieldAlert size={14} />
          <span>{t.auditBanner}</span>
        </div>
      )}

      {/* Primary Map: MapLibre GL JS (WebGL2) or pure 2D Canvas Fallback */}
      {useFallbackMap && data ? (
        <FallbackCanvasMap
          data={data}
          visibleLayers={visibleLayers}
          auditMode={auditMode}
          onSelect={setSelectedFeature}
          flyTarget={flyTarget}
        />
      ) : (
        <div ref={mainContainerRef} className="map-container" aria-label="Interactive Earthquake Map" />
      )}

      {/* Synchronized Split/Swipe Right Map */}
      {!useFallbackMap && splitMode && (
        <>
          <div
            ref={compareContainerRef}
            className="map-container"
            style={{ clipPath: `inset(0 0 0 ${splitPct}%)`, zIndex: 5 }}
            aria-label="Soil and Terrain Comparison Map"
          />
          <div
            className="split-slider-handle"
            style={{ left: `${splitPct}%` }}
            onPointerDown={(e) => {
              e.stopPropagation();
              draggingRef.current = true;
            }}
            role="slider"
            aria-label="Swipe comparison divider"
            aria-valuemin={12}
            aria-valuemax={88}
            aria-valuenow={Math.round(splitPct)}
          >
            <div className="split-slider-knob">
              <MoveHorizontal size={16} />
            </div>
          </div>
          <span className="split-badge-left">{t.splitLeftLabel}</span>
          <span className="split-badge-right">{t.splitRightLabel}</span>
        </>
      )}

      {/* Floating Map Controls */}
      <div className={`map-top-left-controls ${auditMode ? 'audit-offset' : ''}`}>
        <div className="map-floating-bar">
          <LayerControlPanel />
          {!useFallbackMap && (
            <button
              id="split-compare-toggle"
              type="button"
              className={`map-pill-btn ${splitMode ? 'active' : ''}`}
              onClick={() => setSplitMode(!splitMode)}
            >
              <Columns2 size={15} />
              <span>{splitMode ? t.exitSplit : t.splitCompare}</span>
            </button>
          )}
          <button
            id="hypotheses-map-toggle"
            type="button"
            className={`map-pill-btn ${visibleLayers.hypotheses ? 'hyp-active' : ''}`}
            onClick={() => toggleLayer('hypotheses')}
          >
            <Sparkles size={14} />
            <span>{t.presetHyp}</span>
          </button>
        </div>
      </div>

      {/* Regional Epicenter Inset (hidden when split badges occupy bottom-left) */}
      {!splitMode && <RegionalInset />}

      {!splitMode && (visibleLayers.damageGrid || visibleLayers.feltIntensity) && (
        <RampLegend kind={visibleLayers.damageGrid ? 'rate' : 'felt'} lang={lang} />
      )}

      {/* Compact Legend (desktop) */}
      {!splitMode && (
        <div className="map-legend">
          <div className="mono" style={{ fontSize: '0.62rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
            {lang === 'en' ? 'Confidence Legend' : 'Leyenda de confianza'}
          </div>
          <div className="legend-item">
            <span className="layer-swatch circle" style={{ width: 11, height: 11, background: '#9B2819' }} />
            <span>{lang === 'en' ? 'Satellite Destroyed (unvalidated)' : 'Destruido satelital (sin validar)'}</span>
          </div>
          <div className="legend-item">
            <span className="layer-swatch circle" style={{ width: 10, height: 10, background: '#D97706' }} />
            <span>{lang === 'en' ? 'ChatMap citizen report' : 'Reporte ciudadano ChatMap'}</span>
          </div>
          <div className="legend-item">
            <span className="layer-swatch circle" style={{ width: 11, height: 11, background: '#0F766E', border: '1.5px solid #131A22' }} />
            <span>{lang === 'en' ? 'Critical infra / CM station' : 'Infraestructura / Estación CM'}</span>
          </div>
          <div className="legend-item">
            <span className="layer-swatch circle" style={{ width: 11, height: 11, background: '#fff', border: '2.4px solid #9B2819' }} />
            <span>{lang === 'en' ? 'Collapse, area known only' : 'Colapso, solo se conoce el sector'}</span>
          </div>
          <div className="legend-item">
            <span className="layer-swatch hatched" style={{ width: 14, height: 11 }} />
            <span>{lang === 'en' ? 'Microzonation (approx. digitized)' : 'Microzonificación (aprox.)'}</span>
          </div>
          <div className="legend-item">
            <span className="layer-swatch gap" style={{ width: 14, height: 11 }} />
            <span>{lang === 'en' ? 'Not assessed by satellite' : 'Sin evaluación satelital'}</span>
          </div>
          <div className="legend-item">
            <span className="layer-swatch hypothesis" style={{ width: 14, height: 11 }} />
            <span>{lang === 'en' ? 'Scientific hypothesis (dashed)' : 'Hipótesis científica (punteada)'}</span>
          </div>
        </div>
      )}
    </div>
  );
};
