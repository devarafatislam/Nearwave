/**
 * Location privacy primitives.
 *
 * Two independent layers stop other users from learning anyone's exact position:
 *  1. Coordinates are snapped to a grid (~110 m) BEFORE they are stored.
 *  2. Distances are rounded into coarse buckets BEFORE they leave the API.
 * Together they defeat simple trilateration (spoofing your own position from several points
 * and intersecting the exact distances you get back).
 */

/** Grid size in degrees. 0.001° of latitude ≈ 111 m. */
export const GRID_DEGREES = 0.001;

export const RADIUS_OPTIONS_KM = [1, 5, 10, 25, 50] as const;
export const MAX_RADIUS_KM = 50;

/** Fixes worse than this are rejected: they would place the user in the wrong neighbourhood. */
export const MAX_ACCEPTED_ACCURACY_M = 2_000;

export function snapToGrid(latitude: number, longitude: number): { latitude: number; longitude: number } {
  const snap = (value: number) => Math.round(value / GRID_DEGREES) * GRID_DEGREES;
  // toFixed keeps stored values free of floating-point noise like 51.501000000000005.
  const lat = Number(snap(latitude).toFixed(3));
  let lng = Number(snap(longitude).toFixed(3));
  if (lng > 180) lng -= 360;
  if (lng < -180) lng += 360;
  return { latitude: Math.max(-90, Math.min(90, lat)), longitude: lng };
}

export interface PublicDistance {
  /** Rounded kilometres, safe to show. Never more precise than the bucket. */
  km: number;
  /** Human label, e.g. "< 1 km", "3 km", "15 km". */
  label: string;
}

/**
 * Buckets an exact distance (metres) for display:
 *  - under 1 km  → "< 1 km"
 *  - 1–10 km     → whole kilometres
 *  - over 10 km  → nearest 5 km
 */
export function toPublicDistance(meters: number): PublicDistance {
  const km = meters / 1000;
  if (km < 1) return { km: 1, label: '< 1 km' };
  if (km < 10) {
    const rounded = Math.max(1, Math.round(km));
    return { km: rounded, label: `${rounded} km` };
  }
  const rounded = Math.max(10, Math.round(km / 5) * 5);
  return { km: rounded, label: `${rounded} km` };
}

/** Great-circle distance in metres (used in tests and for sanity checks, not for search). */
export function haversineMeters(a: { latitude: number; longitude: number }, b: { latitude: number; longitude: number }) {
  const R = 6_371_008.8;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.latitude - a.latitude);
  const dLng = toRad(b.longitude - a.longitude);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.latitude)) * Math.cos(toRad(b.latitude)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
