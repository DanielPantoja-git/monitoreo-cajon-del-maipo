/**
 * Generalización de coordenadas para publicación (PROMPT §10, §19).
 * Se redondea a una grilla (por defecto 0,01° ≈ 1,1 km de latitud): el punto
 * público queda en el centro aproximado de una celda, no en la vivienda.
 */
export function generalizeCoordinate(lat: number, lon: number, decimals = 2): { lat: number; lon: number } {
  const f = 10 ** decimals;
  return { lat: Math.round(lat * f) / f, lon: Math.round(lon * f) / f };
}

/** Distancia en metros entre dos puntos (Haversine). */
export function distanceMeters(a: { lat: number; lon: number }, b: { lat: number; lon: number }): number {
  const R = 6_371_000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLon = toRad(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/** Distancia mínima recomendada entre la ubicación real y la pública. */
export const MIN_PUBLIC_OFFSET_M = 300;

/** Las coordenadas de San José de Maipo están aprox. en lat −33.4…−34.3, lon −70.6…−69.8. */
export function isInCommuneArea(lat: number, lon: number): boolean {
  return lat >= -34.3 && lat <= -33.4 && lon >= -70.6 && lon <= -69.8;
}
