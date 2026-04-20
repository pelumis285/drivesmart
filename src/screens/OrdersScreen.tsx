import React from 'react';
import { Alert, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { OfferCard } from '../components/OfferCard';
import { ScreenHero } from '../components/ScreenHero';
import { StackPlanCard } from '../components/StackPlanCard';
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
import { platformMeta } from '../utils/presentation';

export default function OrdersScreen() {
  const {
    activeOrder,
    availabilityOriginLabel,
    clearActiveOrder,
    deviceLocation,
    locationStatus,
    markOrderActive,
    navigationOrigin,
    rankedOrders,
    routesApiError,
    routesApiModeLabel,
    routesApiStatus,
    stackCandidate,
    stackSuggestion,
    shiftTrackingError,
    shiftTrackingStatus,
    startShiftTracking,
    stopShiftTracking,
  } = useOrders();
  const isShiftRunning = shiftTrackingStatus === 'running' || shiftTrackingStatus === 'starting';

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

  const handleOpenActiveRoute = async () => {
    if (!activeOrder) return;

    const dropoffStop = getOrderMapPreviewStop(activeOrder, true);
    const liveStart = deviceLocation
      ? {
          label: 'your live GPS position',
          point: deviceLocation,
        }
      : undefined;
    const routeStops = buildOfferNavigationStops(
      {
        ...activeOrder,
        routeSignal: {
          ...activeOrder.routeSignal,
          pickupResolved: undefined,
        },
      },
      liveStart,
    );

    if (routeStops.length < 2) {
      if (!dropoffStop) {
        Alert.alert(
          'Map still warming up',
          'This active trip does not have a resolved dropoff zone yet.',
        );
        return;
      }

      await handleOpenOfferStop(activeOrder, true);
      return;
    }

    try {
      await openMapRoute(routeStops);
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
    <FlatList
      contentContainerStyle={styles.content}
      data={rankedOrders}
      keyExtractor={(item) => item.id}
      ListEmptyComponent={
        <View style={styles.emptyCard}>
          <Text style={styles.emptyTitle}>No ranked offers yet</Text>
          <Text style={styles.emptyCopy}>
            Waiting for incoming notifications so DriveSmart can compare and sort the next set of
            offers.
          </Text>
        </View>
      }
      ListHeaderComponent={
        <>
          <ScreenHero
            copy="Protect your active route, keep shift tracking within reach, and turn every incoming notification into one decision queue."
            eyebrow="Offer triage"
            pills={[
              {
                label: 'Ranked now',
                tone: 'amber',
                value: `${rankedOrders.length} offers`,
              },
              {
                label: 'Shift',
                tone: isShiftRunning ? 'mint' : 'mist',
                value: isShiftRunning ? 'Tracking live' : 'Ready to start',
              },
              {
                label: 'Routing',
                tone: routesApiStatus === 'ready' ? 'mint' : 'mist',
                value: `${routesApiModeLabel} · ${routesApiStatus}`,
              },
            ]}
            title="Ranked offers"
          />

          <View style={styles.statusPanel}>
            <View style={styles.statusHeader}>
              <View style={styles.statusHeaderText}>
                <Text style={styles.panelTitle}>Current scoring state</Text>
                <Text style={styles.panelCopy}>
                  {activeOrder
                    ? `Active route locked from ${platformMeta[activeOrder.platform].label}`
                    : `Pickup origin: ${availabilityOriginLabel} · GPS ${locationStatus}`}
                </Text>
              </View>
              <Pressable onPress={handleShiftToggle} style={styles.statusButton}>
                <Text style={styles.statusButtonText}>{isShiftRunning ? 'End shift' : 'Start shift'}</Text>
              </Pressable>
            </View>

            <View style={styles.statusChipRow}>
              <View style={[styles.statusChip, isShiftRunning ? styles.statusChipLive : styles.statusChipIdle]}>
                <Text style={[styles.statusChipText, isShiftRunning ? styles.statusChipTextLive : styles.statusChipTextIdle]}>
                  {isShiftRunning ? 'Background shift running' : 'Background shift paused'}
                </Text>
              </View>
              <View style={styles.statusChipNeutral}>
                <Text style={styles.statusChipNeutralText}>Origin {availabilityOriginLabel}</Text>
              </View>
            </View>

            {shiftTrackingError ? <Text style={styles.errorText}>{shiftTrackingError}</Text> : null}
            {routesApiError ? <Text style={styles.warningText}>{routesApiError}</Text> : null}
          </View>

          {activeOrder ? (
            <View style={styles.section}>
              <View style={styles.sectionHeader}>
                <Text style={styles.sectionTitle}>Current active route</Text>
                <Text style={styles.sectionCopy}>
                  This trip acts like a route guardrail so opposite-direction offers get penalized.
                </Text>
              </View>
              <OfferCard
                mapActionNote={zoneLevelMapNote}
                mapPrimaryActionLabel="Open dropoff"
                mapSecondaryActionLabel={deviceLocation ? 'Live route' : undefined}
                onMapPrimaryAction={() => {
                  handleOpenOfferStop(activeOrder, true).catch(showMapError);
                }}
                onMapSecondaryAction={() => {
                  handleOpenActiveRoute().catch(showMapError);
                }}
                onSecondaryAction={clearActiveOrder}
                order={activeOrder}
                secondaryActionLabel="Clear active route"
              />
            </View>
          ) : null}

          {stackSuggestion ? (
            <View style={styles.section}>
              <View style={styles.sectionHeader}>
                <Text style={styles.sectionTitle}>Suggested stack</Text>
                <Text style={styles.sectionCopy}>
                  Pickup always stays ahead of that order&apos;s dropoff, so the plan stays usable in
                  the real driver app.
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
              <Text style={styles.sectionTitle}>Ranked queue</Text>
              <Text style={styles.sectionCopy}>
                The strongest option is shown first. After you accept a trip in the real driver app,
                tap `Set active route` here to protect that direction.
              </Text>
            </View>
          </View>
        </>
      }
      renderItem={({ item, index }) => (
        <View style={styles.cardWrap}>
          <OfferCard
            mapActionNote={zoneLevelMapNote}
            mapPrimaryActionLabel={item.routeSignal.pickupResolved ? 'Open pickup' : 'Open stop'}
            mapSecondaryActionLabel={
              buildOfferNavigationStops(item, navigationOrigin).length >= 2
                ? 'Route to dropoff'
                : undefined
            }
            onMapPrimaryAction={() => {
              handleOpenOfferStop(item).catch(showMapError);
            }}
            onMapSecondaryAction={() => {
              handleOpenOfferRoute(item).catch(showMapError);
            }}
            onPrimaryAction={() => markOrderActive(item.id)}
            order={item}
            primaryActionLabel="Set active route"
            rank={index + 1}
          />
        </View>
      )}
    />
  );
}

const styles = StyleSheet.create({
  cardWrap: {
    marginTop: 12,
  },
  content: {
    padding: 16,
    paddingBottom: 116,
  },
  emptyCard: {
    backgroundColor: '#FFFEFB',
    borderColor: '#DCE4EB',
    borderRadius: 24,
    borderWidth: 1,
    gap: 6,
    marginTop: 18,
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
  panelCopy: {
    color: '#516071',
    fontSize: 14,
    lineHeight: 20,
  },
  panelTitle: {
    color: '#16212E',
    fontSize: 19,
    fontWeight: '800',
  },
  section: {
    gap: 10,
    marginTop: 18,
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
  statusButton: {
    alignItems: 'center',
    backgroundColor: '#153E5D',
    borderRadius: 15,
    justifyContent: 'center',
    minHeight: 44,
    paddingHorizontal: 14,
  },
  statusButtonText: {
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
  statusHeader: {
    alignItems: 'flex-start',
    flexDirection: 'row',
    gap: 12,
    justifyContent: 'space-between',
  },
  statusHeaderText: {
    flex: 1,
    gap: 4,
  },
  statusPanel: {
    backgroundColor: '#FFFEFB',
    borderColor: '#DCE4EB',
    borderRadius: 26,
    borderWidth: 1,
    gap: 12,
    marginTop: 18,
    padding: 18,
    shadowColor: '#102638',
    shadowOffset: {
      height: 10,
      width: 0,
    },
    shadowOpacity: 0.05,
    shadowRadius: 16,
  },
  warningText: {
    color: '#8A6417',
    fontSize: 13,
    lineHeight: 18,
  },
});
