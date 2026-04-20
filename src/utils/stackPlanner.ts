import { distanceKm, midpoint, pointToSegmentDistanceKm } from './geo';
import { GeoPoint, Order, StackPlanStep, StackSuggestion } from '../types';

type CurrentPoint = {
  label: string;
  point: GeoPoint;
};

const round2 = (value: number): number => Math.round(value * 100) / 100;

const resolveCurrentPoint = (
  activeOrder: Order,
  deviceLocation?: GeoPoint
): CurrentPoint | undefined => {
  if (deviceLocation) {
    return {
      label: 'your live GPS position',
      point: deviceLocation,
    };
  }

  const activePickup = activeOrder.routeSignal.pickupResolved;
  const activeDropoff = activeOrder.routeSignal.destinationResolved;

  if (activePickup && activeDropoff) {
    return {
      label: 'your current route midpoint',
      point: midpoint(activePickup.point, activeDropoff.point),
    };
  }

  if (activeDropoff) {
    return {
      label: `${activeDropoff.label} dropoff`,
      point: activeDropoff.point,
    };
  }

  return undefined;
};

const hasStackableStops = (order: Order): boolean =>
  Boolean(order.routeSignal.pickupResolved && order.routeSignal.destinationResolved);

const buildSteps = (
  activeOrder: Order,
  candidateOrder: Order,
  sequenceKind: StackSuggestion['sequenceKind']
): StackPlanStep[] => {
  const activeDropoff = activeOrder.routeSignal.destinationResolved!;
  const candidatePickup = candidateOrder.routeSignal.pickupResolved!;
  const candidateDropoff = candidateOrder.routeSignal.destinationResolved!;

  if (sequenceKind === 'pickup_before_active_dropoff') {
    return [
      {
        orderId: candidateOrder.id,
        platform: candidateOrder.platform,
        kind: 'pickup',
        label: candidatePickup.label,
      },
      {
        orderId: activeOrder.id,
        platform: activeOrder.platform,
        kind: 'dropoff',
        label: activeDropoff.label,
      },
      {
        orderId: candidateOrder.id,
        platform: candidateOrder.platform,
        kind: 'dropoff',
        label: candidateDropoff.label,
      },
    ];
  }

  return [
    {
      orderId: activeOrder.id,
      platform: activeOrder.platform,
      kind: 'dropoff',
      label: activeDropoff.label,
    },
    {
      orderId: candidateOrder.id,
      platform: candidateOrder.platform,
      kind: 'pickup',
      label: candidatePickup.label,
    },
    {
      orderId: candidateOrder.id,
      platform: candidateOrder.platform,
      kind: 'dropoff',
      label: candidateDropoff.label,
    },
  ];
};

export const buildStackSuggestion = (
  activeOrder: Order | undefined,
  rankedOrders: Order[],
  deviceLocation?: GeoPoint
): StackSuggestion | undefined => {
  if (!activeOrder?.routeSignal.destinationResolved) {
    return undefined;
  }

  const candidateOrder =
    rankedOrders.find(
      (order) =>
        hasStackableStops(order) &&
        order.recommendation === 'GOOD' &&
        order.routeCompatibility !== 'OPPOSITE'
    ) ??
    rankedOrders.find(
      (order) => hasStackableStops(order) && order.routeCompatibility !== 'OPPOSITE'
    );

  if (!candidateOrder) {
    return undefined;
  }

  const currentPoint = resolveCurrentPoint(activeOrder, deviceLocation);
  const activeDropoff = activeOrder.routeSignal.destinationResolved;
  const activePickup = activeOrder.routeSignal.pickupResolved;
  const candidatePickup = candidateOrder.routeSignal.pickupResolved!;
  const candidateDropoff = candidateOrder.routeSignal.destinationResolved!;
  const startPoint = currentPoint?.point ?? activeDropoff.point;

  const finishActiveFirstDistance =
    distanceKm(startPoint, activeDropoff.point) +
    distanceKm(activeDropoff.point, candidatePickup.point) +
    distanceKm(candidatePickup.point, candidateDropoff.point);
  const pickupBeforeDropoffDistance =
    distanceKm(startPoint, candidatePickup.point) +
    distanceKm(candidatePickup.point, activeDropoff.point) +
    distanceKm(activeDropoff.point, candidateDropoff.point);
  const handoffGapKm = distanceKm(activeDropoff.point, candidatePickup.point);
  const offRouteGapKm = activePickup
    ? pointToSegmentDistanceKm(
        candidatePickup.point,
        activePickup.point,
        activeDropoff.point
      )
    : undefined;

  const shouldPickupBeforeDropoff =
    offRouteGapKm !== undefined &&
    offRouteGapKm <= 1.2 &&
    pickupBeforeDropoffDistance + 0.2 < finishActiveFirstDistance;

  if (shouldPickupBeforeDropoff) {
    return {
      candidateOrderId: candidateOrder.id,
      candidatePlatform: candidateOrder.platform,
      detail: `${candidatePickup.label} sits only ${offRouteGapKm.toFixed(
        1
      )} km off your current route, so grabbing that pickup first keeps the second order legal while you still finish ${activeDropoff.label} before the new dropoff.`,
      handoffGapKm: round2(handoffGapKm),
      headline: `Grab ${candidatePickup.label} before finishing ${activeDropoff.label}`,
      offRouteGapKm: round2(offRouteGapKm),
      sequenceKind: 'pickup_before_active_dropoff',
      steps: buildSteps(
        activeOrder,
        candidateOrder,
        'pickup_before_active_dropoff'
      ),
      totalDistanceKm: round2(pickupBeforeDropoffDistance),
    };
  }

  return {
    candidateOrderId: candidateOrder.id,
    candidatePlatform: candidateOrder.platform,
    detail: `${candidatePickup.label} is ${handoffGapKm.toFixed(
      1
    )} km from your current dropoff, so the cleanest stack is to finish ${activeDropoff.label} first, then head to the next pickup before its dropoff.`,
    handoffGapKm: round2(handoffGapKm),
    headline: `Finish ${activeDropoff.label}, then pick up ${candidatePickup.label}`,
    offRouteGapKm: offRouteGapKm !== undefined ? round2(offRouteGapKm) : undefined,
    sequenceKind: 'finish_active_first',
    steps: buildSteps(activeOrder, candidateOrder, 'finish_active_first'),
    totalDistanceKm: round2(finishActiveFirstDistance),
  };
};
