import React from 'react';
import { Pressable, ScrollView, Switch, Text, TextInput, View } from 'react-native';
import { useAuth } from '../store/AuthContext';
import { useOrders } from '../store/OrdersContext';
import { Platform } from '../types';
import { marketZones } from '../utils/zoneCatalog';

const platforms: Platform[] = ['uber', 'doordash', 'lyft', 'skip'];

export default function SettingsScreen() {
  const { backendBaseUrl, driver, logout } = useAuth();
  const {
    availabilityOriginLabel,
    currentZone,
    deviceZone,
    locationError,
    locationStatus,
    routesApiError,
    routesApiModeLabel,
    routesApiStatus,
    settings,
    setAlignedRouteBonus,
    setCurrentZone,
    setFarPickupPenaltyPerKm,
    setLocationMode,
    setMinThreshold,
    setNearPickupBonus,
    setOppositeRoutePenalty,
    setPreferredPickupRadius,
    shiftTrackingError,
    shiftTrackingStatus,
    startShiftTracking,
    stopShiftTracking,
    togglePlatform,
  } = useOrders();
  const isShiftRunning = shiftTrackingStatus === 'running' || shiftTrackingStatus === 'starting';

  return (
    <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }}>
      <Text style={{ fontSize: 22, fontWeight: '700' }}>Settings</Text>
      {driver ? (
        <View style={{ marginTop: 16, borderWidth: 1, borderRadius: 12, padding: 12 }}>
          <Text style={{ fontWeight: '700' }}>Driver Session</Text>
          <Text style={{ marginTop: 6 }}>{driver.name}</Text>
          <Text style={{ marginTop: 2 }}>{driver.email}</Text>
          <Text style={{ marginTop: 4, color: '#555' }}>Backend: {backendBaseUrl}</Text>
          <Pressable
            onPress={logout}
            style={{
              marginTop: 10,
              alignSelf: 'flex-start',
              borderRadius: 8,
              borderWidth: 1,
              paddingHorizontal: 12,
              paddingVertical: 8,
            }}
          >
            <Text>Sign Out</Text>
          </Pressable>
        </View>
      ) : null}

      <Text style={{ marginTop: 16 }}>Minimum $/km threshold</Text>
      <TextInput
        keyboardType="decimal-pad"
        value={String(settings.minThreshold)}
        onChangeText={(text) => {
          const value = Number(text);
          if (!Number.isNaN(value)) setMinThreshold(value);
        }}
        style={{ marginTop: 8, borderWidth: 1, borderRadius: 8, padding: 10 }}
      />

      <Text style={{ marginTop: 16 }}>Current zone</Text>
      <Text style={{ marginTop: 4, color: '#555' }}>
        When no active trip is selected, DriveSmart uses this zone to judge how far each pickup is
        from where you are likely waiting.
      </Text>
      <View style={{ marginTop: 10, flexDirection: 'row', gap: 8 }}>
        {(['gps', 'manual'] as const).map((mode) => {
          const selected = settings.locationMode === mode;

          return (
            <Pressable
              key={mode}
              onPress={() => setLocationMode(mode)}
              style={{
                borderWidth: 1,
                borderRadius: 999,
                paddingHorizontal: 12,
                paddingVertical: 8,
                backgroundColor: selected ? '#111' : '#fff',
              }}
            >
              <Text style={{ color: selected ? '#fff' : '#111' }}>
                {mode === 'gps' ? 'Live GPS' : 'Manual Zone'}
              </Text>
            </Pressable>
          );
        })}
      </View>
      <Text style={{ marginTop: 8 }}>
        Availability origin: {availabilityOriginLabel}
      </Text>
      <Text style={{ marginTop: 4 }}>
        GPS status: {locationStatus}
        {deviceZone ? ` | near ${deviceZone.label}` : ''}
      </Text>
      <Text style={{ marginTop: 4 }}>
        Background shift: {shiftTrackingStatus}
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
          borderRadius: 999,
          borderWidth: 1,
          paddingHorizontal: 12,
          paddingVertical: 8,
        }}
      >
        <Text>{isShiftRunning ? 'End Background Shift' : 'Start Background Shift'}</Text>
      </Pressable>
      {locationError ? (
        <Text style={{ marginTop: 4, color: '#8a6d1f' }}>{locationError}</Text>
      ) : null}
      {shiftTrackingError ? (
        <Text style={{ marginTop: 4, color: '#8a1f1f' }}>{shiftTrackingError}</Text>
      ) : null}
      <View style={{ marginTop: 10, flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {marketZones.map((zone) => {
          const selected = currentZone?.id === zone.id;

          return (
            <Pressable
              key={zone.id}
              onPress={() => setCurrentZone(zone.id)}
              style={{
                borderWidth: 1,
                borderRadius: 999,
                paddingHorizontal: 12,
                paddingVertical: 8,
                backgroundColor: selected ? '#111' : '#fff',
              }}
            >
              <Text style={{ color: selected ? '#fff' : '#111' }}>{zone.label}</Text>
            </Pressable>
          );
        })}
      </View>

      <Text style={{ marginTop: 16 }}>Preferred pickup radius (km)</Text>
      <TextInput
        keyboardType="decimal-pad"
        value={String(settings.preferredPickupRadiusKm)}
        onChangeText={(text) => {
          const value = Number(text);
          if (!Number.isNaN(value)) setPreferredPickupRadius(value);
        }}
        style={{ marginTop: 8, borderWidth: 1, borderRadius: 8, padding: 10 }}
      />

      <Text style={{ marginTop: 16 }}>Near-pickup bonus ($/km)</Text>
      <TextInput
        keyboardType="decimal-pad"
        value={String(settings.nearPickupBonus)}
        onChangeText={(text) => {
          const value = Number(text);
          if (!Number.isNaN(value)) setNearPickupBonus(value);
        }}
        style={{ marginTop: 8, borderWidth: 1, borderRadius: 8, padding: 10 }}
      />

      <Text style={{ marginTop: 16 }}>Far-pickup penalty per km</Text>
      <TextInput
        keyboardType="decimal-pad"
        value={String(settings.farPickupPenaltyPerKm)}
        onChangeText={(text) => {
          const value = Number(text);
          if (!Number.isNaN(value)) setFarPickupPenaltyPerKm(value);
        }}
        style={{ marginTop: 8, borderWidth: 1, borderRadius: 8, padding: 10 }}
      />

      <Text style={{ marginTop: 16 }}>Same-route bonus ($/km)</Text>
      <TextInput
        keyboardType="decimal-pad"
        value={String(settings.alignedRouteBonus)}
        onChangeText={(text) => {
          const value = Number(text);
          if (!Number.isNaN(value)) setAlignedRouteBonus(value);
        }}
        style={{ marginTop: 8, borderWidth: 1, borderRadius: 8, padding: 10 }}
      />

      <Text style={{ marginTop: 16 }}>Opposite-route penalty ($/km)</Text>
      <TextInput
        keyboardType="decimal-pad"
        value={String(settings.oppositeRoutePenalty)}
        onChangeText={(text) => {
          const value = Number(text);
          if (!Number.isNaN(value)) setOppositeRoutePenalty(value);
        }}
        style={{ marginTop: 8, borderWidth: 1, borderRadius: 8, padding: 10 }}
      />

      <Text style={{ marginTop: 10, color: '#555' }}>
        Keep the opposite-route penalty larger than the same-route bonus so the app strongly avoids
        offers that pull you the wrong way while you already have an active trip.
      </Text>

      <Text style={{ marginTop: 20, fontWeight: '600' }}>Live Route API</Text>
      <Text style={{ marginTop: 8 }}>
        Mode: {routesApiModeLabel} | Status: {routesApiStatus}
      </Text>
      <Text style={{ marginTop: 4, color: '#555' }}>
        Edit `src/config/routes.ts` to point the app at your proxy or to opt into direct
        Google Routes calls for development.
      </Text>
      {routesApiError ? (
        <Text style={{ marginTop: 4, color: '#8a6d1f' }}>{routesApiError}</Text>
      ) : null}

      <Text style={{ marginTop: 20, fontWeight: '600' }}>Platforms</Text>
      {platforms.map((platform) => (
        <View
          key={platform}
          style={{
            marginTop: 12,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <Text>{platform.toUpperCase()}</Text>
          <Switch
            value={settings.enabledPlatforms[platform]}
            onValueChange={() => togglePlatform(platform)}
          />
        </View>
      ))}
    </ScrollView>
  );
}
