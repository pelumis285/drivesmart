export type Platform = 'uber' | 'doordash' | 'lyft' | 'skip';

export type Recommendation = 'GOOD' | 'BAD';

export type RouteHeading = 'north' | 'south' | 'east' | 'west' | 'unknown';

export type RouteCompatibility = 'ALIGNED' | 'NEUTRAL' | 'OPPOSITE' | 'UNKNOWN';

export type RouteConfidence = 'HIGH' | 'MEDIUM' | 'LOW';

export type LocationMode = 'gps' | 'manual';

export type LocationStatus = 'idle' | 'locating' | 'ready' | 'denied' | 'error' | 'unsupported';

export type ShiftTrackingStatus =
  | 'idle'
  | 'starting'
  | 'running'
  | 'stopping'
  | 'denied'
  | 'error'
  | 'unsupported';

export type RouteApiStatus = 'disabled' | 'idle' | 'loading' | 'ready' | 'error';

export type RouteEstimateStatus = 'disabled' | 'idle' | 'loading' | 'ready' | 'error';

export type AuthStatus = 'signed_out' | 'signing_in' | 'signed_in';

export type StackSequenceKind = 'finish_active_first' | 'pickup_before_active_dropoff';

export type StackStepKind = 'pickup' | 'dropoff';

export interface GeoPoint {
  lat: number;
  lng: number;
}

export interface DriverProfile {
  id: string;
  email: string;
  name: string;
}

export interface ResolvedZone {
  id: string;
  label: string;
  corridor: string;
  point: GeoPoint;
}

export interface RouteSignal {
  heading: RouteHeading;
  pickupZone?: string;
  destinationZone?: string;
  pickupResolved?: ResolvedZone;
  destinationResolved?: ResolvedZone;
  corridor?: string;
  bearing?: number;
  confidence: RouteConfidence;
  summary: string;
}

export interface RouteLegEstimate {
  distanceKm: number;
  durationMin: number;
}

export interface OfferRouteEstimate {
  status: RouteEstimateStatus;
  source: 'google-routes' | 'proxy';
  pickupLeg?: RouteLegEstimate;
  tripLeg?: RouteLegEstimate;
  totalDriveKm?: number;
  totalDriveMin?: number;
  fetchedAt?: number;
  reason: string;
  error?: string;
}

export interface StackPlanStep {
  orderId: string;
  platform: Platform;
  kind: StackStepKind;
  label: string;
}

export interface StackSuggestion {
  candidateOrderId: string;
  candidatePlatform: Platform;
  detail: string;
  handoffGapKm: number;
  headline: string;
  offRouteGapKm?: number;
  sequenceKind: StackSequenceKind;
  steps: StackPlanStep[];
  totalDistanceKm: number;
}

export interface Order {
  id: string;
  platform: Platform;
  pay: number;
  distanceKm: number;
  baseProfitScore: number;
  effectiveDistanceKm: number;
  effectiveDurationMin?: number;
  notificationProfitScore: number;
  baseScoreReason: string;
  profitScore: number;
  pickupDistanceKm?: number;
  pickupAdjustment: number;
  routeAdjustment: number;
  routeCompatibility: RouteCompatibility;
  pickupReason: string;
  routeReason: string;
  routeEstimate?: OfferRouteEstimate;
  recommendation: Recommendation;
  timestamp: number;
  routeSignal: RouteSignal;
  isActive: boolean;
  rawText?: string;
}
