// Utilidades de ubicación. El permiso de GPS solo se solicita cuando la persona
// toca el botón "¿Qué tan lejos estoy?"; la posición no se guarda ni se envía a ningún servidor.

export const GYM_LOCATION = { lat: 21.8542129, lng: -102.3334942 } as const;

export interface Coordinates {
  lat: number;
  lng: number;
}

const EARTH_RADIUS_KM = 6371;
const toRad = (deg: number) => (deg * Math.PI) / 180;

/** Distancia en km entre dos coordenadas (fórmula de Haversine). */
export function distanceKm(a: Coordinates, b: Coordinates): number {
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.sqrt(h));
}

export function formatDistance(km: number): string {
  if (km < 1) return `${Math.round(km * 1000)} m`;
  return `${km.toFixed(km < 10 ? 1 : 0)} km`;
}

export type GeoErrorKind = 'unsupported' | 'denied' | 'unavailable' | 'timeout';

export function geoErrorMessage(kind: GeoErrorKind): string {
  switch (kind) {
    case 'unsupported': return 'Tu dispositivo no soporta geolocalización.';
    case 'denied': return 'Permiso de ubicación denegado. Puedes activarlo desde los ajustes del navegador.';
    case 'timeout': return 'No se pudo obtener tu ubicación a tiempo. Intenta de nuevo.';
    default: return 'No se pudo determinar tu ubicación.';
  }
}

export function getCurrentCoordinates(): Promise<Coordinates> {
  return new Promise((resolve, reject) => {
    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
      reject(new Error('unsupported' satisfies GeoErrorKind));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      pos => resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
      err => {
        const kind: GeoErrorKind = err.code === 1 ? 'denied' : err.code === 3 ? 'timeout' : 'unavailable';
        reject(new Error(kind));
      },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 60000 },
    );
  });
}
