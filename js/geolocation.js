const TIMEOUT_MS = 10000;
const MAX_AGE_MS = 10 * 60 * 1000;

export class GeolocationError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code; // 'unsupported' | 'denied' | 'unavailable' | 'timeout'
  }
}

export function getCurrentCoordinates() {
  return new Promise((resolve, reject) => {
    if (!('geolocation' in navigator)) {
      reject(new GeolocationError('unsupported', 'Tu navegador no soporta geolocalización.'));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      position => resolve({ lat: position.coords.latitude, lon: position.coords.longitude }),
      error => {
        const byCode = {
          1: ['denied', 'No diste permiso para usar tu ubicación.'],
          2: ['unavailable', 'No se pudo determinar tu ubicación.'],
          3: ['timeout', 'Se agotó el tiempo para obtener tu ubicación.']
        };
        const [code, message] = byCode[error.code] || ['unavailable', 'No se pudo determinar tu ubicación.'];
        reject(new GeolocationError(code, message));
      },
      { enableHighAccuracy: false, timeout: TIMEOUT_MS, maximumAge: MAX_AGE_MS }
    );
  });
}
