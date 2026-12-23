/** Names drawn on top of the data so people can find their bearings. City names sit beside the damage, not over it. */
export const PLACES: Array<{ name: string; lon: number; lat: number; kind: 'city' | 'district' | 'river' }> = [
  { name: 'Pereira', lon: -75.7205, lat: 4.7935, kind: 'city' },
  { name: 'Dosquebradas', lon: -75.6655, lat: 4.8455, kind: 'city' },
  { name: 'Cuba', lon: -75.7392, lat: 4.8022, kind: 'district' },
  { name: 'San Joaquín', lon: -75.7399, lat: 4.7915, kind: 'district' },
  { name: 'Villa Santana', lon: -75.6735, lat: 4.7925, kind: 'district' },
  { name: 'Santa Mónica', lon: -75.673, lat: 4.8285, kind: 'district' },
  { name: 'La Romelia', lon: -75.6562, lat: 4.8595, kind: 'district' },
];
