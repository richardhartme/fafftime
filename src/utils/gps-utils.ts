// =============================================================================
// GPS UTILITY FUNCTIONS
// =============================================================================

import { FitRecord } from '../types/app-types';

export const SEMICIRCLE_TO_DEGREES = 180 / Math.pow(2, 31);

const EARTH_RADIUS_METERS = 6371000;

/**
 * Converts GPS coordinates from Garmin's semicircle format to decimal degrees
 */
export function convertGpsCoordinates(records: FitRecord[]): [number, number][] {
  return records
    .map(toGpsPoint)
    .filter((point): point is [number, number] => point !== null);
}

/**
 * Converts a record's GPS position from semicircles to decimal degrees, or null if it has no position
 */
export function toGpsPoint(record: FitRecord): [number, number] | null {
  const { positionLat, positionLong } = record;
  if (typeof positionLat !== 'number' || typeof positionLong !== 'number') {
    return null;
  }

  return [
    positionLat * SEMICIRCLE_TO_DEGREES,
    positionLong * SEMICIRCLE_TO_DEGREES,
  ];
}

/**
 * Calculates the great-circle distance in metres between two [lat, lon] points using the Haversine formula
 */
export function haversineDistanceMeters(a: [number, number], b: [number, number]): number {
  const toRadians = (degrees: number) => (degrees * Math.PI) / 180;
  const dLat = toRadians(b[0] - a[0]);
  const dLon = toRadians(b[1] - a[1]);
  const lat1 = toRadians(a[0]);
  const lat2 = toRadians(b[0]);

  const sinHalfLat = Math.sin(dLat / 2);
  const sinHalfLon = Math.sin(dLon / 2);
  const h = sinHalfLat * sinHalfLat + Math.cos(lat1) * Math.cos(lat2) * sinHalfLon * sinHalfLon;

  return 2 * EARTH_RADIUS_METERS * Math.asin(Math.min(1, Math.sqrt(h)));
}
