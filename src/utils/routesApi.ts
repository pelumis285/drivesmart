import { routesApiConfig } from '../config/routes';
import { GeoPoint, OfferRouteEstimate, ResolvedZone } from '../types';
import { getCurrentAccessToken } from './session';

type RouteAuthHeaders = {
  packageName: string;
  certificateSha1: string;
};

type RouteEstimateRequest = {
  originLabel: string;
  origin: GeoPoint;
  pickup: ResolvedZone;
  destination?: ResolvedZone;
  fallbackTripDistanceKm: number;
  androidAuthHeaders?: RouteAuthHeaders;
};

type RouteLeg = {
  distanceKm: number;
  durationMin: number;
};

const GOOGLE_ROUTES_URL = 'https://routes.googleapis.com/directions/v2:computeRoutes';
const offerEstimateCache = new Map<string, Promise<OfferRouteEstimate>>();

const round2 = (value: number): number => Math.round(value * 100) / 100;

const parseDurationSeconds = (value: unknown): number | undefined => {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value !== 'string') return undefined;

  const match = value.match(/(-?\d+(?:\.\d+)?)s$/);
  if (!match) return undefined;

  const seconds = Number(match[1]);
  return Number.isFinite(seconds) ? seconds : undefined;
};

const normalizeLeg = (input: any): RouteLeg | undefined => {
  if (!input || typeof input !== 'object') return undefined;

  const durationSeconds = parseDurationSeconds(input.duration);
  const distanceKm =
    typeof input.distanceKm === 'number'
      ? input.distanceKm
      : typeof input.distanceMeters === 'number'
        ? input.distanceMeters / 1000
        : undefined;
  const durationMin =
    typeof input.durationMin === 'number'
      ? input.durationMin
      : typeof input.durationSeconds === 'number'
        ? input.durationSeconds / 60
        : durationSeconds !== undefined
          ? durationSeconds / 60
          : undefined;

  if (
    distanceKm === undefined ||
    durationMin === undefined ||
    !Number.isFinite(distanceKm) ||
    !Number.isFinite(durationMin)
  ) {
    return undefined;
  }

  return {
    distanceKm: round2(distanceKm),
    durationMin: round2(durationMin),
  };
};

const buildWaypoint = (point: GeoPoint) => ({
  location: {
    latLng: {
      latitude: point.lat,
      longitude: point.lng,
    },
  },
});

const withTimeout = async (input: string, init: RequestInit): Promise<Response> => {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), routesApiConfig.timeoutMs);

  try {
    return await fetch(input, {
      ...init,
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timeoutId);
  }
};

const fetchGoogleLeg = async (
  origin: GeoPoint,
  destination: GeoPoint,
  androidAuthHeaders?: RouteAuthHeaders
): Promise<RouteLeg> => {
  if (!routesApiConfig.googleApiKey) {
    throw new Error('Set routesApiConfig.googleApiKey before using direct Google Routes calls');
  }

  if (!androidAuthHeaders?.packageName || !androidAuthHeaders?.certificateSha1) {
    throw new Error('Android package name and signing certificate are required for direct Google Routes calls');
  }

  const response = await withTimeout(GOOGLE_ROUTES_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Goog-Api-Key': routesApiConfig.googleApiKey,
      'X-Goog-FieldMask': 'routes.distanceMeters,routes.duration',
      'X-Android-Package': androidAuthHeaders.packageName,
      'X-Android-Cert': androidAuthHeaders.certificateSha1,
    },
    body: JSON.stringify({
      origin: buildWaypoint(origin),
      destination: buildWaypoint(destination),
      travelMode: 'DRIVE',
      routingPreference: routesApiConfig.routingPreference,
      computeAlternativeRoutes: false,
      units: 'METRIC',
      routeModifiers: {
        avoidTolls: routesApiConfig.avoidTolls,
        avoidHighways: routesApiConfig.avoidHighways,
        avoidFerries: routesApiConfig.avoidFerries,
      },
    }),
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`Google Routes error ${response.status}: ${text || response.statusText}`);
  }

  const payload = await response.json();
  const route = payload?.routes?.[0];
  const leg = normalizeLeg(route);

  if (!leg) {
    throw new Error('Google Routes returned a response without route distance and duration');
  }

  return leg;
};

const fetchProxyEstimate = async (
  request: RouteEstimateRequest
): Promise<OfferRouteEstimate> => {
  if (!routesApiConfig.proxyUrl) {
    return {
      status: 'disabled',
      source: 'proxy',
      reason: 'Add a proxy URL in src/config/routes.ts to enable live routing',
    };
  }

  const accessToken = getCurrentAccessToken();

  if (!accessToken) {
    throw new Error('Sign in before requesting live route estimates');
  }

  const response = await withTimeout(routesApiConfig.proxyUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify({
      origin: {
        ...request.origin,
        label: request.originLabel,
      },
      pickup: {
        ...request.pickup.point,
        label: request.pickup.label,
      },
      destination: request.destination
        ? {
            ...request.destination.point,
            label: request.destination.label,
          }
        : undefined,
      options: {
        travelMode: 'DRIVE',
        routingPreference: routesApiConfig.routingPreference,
        avoidTolls: routesApiConfig.avoidTolls,
        avoidHighways: routesApiConfig.avoidHighways,
        avoidFerries: routesApiConfig.avoidFerries,
      },
    }),
  });

  if (!response.ok) {
    const text = await response.text();
    let payload: any;

    try {
      payload = text ? JSON.parse(text) : undefined;
    } catch {
      payload = undefined;
    }

    const detail =
      typeof payload?.detail === 'string'
        ? payload.detail
        : typeof payload?.error === 'string'
          ? payload.error
          : text || response.statusText;

    throw new Error(
      detail ? `Route proxy error ${response.status}: ${detail}` : `Route proxy error ${response.status}`
    );
  }

  const payload = await response.json();
  const pickupLeg = normalizeLeg(payload?.pickupLeg);
  const tripLeg = normalizeLeg(payload?.tripLeg);

  const totalDriveKm =
    typeof payload?.totalDriveKm === 'number'
      ? payload.totalDriveKm
      : typeof payload?.totalDistanceMeters === 'number'
        ? payload.totalDistanceMeters / 1000
        : (pickupLeg?.distanceKm ?? 0) +
          (tripLeg?.distanceKm ?? request.fallbackTripDistanceKm);
  const totalDriveMin =
    typeof payload?.totalDriveMin === 'number'
      ? payload.totalDriveMin
      : typeof payload?.totalDurationSeconds === 'number'
        ? payload.totalDurationSeconds / 60
        : (pickupLeg?.durationMin ?? 0) + (tripLeg?.durationMin ?? 0);

  return {
    status: 'ready',
    source: 'proxy',
    pickupLeg,
    tripLeg,
    totalDriveKm: round2(totalDriveKm),
    totalDriveMin: round2(totalDriveMin),
    fetchedAt: Date.now(),
    reason: tripLeg
      ? 'Live route estimate from your proxy'
      : 'Live pickup route from your proxy plus the offer distance from the notification',
  };
};

const fetchDirectEstimate = async (
  request: RouteEstimateRequest
): Promise<OfferRouteEstimate> => {
  const pickupLeg = await fetchGoogleLeg(
    request.origin,
    request.pickup.point,
    request.androidAuthHeaders
  );
  const tripLeg = request.destination
    ? await fetchGoogleLeg(
        request.pickup.point,
        request.destination.point,
        request.androidAuthHeaders
      )
    : undefined;
  const totalDriveKm = pickupLeg.distanceKm + (tripLeg?.distanceKm ?? request.fallbackTripDistanceKm);
  const totalDriveMin = pickupLeg.durationMin + (tripLeg?.durationMin ?? 0);

  return {
    status: 'ready',
    source: 'google-routes',
    pickupLeg,
    tripLeg,
    totalDriveKm: round2(totalDriveKm),
    totalDriveMin: round2(totalDriveMin),
    fetchedAt: Date.now(),
    reason: tripLeg
      ? 'Live Google Routes estimate'
      : 'Live Google pickup leg plus the offer distance from the notification',
  };
};

const createCacheKey = (request: RouteEstimateRequest): string =>
  JSON.stringify({
    mode: routesApiConfig.mode,
    origin: request.origin,
    pickup: request.pickup.id,
    destination: request.destination?.id,
    fallbackTripDistanceKm: request.fallbackTripDistanceKm,
    routingPreference: routesApiConfig.routingPreference,
    avoidTolls: routesApiConfig.avoidTolls,
    avoidHighways: routesApiConfig.avoidHighways,
    avoidFerries: routesApiConfig.avoidFerries,
  });

export const isRoutesApiEnabled = (): boolean => routesApiConfig.mode !== 'disabled';

export const fetchOfferRouteEstimate = async (
  request: RouteEstimateRequest
): Promise<OfferRouteEstimate> => {
  if (routesApiConfig.mode === 'disabled') {
    return {
      status: 'disabled',
      source: 'proxy',
      reason: 'Live routing is disabled in src/config/routes.ts',
    };
  }

  const cacheKey = createCacheKey(request);
  const cached = offerEstimateCache.get(cacheKey);

  if (cached) {
    return cached;
  }

  const promise =
    routesApiConfig.mode === 'proxy'
      ? fetchProxyEstimate(request)
      : fetchDirectEstimate(request);

  offerEstimateCache.set(cacheKey, promise);

  try {
    return await promise;
  } catch (error) {
    offerEstimateCache.delete(cacheKey);
    throw error;
  }
};
