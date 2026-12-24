/** The everyday street map. A file opened from disk sends no address, which OpenStreetMap's server refuses, so that copy uses Esri's streets. */
const fromDisk = typeof window !== 'undefined' && window.location.protocol === 'file:';
export const STREET_TILES = fromDisk
  ? { url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}', maxzoom: 17, credit: '&copy; Esri, HERE, Garmin, OpenStreetMap contributors' }
  : { url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png', maxzoom: 19, credit: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' };
