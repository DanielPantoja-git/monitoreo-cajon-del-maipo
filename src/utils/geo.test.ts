import { describe, expect, it } from 'vitest';
import { distanceMeters, generalizeCoordinate, isInCommuneArea } from './geo';

describe('generalización de coordenadas', () => {
  it('redondea a 0,01° (≈1 km)', () => {
    expect(generalizeCoordinate(-33.64123, -70.35347)).toEqual({ lat: -33.64, lon: -70.35 });
  });
  it('la ubicación pública queda a cientos de metros de la real', () => {
    const real = { lat: -33.64487, lon: -70.35482 };
    const pub = generalizeCoordinate(real.lat, real.lon);
    expect(distanceMeters(real, pub)).toBeGreaterThan(300);
  });
  it('distancia conocida: 0,01° de latitud ≈ 1,1 km', () => {
    expect(distanceMeters({ lat: -33.64, lon: -70.35 }, { lat: -33.65, lon: -70.35 })).toBeCloseTo(1112, -1);
  });
  it('detecta coordenadas fuera de la comuna (p. ej., signo olvidado)', () => {
    expect(isInCommuneArea(-33.64, -70.35)).toBe(true);
    expect(isInCommuneArea(33.64, 70.35)).toBe(false);
  });
});

import { pickStationInput } from '@/services/admin/stationsAdmin';
describe('edición de estaciones', () => {
  it('solo envía campos editables (nunca id, is_simulated ni campos de solo lectura)', () => {
    const out = pickStationInput({ station_code: 'X-1', id: 'abc', is_simulated: true, assigned_at: 'x', name: 'n' } as never) as unknown as Record<string, unknown>;
    expect(out.id).toBeUndefined();
    expect(out.is_simulated).toBeUndefined();
    expect(out.assigned_at).toBeUndefined();
    expect(out.station_code).toBe('X-1');
  });
});
