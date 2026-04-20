import React, { useEffect, useState } from 'react';
import {
  AppState,
  AppStateStatus,
  NativeModules,
  Platform as NativePlatform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { ScreenHero } from '../components/ScreenHero';
import { useAuth } from '../store/AuthContext';
import { useOrders } from '../store/OrdersContext';
import { Platform as DeliveryPlatform } from '../types';
import { marketZones } from '../utils/zoneCatalog';
import { platformMeta } from '../utils/presentation';

type NotificationSetupState = {
  appNotificationsEnabled: boolean;
  checked: boolean;
  error?: string;
  isReady: boolean;
  listenerEnabled: boolean;
};

type OrderNotificationModuleType = {
  getNotificationAccessStatus?: () => Promise<{
    appNotificationsEnabled: boolean;
    isReady: boolean;
    listenerEnabled: boolean;
  }>;
  openAppNotificationSettings?: () => Promise<boolean>;
  openNotificationAccessSettings?: () => Promise<boolean>;
};

const platforms: DeliveryPlatform[] = ['uber', 'doordash', 'lyft', 'skip'];
const defaultNotificationSetupState: NotificationSetupState = {
  appNotificationsEnabled: false,
  checked: false,
  isReady: false,
  listenerEnabled: false,
};

const orderNotificationModule = NativeModules.OrderNotificationModule as
  | OrderNotificationModuleType
  | undefined;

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
  const [notificationSetup, setNotificationSetup] = useState<NotificationSetupState>(
    defaultNotificationSetupState,
  );
  const isShiftRunning = shiftTrackingStatus === 'running' || shiftTrackingStatus === 'starting';
  const enabledPlatformCount = platforms.filter((platform) => settings.enabledPlatforms[platform]).length;
  const canOpenNotificationAccess =
    NativePlatform.OS === 'android' &&
    typeof orderNotificationModule?.openNotificationAccessSettings === 'function';
  const canOpenAppNotificationSettings =
    NativePlatform.OS === 'android' &&
    typeof orderNotificationModule?.openAppNotificationSettings === 'function';

  useEffect(() => {
    let isMounted = true;

    const refreshNotificationSetup = async () => {
      if (NativePlatform.OS !== 'android') {
        if (!isMounted) return;
        setNotificationSetup({
          ...defaultNotificationSetupState,
          checked: true,
          error: 'Offer capture setup is available on Android devices only.',
        });
        return;
      }

      if (typeof orderNotificationModule?.getNotificationAccessStatus !== 'function') {
        if (!isMounted) return;
        setNotificationSetup({
          ...defaultNotificationSetupState,
          checked: true,
          error: 'DriveSmart notification tools are not available in this build yet.',
        });
        return;
      }

      try {
        const status = await orderNotificationModule.getNotificationAccessStatus();

        if (!isMounted) return;
        setNotificationSetup({
          appNotificationsEnabled: status.appNotificationsEnabled,
          checked: true,
          isReady: status.isReady,
          listenerEnabled: status.listenerEnabled,
        });
      } catch (error) {
        if (!isMounted) return;
        const message = error instanceof Error ? error.message : 'Unable to read notification setup.';
        setNotificationSetup({
          ...defaultNotificationSetupState,
          checked: true,
          error: message,
        });
      }
    };

    const syncNotificationSetup = () => {
      refreshNotificationSetup().catch(() => {
        // The async helper already stores a friendly state message when it fails.
      });
    };

    const handleAppStateChange = (nextAppState: AppStateStatus) => {
      if (nextAppState === 'active') {
        syncNotificationSetup();
      }
    };

    syncNotificationSetup();
    const subscription = AppState.addEventListener('change', handleAppStateChange);

    return () => {
      isMounted = false;
      subscription.remove();
    };
  }, []);

  const handleShiftToggle = async () => {
    if (isShiftRunning) {
      await stopShiftTracking();
      return;
    }

    await startShiftTracking();
  };

  const handleNumericChange =
    (setter: (value: number) => void) =>
    (text: string) => {
      const value = Number(text);
      if (!Number.isNaN(value)) setter(value);
    };

  const handleOpenNotificationAccess = async () => {
    if (!canOpenNotificationAccess) return;

    try {
      await orderNotificationModule?.openNotificationAccessSettings?.();
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to open notification access.';
      setNotificationSetup((current) => ({
        ...current,
        error: message,
      }));
    }
  };

  const handleOpenAppNotificationSettings = async () => {
    if (!canOpenAppNotificationSettings) return;

    try {
      await orderNotificationModule?.openAppNotificationSettings?.();
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Unable to open app notification settings.';
      setNotificationSetup((current) => ({
        ...current,
        error: message,
      }));
    }
  };

  const listenerStatusText = notificationSetup.checked
    ? notificationSetup.listenerEnabled
      ? 'Enabled'
      : 'Needs action'
    : 'Checking...';
  const appNotificationStatusText = notificationSetup.checked
    ? notificationSetup.appNotificationsEnabled
      ? 'Enabled'
      : 'Needs action'
    : 'Checking...';
  const captureStatusText = notificationSetup.checked
    ? notificationSetup.isReady
      ? 'Ready'
      : 'Not ready'
    : 'Checking...';

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <ScreenHero
        copy="Tune the thresholds, pickup origin, and platform filters that shape how DriveSmart ranks work for you."
        eyebrow="System controls"
        pills={[
          {
            label: 'Capture',
            tone: notificationSetup.isReady ? 'mint' : 'amber',
            value: captureStatusText,
          },
          {
            label: 'Origin mode',
            tone: 'mist',
            value: settings.locationMode === 'gps' ? 'Live GPS' : 'Manual zone',
          },
          {
            label: 'Platforms',
            tone: 'amber',
            value: `${enabledPlatformCount}/4 enabled`,
          },
        ]}
        title="Settings"
      />

      {driver ? (
        <View style={styles.card}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Driver session</Text>
            <Text style={styles.sectionCopy}>The signed-in profile currently using this device.</Text>
          </View>
          <Text style={styles.sessionName}>{driver.name}</Text>
          <Text style={styles.sessionMeta}>{driver.email}</Text>
          <Text style={styles.sessionMeta}>Backend: {backendBaseUrl}</Text>
          <Pressable onPress={logout} style={styles.secondaryButton}>
            <Text style={styles.secondaryButtonText}>Sign out</Text>
          </Pressable>
        </View>
      ) : null}

      <View style={styles.card}>
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Offer capture setup</Text>
          <Text style={styles.sectionCopy}>
            Keep Uber, DoorDash, Lyft, and Skip signed in on your Android phone. DriveSmart reads
            their incoming offer notifications instead of storing those passwords here.
          </Text>
        </View>

        <View style={styles.setupStatusBlock}>
          <View style={styles.setupStatusRow}>
            <Text style={styles.setupStatusLabel}>Notification listener</Text>
            <Text
              style={[
                styles.setupStatusValue,
                notificationSetup.listenerEnabled ? styles.setupStatusReady : styles.setupStatusNeedsAction,
              ]}
            >
              {listenerStatusText}
            </Text>
          </View>
          <View style={styles.setupStatusRow}>
            <Text style={styles.setupStatusLabel}>DriveSmart notifications</Text>
            <Text
              style={[
                styles.setupStatusValue,
                notificationSetup.appNotificationsEnabled
                  ? styles.setupStatusReady
                  : styles.setupStatusNeedsAction,
              ]}
            >
              {appNotificationStatusText}
            </Text>
          </View>
          <View style={styles.setupStatusRow}>
            <Text style={styles.setupStatusLabel}>Offer capture</Text>
            <Text
              style={[
                styles.setupStatusValue,
                notificationSetup.isReady ? styles.setupStatusReady : styles.setupStatusNeedsAction,
              ]}
            >
              {captureStatusText}
            </Text>
          </View>
        </View>

        <View style={styles.setupActionRow}>
          <Pressable
            disabled={!canOpenNotificationAccess}
            onPress={handleOpenNotificationAccess}
            style={[styles.primaryButton, !canOpenNotificationAccess && styles.buttonDisabled]}
          >
            <Text style={styles.primaryButtonText}>Open notification access</Text>
          </Pressable>
          <Pressable
            disabled={!canOpenAppNotificationSettings}
            onPress={handleOpenAppNotificationSettings}
            style={[styles.secondaryButton, !canOpenAppNotificationSettings && styles.buttonDisabled]}
          >
            <Text style={styles.secondaryButtonText}>Open app notification settings</Text>
          </Pressable>
        </View>

        <View style={styles.infoList}>
          <Text style={styles.infoLine}>1. Sign into each official driver app on your phone.</Text>
          <Text style={styles.infoLine}>
            2. Enable notification access for DriveSmart so offers can be read safely.
          </Text>
          <Text style={styles.infoLine}>
            3. Keep offer notifications turned on inside each delivery app you want ranked here.
          </Text>
        </View>

        {notificationSetup.error ? <Text style={styles.warningText}>{notificationSetup.error}</Text> : null}
        {notificationSetup.checked && !notificationSetup.listenerEnabled ? (
          <Text style={styles.warningText}>
            DriveSmart cannot capture incoming offers until Android notification access is enabled.
          </Text>
        ) : null}
        {notificationSetup.checked &&
        notificationSetup.listenerEnabled &&
        !notificationSetup.appNotificationsEnabled ? (
          <Text style={styles.warningText}>
            Android notifications for DriveSmart are off, so setup reminders may stay hidden.
          </Text>
        ) : null}
      </View>

      <View style={styles.infoCard}>
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>How DriveSmart decides</Text>
          <Text style={styles.sectionCopy}>
            A quick reminder of what the ranking engine is optimizing for.
          </Text>
        </View>
        <View style={styles.infoList}>
          <Text style={styles.infoLine}>1. Start with offer pay divided by effective driving distance.</Text>
          <Text style={styles.infoLine}>
            2. Adjust for how close the pickup is to where you are currently waiting.
          </Text>
          <Text style={styles.infoLine}>
            3. Reward offers that continue your active route and penalize ones that pull you away.
          </Text>
          <Text style={styles.infoLine}>4. Compare the final score against your minimum threshold.</Text>
        </View>
      </View>

      <View style={styles.card}>
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Origin and tracking</Text>
          <Text style={styles.sectionCopy}>
            When no active trip is selected, DriveSmart uses this origin to judge pickup distance
            and waiting-zone fit.
          </Text>
        </View>

        <View style={styles.pillRow}>
          {(['gps', 'manual'] as const).map((mode) => {
            const selected = settings.locationMode === mode;

            return (
              <Pressable
                key={mode}
                onPress={() => setLocationMode(mode)}
                style={[styles.pill, selected && styles.pillSelected]}
              >
                <Text style={[styles.pillText, selected && styles.pillTextSelected]}>
                  {mode === 'gps' ? 'Live GPS' : 'Manual zone'}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <View style={styles.statusChipRow}>
          <View style={styles.statusChipNeutral}>
            <Text style={styles.statusChipNeutralText}>Origin {availabilityOriginLabel}</Text>
          </View>
          <View style={styles.statusChipNeutral}>
            <Text style={styles.statusChipNeutralText}>
              GPS {locationStatus}
              {deviceZone ? ` · near ${deviceZone.label}` : ''}
            </Text>
          </View>
          <View style={[styles.statusChip, isShiftRunning ? styles.statusChipLive : styles.statusChipIdle]}>
            <Text style={[styles.statusChipText, isShiftRunning ? styles.statusChipTextLive : styles.statusChipTextIdle]}>
              Shift {shiftTrackingStatus}
            </Text>
          </View>
        </View>

        <Pressable onPress={handleShiftToggle} style={styles.primaryButton}>
          <Text style={styles.primaryButtonText}>
            {isShiftRunning ? 'End background shift' : 'Start background shift'}
          </Text>
        </Pressable>

        {locationError ? <Text style={styles.warningText}>{locationError}</Text> : null}
        {shiftTrackingError ? <Text style={styles.errorText}>{shiftTrackingError}</Text> : null}

        <Text style={styles.subsectionTitle}>Manual waiting zones</Text>
        <View style={styles.zoneWrap}>
          {marketZones.map((zone) => {
            const selected = currentZone?.id === zone.id;

            return (
              <Pressable
                key={zone.id}
                onPress={() => setCurrentZone(zone.id)}
                style={[styles.zonePill, selected && styles.zonePillSelected]}
              >
                <Text style={[styles.zonePillText, selected && styles.zonePillTextSelected]}>
                  {zone.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <View style={styles.card}>
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Decision thresholds</Text>
          <Text style={styles.sectionCopy}>
            Keep the opposite-route penalty larger than the aligned bonus so the app strongly avoids
            trips that drag you off the route you already accepted.
          </Text>
        </View>

        <View style={styles.fieldGroup}>
          <Text style={styles.fieldLabel}>Minimum $/km threshold</Text>
          <TextInput
            keyboardType="decimal-pad"
            onChangeText={handleNumericChange(setMinThreshold)}
            style={styles.input}
            value={String(settings.minThreshold)}
          />
        </View>

        <View style={styles.fieldGroup}>
          <Text style={styles.fieldLabel}>Preferred pickup radius (km)</Text>
          <TextInput
            keyboardType="decimal-pad"
            onChangeText={handleNumericChange(setPreferredPickupRadius)}
            style={styles.input}
            value={String(settings.preferredPickupRadiusKm)}
          />
        </View>

        <View style={styles.fieldGroup}>
          <Text style={styles.fieldLabel}>Near-pickup bonus ($/km)</Text>
          <TextInput
            keyboardType="decimal-pad"
            onChangeText={handleNumericChange(setNearPickupBonus)}
            style={styles.input}
            value={String(settings.nearPickupBonus)}
          />
        </View>

        <View style={styles.fieldGroup}>
          <Text style={styles.fieldLabel}>Far-pickup penalty per km</Text>
          <TextInput
            keyboardType="decimal-pad"
            onChangeText={handleNumericChange(setFarPickupPenaltyPerKm)}
            style={styles.input}
            value={String(settings.farPickupPenaltyPerKm)}
          />
        </View>

        <View style={styles.fieldGroup}>
          <Text style={styles.fieldLabel}>Same-route bonus ($/km)</Text>
          <TextInput
            keyboardType="decimal-pad"
            onChangeText={handleNumericChange(setAlignedRouteBonus)}
            style={styles.input}
            value={String(settings.alignedRouteBonus)}
          />
        </View>

        <View style={styles.fieldGroup}>
          <Text style={styles.fieldLabel}>Opposite-route penalty ($/km)</Text>
          <TextInput
            keyboardType="decimal-pad"
            onChangeText={handleNumericChange(setOppositeRoutePenalty)}
            style={styles.input}
            value={String(settings.oppositeRoutePenalty)}
          />
        </View>
      </View>

      <View style={styles.card}>
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Live route API</Text>
          <Text style={styles.sectionCopy}>
            Mode: {routesApiModeLabel} · Status: {routesApiStatus}
          </Text>
        </View>
        <Text style={styles.sectionCopy}>
          Edit `src/config/routes.ts` if you want to point the mobile app at a different proxy or
          switch into direct-call development mode.
        </Text>
        {routesApiError ? <Text style={styles.warningText}>{routesApiError}</Text> : null}
      </View>

      <View style={styles.card}>
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Platforms</Text>
          <Text style={styles.sectionCopy}>
            Turn off platforms you do not want factored into the ranking queue.
          </Text>
        </View>
        {platforms.map((platform) => (
          <View key={platform} style={styles.platformRow}>
            <View style={styles.platformRowLeft}>
              <View style={[styles.platformBadge, { backgroundColor: platformMeta[platform].badge }]}>
                <Text style={[styles.platformBadgeText, { color: platformMeta[platform].accent }]}>
                  {platformMeta[platform].shortLabel}
                </Text>
              </View>
              <View style={styles.platformMetaBlock}>
                <Text style={styles.platformLabel}>{platformMeta[platform].label}</Text>
                <Text style={styles.platformCopy}>
                  {settings.enabledPlatforms[platform] ? 'Included in ranking' : 'Hidden from ranking'}
                </Text>
              </View>
            </View>
            <Switch
              onValueChange={() => togglePlatform(platform)}
              value={settings.enabledPlatforms[platform]}
            />
          </View>
        ))}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  buttonDisabled: {
    opacity: 0.55,
  },
  card: {
    backgroundColor: '#FFFEFB',
    borderColor: '#DCE4EB',
    borderRadius: 26,
    borderWidth: 1,
    gap: 14,
    padding: 18,
    shadowColor: '#102638',
    shadowOffset: {
      height: 10,
      width: 0,
    },
    shadowOpacity: 0.05,
    shadowRadius: 16,
  },
  content: {
    gap: 18,
    padding: 16,
    paddingBottom: 116,
  },
  errorText: {
    color: '#932D2D',
    fontSize: 13,
    lineHeight: 18,
  },
  fieldGroup: {
    gap: 8,
  },
  fieldLabel: {
    color: '#283443',
    fontSize: 14,
    fontWeight: '700',
  },
  infoCard: {
    backgroundColor: '#F3F7FB',
    borderColor: '#D8E4F0',
    borderRadius: 26,
    borderWidth: 1,
    gap: 10,
    padding: 18,
  },
  infoLine: {
    color: '#23435E',
    fontSize: 14,
    lineHeight: 20,
  },
  infoList: {
    gap: 8,
  },
  input: {
    backgroundColor: '#F5F7FA',
    borderColor: '#D6DEE7',
    borderRadius: 15,
    borderWidth: 1,
    color: '#16212E',
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  pill: {
    backgroundColor: '#FFFFFF',
    borderColor: '#D6DEE7',
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  pillRow: {
    flexDirection: 'row',
    gap: 10,
  },
  pillSelected: {
    backgroundColor: '#153E5D',
    borderColor: '#153E5D',
  },
  pillText: {
    color: '#344456',
    fontSize: 13,
    fontWeight: '700',
  },
  pillTextSelected: {
    color: '#FFFFFF',
  },
  platformBadge: {
    alignItems: 'center',
    borderRadius: 16,
    height: 38,
    justifyContent: 'center',
    width: 38,
  },
  platformBadgeText: {
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  platformCopy: {
    color: '#687687',
    fontSize: 12,
  },
  platformLabel: {
    color: '#16212E',
    fontSize: 15,
    fontWeight: '700',
  },
  platformMetaBlock: {
    gap: 2,
  },
  platformRow: {
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderColor: '#E2E8EE',
    borderRadius: 20,
    borderWidth: 1,
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  platformRowLeft: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 12,
  },
  primaryButton: {
    alignItems: 'center',
    backgroundColor: '#153E5D',
    borderRadius: 15,
    justifyContent: 'center',
    minHeight: 48,
    paddingHorizontal: 14,
  },
  primaryButtonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
  },
  secondaryButton: {
    alignItems: 'center',
    backgroundColor: '#EEF2F6',
    borderRadius: 15,
    justifyContent: 'center',
    minHeight: 46,
    paddingHorizontal: 14,
  },
  secondaryButtonText: {
    color: '#334355',
    fontSize: 14,
    fontWeight: '700',
  },
  sectionCopy: {
    color: '#607082',
    fontSize: 14,
    lineHeight: 20,
  },
  sectionHeader: {
    gap: 4,
  },
  sectionTitle: {
    color: '#16212E',
    fontSize: 20,
    fontWeight: '800',
  },
  sessionMeta: {
    color: '#607082',
    fontSize: 14,
    lineHeight: 20,
  },
  sessionName: {
    color: '#16212E',
    fontSize: 17,
    fontWeight: '800',
  },
  setupActionRow: {
    gap: 10,
  },
  setupStatusBlock: {
    backgroundColor: '#F5F7FA',
    borderColor: '#DCE4EB',
    borderRadius: 20,
    borderWidth: 1,
    gap: 10,
    padding: 14,
  },
  setupStatusLabel: {
    color: '#334355',
    fontSize: 13,
    fontWeight: '700',
  },
  setupStatusNeedsAction: {
    color: '#8A6417',
  },
  setupStatusReady: {
    color: '#23633F',
  },
  setupStatusRow: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  setupStatusValue: {
    fontSize: 13,
    fontWeight: '800',
  },
  statusChip: {
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  statusChipIdle: {
    backgroundColor: '#EEF2F6',
  },
  statusChipLive: {
    backgroundColor: '#E0F2E6',
  },
  statusChipNeutral: {
    backgroundColor: '#F3F6F9',
    borderColor: '#DFE6EC',
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  statusChipNeutralText: {
    color: '#425264',
    fontSize: 12,
    fontWeight: '700',
  },
  statusChipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  statusChipText: {
    fontSize: 12,
    fontWeight: '800',
  },
  statusChipTextIdle: {
    color: '#425264',
  },
  statusChipTextLive: {
    color: '#1E633F',
  },
  subsectionTitle: {
    color: '#283443',
    fontSize: 14,
    fontWeight: '700',
  },
  warningText: {
    color: '#8A6417',
    fontSize: 13,
    lineHeight: 18,
  },
  zonePill: {
    backgroundColor: '#FFFFFF',
    borderColor: '#D6DEE7',
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  zonePillSelected: {
    backgroundColor: '#153E5D',
    borderColor: '#153E5D',
  },
  zonePillText: {
    color: '#344456',
    fontSize: 13,
    fontWeight: '700',
  },
  zonePillTextSelected: {
    color: '#FFFFFF',
  },
  zoneWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
});
