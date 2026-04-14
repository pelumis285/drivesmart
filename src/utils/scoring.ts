import {
  GeoPoint,
  OfferRouteEstimate,
  Recommendation,
  ResolvedZone,
  RouteCompatibility,
  RouteSignal,
} from '../types';
import {
  distanceKm,
  midpoint,
  pointToSegmentDistanceKm,
  smallestBearingDiff,
} from './geo';

export const calcProfitScore = (pay: number, distanceKmValue: number): number => {
  if (!distanceKmValue || distanceKmValue <= 0) return 0;
  return round2(pay / distanceKmValue);
};

export const getRecommendation = (
  score: number,
  minThreshold: number
): Recommendation => {
  return score >= minThreshold ? 'GOOD' : 'BAD';
};

type RouteComparable = {
  id: string;
  routeSignal: RouteSignal;
};

type RouteWeights = {
  alignedBonus: number;
  oppositePenalty: number;
};

type PickupWeights = {
  preferredPickupRadiusKm: number;
  nearPickupBonus: number;
  farPickupPenaltyPerKm: number;
};

type ResolvedSegment = {
  start: NonNullable<RouteSignal['pickupResolved']>;
  end: NonNullable<RouteSignal['destinationResolved']>;
  lengthKm: number;
  bearing?: number;
};

export type RouteEvaluation = {
  compatibility: RouteCompatibility;
  routeAdjustment: number;
  reason: string;
};

export type PickupEvaluation = {
  pickupDistanceKm?: number;
  pickupAdjustment: number;
  reason: string;
};

export type BaseScoreEvaluation = {
  baseProfitScore: number;
  effectiveDistanceKm: number;
  effectiveDurationMin?: number;
  reason: string;
};

type PickupOrigin = {
  label: string;
  point: GeoPoint;
  zone?: ResolvedZone;
};

const oppositeHeadings: Record<RouteSignal['heading'], RouteSignal['heading']> = {
  north: 'south',
  south: 'north',
  east: 'west',
  west: 'east',
  unknown: 'unknown',
};

const corridorLabel = (value?: string): string =>
  value ? value.replace(/-/g, ' ') : 'same';

const getResolvedSegment = (signal: RouteSignal): ResolvedSegment | undefined => {
  if (!signal.pickupResolved || !signal.destinationResolved) return undefined;

  return {
    start: signal.pickupResolved,
    end: signal.destinationResolved,
    lengthKm: distanceKm(signal.pickupResolved.point, signal.destinationResolved.point),
    bearing: signal.bearing,
  };
};

const aligned = (
  weights: RouteWeights,
  reason: string,
  multiplier = 1
): RouteEvaluation => ({
  compatibility: 'ALIGNED',
  routeAdjustment: round2(weights.alignedBonus * multiplier),
  reason,
});

const opposite = (
  weights: RouteWeights,
  reason: string
): RouteEvaluation => ({
  compatibility: 'OPPOSITE',
  routeAdjustment: round2(weights.oppositePenalty * -1),
  reason,
});

const neutral = (reason: string): RouteEvaluation => ({
  compatibility: 'NEUTRAL',
  routeAdjustment: 0,
  reason,
});

const unknown = (reason: string): RouteEvaluation => ({
  compatibility: 'UNKNOWN',
  routeAdjustment: 0,
  reason,
});

const pickupNeutral = (reason: string, pickupDistanceKm?: number): PickupEvaluation => ({
  pickupDistanceKm,
  pickupAdjustment: 0,
  reason,
});

const pickupAdjusted = (
  pickupAdjustment: number,
  reason: string,
  pickupDistanceKm?: number
): PickupEvaluation => ({
  pickupDistanceKm,
  pickupAdjustment: round2(pickupAdjustment),
  reason,
});

export const getRouteEvaluation = (
  activeOrder: RouteComparable | undefined,
  candidate: RouteComparable | undefined,
  weights: RouteWeights
): RouteEvaluation => {
  if (!activeOrder || !candidate) {
    return neutral('No active route selected yet');
  }

  if (activeOrder.id === candidate.id) {
    return neutral('This is your current active trip');
  }

  const activeSignal = activeOrder.routeSignal;
  const candidateSignal = candidate.routeSignal;

  const activeDestination = activeSignal.destinationResolved;
  const candidateDestination = candidateSignal.destinationResolved;
  const candidatePickup = candidateSignal.pickupResolved;
  const activeSegment = getResolvedSegment(activeSignal);
  const candidateSegment = getResolvedSegment(candidateSignal);

  if (activeDestination && candidatePickup) {
    const handoffGapKm = distanceKm(activeDestination.point, candidatePickup.point);
    if (handoffGapKm <= 3) {
      return aligned(
        weights,
        `Starts ${handoffGapKm.toFixed(1)} km from your current dropoff`,
        0.9
      );
    }
  }

  if (activeSegment && candidateSegment) {
    const candidateMidpoint = midpoint(
      candidateSegment.start.point,
      candidateSegment.end.point
    );
    const startToActiveKm = pointToSegmentDistanceKm(
      candidateSegment.start.point,
      activeSegment.start.point,
      activeSegment.end.point
    );
    const endToActiveKm = pointToSegmentDistanceKm(
      candidateSegment.end.point,
      activeSegment.start.point,
      activeSegment.end.point
    );
    const midpointToActiveKm = pointToSegmentDistanceKm(
      candidateMidpoint,
      activeSegment.start.point,
      activeSegment.end.point
    );
    const bearingDelta =
      activeSegment.bearing !== undefined && candidateSegment.bearing !== undefined
        ? smallestBearingDiff(activeSegment.bearing, candidateSegment.bearing)
        : undefined;

    if (bearingDelta !== undefined && bearingDelta >= 150 && midpointToActiveKm <= 3.5) {
      return opposite(
        weights,
        `Runs on the same corridor but reverses direction by about ${Math.round(
          bearingDelta
        )} deg`
      );
    }

    if (
      bearingDelta !== undefined &&
      bearingDelta <= 30 &&
      startToActiveKm <= 1.6 &&
      endToActiveKm <= 2.4
    ) {
      return aligned(
        weights,
        `Shares most of your route geometry from pickup to dropoff`,
        1.1
      );
    }

    if (bearingDelta !== undefined && bearingDelta <= 35 && midpointToActiveKm <= 1.8) {
      return aligned(
        weights,
        `Runs close to your active path for most of the trip`,
        0.95
      );
    }

    if (bearingDelta !== undefined && bearingDelta <= 40 && startToActiveKm <= 1.8) {
      return aligned(
        weights,
        `Joins your current route after about ${startToActiveKm.toFixed(1)} km`,
        0.8
      );
    }

    if (bearingDelta !== undefined && bearingDelta <= 40 && endToActiveKm <= 2.2) {
      return aligned(
        weights,
        `Finishes within ${endToActiveKm.toFixed(1)} km of your current path`,
        0.75
      );
    }
  }

  if (activeSignal.bearing !== undefined && candidateSignal.bearing !== undefined) {
    const bearingDelta = smallestBearingDiff(activeSignal.bearing, candidateSignal.bearing);

    if (bearingDelta <= 35) {
      return aligned(
        weights,
        `Running in almost the same direction (${Math.round(bearingDelta)} deg apart)`,
        0.7
      );
    }

    if (bearingDelta >= 145) {
      return opposite(
        weights,
        `Reverses your direction by about ${Math.round(bearingDelta)} deg`
      );
    }
  }

  if (
    activeSignal.heading !== 'unknown' &&
    candidateSignal.heading !== 'unknown'
  ) {
    if (activeSignal.heading === candidateSignal.heading) {
      return aligned(weights, `Same ${activeSignal.heading}bound direction`, 0.55);
    }

    if (oppositeHeadings[activeSignal.heading] === candidateSignal.heading) {
      return opposite(
        weights,
        `Your active trip is ${activeSignal.heading}bound and this one goes ${candidateSignal.heading}bound`
      );
    }
  }

  if (activeDestination && candidateDestination) {
    const destinationGapKm = distanceKm(activeDestination.point, candidateDestination.point);

    if (destinationGapKm <= 1.5 && candidateSignal.confidence !== 'LOW') {
      return aligned(
        weights,
        `Drops within ${destinationGapKm.toFixed(1)} km of your active destination`,
        0.45
      );
    }

    if (
      activeSignal.corridor &&
      candidateSignal.corridor &&
      activeSignal.corridor === candidateSignal.corridor &&
      destinationGapKm <= 4
    ) {
      return aligned(
        weights,
        `Shares the ${corridorLabel(activeSignal.corridor)} corridor`,
        0.85
      );
    }
  }

  if (
    activeSignal.corridor &&
    candidateSignal.corridor &&
    activeSignal.corridor === candidateSignal.corridor
  ) {
    return aligned(
      weights,
      `Same ${corridorLabel(activeSignal.corridor)} corridor even though the route is less exact`,
      0.5
    );
  }

  if (candidateSignal.confidence === 'LOW') {
    return unknown('Need a clearer pickup or destination before trusting the route fit');
  }

  return neutral('Profitable maybe, but it does not clearly line up with your active trip');
};

export const getPickupEvaluation = (
  origin: PickupOrigin | undefined,
  candidate: RouteComparable | undefined,
  weights: PickupWeights,
  routeEstimate?: OfferRouteEstimate
): PickupEvaluation => {
  if (!candidate) {
    return pickupNeutral('No offer selected');
  }

  const pickup = candidate.routeSignal.pickupResolved;

  if (!origin) {
    return pickupNeutral('Set your current zone so pickup distance can affect scoring');
  }

  if (!pickup) {
    return pickupNeutral(`Pickup area is unclear relative to ${origin.label}`);
  }

  const pickupDistanceKm =
    routeEstimate?.status === 'ready' && routeEstimate.pickupLeg
      ? routeEstimate.pickupLeg.distanceKm
      : distanceKm(origin.point, pickup.point);
  const pickupDurationMin =
    routeEstimate?.status === 'ready' ? routeEstimate.pickupLeg?.durationMin : undefined;
  const pickupSource =
    pickupDurationMin !== undefined
      ? `${pickupDistanceKm.toFixed(1)} km / ${pickupDurationMin.toFixed(0)} min drive`
      : `${pickupDistanceKm.toFixed(1)} km`;

  if (pickupDistanceKm <= 1.5) {
    return pickupAdjusted(
      weights.nearPickupBonus,
      `Pickup is only ${pickupSource} from ${origin.label}`,
      pickupDistanceKm
    );
  }

  if (pickupDistanceKm <= weights.preferredPickupRadiusKm) {
    return pickupAdjusted(
      weights.nearPickupBonus * 0.45,
      `Pickup is ${pickupSource} from ${origin.label}`,
      pickupDistanceKm
    );
  }

  if (pickupDistanceKm <= weights.preferredPickupRadiusKm + 2) {
    return pickupNeutral(
      `Pickup is ${pickupSource} from ${origin.label}`,
      pickupDistanceKm
    );
  }

  const extraDistanceKm = pickupDistanceKm - weights.preferredPickupRadiusKm;
  const penalty = Math.min(extraDistanceKm * weights.farPickupPenaltyPerKm, 1.8);

  return pickupAdjusted(
    penalty * -1,
    `Pickup is ${pickupSource} from ${origin.label}`,
    pickupDistanceKm
  );
};

export const getBaseScoreEvaluation = (
  pay: number,
  notificationDistanceKm: number,
  routeEstimate?: OfferRouteEstimate
): BaseScoreEvaluation => {
  if (routeEstimate?.status === 'ready' && routeEstimate.totalDriveKm) {
    return {
      baseProfitScore: calcProfitScore(pay, routeEstimate.totalDriveKm),
      effectiveDistanceKm: round2(routeEstimate.totalDriveKm),
      effectiveDurationMin: routeEstimate.totalDriveMin,
      reason: routeEstimate.tripLeg
        ? `Using live drive distance instead of the notification estimate`
        : `Using live pickup distance plus the notification trip distance`,
    };
  }

  return {
    baseProfitScore: calcProfitScore(pay, notificationDistanceKm),
    effectiveDistanceKm: round2(notificationDistanceKm),
    reason: 'Using the trip distance shown in the notification',
  };
};

export const applyRouteAdjustment = (
  baseScore: number,
  routeAdjustment: number
): number => round2(baseScore + routeAdjustment);

const round2 = (value: number): number => Math.round(value * 100) / 100;
