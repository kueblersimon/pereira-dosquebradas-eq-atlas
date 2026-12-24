import type { AtlasData, GeoFeature } from '../types/atlas';

/** One findable pin per planned shelter, inside its official outline. */
export const shelterPins = (data: AtlasData): { type: 'FeatureCollection'; features: GeoFeature[] } => ({
  type: 'FeatureCollection',
  features: data.sheltersPlanned.features.map((f) => ({ ...f, geometry: { type: 'Point', coordinates: f.properties.pin as [number, number] } })),
});
