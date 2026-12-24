import React, { useEffect, useRef, useState, useCallback } from 'react';
import { Minus, Plus, Compass } from 'lucide-react';
import { FELT_STEPS, RATE_STEPS, SQUARE_PAINT, UNASSESSED_COLOR, stepColor } from './mapScales';
import { drawIcon, iconFor } from '../lib/mapIcons';
import { epicentre } from '../lib/epicentre';
import { shelterPins } from '../lib/shelters';
import { STREET_TILES } from '../lib/streetTiles';
import { PLACES, STREET_ZOOM } from '../lib/places';
import type { AtlasData, FlyTarget, GeoFeature, LayerVisibility } from '../types/atlas';

interface Props {
  data: AtlasData;
  visibleLayers: LayerVisibility;
  auditMode: boolean;
  onSelect: (f: GeoFeature) => void;
  flyTarget: FlyTarget | null;
  /** The place somebody searched for. */
  found: { name: string; lng: number; lat: number } | null;
  onView: (v: { lng: number; lat: number; zoom: number }) => void;
}

const TILE_SIZE = 256;
const INIT_LNG = -75.695;
const INIT_LAT = 4.819;
const INIT_ZOOM = typeof window !== 'undefined' && window.innerWidth < 720 ? 12.2 : 13;

function lngToWorldX(lng: number, zoom: number): number {
  return ((lng + 180) / 360) * TILE_SIZE * Math.pow(2, zoom);
}

function latToWorldY(lat: number, zoom: number): number {
  const sin = Math.sin((lat * Math.PI) / 180);
  const clamped = Math.max(-0.9999, Math.min(0.9999, sin));
  return (0.5 - Math.log((1 + clamped) / (1 - clamped)) / (4 * Math.PI)) * TILE_SIZE * Math.pow(2, zoom);
}

function worldXToLng(x: number, zoom: number): number {
  return (x / (TILE_SIZE * Math.pow(2, zoom))) * 360 - 180;
}

function worldYToLat(y: number, zoom: number): number {
  const n = Math.PI - (2 * Math.PI * y) / (TILE_SIZE * Math.pow(2, zoom));
  return (180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n)));
}

function pointInPoly(px: number, py: number, pts: Array<[number, number]>): boolean {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const xi = pts[i][0];
    const yi = pts[i][1];
    const xj = pts[j][0];
    const yj = pts[j][1];
    const intersect = yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi || 1e-9) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

export const FallbackCanvasMap: React.FC<Props> = ({ data, visibleLayers, auditMode, onSelect, flyTarget, found, onView }) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [center, setCenter] = useState<[number, number]>([INIT_LNG, INIT_LAT]);
  const [zoom, setZoom] = useState<number>(INIT_ZOOM);
  const [size, setSize] = useState<{ w: number; h: number }>({ w: 800, h: 600 });
  const tileCacheRef = useRef<Map<string, HTMLImageElement | 'loading' | 'error'>>(new Map());
  const [tileTick, setTileTick] = useState(0);

  // Touch / pointer pan & pinch tracking
  const dragRef = useRef<{ active: boolean; x: number; y: number; moved: boolean; startLng: number; startLat: number }>({
    active: false,
    x: 0,
    y: 0,
    moved: false,
    startLng: INIT_LNG,
    startLat: INIT_LAT,
  });
  const pinchRef = useRef<{ dist: number; zoom: number } | null>(null);
  const hitPointsRef = useRef<Array<{ x: number; y: number; r: number; feature: GeoFeature }>>([]);
  const hitPolysRef = useRef<Array<{ rings: Array<Array<[number, number]>>; feature: GeoFeature }>>([]);

  useEffect(() => {
    if (flyTarget) {
      // this map uses 256 px tiles, so it needs about one zoom level more than MapLibre for the same view
      const z = Math.max(8, Math.min(16, flyTarget.zoom + 0.95));
      setCenter([flyTarget.lng, flyTarget.lat]);
      setZoom(z);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [flyTarget]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const measure = () => {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) setSize({ w: r.width, h: r.height });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const makePattern = useCallback((ctx: CanvasRenderingContext2D, kind: 'approx' | 'gap' | 'hyp') => {
    const pc = document.createElement('canvas');
    pc.width = 12;
    pc.height = 12;
    const pctx = pc.getContext('2d');
    if (!pctx) return null;
    if (kind === 'approx') {
      pctx.strokeStyle = 'rgba(184, 107, 0, 0.42)';
      pctx.lineWidth = 1.4;
      pctx.beginPath();
      pctx.moveTo(-2, 14);
      pctx.lineTo(14, -2);
      pctx.stroke();
    } else if (kind === 'gap') {
      pctx.fillStyle = 'rgba(237, 240, 243, 0.35)';
      pctx.fillRect(0, 0, 12, 12);
      pctx.strokeStyle = 'rgba(82, 96, 113, 0.5)';
      pctx.lineWidth = 1.3;
      pctx.beginPath();
      pctx.moveTo(-2, 14);
      pctx.lineTo(14, -2);
      pctx.moveTo(-2, -2);
      pctx.lineTo(14, 14);
      pctx.stroke();
    } else {
      pctx.fillStyle = 'rgba(79, 70, 229, 0.08)';
      pctx.fillRect(0, 0, 12, 12);
      pctx.fillStyle = 'rgba(79, 70, 229, 0.42)';
      pctx.beginPath();
      pctx.arc(6, 6, 1.3, 0, Math.PI * 2);
      pctx.fill();
    }
    return ctx.createPattern(pc, 'repeat');
  }, []);

  const getTile = useCallback((key: string, url: string) => {
    const cache = tileCacheRef.current;
    const entry = cache.get(key);
    if (entry instanceof HTMLImageElement) return entry;
    if (entry === 'loading' || entry === 'error') return null;
    cache.set(key, 'loading');
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      cache.set(key, img);
      setTileTick((t) => t + 1);
    };
    img.onerror = () => {
      cache.set(key, 'error');
    };
    img.src = url;
    return null;
  }, []);

  // Main render loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || size.w <= 0 || size.h <= 0) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(size.w * dpr);
    canvas.height = Math.round(size.h * dpr);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#EAE7DF';
    ctx.fillRect(0, 0, size.w, size.h);

    const cx = lngToWorldX(center[0], zoom);
    const cy = latToWorldY(center[1], zoom);
    const toScreen = (lng: number, lat: number): [number, number] => [
      lngToWorldX(lng, zoom) - cx + size.w / 2,
      latToWorldY(lat, zoom) - cy + size.h / 2,
    ];

    // 1. Draw Esri World Light Gray Base + Reference raster tiles
    const tz = Math.max(7, Math.min(16, Math.round(zoom)));
    const scale = Math.pow(2, zoom - tz);
    const drawTileSize = TILE_SIZE * scale;
    const nTiles = Math.pow(2, tz);
    const centerTileX = (lngToWorldX(center[0], tz) / TILE_SIZE);
    const centerTileY = (latToWorldY(center[1], tz) / TILE_SIZE);
    const halfCols = Math.ceil(size.w / (2 * drawTileSize)) + 1;
    const halfRows = Math.ceil(size.h / (2 * drawTileSize)) + 1;

    for (let tx = Math.floor(centerTileX) - halfCols; tx <= Math.floor(centerTileX) + halfCols; tx++) {
      for (let ty = Math.floor(centerTileY) - halfRows; ty <= Math.floor(centerTileY) + halfRows; ty++) {
        if (ty < 0 || ty >= nTiles) continue;
        const wx = ((tx % nTiles) + nTiles) % nTiles;
        const sx = (tx - centerTileX) * drawTileSize + size.w / 2;
        const sy = (ty - centerTileY) * drawTileSize + size.h / 2;
        const at = (url: string) => url.replace('{z}', String(tz)).replace('{x}', String(wx)).replace('{y}', String(ty));
        const kind = visibleLayers.streetMap ? 'street' : visibleLayers.satellitePhoto ? 'photo' : 'base';
        const baseImg = getTile(
          `${kind}_${tz}_${wx}_${ty}`,
          kind === 'street' ? at(STREET_TILES.url) : kind === 'photo' ? at('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}') : `https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/${tz}/${ty}/${wx}`
        );
        if (baseImg) ctx.drawImage(baseImg, sx, sy, drawTileSize + 0.5, drawTileSize + 0.5);
        const refImg = zoom >= STREET_ZOOM && kind !== 'street' && getTile(
          `ref_${tz}_${wx}_${ty}`,
          `https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Reference/MapServer/tile/${tz}/${ty}/${wx}`
        );
        if (refImg) ctx.drawImage(refImg, sx, sy, drawTileSize + 0.5, drawTileSize + 0.5);
      }
    }

    const approxPat = makePattern(ctx, 'approx');
    const gapPat = makePattern(ctx, 'gap');
    const hypPat = makePattern(ctx, 'hyp');
    const hitPoints: Array<{ x: number; y: number; r: number; feature: GeoFeature }> = [];
    const hitPolys: Array<{ rings: Array<Array<[number, number]>>; feature: GeoFeature }> = [];

    const drawPolys = (
      features: GeoFeature[],
      opts: { fill?: (f: GeoFeature) => string; stroke: (f: GeoFeature) => string; pat?: CanvasPattern | null; dash?: number[]; lw: number; alpha?: number; hit?: boolean }
    ) => {
      for (const f of features) {
        if (!f.geometry) continue;
        const polys =
          f.geometry.type === 'Polygon'
            ? [f.geometry.coordinates as number[][][]]
            : f.geometry.type === 'MultiPolygon'
              ? (f.geometry.coordinates as number[][][][])
              : [];
        const ringsScreen: Array<Array<[number, number]>> = [];
        for (const poly of polys) {
          ctx.beginPath();
          poly.forEach((ring) => {
            const pts = ring.map(([ln, lt]) => toScreen(ln, lt));
            ringsScreen.push(pts);
            pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
            ctx.closePath();
          });
          ctx.save();
          if (opts.fill) {
            ctx.globalAlpha = opts.alpha ?? 0.25;
            ctx.fillStyle = opts.fill(f);
            ctx.fill('evenodd');
          }
          if (opts.pat) {
            ctx.globalAlpha = 0.85;
            ctx.fillStyle = opts.pat;
            ctx.fill('evenodd');
          }
          ctx.restore();
          ctx.save();
          ctx.strokeStyle = opts.stroke(f);
          ctx.lineWidth = opts.lw;
          ctx.setLineDash(opts.dash ?? []);
          ctx.stroke();
          ctx.restore();
        }
        if (opts.hit && ringsScreen.length > 0) hitPolys.push({ rings: ringsScreen, feature: f });
      }
    };

    // 2. Satellite coverage & blind spot
    if (visibleLayers.coverageAndGaps) {
      for (const f of data.satelliteCoverage.features) {
        const isGap = f.properties.coverage_status === 'unmapped_gap';
        drawPolys([f], {
          fill: () => (isGap ? '#64748B' : '#0F766E'),
          alpha: isGap ? 0.16 : 0.08,
          pat: isGap ? gapPat : null,
          stroke: () => (isGap ? '#475569' : '#0F766E'),
          dash: [6, 4],
          lw: auditMode ? 3.2 : 2.1,
          hit: true,
        });
      }
    }

    for (const k of ['allDamage', 'inspections', 'igacAreas'] as const) {
      if (!visibleLayers[k]) continue;
      drawPolys(data.allDamage.features.filter((f) => SQUARE_PAINT[k](f.properties)), {
        fill: (f) => SQUARE_PAINT[k](f.properties)!,
        alpha: visibleLayers.streetMap || visibleLayers.satellitePhoto || zoom > 14.8 ? 0.5 : 0.8,
        stroke: () => 'rgba(255,255,255,0.7)',
        lw: 0.6,
        hit: true,
      });
    }
    for (const [on, cells, near] of [[visibleLayers.wideDamage, data.wideDamage, 0.42], [visibleLayers.damageGrid, data.damageGrid, 0.22]] as const) {
      if (!on) continue;
      for (const assessed of [false, true]) {
        drawPolys(cells.features.filter((f) => f.properties.assessed === assessed), {
          fill: (f) => (assessed ? stepColor(RATE_STEPS, Number(f.properties.per_1000)) : UNASSESSED_COLOR),
          alpha: zoom >= 14.8 ? (assessed ? near : 0.18) : assessed ? 0.82 : 0.3,
          stroke: () => 'rgba(255,255,255,0.7)',
          lw: 0.6,
          hit: true,
        });
      }
    }
    if (visibleLayers.feltIntensity) {
      for (const solid of [false, true]) {
        drawPolys(data.feltIntensity.features.filter((f) => Number(f.properties.nresp) >= 3 === solid), {
          fill: (f) => stepColor(FELT_STEPS, Number(f.properties.cdi)),
          alpha: solid ? 0.75 : 0.25,
          stroke: () => (solid ? 'transparent' : '#4A3AA7'),
          dash: solid ? [] : [4, 4],
          lw: 1,
          hit: true,
        });
      }
    }

    // 3. Microzonation Pereira & Dosquebradas
    if (visibleLayers.geologyUnits)
      drawPolys(data.geologyUnits.features, { fill: (f) => String(f.properties.color), alpha: 0.62, stroke: () => 'rgba(92,81,64,0.45)', lw: 0.5, hit: true });
    if (visibleLayers.microzonationPereira)
      drawPolys(data.microzonationPereira.features, { fill: (f) => String(f.properties.color), alpha: 0.42, stroke: (f) => String(f.properties.color), lw: 0.8, hit: true });
    if (visibleLayers.microzonationDosquebradas)
      drawPolys(data.microzonationDosquebradas.features, { fill: (f) => String(f.properties.color), alpha: 0.42, pat: auditMode ? approxPat : null, stroke: (f) => String(f.properties.color), dash: [5, 3], lw: auditMode ? 3 : 0.9, hit: true });

    // 4. Urban sectors
    if (visibleLayers.comunas) {
      drawPolys(data.comunasApprox.features, {
        fill: (f) => (f.properties.curfew_zone ? '#C83E2B' : '#0E6BA8'),
        alpha: 0.14,
        stroke: (f) => (f.properties.curfew_zone ? '#9B2819' : '#0E6BA8'),
        dash: [5, 3],
        lw: 1.6,
        hit: true,
      });
    }

    if (visibleLayers.plannedShelters) drawPolys(data.sheltersPlanned.features, { fill: () => '#1F6F43', alpha: 0.3, stroke: () => '#1F6F43', lw: 2.2, hit: true });

    // 5. ShakeMap MMI lines
    if (visibleLayers.activeFaults) {
      for (const f of data.activeFaults.features) {
        const g = f.geometry;
        if (!g) continue;
        const lines = (g.type === 'LineString' ? [g.coordinates] : g.coordinates) as number[][][];
        for (const line of lines) {
          const pts = line.map(([ln, lt]) => toScreen(ln, lt));
          const active = f.properties.catalog === 'gem_active';
          ctx.setLineDash(f.properties.covered ? [3, 4] : []);
          for (const [color, w] of active ? ([['#FFFFFF', 5.5], ['#4A2C17', 3.2]] as const) : ([['#4A2C17', 1.5]] as const)) {
            ctx.beginPath();
            pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
            ctx.strokeStyle = color;
            ctx.lineWidth = w;
            ctx.stroke();
          }
          ctx.setLineDash([]);
          // Tappable band, 11 px to each side of every segment
          const rings = pts.slice(1).map(([x2, y2], i): Array<[number, number]> => {
            const [x1, y1] = pts[i];
            const len = Math.hypot(x2 - x1, y2 - y1) || 1;
            const [ox, oy] = [(-(y2 - y1) / len) * 11, ((x2 - x1) / len) * 11];
            return [[x1 + ox, y1 + oy], [x2 + ox, y2 + oy], [x2 - ox, y2 - oy], [x1 - ox, y1 - oy]];
          });
          hitPolys.push({ rings, feature: f });
        }
      }
    }
    if (visibleLayers.mmiContours) {
      for (const f of data.shakemapMmi.features) {
        if (!f.geometry) continue;
        const lines =
          f.geometry.type === 'LineString'
            ? [f.geometry.coordinates as number[][]]
            : f.geometry.type === 'MultiLineString'
              ? (f.geometry.coordinates as number[][][])
              : [];
        ctx.save();
        ctx.strokeStyle = String(f.properties.color ?? '#D97706');
        ctx.lineWidth = 1.6;
        ctx.globalAlpha = 0.8;
        for (const line of lines) {
          ctx.beginPath();
          line.forEach(([ln, lt], i) => {
            const [x, y] = toScreen(ln, lt);
            if (i === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          });
          ctx.stroke();
        }
        ctx.restore();
      }
    }

    // 6. Scientific Hypotheses
    if (visibleLayers.hypotheses) {
      drawPolys(data.hypothesesGeo.features, {
        pat: hypPat,
        stroke: () => '#4F46E5',
        dash: [3, 4],
        lw: auditMode ? 3.4 : 2.3,
        hit: true,
      });
    }

    const drawPts = (features: GeoFeature[], style: (f: GeoFeature) => { r: number; fill: string; stroke: string; lw: number; alpha: number }) => {
      for (const f of features) {
        if (!f.geometry || f.geometry.type !== 'Point') continue;
        const [ln, lt] = f.geometry.coordinates as [number, number];
        const [x, y] = toScreen(ln, lt);
        if (x < -20 || y < -20 || x > size.w + 20 || y > size.h + 20) continue;
        const st = style(f);
        ctx.save();
        ctx.globalAlpha = st.alpha;
        ctx.beginPath();
        ctx.arc(x, y, st.r, 0, Math.PI * 2);
        ctx.fillStyle = st.fill;
        ctx.fill();
        ctx.lineWidth = st.lw;
        ctx.strokeStyle = st.stroke;
        ctx.stroke();
        ctx.restore();
        hitPoints.push({ x, y, r: Math.max(st.r + 8, 12), feature: f });
      }
    };

    const drawPins = (features: GeoFeature[], px: number) => {
      for (const f of features) {
        if (f.geometry?.type !== 'Point') continue;
        const [x, y] = toScreen(...(f.geometry.coordinates as [number, number]));
        if (x < -20 || y < -20 || x > size.w + 20 || y > size.h + 20) continue;
        const { kind, hollow } = iconFor(f.properties);
        drawIcon(ctx, kind, hollow, x, y, px);
        hitPoints.push({ x, y, r: 20, feature: f });
      }
    };

    if (visibleLayers.citizenReports) {
      drawPts(
        data.impactsPoints.features.filter((f) => f.properties.dataset === 'chatmap_osm'),
        () => ({ r: zoom >= 13 ? 4.8 : 3.8, fill: '#D97706', stroke: '#FFFFFF', lw: 0.9, alpha: auditMode ? 0.24 : 0.78 })
      );
    }
    if (visibleLayers.satelliteDamage || (visibleLayers.damageGrid && zoom >= 14.8)) {
      drawPts(
        data.impactsPoints.features.filter((f) => f.properties.confidence_tier === 'satellite_unvalidated'),
        (f) => {
          const sev = String(f.properties.severity ?? '');
          return {
            r: sev === 'Destroyed' ? 6 : sev === 'Damaged' ? 4.5 : 3.6,
            fill: sev === 'Destroyed' ? '#9B2819' : sev === 'Road interruption' ? '#131A22' : '#C83E2B',
            stroke: '#FFFFFF',
            lw: 1.1,
            alpha: auditMode ? 0.28 : 0.9,
          };
        }
      );
    }
    const pinSize = zoom >= 13.2 ? 30 : 23;
    if (visibleLayers.newsReports) drawPins(data.newsReports.features, pinSize - 3);
    if (visibleLayers.infrastructure) {
      drawPins(data.impactsPoints.features.filter((f) => f.properties.dataset === 'landmark_incident'), pinSize);
      drawPins(data.infrastructureNodes.features, pinSize);
    }
    if (visibleLayers.seismicStations) drawPins(data.shakemapStations.features, pinSize - 3);

    if (visibleLayers.plannedShelters) drawPins(shelterPins(data).features, pinSize);
    if (visibleLayers.activeFaults) drawPts([epicentre(data)], () => ({ r: 10, fill: '#C83E2B', stroke: '#FFFFFF', lw: 3, alpha: 1 }));
    const label = (text: string, lon: number, lat: number, font: string, color: string, dy = 0) => {
      const [x, y] = toScreen(lon, lat);
      ctx.save();
      ctx.font = font;
      ctx.textAlign = 'center';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = 'rgba(255,255,255,0.92)';
      ctx.lineWidth = 4;
      ctx.strokeText(text, x, y + dy);
      ctx.fillStyle = color;
      ctx.fillText(text, x, y + dy);
      ctx.restore();
    };
    for (const p of PLACES) {
      if (p.name === 'Dosquebradas' && zoom < 10.9) continue;
      if (p.kind === 'city') label(p.name, p.lon, p.lat, "700 16px 'IBM Plex Sans', sans-serif", '#131A22');
      else if (p.kind === 'town' ? zoom < 11.8 : zoom >= 12.7 && zoom < STREET_ZOOM) label(p.name, p.lon, p.lat, "600 12.5px 'IBM Plex Sans', sans-serif", '#3E4A59');
    }
    const ev = data.eventSummary.usgs_final;
    const [ex, ey] = toScreen(ev.lon, ev.lat);
    ctx.beginPath();
    ctx.arc(ex, ey, 7, 0, Math.PI * 2);
    ctx.fillStyle = '#C83E2B';
    ctx.fill();
    label(`San José del Palmar, ${Math.round(ev.depth_km)} km ↓`, ev.lon, ev.lat, "700 13px 'IBM Plex Sans', sans-serif", '#741A10', 24);

    if (found) {
      const [x, y] = toScreen(found.lng, found.lat);
      ctx.beginPath();
      ctx.arc(x, y, 9, 0, Math.PI * 2);
      ctx.fillStyle = '#0E6BA8';
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#fff';
      ctx.stroke();
      label(found.name.split(',')[0], found.lng, found.lat, "700 13px 'IBM Plex Sans', sans-serif", '#0B4F7D', -15);
    }

    hitPointsRef.current = hitPoints;
    hitPolysRef.current = hitPolys;
  }, [data, visibleLayers, auditMode, center, zoom, size, tileTick, getTile, makePattern, found]);

  useEffect(() => onView({ lng: center[0], lat: center[1], zoom: zoom - 0.95 }));

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    (e.target as HTMLCanvasElement).setPointerCapture(e.pointerId);
    dragRef.current = { active: true, x: e.clientX, y: e.clientY, moved: false, startLng: center[0], startLat: center[1] };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!dragRef.current.active) return;
    const dx = e.clientX - dragRef.current.x;
    const dy = e.clientY - dragRef.current.y;
    if (Math.hypot(dx, dy) > 4) dragRef.current.moved = true;
    const sx = lngToWorldX(dragRef.current.startLng, zoom) - dx;
    const sy = latToWorldY(dragRef.current.startLat, zoom) - dy;
    setCenter([worldXToLng(sx, zoom), worldYToLat(sy, zoom)]);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const wasMoved = dragRef.current.moved;
    dragRef.current.active = false;
    if (wasMoved || !canvasRef.current) return;
    const rect = canvasRef.current.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;

    // Hit-test points from top to bottom
    for (let i = hitPointsRef.current.length - 1; i >= 0; i--) {
      const hp = hitPointsRef.current[i];
      if (Math.hypot(px - hp.x, py - hp.y) <= hp.r) {
        onSelect(hp.feature);
        return;
      }
    }
    // Hit-test polygons from top to bottom
    for (let i = hitPolysRef.current.length - 1; i >= 0; i--) {
      const poly = hitPolysRef.current[i];
      // An odd number of rings around the finger means inside; an even number means outside or in a hole
      if (poly.rings.filter((ring) => pointInPoly(px, py, ring)).length % 2 === 1) {
        onSelect(poly.feature);
        return;
      }
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    setZoom((z) => Math.max(8, Math.min(16, z + (e.deltaY < 0 ? 0.5 : -0.5))));
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLCanvasElement>) => {
    if (e.touches.length === 2) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      const dist = Math.hypot(dx, dy);
      if (!pinchRef.current) {
        pinchRef.current = { dist, zoom };
      } else {
        const delta = Math.log2(dist / pinchRef.current.dist);
        setZoom(Math.max(8, Math.min(16, pinchRef.current.zoom + delta)));
      }
    }
  };

  const handleTouchEnd = () => {
    pinchRef.current = null;
  };

  return (
    <div ref={containerRef} className="map-container" style={{ touchAction: 'none', background: '#EAE7DF' }}>
      <canvas
        ref={canvasRef}
        id="fallback-canvas-map"
        style={{ width: '100%', height: '100%', display: 'block', cursor: 'grab' }}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onWheel={handleWheel}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        aria-label="Interactive 2D Canvas Compatibility Map"
      />
      <div
        style={{
          position: 'absolute',
          top: 12,
          right: 12,
          zIndex: 25,
          display: 'flex',
          flexDirection: 'column',
          gap: 6,
        }}
      >
        <button
          type="button"
          className="icon-btn"
          aria-label="Zoom in"
          onClick={() => setZoom((z) => Math.min(16, z + 0.75))}
        >
          <Plus size={16} />
        </button>
        <button
          type="button"
          className="icon-btn"
          aria-label="Zoom out"
          onClick={() => setZoom((z) => Math.max(8, z - 0.75))}
        >
          <Minus size={16} />
        </button>
        <button
          type="button"
          className="icon-btn"
          aria-label="Reset view"
          onClick={() => {
            setCenter([INIT_LNG, INIT_LAT]);
            setZoom(INIT_ZOOM);
          }}
        >
          <Compass size={16} />
        </button>
      </div>
      <div
        className="mono"
        style={{
          position: 'absolute',
          bottom: 4,
          right: 8,
          zIndex: 20,
          fontSize: '0.6rem',
          background: 'rgba(255,255,255,0.85)',
          padding: '2px 6px',
          borderRadius: 4,
          color: '#3E4A59',
        }}
      >
        2D Canvas Mode · &copy; {visibleLayers.streetMap ? 'OpenStreetMap contributors' : 'Esri, HERE, Garmin, OSM'}
      </div>
    </div>
  );
};
