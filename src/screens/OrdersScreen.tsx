import React from 'react';
import { FlatList, Pressable, Text, View } from 'react-native';
import { RouteCompatibility } from '../types';
import { useOrders } from '../store/OrdersContext';

const compatibilityTone: Record<RouteCompatibility, string> = {
  ALIGNED: 'green',
  NEUTRAL: '#555',
  OPPOSITE: 'red',
  UNKNOWN: '#8a6d1f',
};

const compatibilityCopy: Record<RouteCompatibility, string> = {
  ALIGNED: 'Aligned with active route',
  NEUTRAL: 'Neutral route fit',
  OPPOSITE: 'Opposite direction',
  UNKNOWN: 'Route data incomplete',
};

export default function OrdersScreen() {
  const {
    activeOrder,
    availabilityOriginLabel,
    clearActiveOrder,
    locationStatus,
    markOrderActive,
    rankedOrders,
    routesApiError,
    routesApiModeLabel,
    routesApiStatus,
    shiftTrackingError,
    shiftTrackingStatus,
    startShiftTracking,
    stopShiftTracking,
  } = useOrders();
  const displayOrders = activeOrder ? [activeOrder, ...rankedOrders] : [...rankedOrders];
  const isShiftRunning = shiftTrackingStatus === 'running' || shiftTrackingStatus === 'starting';

  return (
    <View style={{ flex: 1, padding: 16 }}>
      <Text style={{ fontSize: 22, fontWeight: '700' }}>Ranked Offers</Text>
      <Text style={{ marginTop: 6 }}>
        After you accept an order, tap "Set Active Route" so new offers can be checked for same-way
        versus opposite-way conflicts.
      </Text>
      {!activeOrder ? (
        <Text style={{ marginTop: 4 }}>
          Current scoring origin: {availabilityOriginLabel} | GPS {locationStatus}
        </Text>
      ) : null}
      <Text style={{ marginTop: 4 }}>
        Background shift: {shiftTrackingStatus} | Routing: {routesApiModeLabel} / {routesApiStatus}
      </Text>
      <Pressable
        onPress={() => {
          if (isShiftRunning) {
            void stopShiftTracking();
            return;
          }

          void startShiftTracking();
        }}
        style={{
          marginTop: 10,
          alignSelf: 'flex-start',
          borderRadius: 8,
          borderWidth: 1,
          paddingHorizontal: 12,
          paddingVertical: 8,
        }}
      >
        <Text>{isShiftRunning ? 'End Background Shift' : 'Start Background Shift'}</Text>
      </Pressable>
      {shiftTrackingError ? (
        <Text style={{ marginTop: 6, color: '#8a1f1f' }}>{shiftTrackingError}</Text>
      ) : null}
      {routesApiError ? (
        <Text style={{ marginTop: 6, color: '#8a6d1f' }}>{routesApiError}</Text>
      ) : null}

      {activeOrder ? (
        <View style={{ marginTop: 12, borderWidth: 1, borderRadius: 12, padding: 12 }}>
          <Text style={{ fontWeight: '700' }}>Current Active Route</Text>
          <Text style={{ marginTop: 4 }}>
            {activeOrder.platform.toUpperCase()} | ${activeOrder.pay.toFixed(2)} |{' '}
            {activeOrder.distanceKm.toFixed(1)} km
          </Text>
          <Text style={{ marginTop: 4 }}>{activeOrder.routeSignal.summary}</Text>
          <Pressable
            onPress={clearActiveOrder}
            style={{
              marginTop: 10,
              alignSelf: 'flex-start',
              borderRadius: 8,
              borderWidth: 1,
              paddingHorizontal: 12,
              paddingVertical: 8,
            }}
          >
            <Text>Clear Active Route</Text>
          </Pressable>
        </View>
      ) : null}

      <FlatList
        style={{ marginTop: 14 }}
        data={displayOrders}
        keyExtractor={(item) => item.id}
        ListEmptyComponent={<Text>No orders yet - waiting for notifications...</Text>}
        renderItem={({ item, index }) => (
          <View style={{ paddingVertical: 12, borderBottomWidth: 0.5 }}>
            <Text style={{ fontWeight: '600' }}>
              #{index + 1} {item.platform.toUpperCase()}
              {item.isActive ? ' | ACTIVE' : ''}
            </Text>
            <Text style={{ marginTop: 2 }}>
              ${item.pay.toFixed(2)} | {item.distanceKm.toFixed(1)}km
            </Text>
            <Text style={{ marginTop: 2 }}>
              Base ${item.baseProfitScore.toFixed(2)}/km | Pickup{' '}
              {item.pickupAdjustment >= 0 ? '+' : ''}
              {item.pickupAdjustment.toFixed(2)} | Route{' '}
              {item.routeAdjustment >= 0 ? '+' : ''}
              {item.routeAdjustment.toFixed(2)} | Final ${item.profitScore.toFixed(2)}/km
            </Text>
            <Text style={{ marginTop: 2 }}>
              Effective {item.effectiveDistanceKm.toFixed(1)} km
              {item.effectiveDurationMin !== undefined
                ? ` | ${item.effectiveDurationMin.toFixed(0)} min est`
                : ''}
            </Text>
            <Text style={{ marginTop: 2 }}>{item.routeSignal.summary}</Text>
            <Text style={{ marginTop: 2 }}>
              {item.pickupDistanceKm !== undefined
                ? `${item.pickupDistanceKm.toFixed(1)} km to pickup`
                : 'Pickup distance unavailable'}
            </Text>
            <Text style={{ marginTop: 2, color: compatibilityTone[item.routeCompatibility] }}>
              {compatibilityCopy[item.routeCompatibility]}
            </Text>
            <Text style={{ marginTop: 2 }}>{item.baseScoreReason}</Text>
            <Text style={{ marginTop: 2 }}>{item.pickupReason}</Text>
            <Text style={{ marginTop: 2 }}>{item.routeReason}</Text>
            <Text
              style={{
                marginTop: 4,
                color: item.recommendation === 'GOOD' ? 'green' : 'red',
                fontWeight: '600',
              }}
            >
              {item.recommendation}
            </Text>

            {!item.isActive ? (
              <Pressable
                onPress={() => markOrderActive(item.id)}
                style={{
                  marginTop: 10,
                  alignSelf: 'flex-start',
                  borderRadius: 8,
                  borderWidth: 1,
                  paddingHorizontal: 12,
                  paddingVertical: 8,
                }}
              >
                <Text>Set Active Route</Text>
              </Pressable>
            ) : null}
          </View>
        )}
      />
    </View>
  );
}
