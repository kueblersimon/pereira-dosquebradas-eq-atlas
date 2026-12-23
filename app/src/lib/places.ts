/** From this zoom on, the Esri street labels take over from the district names. */
export const STREET_ZOOM = 14.5;

/** Names drawn on top of the data so people can find their bearings. City names sit beside the damage, not over it. */
export const PLACES: Array<{ name: string; lon: number; lat: number; kind: 'city' | 'district' | 'river' | 'town' }> = [
  { name: 'Pereira', lon: -75.7205, lat: 4.7935, kind: 'city' },
  { name: 'Dosquebradas', lon: -75.6655, lat: 4.8455, kind: 'city' },
  { name: 'Cuba', lon: -75.7392, lat: 4.8022, kind: 'district' },
  { name: 'San Joaquín', lon: -75.7399, lat: 4.7915, kind: 'district' },
  { name: 'Villa Santana', lon: -75.6735, lat: 4.7925, kind: 'district' },
  { name: 'Santa Mónica', lon: -75.673, lat: 4.8285, kind: 'district' },
  { name: 'La Romelia', lon: -75.6562, lat: 4.8595, kind: 'district' },
  // Neighbouring towns, shown only when zoomed out (positions: SGC geological atlas 2023)
  { name: 'Manizales', lon: -75.5076, lat: 5.0693, kind: 'town' },
  { name: 'Armenia', lon: -75.6771, lat: 4.5423, kind: 'town' },
  { name: 'Cartago', lon: -75.9196, lat: 4.7499, kind: 'town' },
  { name: 'Santa Rosa de Cabal', lon: -75.6239, lat: 4.877, kind: 'town' },
  { name: 'Chinchiná', lon: -75.6059, lat: 4.9829, kind: 'town' },
  { name: 'La Virginia', lon: -75.8825, lat: 4.8998, kind: 'town' },
  { name: 'Zarzal', lon: -76.0711, lat: 4.3905, kind: 'town' },
];
