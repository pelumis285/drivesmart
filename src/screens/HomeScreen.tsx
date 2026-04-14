import React from 'react';
import { FlatList, Pressable, Text, View } from 'react-native';
import { RouteCompatibility } from '../types';
import { useAuth } from '../store/AuthContext';
import { useOrders } from '../store/OrdersContext';

const compatibilityCopy: Record<RouteCompatibility, string> = {
  ALIGNED: 'Matches your active route',
  NEUTRAL: 'Usable, but not especially aligned',
  OPPOSITE: 'Heads the opposite way',
  UNKNOWN: 'Need more route detail before trusting it',
};

export default function HomeScreen() {
  const { driver } = useAuth();
  const {
    activeOrder,
    availabilityOriginLabel,
    bestOrder,
    locationStatus,
    orders,
    routesApiError,
    routesApiModeLabel,
    routesApiStatus,
    settings,
    shiftTrackingError,
    shiftTrackingStatus,
    startShiftTracking,
    stopShiftTracking,
  } = useOrders();
  const latest = orders.slice(0, 5);
  const isShiftRunning = shiftTrackingStatus === 'running' || shiftTrackingStatus === 'starting';

  return (
    <View style={{ flex: 1, padding: 16, gap: 16 }}>
      <View>
        <Text style={{ fontSize: 24, fontWeight: '700' }}>DriveSmart</Text>
        {driver ? <Text style={{ marginTop: 4 }}>Signed in as {driver.name}</Text> : null}
        <Text style={{ marginTop: 4 }}>
          Listening for offers and checking whether each one fits the route you are already driving.
        </Text>
      </View>

      <View style={{ borderWidth: 1, borderRadius: 12, padding: 14 }}>
        <Text style={{ fontSize: 18, fontWeight: '600' }}>Active Trip</Text>
        <Text style={{ marginTop: 6 }}>
          Shift tracking: {shiftTrackingStatus} | Route API: {routesApiStatus}
        </Text>
        <Text style={{ marginTop: 4 }}>
          Tracking origin: {availabilityOriginLabel}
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
        {activeOrder ? (
          <>
            <Text style={{ marginTop: 8, fontWeight: '600' }}>
              {activeOrder.platform.toUpperCase()} | ${activeOrder.pay.toFixed(2)} |{' '}
              {activeOrder.distanceKm.toFixed(1)} km
            </Text>
            <Text style={{ marginTop: 4 }}>{activeOrder.routeSignal.summary}</Text>
            <Text style={{ marginTop: 6 }}>
              New offers going the same way get a +${settings.alignedRouteBonus.toFixed(2)}/km
              bonus. Opposite-direction offers get a -$
              {settings.oppositeRoutePenalty.toFixed(2)}/km penalty.
            </Text>
            <Text style={{ marginTop: 6 }}>
              Live routing: {routesApiModeLabel} | {routesApiStatus}
            </Text>
          </>
        ) : (
          <>
            <Text style={{ marginTop: 8 }}>
              No active trip yet. After you accept an order, mark it as active from the Orders tab
              so DriveSmart can avoid recommending something in the opposite direction.
            </Text>
            <Text style={{ marginTop: 6 }}>
              Current scoring origin: {availabilityOriginLabel}
            </Text>
            <Text style={{ marginTop: 4 }}>
              Preferred pickup radius: {settings.preferredPickupRadiusKm.toFixed(1)} km
            </Text>
            <Text style={{ marginTop: 4 }}>GPS status: {locationStatus}</Text>
            <Text style={{ marginTop: 4 }}>
              Live routing: {routesApiModeLabel} | {routesApiStatus}
            </Text>
          </>
        )}
        {routesApiError ? (
          <Text style={{ marginTop: 6, color: '#8a6d1f' }}>{routesApiError}</Text>
        ) : null}
      </View>

      <View style={{ borderWidth: 1, borderRadius: 12, padding: 14 }}>
        <Text style={{ fontSize: 18, fontWeight: '600' }}>Best Current Offer</Text>
        {bestOrder ? (
          <>
            <Text style={{ marginTop: 8, fontWeight: '600' }}>{bestOrder.platform.toUpperCase()}</Text>
            <Text>
              ${bestOrder.pay.toFixed(2)} | {bestOrder.distanceKm.toFixed(1)} km
            </Text>
            <Text style={{ marginTop: 4 }}>
              Base ${bestOrder.baseProfitScore.toFixed(2)}/km | Pickup{' '}
              {bestOrder.pickupAdjustment >= 0 ? '+' : ''}
              {bestOrder.pickupAdjustment.toFixed(2)} | Route{' '}
              {bestOrder.routeAdjustment >= 0 ? '+' : ''}
              {bestOrder.routeAdjustment.toFixed(2)} | Final ${bestOrder.profitScore.toFixed(2)}/km
            </Text>
            <Text style={{ marginTop: 4 }}>
              Effective distance {bestOrder.effectiveDistanceKm.toFixed(1)} km
              {bestOrder.effectiveDurationMin !== undefined
                ? ` | ${bestOrder.effectiveDurationMin.toFixed(0)} min est`
                : ''}
            </Text>
            <Text style={{ marginTop: 4 }}>{bestOrder.routeSignal.summary}</Text>
            <Text style={{ marginTop: 4 }}>{compatibilityCopy[bestOrder.routeCompatibility]}</Text>
            <Text style={{ marginTop: 4 }}>{bestOrder.pickupReason}</Text>
            <Text style={{ marginTop: 4 }}>{bestOrder.routeReason}</Text>
            <Text style={{ marginTop: 4 }}>{bestOrder.baseScoreReason}</Text>
            <Text
              style={{
                marginTop: 6,
                color: bestOrder.recommendation === 'GOOD' ? 'green' : 'red',
                fontWeight: '600',
              }}
            >
              {bestOrder.recommendation === 'GOOD' ? 'GOOD ORDER' : 'BAD ORDER'}
            </Text>
            <Text style={{ marginTop: 4 }}>
              Threshold: ${settings.minThreshold.toFixed(2)}/km minimum
            </Text>
          </>
        ) : (
          <Text style={{ marginTop: 8 }}>No incoming offers yet.</Text>
        )}
      </View>

      <View style={{ flex: 1 }}>
        <Text style={{ marginBottom: 8, fontSize: 16, fontWeight: '600' }}>Latest Offers</Text>
        <FlatList
          data={latest}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => (
            <View style={{ paddingVertical: 10, borderBottomWidth: 0.5 }}>
              <Text style={{ fontWeight: '600' }}>
                {item.isActive ? 'ACTIVE | ' : ''}
                {item.platform.toUpperCase()} | ${item.pay.toFixed(2)} | {item.distanceKm.toFixed(1)}
                km
              </Text>
              <Text>
                ${item.profitScore.toFixed(2)}/km | {compatibilityCopy[item.routeCompatibility]}
              </Text>
              <Text>
                Base {item.baseProfitScore.toFixed(2)} | Effective {item.effectiveDistanceKm.toFixed(1)} km
                {item.effectiveDurationMin !== undefined
                  ? ` | ${item.effectiveDurationMin.toFixed(0)} min`
                  : ''}
              </Text>
              <Text>
                Pickup {item.pickupAdjustment >= 0 ? '+' : ''}
                {item.pickupAdjustment.toFixed(2)}
                {item.pickupDistanceKm !== undefined
                  ? ` | ${item.pickupDistanceKm.toFixed(1)} km away`
                  : ''}
              </Text>
              <Text>{item.routeSignal.summary}</Text>
              <Text>{item.baseScoreReason}</Text>
              <Text>{item.pickupReason}</Text>
              <Text>{item.routeReason}</Text>
            </View>
          )}
        />
      </View>
    </View>
  );
}
