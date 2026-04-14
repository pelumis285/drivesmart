import { GeoPoint, RouteHeading } from '../types';

const toRadians = (degrees: number) => (degrees * Math.PI) / 180;
const toDegrees = (radians: number) => (radians * 180) / Math.PI;

type ProjectedPoint = {
  x: number;
  y: number;
};

const clamp = (value: number, min: number, max: number): number =>
  Math.max(min, Math.min(max, value));

const projectPointKm = (point: GeoPoint, referenceLat: number): ProjectedPoint => ({
  x: point.lng * 111.32 * Math.cos(toRadians(referenceLat)),
  y: point.lat * 110.574,
});

export const distanceKm = (start: GeoPoint, end: GeoPoint): number => {
  const earthRadiusKm = 6371;
  const deltaLat = toRadians(end.lat - start.lat);
  const deltaLng = toRadians(end.lng - start.lng);
  const lat1 = toRadians(start.lat);
  const lat2 = toRadians(end.lat);

  const a =
    Math.sin(deltaLat / 2) * Math.sin(deltaLat / 2) +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(deltaLng / 2) * Math.sin(deltaLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

  return earthRadiusKm * c;
};

export const bearingDegrees = (start: GeoPoint, end: GeoPoint): number => {
  const lat1 = toRadians(start.lat);
  const lat2 = toRadians(end.lat);
  const deltaLng = toRadians(end.lng - start.lng);

  const y = Math.sin(deltaLng) * Math.cos(lat2);
  const x =
    Math.cos(lat1) * Math.sin(lat2) -
    Math.sin(lat1) * Math.cos(lat2) * Math.cos(deltaLng);

  return (toDegrees(Math.atan2(y, x)) + 360) % 360;
};

export const smallestBearingDiff = (first: number, second: number): number => {
  const diff = Math.abs(first - second) % 360;
  return diff > 180 ? 360 - diff : diff;
};

export const midpoint = (start: GeoPoint, end: GeoPoint): GeoPoint => ({
  lat: (start.lat + end.lat) / 2,
  lng: (start.lng + end.lng) / 2,
});

export const pointToSegmentDistanceKm = (
  point: GeoPoint,
  segmentStart: GeoPoint,
  segmentEnd: GeoPoint
): number => {
  if (
    segmentStart.lat === segmentEnd.lat &&
    segmentStart.lng === segmentEnd.lng
  ) {
    return distanceKm(point, segmentStart);
  }

  const referenceLat = (point.lat + segmentStart.lat + segmentEnd.lat) / 3;
  const projectedPoint = projectPointKm(point, referenceLat);
  const projectedStart = projectPointKm(segmentStart, referenceLat);
  const projectedEnd = projectPointKm(segmentEnd, referenceLat);

  const abX = projectedEnd.x - projectedStart.x;
  const abY = projectedEnd.y - projectedStart.y;
  const apX = projectedPoint.x - projectedStart.x;
  const apY = projectedPoint.y - projectedStart.y;
  const abLengthSquared = abX * abX + abY * abY;
  const t = clamp((apX * abX + apY * abY) / abLengthSquared, 0, 1);

  const closestX = projectedStart.x + abX * t;
  const closestY = projectedStart.y + abY * t;
  const deltaX = projectedPoint.x - closestX;
  const deltaY = projectedPoint.y - closestY;

  return Math.sqrt(deltaX * deltaX + deltaY * deltaY);
};

export const headingFromBearing = (bearing: number): RouteHeading => {
  if (bearing >= 315 || bearing < 45) return 'north';
  if (bearing >= 45 && bearing < 135) return 'east';
  if (bearing >= 135 && bearing < 225) return 'south';
  return 'west';
};
