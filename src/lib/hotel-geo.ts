import type { HotelLocation } from "./types";

/** Response of `POST /api/hotels/geocode`. */
export interface HotelGeocodeResult {
  latitude: number;
  longitude: number;
  displayName: string;
  countryCode: string | null;
  /** True when only the city could be located, not the street address. */
  approximate: boolean;
  attribution: string;
}

export function isValidCoordinate(latitude: number, longitude: number): boolean {
  return (
    Number.isFinite(latitude) &&
    Number.isFinite(longitude) &&
    Math.abs(latitude) <= 90 &&
    Math.abs(longitude) <= 180
  );
}

/** OpenStreetMap embed centred on the hotel, about 1.5 km wide. */
export function osmEmbedUrl(location: HotelLocation): string {
  const delta = 0.008;
  const bbox = [
    location.longitude - delta,
    location.latitude - delta / 1.6,
    location.longitude + delta,
    location.latitude + delta / 1.6,
  ]
    .map((value) => value.toFixed(5))
    .join(",");
  const marker = `${location.latitude.toFixed(5)},${location.longitude.toFixed(5)}`;
  return `https://www.openstreetmap.org/export/embed.html?bbox=${bbox}&layer=mapnik&marker=${marker}`;
}

export function osmPageUrl(location: HotelLocation): string {
  const lat = location.latitude.toFixed(5);
  const lon = location.longitude.toFixed(5);
  return `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lon}#map=16/${lat}/${lon}`;
}

/** Neighbourhood tile used for the offline map snapshot. */
export const MAP_SNAPSHOT_ZOOM = 16;

export interface MapTile {
  zoom: number;
  x: number;
  y: number;
  /** Marker position inside the tile, in percent. */
  markerX: number;
  markerY: number;
}

/** Slippy-map tile that contains this point, plus where to draw the pin. */
export function mapTile(latitude: number, longitude: number, zoom = MAP_SNAPSHOT_ZOOM): MapTile | null {
  if (!isValidCoordinate(latitude, longitude) || latitude >= 85 || latitude <= -85) return null;
  const scale = 2 ** zoom;
  const xFloat = ((longitude + 180) / 360) * scale;
  const latRad = (latitude * Math.PI) / 180;
  const yFloat = ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * scale;
  return {
    zoom,
    x: Math.floor(xFloat),
    y: Math.floor(yFloat),
    markerX: (xFloat - Math.floor(xFloat)) * 100,
    markerY: (yFloat - Math.floor(yFloat)) * 100,
  };
}
