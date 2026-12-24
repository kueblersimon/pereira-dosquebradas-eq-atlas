import React, { useEffect, useRef, useState, useCallback } from 'react';
import maplibregl, { Map as MapLibreMap } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { Columns2, Mountain, MoveHorizontal, ShieldAlert } from 'lucide-react';
import { NO_LAYERS, useAtlas } from '../context/AppContext';
import { UI_TEXT } from '../i18n/translations';
import { LayerControlPanel } from './LayerControlPanel';
import { FallbackCanvasMap } from './FallbackCanvasMap';
import { FELT_STEPS, RATE_STEPS, SQUARE_PAINT, UNASSESSED_COLOR } from './mapScales';
import { BaseMapSwitch, MapSearch, type Place } from './MapSearch';
import { MapLegend } from './MapLegend';
import { prefersReducedMotion } from '../lib/hooks';
import { explain } from '../lib/explain';
import { ALL_ICONS, iconId, iconImage } from '../lib/mapIcons';
import { epicentre } from '../lib/epicentre';
import { shelterPins } from '../lib/shelters';
import { STREET_TILES } from '../lib/streetTiles';
import { PLACES, STREET_ZOOM } from '../lib/places';
import type { AtlasData, GeoFeature, LayerVisibility } from '../types/atlas';

const INITIAL_CENTER: [number, number] = [-75.695, 4.819];
const INITIAL_ZOOM = typeof window !== 'undefined' && window.innerWidth < 720 ? 11.3 : 12.15;

/** Soil-and-terrain view shown on the right half of the swipe comparison. */
const compareLayers = (hypotheses: boolean): LayerVisibility => ({
  ...NO_LAYERS, infrastructure: true, microzonationPereira: true, microzonationDosquebradas: true, seismicStations: true, mmiContours: true, hillshade: true, hypotheses,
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
        maxzoom: 16, // Esri prints "Map data not yet available" on closer tiles here
        attribution: '&copy; Esri, HERE, Garmin, OpenStreetMap contributors',
      },
      esriRef: {
        type: 'raster',
        tiles: [
          'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Reference/MapServer/tile/{z}/{y}/{x}',
        ],
        tileSize: 256,
        maxzoom: 16,
      },
      esriPhoto: {
        type: 'raster',
        tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'],
        tileSize: 256,
        attribution: 'Imagery &copy; Esri, Maxar, Earthstar Geographics',
      },
      streets: { type: 'raster', tiles: [STREET_TILES.url], tileSize: 256, maxzoom: STREET_TILES.maxzoom, attribution: STREET_TILES.credit },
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
        id: 'basemap-photo',
        type: 'raster',
        source: 'esriPhoto',
        layout: { visibility: 'none' },
      },
      {
        id: 'basemap-streets',
        type: 'raster',
        source: 'streets',
        layout: { visibility: 'none' },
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
        minzoom: STREET_ZOOM,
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

const withIcon = (fc: { type: 'FeatureCollection'; features: GeoFeature[] }) => ({
  ...fc,
  features: fc.features.map((f) => ({ ...f, properties: { ...f.properties, icon: iconId(f.properties) } })),
});

/** MapLibre hands nested properties back as JSON strings. */
function toFeature(raw: { geometry: unknown; properties: Record<string, unknown> }): GeoFeature {
  const props = { ...raw.properties };
  for (const k of ['source_ids', 'spectral', 'damage_counts', 't0_est_s', 'shakemap_flags', 'reports', 'press_codes', 'looked_by', 'heavy_from']) {
    if (typeof props[k] === 'string') {
      try {
        props[k] = JSON.parse(props[k] as string);
      } catch {
        // leave as string
      }
    }
  }
  return { type: 'Feature', geometry: raw.geometry as GeoFeature['geometry'], properties: props as GeoFeature['properties'] };
}

const epicentreLabel = (data: AtlasData, lang: string) =>
  `${lang === 'en' ? 'Earthquake source' : 'Origen del sismo'}, ${Math.round(data.eventSummary.usgs_final.depth_km)} km ${lang === 'en' ? 'down' : 'bajo tierra'}`;

function addPlaceLabels(map: MapLibreMap, epicentre: { lon: number; lat: number }, label: string) {
  const add = (text: string, lon: number, lat: number, kind: string) => {
    const el = document.createElement('div');
    el.className = `place-label ${kind} ${text === 'Dosquebradas' ? 'second' : ''}`;
    el.textContent = text;
    new maplibregl.Marker({ element: el, anchor: kind === 'epicentre' ? 'top' : 'center' }).setLngLat([lon, lat]).addTo(map);
  };
  for (const p of PLACES) add(p.name, p.lon, p.lat, p.kind);
  add(label, epicentre.lon, epicentre.lat, 'epicentre');
  const sync = () => {
    map.getContainer().classList.toggle('hide-districts', map.getZoom() < 11.8 || map.getZoom() >= STREET_ZOOM);
    map.getContainer().classList.toggle('hide-towns', map.getZoom() >= 11.8);
    map.getContainer().classList.toggle('far-out', map.getZoom() < 10);
  };
  map.on('zoom', sync);
  sync();
}

const OWN_PAINT = ['allDamage', 'inspections', 'igacAreas'] as const;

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

  for (const { kind, hollow } of ALL_ICONS) {
    const id = `pin-${kind}${hollow ? '-hollow' : ''}`;
    if (!map.hasImage(id)) map.addImage(id, iconImage(kind, hollow), { pixelRatio: 2 });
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
    incidents: withIcon({
      type: 'FeatureCollection',
      features: data.impactsPoints.features.filter(
        (f) => f.geometry !== null && f.properties.dataset === 'landmark_incident'
      ),
    }),
    infra: withIcon(filterValidFeatures(data.infrastructureNodes)),
    stations: withIcon(filterValidFeatures(data.shakemapStations)),
    news: withIcon(filterValidFeatures(data.newsReports)),
    shelters: filterValidFeatures(data.sheltersPlanned),
    shelterPins: withIcon(shelterPins(data)),
    allDamage: {
      ...data.allDamage,
      features: data.allDamage.features.map((f) => ({ ...f, properties: { ...f.properties, ...Object.fromEntries(OWN_PAINT.map((k) => [`c_${k}`, SQUARE_PAINT[k](f.properties) ?? ''])) } })),
    },
    wideDamage: filterValidFeatures(data.wideDamage),
    damageGrid: filterValidFeatures(data.damageGrid),
    feltIntensity: filterValidFeatures(data.feltIntensity),
    geologyUnits: filterValidFeatures(data.geologyUnits),
    activeFaults: { ...data.activeFaults, features: [...data.activeFaults.features, epicentre(data)] },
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

  // All sources joined, and two of them alone. Squares without paint stay out, so the map shows through
  for (const k of OWN_PAINT) {
    const painted = ['!=', ['get', `c_${k}`], ''] as unknown as maplibregl.FilterSpecification;
    map.addLayer({ id: `${k}-fill`, type: 'fill', source: 'allDamage', filter: painted, paint: { 'fill-color': ['get', `c_${k}`], 'fill-opacity': 0.8 } });
    map.addLayer({ id: `${k}-line`, type: 'line', source: 'allDamage', filter: painted, paint: { 'line-color': '#FFFFFF', 'line-width': 0.6, 'line-opacity': 0.7 } });
  }

  // Damage per 1,000 buildings in 250 m squares. Grey: nobody had a usable view. Close up the experts' squares give
  // way to their single buildings; too many of the computer's marks could not be confirmed for that, so its squares stay visible.
  for (const [id, source, near] of [['wide', 'wideDamage', 0.42], ['grid', 'damageGrid', 0.22]] as const) {
    map.addLayer({
      id: `${id}-fill`,
      type: 'fill',
      source,
      paint: {
        'fill-color': [
          'case',
          ['!', ['get', 'assessed']], UNASSESSED_COLOR,
          ['step', ['get', 'per_1000'], RATE_STEPS[0].color, ...RATE_STEPS.slice(1).flatMap((s) => [s.min, s.color])],
        ] as unknown as maplibregl.ExpressionSpecification,
        'fill-opacity': ['interpolate', ['linear'], ['zoom'], BUILDING_ZOOM - 0.4, ['case', ['get', 'assessed'], 0.82, 0.3], BUILDING_ZOOM + 0.2, ['case', ['get', 'assessed'], near, 0.18]],
      },
    });
    map.addLayer({
      id: `${id}-line`,
      type: 'line',
      source,
      paint: { 'line-color': '#FFFFFF', 'line-width': 0.6, 'line-opacity': 0.7 },
    });
  }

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

  // 2. Microzonation: the city's own outlines for Pereira, a copy of the CARDER zones for Dosquebradas
  map.addLayer({
    id: 'mz-per-fill',
    type: 'fill',
    source: 'mzPereira',
    paint: { 'fill-color': ['get', 'color'], 'fill-opacity': 0.42 },
  });
  map.addLayer({
    id: 'mz-per-line',
    type: 'line',
    source: 'mzPereira',
    paint: { 'line-color': ['get', 'color'], 'line-width': 0.8 },
  });

  map.addLayer({
    id: 'mz-dq-fill',
    type: 'fill',
    source: 'mzDosq',
    paint: { 'fill-color': ['coalesce', ['get', 'color'], '#C83E2B'], 'fill-opacity': 0.42 },
  });
  // Dashed: a copy whose origin is not stated
  map.addLayer({
    id: 'mz-dq-line',
    type: 'line',
    source: 'mzDosq',
    paint: { 'line-color': ['coalesce', ['get', 'color'], '#C83E2B'], 'line-width': 0.9, 'line-dasharray': [4, 2] },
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

  map.addLayer({ id: 'geology-fill', type: 'fill', source: 'geologyUnits', paint: { 'fill-color': ['get', 'color'], 'fill-opacity': 0.62 } });
  map.addLayer({ id: 'geology-line', type: 'line', source: 'geologyUnits', paint: { 'line-color': '#5C5140', 'line-width': 0.5, 'line-opacity': 0.55 } });

  // Faults: a wide invisible line makes the thin one easy to tap
  const isLine = ['!=', ['geometry-type'], 'Point'] as unknown as maplibregl.ExpressionSpecification;
  const isActive = ['==', ['get', 'catalog'], 'gem_active'] as unknown as maplibregl.ExpressionSpecification;
  const isPoint = ['==', ['geometry-type'], 'Point'] as unknown as maplibregl.ExpressionSpecification;
  map.addLayer({ id: 'faults-hit', type: 'line', source: 'activeFaults', filter: isLine, paint: { 'line-color': '#000', 'line-width': 22, 'line-opacity': 0 } });
  map.addLayer({ id: 'faults-case', type: 'line', source: 'activeFaults', filter: isActive, layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#FFF', 'line-width': 5.5, 'line-opacity': 0.8 } });
  map.addLayer({ id: 'faults-mapped', type: 'line', source: 'activeFaults', filter: ['==', ['get', 'covered'], false], paint: { 'line-color': '#4A2C17', 'line-width': 1.4 } });
  map.addLayer({ id: 'faults-covered', type: 'line', source: 'activeFaults', filter: ['==', ['get', 'covered'], true], paint: { 'line-color': '#4A2C17', 'line-width': 1.6, 'line-dasharray': [1.5, 2] } });
  map.addLayer({ id: 'faults-line', type: 'line', source: 'activeFaults', filter: isActive, layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#4A2C17', 'line-width': 3.2 } });
  map.addLayer({ id: 'epicentre-pt', type: 'circle', source: 'activeFaults', filter: isPoint, paint: { 'circle-radius': 18, 'circle-opacity': 0 } }); // tap area over the epicentre label's own dot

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

  // 9. Collapses and severe damage. A hollow pin marks an area, not a building
  map.addLayer({
    id: 'official-inc-pts',
    type: 'symbol',
    source: 'incidents',
    layout: {
      'icon-image': ['get', 'icon'],
      'icon-size': ['interpolate', ['linear'], ['zoom'], 10, 0.6, 13, 0.9, 16, 1.15],
      'icon-allow-overlap': true,
      'icon-ignore-placement': true,
    },
  });

  // 10. Hospitals, schools, airport, viaduct, stadium
  map.addLayer({
    id: 'infra-pts',
    type: 'symbol',
    source: 'infra',
    layout: {
      'icon-image': ['get', 'icon'],
      'icon-size': ['interpolate', ['linear'], ['zoom'], 10, 0.6, 13, 0.95, 16, 1.15],
      'icon-allow-overlap': true,
      'icon-ignore-placement': true,
    },
  });

  // 11. Shaking sensors
  map.addLayer({
    id: 'stations-pts',
    type: 'symbol',
    source: 'stations',
    layout: {
      'icon-image': ['get', 'icon'],
      'icon-size': ['interpolate', ['linear'], ['zoom'], 10, 0.6, 13, 0.85, 16, 1.15],
      'icon-allow-overlap': true,
      'icon-ignore-placement': true,
    },
  });

  // 12. News and city notices, one pin per neighbourhood. Off by default, and drawn below every checked pin
  map.addLayer({
    id: 'news-pts',
    type: 'symbol',
    source: 'news',
    layout: {
      'icon-image': ['get', 'icon'],
      'icon-size': ['interpolate', ['linear'], ['zoom'], 10, 0.55, 13, 0.85, 16, 1.1],
      'icon-allow-overlap': true,
      'icon-ignore-placement': true,
    },
  }, 'official-inc-pts');

  // 13. Shelters set aside in the city's land-use plan: the official outline, plus a pin to find it when zoomed out
  map.addLayer({ id: 'shelter-fill', type: 'fill', source: 'shelters', paint: { 'fill-color': '#1F6F43', 'fill-opacity': 0.3 } }, 'official-inc-pts');
  map.addLayer({ id: 'shelter-line', type: 'line', source: 'shelters', paint: { 'line-color': '#1F6F43', 'line-width': 2.2 } }, 'official-inc-pts');
  map.addLayer({
    id: 'shelter-pts',
    type: 'symbol',
    source: 'shelterPins',
    layout: {
      'icon-image': ['get', 'icon'],
      'icon-size': ['interpolate', ['linear'], ['zoom'], 10, 0.6, 13, 0.95, 16, 1.15],
      'icon-allow-overlap': true,
      'icon-ignore-placement': true,
    },
  });

  // Interactive click handlers (priority: points first, then polygons)
  const clickableLayers = [
    'shelter-pts',
    'infra-pts',
    'stations-pts',
    'official-inc-pts',
    'news-pts',
    'sat-pts',
    'citizen-pts',
    'epicentre-pt',
    'faults-hit',
    'shelter-fill',
    'hyp-fill',
    ...OWN_PAINT.map((k) => `${k}-fill`),
    'wide-fill',
    'grid-fill',
    'dyfi-fill',
    'comunas-fill',
    'mz-dq-fill',
    'mz-per-fill',
    'geology-fill',
    'sat-cov-fill',
  ];

  // Mouse users see the plain-language headline before clicking
  const tip = new maplibregl.Popup({ closeButton: false, closeOnClick: false, offset: 14, className: 'map-tip' });
  map.on('mousemove', (e) => {
    const hit = map.queryRenderedFeatures(e.point, { layers: clickableLayers.filter((id) => map.getLayer(id)) })[0];
    map.getCanvas().style.cursor = hit ? 'pointer' : '';
    const plain = hit && explain(toFeature(hit), document.documentElement.lang === 'es' ? 'es' : 'en', data);
    if (plain) tip.setLngLat(e.lngLat).setText(plain.title).addTo(map);
    else tip.remove();
  });
  map.on('mouseout', () => tip.remove());

  map.on('click', (e) => {
    const feats = map.queryRenderedFeatures(e.point, { layers: clickableLayers.filter((l) => map.getLayer(l)) });
    if (!feats.length) return;
    onSelect(toFeature(feats[0]));
  });
}

const BUILDING_ZOOM = 13.9;

function applyLayerVisibility(map: MapLibreMap, v: LayerVisibility, auditMode: boolean) {
  const setVis = (ids: string[], on: boolean) => {
    for (const id of ids) {
      if (map.getLayer(id)) {
        map.setLayoutProperty(id, 'visibility', on ? 'visible' : 'none');
      }
    }
  };

  // Close up, the 250 m squares give way to the single buildings they were counted from
  setVis(['sat-pts'], v.satelliteDamage || v.damageGrid);
  if (map.getLayer('sat-pts')) map.setLayerZoomRange('sat-pts', v.satelliteDamage ? 0 : BUILDING_ZOOM, 24);
  setVis(['citizen-pts'], v.citizenReports);
  setVis(['infra-pts', 'official-inc-pts'], v.infrastructure);
  setVis(['mz-per-fill', 'mz-per-line'], v.microzonationPereira);
  setVis(['mz-dq-fill', 'mz-dq-line'], v.microzonationDosquebradas);
  if (map.getLayer('mz-dq-line')) map.setPaintProperty('mz-dq-line', 'line-width', auditMode ? 3 : 0.9);
  setVis(['comunas-fill', 'comunas-line'], v.comunas);
  setVis(['sat-cov-fill', 'sat-cov-hatch', 'sat-cov-line'], v.coverageAndGaps);
  setVis(['stations-pts'], v.seismicStations);
  setVis(['mmi-line'], v.mmiContours);
  setVis(['dem-hillshade'], v.hillshade && !v.streetMap && !v.satellitePhoto);
  setVis(['basemap-photo'], v.satellitePhoto);
  setVis(['basemap-streets'], v.streetMap);
  setVis(['basemap-esri-ref'], !v.streetMap);
  for (const k of OWN_PAINT) {
    setVis([`${k}-fill`, `${k}-line`], v[k]);
    // streets and roofs have to stay readable through the squares
    if (map.getLayer(`${k}-fill`)) map.setPaintProperty(`${k}-fill`, 'fill-opacity', v.streetMap || v.satellitePhoto ? 0.5 : ['interpolate', ['linear'], ['zoom'], 13.5, 0.8, 15, 0.5]);
  }
  setVis(['hyp-fill', 'hyp-line'], v.hypotheses);
  setVis(['wide-fill', 'wide-line'], v.wideDamage);
  setVis(['grid-fill', 'grid-line'], v.damageGrid);
  setVis(['dyfi-fill', 'dyfi-line'], v.feltIntensity);
  setVis(['faults-hit', 'faults-case', 'faults-line', 'faults-mapped', 'faults-covered', 'epicentre-pt'], v.activeFaults);
  setVis(['geology-fill', 'geology-line'], v.geologyUnits);
  setVis(['news-pts'], v.newsReports);
  setVis(['shelter-fill', 'shelter-line', 'shelter-pts'], v.plannedShelters);

  // Audit Mode: dim verified/satellite points & spotlight approximate, gap, and hypothesis layers
  if (map.getLayer('sat-pts')) {
    map.setPaintProperty('sat-pts', 'circle-opacity', auditMode ? 0.25 : 0.88);
  }
  if (map.getLayer('citizen-pts')) {
    map.setPaintProperty('citizen-pts', 'circle-opacity', auditMode ? 0.22 : 0.72);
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
    setSelectedFeature,
    flyTarget,
    terrain3d,
    setTerrain3d,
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
  const [found, setFound] = useState<Place | null>(null);
  const viewRef = useRef({ lng: INITIAL_CENTER[0], lat: INITIAL_CENTER[1], zoom: INITIAL_ZOOM });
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
          addPlaceLabels(map, data.eventSummary.usgs_final, epicentreLabel(data, lang));
          setMapReady(true);
        } catch (err) {
          console.warn('[MapCanvas] Layer init failed, switching to 2D Canvas:', err);
          setUseFallbackMap(true);
        }
      });
      map.on('moveend', () => {
        if (map) viewRef.current = { ...map.getCenter(), zoom: map.getZoom() };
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

  // The epicentre label is plain HTML, so a language switch only has to swap its text
  useEffect(() => {
    const el = mainContainerRef.current?.querySelector('.place-label.epicentre');
    if (el && data) el.textContent = epicentreLabel(data, lang);
  }, [lang, data, mapReady]);

  // Sync main layer visibility & audit mode
  useEffect(() => {
    if (!useFallbackMap && mapReady && mainMapRef.current) {
      applyLayerVisibility(mainMapRef.current, visibleLayers, auditMode);
    }
    mainContainerRef.current?.classList.toggle('street-map', visibleLayers.streetMap);
  }, [useFallbackMap, mapReady, visibleLayers, auditMode]);

  // Fly-to requests from Hypotheses / Audit Table
  useEffect(() => {
    if (!useFallbackMap && flyTarget && mainMapRef.current) {
      mainMapRef.current.easeTo({
        center: [flyTarget.lng, flyTarget.lat],
        zoom: flyTarget.zoom,
        pitch: flyTarget.pitch ?? mainMapRef.current.getPitch(),
        bearing: flyTarget.bearing ?? mainMapRef.current.getBearing(),
        duration: prefersReducedMotion() ? 0 : 1400,
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [useFallbackMap, mapReady, flyTarget]);

  // The place somebody searched for
  useEffect(() => {
    const map = mainMapRef.current;
    if (!found || !map || !mapReady) return;
    const marker = new maplibregl.Marker({ color: '#0E6BA8' }).setLngLat([found.lng, found.lat]).addTo(map);
    return () => { marker.remove(); };
  }, [found, mapReady]);

  // 3D relief from the same open elevation tiles as the hillshade
  useEffect(() => {
    const map = mainMapRef.current;
    if (useFallbackMap || !mapReady || !map) return;
    if (terrain3d) {
      if (!map.getSource('terrainMesh')) {
        map.addSource('terrainMesh', { type: 'raster-dem', tiles: ['https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'], tileSize: 256, encoding: 'terrarium', maxzoom: 14 });
      }
      map.setTerrain({ source: 'terrainMesh', exaggeration: 1.6 });
    } else if (map.getTerrain()) {
      map.setTerrain(null);
    }
  }, [useFallbackMap, mapReady, terrain3d]);

  // Initialize secondary synchronized map for Split/Swipe Comparison Mode
  useEffect(() => {
    if (useFallbackMap || !splitMode || !data || !compareContainerRef.current || !mainMapRef.current) return;
    const mMain = mainMapRef.current;
    setTerrain3d(false);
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
      addPlaceLabels(cmp, data.eventSummary.usgs_final, epicentreLabel(data, lang));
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
          found={found}
          onView={(v) => { viewRef.current = v; }}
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

          <div className={`map-top-left-controls ${auditMode ? 'audit-offset' : ''}`}>
            <div className="map-floating-bar">
              {!splitMode && <MapSearch found={found} onFound={setFound} view={() => viewRef.current} />}
              <LayerControlPanel onCompare={useFallbackMap ? undefined : () => setSplitMode(true)} />
              {!useFallbackMap && !splitMode && (
                <button
                  id="terrain-3d-btn"
                  type="button"
                  className={`map-pill-btn ${terrain3d ? 'active' : ''}`}
                  aria-pressed={terrain3d}
                  onClick={() => {
                    const m = mainMapRef.current;
                    if (!m) return;
                    setTerrain3d(!terrain3d);
                    m.easeTo({ pitch: terrain3d ? 0 : 60, bearing: terrain3d ? 0 : -20, duration: prefersReducedMotion() ? 0 : 1200 });
                  }}
                >
                  <Mountain size={15} />
                  <span>3D</span>
                </button>
              )}
              {!splitMode && <BaseMapSwitch />}
              {splitMode && (
                <button id="split-toggle-btn" type="button" className="map-pill-btn active" onClick={() => setSplitMode(false)}>
                  <Columns2 size={15} />
                  <span>{t.exitSplit}</span>
                </button>
              )}
            </div>
          </div>
          {!splitMode && <MapLegend groups={data?.underground.groups} layers={visibleLayers} lang={lang} />}
    </div>
  );
};
