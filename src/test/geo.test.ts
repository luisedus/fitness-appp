import { afterEach, describe, expect, it, vi } from 'vitest';
import { GYM_LOCATION, distanceKm, formatDistance, getCurrentCoordinates, geoErrorMessage } from '@/lib/geo';

afterEach(() => vi.unstubAllGlobals());

describe('distancia al gimnasio', () => {
  it('es cero entre el mismo punto', () => {
    expect(distanceKm(GYM_LOCATION, GYM_LOCATION)).toBeCloseTo(0, 5);
  });

  it('calcula una distancia conocida (Aguascalientes ↔ CDMX ≈ 430 km)', () => {
    const ags = { lat: 21.8853, lng: -102.2916 };
    const cdmx = { lat: 19.4326, lng: -99.1332 };
    const d = distanceKm(ags, cdmx);
    expect(d).toBeGreaterThan(400);
    expect(d).toBeLessThan(470);
  });

  it('formatea metros y kilómetros', () => {
    expect(formatDistance(0.35)).toBe('350 m');
    expect(formatDistance(2.46)).toBe('2.5 km');
    expect(formatDistance(42.4)).toBe('42 km');
  });
});

describe('permiso de GPS', () => {
  it('resuelve con coordenadas cuando el usuario acepta', async () => {
    vi.stubGlobal('navigator', {
      geolocation: { getCurrentPosition: (ok: PositionCallback) => ok({ coords: { latitude: 21.9, longitude: -102.3 } } as GeolocationPosition) },
    });
    await expect(getCurrentCoordinates()).resolves.toEqual({ lat: 21.9, lng: -102.3 });
  });

  it('rechaza con "denied" cuando el usuario niega el permiso', async () => {
    vi.stubGlobal('navigator', {
      geolocation: { getCurrentPosition: (_ok: PositionCallback, err: PositionErrorCallback) => err({ code: 1 } as GeolocationPositionError) },
    });
    await expect(getCurrentCoordinates()).rejects.toThrow('denied');
    expect(geoErrorMessage('denied')).toMatch(/denegado/i);
  });

  it('rechaza con "unsupported" si el dispositivo no tiene GPS', async () => {
    vi.stubGlobal('navigator', {});
    await expect(getCurrentCoordinates()).rejects.toThrow('unsupported');
  });
});
