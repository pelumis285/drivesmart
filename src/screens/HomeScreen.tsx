import React from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { MetricCard } from '../components/MetricCard';
import { OfferCard } from '../components/OfferCard';
import { ScreenHero } from '../components/ScreenHero';
import { StackPlanCard } from '../components/StackPlanCard';
import { useAuth } from '../store/AuthContext';
import { useOrders } from '../store/OrdersContext';
import { Order } from '../types';
import {
  buildOfferNavigationStops,
  buildStackNavigationStops,
  getNextStackStop,
  getOrderMapPreviewStop,
  openMapRoute,
  openMapStop,
  zoneLevelMapNote,
} from '../utils/maps';
import { formatMoney, platformMeta } from '../utils/presentation';

export default function HomeScreen() {
  const { driver } = useAuth();
  const {
    activeOrder,
    availabilityOriginLabel,
    bestOrder,
    deviceLocation,
    locationStatus,
    navigationOrigin,
    orders,
    routesApiError,
    routesApiModeLabel,
    routesApiStatus,
    settings,
    stackCandidate,
    stackSuggestion,
    shiftTrackingError,
    shiftTrackingStatus,
    startShiftTracking,
    stopShiftTracking,
  } = useOrders();
  const latest = orders.slice(0, 4);
  const isShiftRunning = shiftTrackingStatus === 'running' || shiftTrackingStatus === 'starting';
  const activeTripLabel = activeOrder ? platformMeta[activeOrder.platform].label : 'None selected';

  const handleShiftToggle = async () => {
    if (isShiftRunning) {
      await stopShiftTracking();
      return;
    }

    await startShiftTracking();
  };

  const showMapError = (error: unknown) => {
    const message = error instanceof Error ? error.message : 'Unable to open maps right now.';
    Alert.alert('Could not open maps', message);
  };

  const handleOpenOfferStop = async (order: Order, preferDropoff = false) => {
    const stop = getOrderMapPreviewStop(order, preferDropoff);

    if (!stop) {
      Alert.alert(
        'Map still warming up',
        'This offer has not resolved a pickup or dropoff zone from the notification yet.',
      );
      return;
    }

    try {
      await openMapStop(stop);
    } catch (error) {
      showMapError(error);
    }
  };

  const handleOpenOfferRoute = async (order: Order) => {
    const stops = buildOfferNavigationStops(order, navigationOrigin);

    if (stops.length < 2) {
      await handleOpenOfferStop(order);
      return;
    }

    try {
      await openMapRoute(stops);
    } catch (error) {
      showMapError(error);
    }
  };

  const handleOpenStackNextStop = async () => {
    if (!stackSuggestion) return;

    const nextStop = getNextStackStop(stackSuggestion, activeOrder, stackCandidate);

    if (!nextStop) {
      Alert.alert(
        'Map still warming up',
        'The stack plan is ready, but the next stop has not resolved to a map point yet.',
      );
      return;
    }

    try {
      await openMapStop(nextStop);
    } catch (error) {
      showMapError(error);
    }
  };

  const handleOpenStackRoute = async () => {
    if (!stackSuggestion || !activeOrder) return;

    const stops = buildStackNavigationStops({
      activeOrder,
      candidateOrder: stackCandidate,
      deviceLocation,
      suggestion: stackSuggestion,
    });

    if (stops.length < 2) {
      await handleOpenStackNextStop();
      return;
    }

    try {
      await openMapRoute(stops);
    } catch (error) {
      showMapError(error);
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <ScreenHero
        copy="Track your current route, compare incoming offers against it, and keep the highest-value next move in front of you."
        eyebrow="Route-aware dashboard"
        pills={[
          {
            label: 'Route shield',
            tone: activeOrder ? 'mint' : 'mist',
            value: activeTripLabel,
          },
          {
            label: 'Live queue',
            tone: 'amber',
            value: `${orders.length} offers`,
          },
          {
            label: 'Routing',
            tone: routesApiStatus === 'ready' ? 'mint' : 'mist',
            value: `${routesApiModeLabel} · ${routesApiStatus}`,
          },
        ]}
        subtitle={driver ? `Signed in as ${driver.name}` : undefined}
        title="DriveSmart"
      />

      <View style={styles.metricGrid}>
        <View style={styles.metricRow}>
          <MetricCard
            helper="Best score"
            label="Highest live-ranked offer"
            tone="forest"
            value={bestOrder ? `${formatMoney(bestOrder.profitScore)}/km` : '--'}
          />
          <MetricCard
            helper="Tracked"
            label="Offers currently in memory"
            tone="ocean"
            value={String(orders.length)}
          />
        </View>
        <View style={styles.metricRow}>
          <MetricCard
            helper="Active trip"
            label="Route currently protecting you"
            tone="sun"
            value={activeTripLabel}
          />
          <MetricCard
            helper="Shift state"
            label="Background tracking and routing readiness"
            tone="ink"
            value={isShiftRunning ? 'Live' : 'Ready'}
          />
        </View>
      </View>

      <View style={styles.panel}>
        <View style={styles.panelHeaderRow}>
          <View style={styles.panelHeaderText}>
            <Text style={styles.panelTitle}>Live shift</Text>
            <Text style={styles.panelSubtitle}>Tracking origin: {availabilityOriginLabel}</Text>
          </View>
          <Pressable onPress={handleShiftToggle} style={styles.shiftButton}>
            <Text style={styles.shiftButtonText}>{isShiftRunning ? 'End shift' : 'Start shift'}</Text>
          </Pressable>
        </View>

        <View style={styles.statusChipRow}>
          <View style={[styles.statusChip, isShiftRunning ? styles.statusChipLive : styles.statusChipIdle]}>
            <Text style={[styles.statusChipText, isShiftRunning ? styles.statusChipTextLive : styles.statusChipTextIdle]}>
              {isShiftRunning ? 'Background tracking live' : 'Waiting to begin'}
            </Text>
          </View>
          <View style={styles.statusChipNeutral}>
            <Text style={styles.statusChipNeutralText}>GPS {locationStatus}</Text>
          </View>
        </View>

        {activeOrder ? (
          <Text style={styles.panelCopy}>
            Active route: {platformMeta[activeOrder.platform].label} · {formatMoney(activeOrder.pay)}
            {' · '}
            {activeOrder.distanceKm.toFixed(1)} km
          </Text>
        ) : (
          <Text style={styles.panelCopy}>
            No active trip yet. Mark an accepted order as active from the Orders tab to keep the
            ranking engine biased toward same-direction offers.
          </Text>
        )}
        <Text style={styles.panelFootnote}>
          Same-way bonus +{settings.alignedRouteBonus.toFixed(2)} per km · opposite-direction
          penalty -{settings.oppositeRoutePenalty.toFixed(2)} per km
        </Text>
        {shiftTrackingError ? <Text style={styles.errorText}>{shiftTrackingError}</Text> : null}
        {routesApiError ? <Text style={styles.warningText}>{routesApiError}</Text> : null}
      </View>

      {stackSuggestion ? (
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Suggested stack</Text>
            <Text style={styles.sectionCopy}>
              Pickup stays ahead of dropoff so the recommendation remains realistic in the real
              driver apps.
            </Text>
          </View>
          <StackPlanCard
            candidateOrder={stackCandidate}
            mapActionNote={zoneLevelMapNote}
            nextStopLabel="Open next stop"
            onOpenFullRoute={handleOpenStackRoute}
            onOpenNextStop={handleOpenStackNextStop}
            routeLabel="Open stack route"
            suggestion={stackSuggestion}
          />
        </View>
      ) : null}

      <View style={styles.section}>
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Best current offer</Text>
          <Text style={styles.sectionCopy}>
            The top-ranked move right now, based on payoff, pickup fit, and route protection.
          </Text>
        </View>
        {bestOrder ? (
          <OfferCard
            mapActionNote={zoneLevelMapNote}
            mapPrimaryActionLabel={
              bestOrder.routeSignal.pickupResolved ? 'Open pickup' : 'Open stop'
            }
            mapSecondaryActionLabel={
              buildOfferNavigationStops(bestOrder, navigationOrigin).length >= 2
                ? 'Route to dropoff'
                : undefined
            }
            onMapPrimaryAction={() => {
              handleOpenOfferStop(bestOrder).catch(showMapError);
            }}
            onMapSecondaryAction={() => {
              handleOpenOfferRoute(bestOrder).catch(showMapError);
            }}
            order={bestOrder}
          />
        ) : (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyTitle}>No incoming offers yet</Text>
            <Text style={styles.emptyCopy}>
              When notifications start arriving, DriveSmart will rank them here and surface the best
              one first.
            </Text>
          </View>
        )}
      </View>

      <View style={styles.section}>
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Latest offers</Text>
          <Text style={styles.sectionCopy}>A quick glance at the freshest items in the queue.</Text>
        </View>
        {latest.length ? (
          <View style={styles.offerStack}>
            {latest.map((item) => (
              <OfferCard compact key={item.id} order={item} />
            ))}
          </View>
        ) : (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyTitle}>Queue still warming up</Text>
            <Text style={styles.emptyCopy}>
              Once your first platform notifications land, they will appear here as compact cards.
            </Text>
          </View>
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    gap: 18,
    padding: 16,
    paddingBottom: 116,
  },
  emptyCard: {
    backgroundColor: '#FFFEFB',
    borderColor: '#DCE4EB',
    borderRadius: 24,
    borderWidth: 1,
    gap: 6,
    padding: 18,
  },
  emptyCopy: {
    color: '#607082',
    fontSize: 14,
    lineHeight: 20,
  },
  emptyTitle: {
    color: '#16212E',
    fontSize: 18,
    fontWeight: '800',
  },
  errorText: {
    color: '#932D2D',
    fontSize: 13,
    lineHeight: 18,
  },
  metricGrid: {
    gap: 10,
  },
  metricRow: {
    flexDirection: 'row',
    gap: 10,
  },
  offerStack: {
    gap: 10,
  },
  panel: {
    backgroundColor: '#FFFEFB',
    borderColor: '#DCE4EB',
    borderRadius: 26,
    borderWidth: 1,
    gap: 12,
    padding: 18,
    shadowColor: '#102638',
    shadowOffset: {
      height: 10,
      width: 0,
    },
    shadowOpacity: 0.05,
    shadowRadius: 16,
  },
  panelCopy: {
    color: '#516071',
    fontSize: 14,
    lineHeight: 20,
  },
  panelFootnote: {
    color: '#6A7A8D',
    fontSize: 13,
    lineHeight: 18,
  },
  panelHeaderRow: {
    alignItems: 'flex-start',
    flexDirection: 'row',
    gap: 12,
    justifyContent: 'space-between',
  },
  panelHeaderText: {
    flex: 1,
    gap: 4,
  },
  panelSubtitle: {
    color: '#607082',
    fontSize: 14,
    lineHeight: 20,
  },
  panelTitle: {
    color: '#16212E',
    fontSize: 20,
    fontWeight: '800',
  },
  section: {
    gap: 10,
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
  shiftButton: {
    alignItems: 'center',
    backgroundColor: '#153E5D',
    borderRadius: 15,
    justifyContent: 'center',
    minHeight: 44,
    paddingHorizontal: 14,
  },
  shiftButtonText: {
    color: '#FFFFFF',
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
  warningText: {
    color: '#8A6417',
    fontSize: 13,
    lineHeight: 18,
  },
});
