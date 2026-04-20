import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { NativeModules, PermissionsAndroid, Platform } from 'react-native';
import { routesApiConfig, routesApiModeLabel } from '../config/routes';
import {
  GeoPoint,
  LocationMode,
  LocationStatus,
  OfferRouteEstimate,
  Order,
  Platform as DriverPlatform,
  ResolvedZone,
  RouteApiStatus,
  StackSuggestion,
  ShiftTrackingStatus,
} from '../types';
import {
  applyRouteAdjustment,
  calcProfitScore,
  getBaseScoreEvaluation,
  getPickupEvaluation,
  getRecommendation,
  getRouteEvaluation,
} from '../utils/scoring';
import { extractRouteSignal } from '../utils/parser';
import { fetchOfferRouteEstimate, isRoutesApiEnabled } from '../utils/routesApi';
import { buildStackSuggestion } from '../utils/stackPlanner';
import { findNearestZone, getZoneById } from '../utils/zoneCatalog';

type Settings = {
  minThreshold: number;
  alignedRouteBonus: number;
  oppositeRoutePenalty: number;
  locationMode: LocationMode;
  currentZoneId?: string;
  preferredPickupRadiusKm: number;
  nearPickupBonus: number;
  farPickupPenaltyPerKm: number;
  enabledPlatforms: Record<DriverPlatform, boolean>;
};

type AddOrderInput = {
  platform: DriverPlatform;
  pay: number;
  distanceKm: number;
  rawText?: string;
};

type LocationSnapshot = {
  status: LocationStatus;
  point?: GeoPoint;
  timestamp?: number;
  error?: string;
};

type ShiftTrackingSnapshot = {
  status: ShiftTrackingStatus;
  isTracking?: boolean;
  point?: GeoPoint;
  timestamp?: number;
  error?: string;
};

type DriverRouteAuthHeaders = {
  packageName: string;
  certificateSha1: string;
};

type PickupOrigin = {
  label: string;
  point: GeoPoint;
  zone?: ResolvedZone;
};

type OrdersContextValue = {
  orders: Order[];
  rankedOrders: Order[];
  bestOrder?: Order;
  activeOrder?: Order;
  stackCandidate?: Order;
  stackSuggestion?: StackSuggestion;
  currentZone?: ResolvedZone;
  deviceLocation?: GeoPoint;
  deviceZone?: ResolvedZone;
  availabilityOriginLabel: string;
  navigationOrigin?: {
    label: string;
    point: GeoPoint;
    zone?: ResolvedZone;
  };
  locationStatus: LocationStatus;
  locationUpdatedAt?: number;
  locationError?: string;
  shiftTrackingStatus: ShiftTrackingStatus;
  shiftTrackingError?: string;
  routesApiStatus: RouteApiStatus;
  routesApiError?: string;
  routesApiModeLabel: string;
  settings: Settings;
  addOrder: (input: AddOrderInput) => void;
  setMinThreshold: (value: number) => void;
  setAlignedRouteBonus: (value: number) => void;
  setOppositeRoutePenalty: (value: number) => void;
  setLocationMode: (mode: LocationMode) => void;
  setCurrentZone: (zoneId?: string) => void;
  setPreferredPickupRadius: (value: number) => void;
  setNearPickupBonus: (value: number) => void;
  setFarPickupPenaltyPerKm: (value: number) => void;
  updateLocationSnapshot: (snapshot: LocationSnapshot) => void;
  updateShiftTrackingSnapshot: (snapshot: ShiftTrackingSnapshot) => void;
  startShiftTracking: () => Promise<void>;
  stopShiftTracking: () => Promise<void>;
  togglePlatform: (platform: DriverPlatform) => void;
  markOrderActive: (id: string) => void;
  clearActiveOrder: () => void;
};

type StoredOrder = Omit<
  Order,
  | 'baseProfitScore'
  | 'effectiveDistanceKm'
  | 'effectiveDurationMin'
  | 'notificationProfitScore'
  | 'baseScoreReason'
  | 'profitScore'
  | 'pickupDistanceKm'
  | 'pickupAdjustment'
  | 'routeAdjustment'
  | 'pickupReason'
  | 'routeCompatibility'
  | 'routeReason'
  | 'routeEstimate'
  | 'recommendation'
  | 'isActive'
>;

const OrdersContext = createContext<OrdersContextValue | undefined>(undefined);

const defaultSettings: Settings = {
  minThreshold: 1.8,
  alignedRouteBonus: 0.6,
  oppositeRoutePenalty: 1.2,
  locationMode: 'gps',
  currentZoneId: 'downtown',
  preferredPickupRadiusKm: 4,
  nearPickupBonus: 0.35,
  farPickupPenaltyPerKm: 0.12,
  enabledPlatforms: {
    uber: true,
    doordash: true,
    lyft: true,
    skip: true,
  },
};

const seedOrders: AddOrderInput[] = [
  {
    platform: 'uber',
    pay: 14.25,
    distanceKm: 6.8,
    rawText: 'Uber Trip $14.25 for 6.8 km heading north toward Downtown',
  },
  {
    platform: 'doordash',
    pay: 9.5,
    distanceKm: 3.7,
    rawText: 'DoorDash $9.50 for 3.7 km to Downtown from Queen Street',
  },
  {
    platform: 'lyft',
    pay: 13,
    distanceKm: 7.9,
    rawText: 'Lyft ride $13 for 7.9 km southbound toward Lakeshore',
  },
  {
    platform: 'skip',
    pay: 8.75,
    distanceKm: 4.2,
    rawText: 'SkipTheDishes $8.75 for 4.2 km eastbound to Riverside',
  },
];

const createStoredOrder = (
  input: AddOrderInput,
  id: string,
  timestamp: number
): StoredOrder => ({
  id,
  platform: input.platform,
  pay: input.pay,
  distanceKm: input.distanceKm,
  timestamp,
  rawText: input.rawText,
  routeSignal: extractRouteSignal(input.rawText ?? ''),
});

const initialOrders = seedOrders.map((order, index) =>
  createStoredOrder(order, `seed-${index}`, Date.now() - index * 1000 * 60)
);

const buildPickupOrigin = (params: {
  activeOrder?: StoredOrder;
  currentZone?: ResolvedZone;
  deviceLocation?: GeoPoint;
  deviceZone?: ResolvedZone;
  locationMode: LocationMode;
}): PickupOrigin | undefined => {
  if (params.activeOrder?.routeSignal.destinationResolved) {
    return {
      label: `${params.activeOrder.routeSignal.destinationResolved.label} dropoff`,
      point: params.activeOrder.routeSignal.destinationResolved.point,
      zone: params.activeOrder.routeSignal.destinationResolved,
    };
  }

  if (params.locationMode === 'gps' && params.deviceLocation) {
    return {
      label: params.deviceZone
        ? `live GPS near ${params.deviceZone.label}`
        : 'live GPS location',
      point: params.deviceLocation,
      zone: params.deviceZone,
    };
  }

  if (params.currentZone) {
    return {
      label:
        params.locationMode === 'gps'
          ? `manual fallback: ${params.currentZone.label}`
          : `your ${params.currentZone.label} zone`,
      point: params.currentZone.point,
      zone: params.currentZone,
    };
  }

  return undefined;
};

const enrichOrders = (
  sourceOrders: StoredOrder[],
  settings: Settings,
  activeOrderId: string | undefined,
  pickupOrigin: PickupOrigin | undefined,
  routeEstimates: Record<string, OfferRouteEstimate>
): Order[] => {
  const activeOrder = sourceOrders.find((order) => order.id === activeOrderId);

  return sourceOrders.map((order) => {
    const routeEstimate = routeEstimates[order.id];
    const routeEvaluation = getRouteEvaluation(activeOrder, order, {
      alignedBonus: settings.alignedRouteBonus,
      oppositePenalty: settings.oppositeRoutePenalty,
    });
    const pickupEvaluation =
      order.id === activeOrderId
        ? {
            pickupDistanceKm: undefined,
            pickupAdjustment: 0,
            reason: 'This is your current active trip',
          }
        : getPickupEvaluation(
            pickupOrigin,
            order,
            {
              preferredPickupRadiusKm: settings.preferredPickupRadiusKm,
              nearPickupBonus: settings.nearPickupBonus,
              farPickupPenaltyPerKm: settings.farPickupPenaltyPerKm,
            },
            routeEstimate
          );
    const baseScore = getBaseScoreEvaluation(order.pay, order.distanceKm, routeEstimate);
    const profitScore = applyRouteAdjustment(
      applyRouteAdjustment(baseScore.baseProfitScore, routeEvaluation.routeAdjustment),
      pickupEvaluation.pickupAdjustment
    );

    return {
      ...order,
      baseProfitScore: baseScore.baseProfitScore,
      effectiveDistanceKm: baseScore.effectiveDistanceKm,
      effectiveDurationMin: baseScore.effectiveDurationMin,
      notificationProfitScore: calcProfitScore(order.pay, order.distanceKm),
      baseScoreReason:
        routeEstimate?.status === 'ready' ? routeEstimate.reason : baseScore.reason,
      pickupDistanceKm: pickupEvaluation.pickupDistanceKm,
      pickupAdjustment: pickupEvaluation.pickupAdjustment,
      profitScore,
      routeAdjustment: routeEvaluation.routeAdjustment,
      pickupReason: pickupEvaluation.reason,
      routeCompatibility: routeEvaluation.compatibility,
      routeReason: routeEvaluation.reason,
      routeEstimate,
      recommendation: getRecommendation(profitScore, settings.minThreshold),
      isActive: order.id === activeOrderId,
    };
  });
};

const getDriverLocationModule = () =>
  Platform.OS === 'android' ? NativeModules.DriverLocationModule : undefined;

export const OrdersProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [settings, setSettings] = useState(defaultSettings);
  const [storedOrders, setStoredOrders] = useState<StoredOrder[]>(initialOrders);
  const [activeOrderId, setActiveOrderId] = useState<string | undefined>(initialOrders[0]?.id);
  const [deviceLocation, setDeviceLocation] = useState<GeoPoint | undefined>(undefined);
  const [locationStatus, setLocationStatus] = useState<LocationStatus>('idle');
  const [locationUpdatedAt, setLocationUpdatedAt] = useState<number | undefined>(undefined);
  const [locationError, setLocationError] = useState<string | undefined>(undefined);
  const [shiftTrackingStatus, setShiftTrackingStatus] =
    useState<ShiftTrackingStatus>('idle');
  const [shiftTrackingError, setShiftTrackingError] = useState<string | undefined>(undefined);
  const [routeEstimates, setRouteEstimates] = useState<Record<string, OfferRouteEstimate>>({});
  const [routesApiStatus, setRoutesApiStatus] = useState<RouteApiStatus>(
    isRoutesApiEnabled() ? 'idle' : 'disabled'
  );
  const [routesApiError, setRoutesApiError] = useState<string | undefined>(undefined);
  const [driverRouteAuthHeaders, setDriverRouteAuthHeaders] =
    useState<DriverRouteAuthHeaders | undefined>(undefined);

  const currentZone = useMemo(
    () => getZoneById(settings.currentZoneId),
    [settings.currentZoneId]
  );
  const deviceZone = useMemo(
    () => (deviceLocation ? findNearestZone(deviceLocation)?.zone : undefined),
    [deviceLocation]
  );
  const activeStoredOrder = useMemo(
    () => storedOrders.find((order) => order.id === activeOrderId),
    [activeOrderId, storedOrders]
  );
  const pickupOrigin = useMemo(
    () =>
      buildPickupOrigin({
        activeOrder: activeStoredOrder,
        currentZone,
        deviceLocation,
        deviceZone,
        locationMode: settings.locationMode,
      }),
    [activeStoredOrder, currentZone, deviceLocation, deviceZone, settings.locationMode]
  );
  const availabilityOriginLabel = pickupOrigin?.label ?? 'Origin unavailable';

  const orders = useMemo(
    () => enrichOrders(storedOrders, settings, activeOrderId, pickupOrigin, routeEstimates),
    [activeOrderId, pickupOrigin, routeEstimates, settings, storedOrders]
  );

  const rankedOrders = useMemo(
    () =>
      [...orders]
        .filter((order) => !order.isActive)
        .sort((a, b) => b.profitScore - a.profitScore),
    [orders]
  );

  const activeOrder = useMemo(() => orders.find((order) => order.isActive), [orders]);
  const bestOrder = rankedOrders[0];
  const stackSuggestion = useMemo(
    () => buildStackSuggestion(activeOrder, rankedOrders, deviceLocation),
    [activeOrder, rankedOrders, deviceLocation]
  );
  const stackCandidate = useMemo(
    () =>
      stackSuggestion
        ? orders.find((order) => order.id === stackSuggestion.candidateOrderId)
        : undefined,
    [orders, stackSuggestion]
  );

  useEffect(() => {
    if (!isRoutesApiEnabled()) {
      setRoutesApiStatus('disabled');
      setRoutesApiError(undefined);
      return;
    }

    if (routesApiConfig.mode !== 'direct') return;

    const locationModule = getDriverLocationModule();
    if (!locationModule?.getRouteAuthHeaders) {
      setRoutesApiStatus('error');
      setRoutesApiError('DriverLocationModule cannot provide Android route auth headers yet');
      return;
    }

    let cancelled = false;

    locationModule
      .getRouteAuthHeaders()
      .then((payload: DriverRouteAuthHeaders) => {
        if (cancelled) return;
        setDriverRouteAuthHeaders(payload);
        setRoutesApiError(undefined);
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        setRoutesApiStatus('error');
        setRoutesApiError(
          error instanceof Error
            ? error.message
            : 'Unable to read the Android signing certificate fingerprint'
        );
      });

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!isRoutesApiEnabled()) {
      setRoutesApiStatus('disabled');
      setRoutesApiError(undefined);
      return;
    }

    if (routesApiConfig.mode === 'direct' && !driverRouteAuthHeaders) {
      return;
    }

    if (!pickupOrigin) {
      setRoutesApiStatus('idle');
      setRoutesApiError(undefined);
      return;
    }

    const candidates = storedOrders
      .filter((order) => order.id !== activeOrderId)
      .filter((order) => order.routeSignal.pickupResolved)
      .slice(0, routesApiConfig.maxTrackedOffers);

    if (!candidates.length) {
      setRoutesApiStatus('idle');
      setRoutesApiError(undefined);
      return;
    }

    let cancelled = false;
    setRoutesApiStatus('loading');
    setRoutesApiError(undefined);

    setRouteEstimates((prev) => {
      const next = { ...prev };

      for (const order of candidates) {
        next[order.id] =
          prev[order.id]?.status === 'ready'
            ? prev[order.id]
            : {
                status: 'loading',
                source: routesApiConfig.mode === 'proxy' ? 'proxy' : 'google-routes',
                reason: 'Fetching live route estimate',
              };
      }

      return next;
    });

    Promise.all(
      candidates.map(async (order) => {
        try {
          const routeEstimate = await fetchOfferRouteEstimate({
            originLabel: pickupOrigin.label,
            origin: pickupOrigin.point,
            pickup: order.routeSignal.pickupResolved!,
            destination: order.routeSignal.destinationResolved,
            fallbackTripDistanceKm: order.distanceKm,
            androidAuthHeaders: driverRouteAuthHeaders,
          });

          return [order.id, routeEstimate] as const;
        } catch (error) {
          return [
            order.id,
            {
              status: 'error',
              source: routesApiConfig.mode === 'proxy' ? 'proxy' : 'google-routes',
              reason: 'Live route lookup failed',
              error:
                error instanceof Error ? error.message : 'Live route lookup failed unexpectedly',
            } satisfies OfferRouteEstimate,
          ] as const;
        }
      })
    ).then((results) => {
      if (cancelled) return;

      setRouteEstimates((prev) => {
        const next = { ...prev };
        for (const [orderId, estimate] of results) {
          next[orderId] = estimate;
        }
        return next;
      });

      const readyCount = results.filter(([, estimate]) => estimate.status === 'ready').length;
      const firstError = results.find(([, estimate]) => estimate.status === 'error')?.[1].error;

      if (readyCount > 0) {
        setRoutesApiStatus('ready');
        setRoutesApiError(firstError);
        return;
      }

      if (firstError) {
        setRoutesApiStatus('error');
        setRoutesApiError(firstError);
        return;
      }

      setRoutesApiStatus('idle');
      setRoutesApiError(undefined);
    });

    return () => {
      cancelled = true;
    };
  }, [activeOrderId, driverRouteAuthHeaders, pickupOrigin, storedOrders]);

  const addOrder = (input: AddOrderInput) => {
    if (!settings.enabledPlatforms[input.platform]) return;

    const nextOrder = createStoredOrder(
      input,
      `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      Date.now()
    );

    setStoredOrders((prev) => [nextOrder, ...prev]);
  };

  const setMinThreshold = (value: number) => {
    if (Number.isNaN(value) || value < 0) return;
    setSettings((prev) => ({ ...prev, minThreshold: value }));
  };

  const setAlignedRouteBonus = (value: number) => {
    if (Number.isNaN(value) || value < 0) return;
    setSettings((prev) => ({ ...prev, alignedRouteBonus: value }));
  };

  const setOppositeRoutePenalty = (value: number) => {
    if (Number.isNaN(value) || value < 0) return;
    setSettings((prev) => ({ ...prev, oppositeRoutePenalty: value }));
  };

  const updateLocationSnapshot = (snapshot: LocationSnapshot) => {
    setLocationStatus(snapshot.status);
    setLocationError(snapshot.error);

    if (snapshot.point) {
      setDeviceLocation(snapshot.point);
    }

    if (snapshot.timestamp) {
      setLocationUpdatedAt(snapshot.timestamp);
    }

    if (snapshot.status === 'denied' || snapshot.status === 'unsupported') {
      setDeviceLocation(undefined);
    }
  };

  const updateShiftTrackingSnapshot = (snapshot: ShiftTrackingSnapshot) => {
    setShiftTrackingStatus(snapshot.status);
    setShiftTrackingError(snapshot.error);

    if (snapshot.point) {
      updateLocationSnapshot({
        status: 'ready',
        point: snapshot.point,
        timestamp: snapshot.timestamp,
      });
    }
  };

  const ensureForegroundLocationPermission = async (): Promise<boolean> => {
    const fineGranted = await PermissionsAndroid.check(
      PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION
    );
    const coarseGranted = await PermissionsAndroid.check(
      PermissionsAndroid.PERMISSIONS.ACCESS_COARSE_LOCATION
    );

    if (fineGranted || coarseGranted) return true;

    const result = await PermissionsAndroid.requestMultiple([
      PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
      PermissionsAndroid.PERMISSIONS.ACCESS_COARSE_LOCATION,
    ]);

    const fineApproved =
      result[PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION] ===
      PermissionsAndroid.RESULTS.GRANTED;
    const coarseApproved =
      result[PermissionsAndroid.PERMISSIONS.ACCESS_COARSE_LOCATION] ===
      PermissionsAndroid.RESULTS.GRANTED;

    return fineApproved || coarseApproved;
  };

  const ensureBackgroundLocationPermission = async (): Promise<boolean> => {
    if (Platform.OS !== 'android' || Number(Platform.Version) < 29) return true;

    const permission = PermissionsAndroid.PERMISSIONS.ACCESS_BACKGROUND_LOCATION;

    if (!permission) return true;

    const granted = await PermissionsAndroid.check(permission);
    if (granted) return true;

    const result = await PermissionsAndroid.request(permission);
    return result === PermissionsAndroid.RESULTS.GRANTED;
  };

  const maybeRequestNotificationPermission = async () => {
    if (Platform.OS !== 'android' || Number(Platform.Version) < 33) return;

    const permission = PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS;

    if (!permission) return;

    const granted = await PermissionsAndroid.check(permission);
    if (granted) return;

    await PermissionsAndroid.request(permission);
  };

  const stopShiftTracking = async () => {
    const locationModule = getDriverLocationModule();

    if (Platform.OS !== 'android' || !locationModule?.stopShiftTracking) {
      setShiftTrackingStatus('unsupported');
      setShiftTrackingError('Background shift tracking is only wired for Android in this starter');
      return;
    }

    setShiftTrackingStatus('stopping');
    setShiftTrackingError(undefined);

    try {
      await locationModule.stopShiftTracking();
      setShiftTrackingStatus('idle');
    } catch (error) {
      setShiftTrackingStatus('error');
      setShiftTrackingError(
        error instanceof Error ? error.message : 'Unable to stop shift tracking'
      );
    }
  };

  const startShiftTracking = async () => {
    const locationModule = getDriverLocationModule();

    if (Platform.OS !== 'android' || !locationModule?.startShiftTracking) {
      setShiftTrackingStatus('unsupported');
      setShiftTrackingError('Background shift tracking is only wired for Android in this starter');
      return;
    }

    setSettings((prev) => ({ ...prev, locationMode: 'gps' }));
    setShiftTrackingStatus('starting');
    setShiftTrackingError(undefined);

    const hasForegroundPermission = await ensureForegroundLocationPermission();
    if (!hasForegroundPermission) {
      setShiftTrackingStatus('denied');
      setShiftTrackingError('Foreground location permission was denied');
      return;
    }

    const hasBackgroundPermission = await ensureBackgroundLocationPermission();
    if (!hasBackgroundPermission) {
      setShiftTrackingStatus('denied');
      setShiftTrackingError(
        'Background location permission is needed if you want tracking to continue after leaving the app'
      );
      return;
    }

    await maybeRequestNotificationPermission();

    try {
      await locationModule.startShiftTracking();
      setShiftTrackingStatus('running');
    } catch (error) {
      setShiftTrackingStatus('error');
      setShiftTrackingError(
        error instanceof Error ? error.message : 'Unable to start shift tracking'
      );
    }
  };

  const setLocationMode = (mode: LocationMode) => {
    setSettings((prev) => ({ ...prev, locationMode: mode }));

    if (mode === 'manual') {
      setLocationStatus('idle');
      setLocationError(undefined);

      if (shiftTrackingStatus === 'running' || shiftTrackingStatus === 'starting') {
        stopShiftTracking().catch(() => undefined);
      }
    }
  };

  const setCurrentZone = (zoneId?: string) => {
    setSettings((prev) => ({ ...prev, currentZoneId: zoneId }));
  };

  const setPreferredPickupRadius = (value: number) => {
    if (Number.isNaN(value) || value < 0) return;
    setSettings((prev) => ({ ...prev, preferredPickupRadiusKm: value }));
  };

  const setNearPickupBonus = (value: number) => {
    if (Number.isNaN(value) || value < 0) return;
    setSettings((prev) => ({ ...prev, nearPickupBonus: value }));
  };

  const setFarPickupPenaltyPerKm = (value: number) => {
    if (Number.isNaN(value) || value < 0) return;
    setSettings((prev) => ({ ...prev, farPickupPenaltyPerKm: value }));
  };

  const togglePlatform = (platform: DriverPlatform) => {
    setSettings((prev) => ({
      ...prev,
      enabledPlatforms: {
        ...prev.enabledPlatforms,
        [platform]: !prev.enabledPlatforms[platform],
      },
    }));
  };

  const markOrderActive = (id: string) => {
    setActiveOrderId(id);
  };

  const clearActiveOrder = () => {
    setActiveOrderId(undefined);
  };

  return (
    <OrdersContext.Provider
      value={{
        orders,
        rankedOrders,
        bestOrder,
        activeOrder,
        stackCandidate,
        stackSuggestion,
        currentZone,
        deviceLocation,
        deviceZone,
        availabilityOriginLabel,
        navigationOrigin: pickupOrigin,
        locationStatus,
        locationUpdatedAt,
        locationError,
        shiftTrackingStatus,
        shiftTrackingError,
        routesApiStatus,
        routesApiError,
        routesApiModeLabel: routesApiModeLabel(routesApiConfig.mode),
        settings,
        addOrder,
        setMinThreshold,
        setAlignedRouteBonus,
        setOppositeRoutePenalty,
        setLocationMode,
        setCurrentZone,
        setPreferredPickupRadius,
        setNearPickupBonus,
        setFarPickupPenaltyPerKm,
        updateLocationSnapshot,
        updateShiftTrackingSnapshot,
        startShiftTracking,
        stopShiftTracking,
        togglePlatform,
        markOrderActive,
        clearActiveOrder,
      }}
    >
      {children}
    </OrdersContext.Provider>
  );
};

export const useOrders = () => {
  const ctx = useContext(OrdersContext);
  if (!ctx) throw new Error('useOrders must be used within OrdersProvider');
  return ctx;
};
