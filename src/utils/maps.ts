import { Linking } from 'react-native';
import { GeoPoint, Order, StackSuggestion } from '../types';

export type MapStop = {
  label: string;
  point: GeoPoint;
};

export const zoneLevelMapNote =
  'Maps opens the resolved pickup and dropoff zones from the notification, not exact storefront addresses yet.';

const formatPoint = (point: GeoPoint): string => `${point.lat},${point.lng}`;

const encodePoint = (point: GeoPoint): string => encodeURIComponent(formatPoint(point));

const buildMapSearchUrl = (stop: MapStop): string =>
  `https://www.google.com/maps/search/?api=1&query=${encodePoint(stop.point)}`;

const buildMapDirectionsUrl = (stops: MapStop[]): string => {
  const dedupedStops = dedupeSequentialStops(stops);

  if (dedupedStops.length <= 1) {
    return buildMapSearchUrl(dedupedStops[0]!);
  }

  const origin = dedupedStops[0]!;
  const destination = dedupedStops[dedupedStops.length - 1]!;
  const waypoints = dedupedStops.slice(1, -1).map((stop) => formatPoint(stop.point));
  const params = [
    'api=1',
    'travelmode=driving',
    'dir_action=navigate',
    `origin=${encodePoint(origin.point)}`,
    `destination=${encodePoint(destination.point)}`,
  ];

  if (waypoints.length) {
    params.push(`waypoints=${encodeURIComponent(waypoints.join('|'))}`);
  }

  return `https://www.google.com/maps/dir/?${params.join('&')}`;
};

const samePoint = (left: GeoPoint, right: GeoPoint): boolean =>
  Math.abs(left.lat - right.lat) < 0.000001 && Math.abs(left.lng - right.lng) < 0.000001;

export const dedupeSequentialStops = (stops: MapStop[]): MapStop[] =>
  stops.filter((stop, index) => {
    if (index === 0) return true;
    return !samePoint(stop.point, stops[index - 1]!.point);
  });

const openMapsUrl = async (url: string) => {
  const supported = await Linking.canOpenURL(url);
  if (!supported) {
    throw new Error('No maps app is available on this device right now.');
  }

  await Linking.openURL(url);
};

const getPickupStop = (order: Order): MapStop | undefined =>
  order.routeSignal.pickupResolved
    ? {
        label: `${order.routeSignal.pickupResolved.label} pickup`,
        point: order.routeSignal.pickupResolved.point,
      }
    : undefined;

const getDropoffStop = (order: Order): MapStop | undefined =>
  order.routeSignal.destinationResolved
    ? {
        label: `${order.routeSignal.destinationResolved.label} dropoff`,
        point: order.routeSignal.destinationResolved.point,
      }
    : undefined;

export const getOrderMapPreviewStop = (order: Order, preferDropoff = false): MapStop | undefined =>
  preferDropoff ? getDropoffStop(order) ?? getPickupStop(order) : getPickupStop(order) ?? getDropoffStop(order);

export const buildOfferNavigationStops = (
  order: Order,
  origin?: MapStop,
): MapStop[] => {
  const stops = [
    origin,
    getPickupStop(order),
    getDropoffStop(order),
  ].filter((stop): stop is MapStop => Boolean(stop));

  return dedupeSequentialStops(stops);
};

const resolveStackStartStop = (
  activeOrder: Order,
  deviceLocation?: GeoPoint,
): MapStop | undefined => {
  if (deviceLocation) {
    return {
      label: 'your live GPS position',
      point: deviceLocation,
    };
  }

  const activePickup = getPickupStop(activeOrder);
  const activeDropoff = getDropoffStop(activeOrder);

  if (activePickup && activeDropoff) {
    return {
      label: 'your current route midpoint',
      point: {
        lat: (activePickup.point.lat + activeDropoff.point.lat) / 2,
        lng: (activePickup.point.lng + activeDropoff.point.lng) / 2,
      },
    };
  }

  return activeDropoff;
};

const getStepStop = (
  suggestion: StackSuggestion,
  activeOrder: Order | undefined,
  candidateOrder: Order | undefined,
  stepIndex: number,
): MapStop | undefined => {
  const step = suggestion.steps[stepIndex];

  if (!step) return undefined;

  const sourceOrder = step.orderId === activeOrder?.id ? activeOrder : candidateOrder;
  if (!sourceOrder) return undefined;

  return step.kind === 'pickup' ? getPickupStop(sourceOrder) : getDropoffStop(sourceOrder);
};

export const getNextStackStop = (
  suggestion: StackSuggestion,
  activeOrder: Order | undefined,
  candidateOrder: Order | undefined,
): MapStop | undefined => getStepStop(suggestion, activeOrder, candidateOrder, 0);

export const buildStackNavigationStops = (params: {
  activeOrder: Order | undefined;
  candidateOrder: Order | undefined;
  deviceLocation?: GeoPoint;
  suggestion: StackSuggestion;
}): MapStop[] => {
  if (!params.activeOrder) return [];

  const start = resolveStackStartStop(params.activeOrder, params.deviceLocation);
  const stepStops = params.suggestion.steps
    .map((_, index) =>
      getStepStop(params.suggestion, params.activeOrder, params.candidateOrder, index),
    )
    .filter((stop): stop is MapStop => Boolean(stop));

  return dedupeSequentialStops(
    [start, ...stepStops].filter((stop): stop is MapStop => Boolean(stop)),
  );
};

export const openMapStop = async (stop: MapStop) => {
  await openMapsUrl(buildMapSearchUrl(stop));
};

export const openMapRoute = async (stops: MapStop[]) => {
  const usableStops = dedupeSequentialStops(stops);

  if (!usableStops.length) {
    throw new Error('No resolved pickup or dropoff location is available for maps yet.');
  }

  if (usableStops.length === 1) {
    await openMapStop(usableStops[0]!);
    return;
  }

  await openMapsUrl(buildMapDirectionsUrl(usableStops));
};
