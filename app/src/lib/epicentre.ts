import type { AtlasData, GeoFeature } from '../types/atlas';

/** The point on the surface above the place where the rock broke. Shown together with the faults. */
export function epicentre(data: AtlasData): GeoFeature {
  const e = data.eventSummary.usgs_final;
  return {
    type: 'Feature',
    geometry: { type: 'Point', coordinates: [e.lon, e.lat] },
    properties: {
      id: 'EPICENTRE-us6000tjl2',
      name: 'Epicentre, 10 August 2026',
      name_es: 'Epicentro, 10 de agosto de 2026',
      category: 'fault_context',
      municipality: 'Regional',
      confidence_tier: 'verified_official',
      geometry_precision: 'reported_coords',
      cutoff_date: data.sources.sources.find((s) => s.source_id === 'SRC-001')?.cutoff_date ?? '',
      source_ids: ['SRC-001'],
      source_notes: 'USGS reviewed solution. The position is an estimate from seismic stations, usually good to several kilometres.',
      depth_km: e.depth_km,
    },
  } as GeoFeature;
}
