import { useEffect, useRef } from 'react';
import { NativeEventEmitter, NativeModules, PermissionsAndroid, Platform } from 'react-native';
import { useOrders } from '../store/OrdersContext';

type NativeLocationPayload = {
  lat: number;
  lng: number;
  timestamp?: number;
  isTracking?: boolean;
  error?: string;
};

const LOCATION_POLL_MS = 45_000;

export function useDriverLocation() {
  const {
    settings,
    shiftTrackingStatus,
    updateLocationSnapshot,
    updateShiftTrackingSnapshot,
  } = useOrders();
  const locationSnapshotRef = useRef(updateLocationSnapshot);
  const shiftSnapshotRef = useRef(updateShiftTrackingSnapshot);

  useEffect(() => {
    locationSnapshotRef.current = updateLocationSnapshot;
  }, [updateLocationSnapshot]);

  useEffect(() => {
    shiftSnapshotRef.current = updateShiftTrackingSnapshot;
  }, [updateShiftTrackingSnapshot]);

  useEffect(() => {
    if (Platform.OS !== 'android') {
      locationSnapshotRef.current({
        status: 'unsupported',
        error: 'Live GPS is only wired for Android in this starter',
      });
      shiftSnapshotRef.current({
        status: 'unsupported',
        error: 'Background shift tracking is only wired for Android in this starter',
      });
      return;
    }

    if (settings.locationMode !== 'gps') {
      locationSnapshotRef.current({ status: 'idle' });
      shiftSnapshotRef.current({ status: 'idle', isTracking: false });
      return;
    }

    const locationModule = NativeModules.DriverLocationModule;

    if (!locationModule?.getCurrentLocation) {
      locationSnapshotRef.current({
        status: 'unsupported',
        error: 'DriverLocationModule is not registered yet',
      });
      shiftSnapshotRef.current({
        status: 'unsupported',
        error: 'DriverLocationModule is not registered yet',
      });
      return;
    }

    const emitter = new NativeEventEmitter(locationModule);
    let cancelled = false;
    let permissionBlocked = false;

    const ensureLocationPermission = async (): Promise<boolean> => {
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

    const syncShiftState = async () => {
      if (!locationModule.getShiftTrackingState) return;

      try {
        const payload: NativeLocationPayload = await locationModule.getShiftTrackingState();
        if (cancelled) return;

        shiftSnapshotRef.current({
          status: payload.isTracking ? 'running' : 'idle',
          isTracking: payload.isTracking,
          point:
            payload.lat !== undefined && payload.lng !== undefined
              ? {
                  lat: Number(payload.lat),
                  lng: Number(payload.lng),
                }
              : undefined,
          timestamp: payload.timestamp ? Number(payload.timestamp) : undefined,
          error: payload.error,
        });
      } catch (error) {
        if (cancelled) return;

        shiftSnapshotRef.current({
          status: 'error',
          error:
            error instanceof Error ? error.message : 'Unable to read background shift tracking state',
        });
      }
    };

    const refreshLocation = async () => {
      if (shiftTrackingStatus === 'running' || permissionBlocked) return;

      locationSnapshotRef.current({ status: 'locating' });
      const hasPermission = await ensureLocationPermission();

      if (!hasPermission) {
        permissionBlocked = true;

        if (!cancelled) {
          locationSnapshotRef.current({
            status: 'denied',
            error: 'Location permission was denied',
          });
        }
        return;
      }

      try {
        const payload: NativeLocationPayload = await locationModule.getCurrentLocation();
        if (cancelled) return;

        locationSnapshotRef.current({
          status: 'ready',
          point: {
            lat: Number(payload.lat),
            lng: Number(payload.lng),
          },
          timestamp: Number(payload.timestamp ?? Date.now()),
        });
      } catch (error) {
        if (cancelled) return;

        locationSnapshotRef.current({
          status: 'error',
          error: error instanceof Error ? error.message : 'Unable to read current location',
        });
      }
    };

    syncShiftState();
    refreshLocation();
    const intervalId = setInterval(refreshLocation, LOCATION_POLL_MS);

    const shiftLocationSub = emitter.addListener(
      'ShiftTrackingLocation',
      (payload: NativeLocationPayload) => {
        shiftSnapshotRef.current({
          status: 'running',
          isTracking: true,
          point: {
            lat: Number(payload.lat),
            lng: Number(payload.lng),
          },
          timestamp: Number(payload.timestamp ?? Date.now()),
        });
      }
    );
    const shiftStateSub = emitter.addListener(
      'ShiftTrackingStateChanged',
      (payload: NativeLocationPayload) => {
        shiftSnapshotRef.current({
          status: payload.isTracking ? 'running' : 'idle',
          isTracking: payload.isTracking,
          point:
            payload.lat !== undefined && payload.lng !== undefined
              ? {
                  lat: Number(payload.lat),
                  lng: Number(payload.lng),
                }
              : undefined,
          timestamp: payload.timestamp ? Number(payload.timestamp) : undefined,
          error: payload.error,
        });
      }
    );

    return () => {
      cancelled = true;
      clearInterval(intervalId);
      shiftLocationSub.remove();
      shiftStateSub.remove();
    };
  }, [settings.locationMode, shiftTrackingStatus]);
}
