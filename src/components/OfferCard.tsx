import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Order } from '../types';
import {
  compatibilityMeta,
  formatMoney,
  platformMeta,
  recommendationMeta,
} from '../utils/presentation';

type OfferCardProps = {
  compact?: boolean;
  mapActionNote?: string;
  mapPrimaryActionLabel?: string;
  mapSecondaryActionLabel?: string;
  onMapPrimaryAction?: () => void;
  onMapSecondaryAction?: () => void;
  onPrimaryAction?: () => void;
  onSecondaryAction?: () => void;
  order: Order;
  primaryActionLabel?: string;
  rank?: number;
  secondaryActionLabel?: string;
};

export function OfferCard({
  compact = false,
  mapActionNote,
  mapPrimaryActionLabel,
  mapSecondaryActionLabel,
  onMapPrimaryAction,
  onMapSecondaryAction,
  onPrimaryAction,
  onSecondaryAction,
  order,
  primaryActionLabel,
  rank,
  secondaryActionLabel,
}: OfferCardProps) {
  const platform = platformMeta[order.platform];
  const recommendation = recommendationMeta[order.recommendation];
  const compatibility = compatibilityMeta[order.routeCompatibility];
  const distanceLine = `${order.effectiveDistanceKm.toFixed(1)} km`;
  const durationLine =
    order.effectiveDurationMin !== undefined
      ? `${order.effectiveDurationMin.toFixed(0)} min est`
      : 'Distance-only estimate';
  const routeEstimateText =
    order.routeEstimate?.status === 'ready' && order.routeEstimate.totalDriveMin !== undefined
      ? `Live route ${order.routeEstimate.totalDriveMin.toFixed(0)} min`
      : order.routeEstimate?.reason ?? 'Waiting on a live route estimate';

  if (compact) {
    return (
      <View style={[styles.compactCard, { backgroundColor: platform.soft, borderColor: platform.badge }]}>
        <View style={[styles.compactBadge, { backgroundColor: platform.badge }]}>
          <Text style={[styles.compactBadgeText, { color: platform.accent }]}>{platform.shortLabel}</Text>
        </View>

        <View style={styles.compactBody}>
          <View style={styles.compactHeadlineRow}>
            <Text style={styles.compactPlatform}>{platform.label}</Text>
            <Text style={styles.compactValue}>{formatMoney(order.pay)}</Text>
          </View>
          <Text numberOfLines={1} style={styles.compactMeta}>
            {formatMoney(order.profitScore)}/km final · {distanceLine} · {durationLine}
          </Text>
          <View style={styles.compactChipRow}>
            <View style={[styles.compactChip, { backgroundColor: recommendation.badge }]}>
              <Text style={[styles.compactChipText, { color: recommendation.accent }]}>
                {recommendation.copy}
              </Text>
            </View>
            <View style={styles.compactChipNeutral}>
              <Text numberOfLines={1} style={[styles.compactChipText, { color: compatibility.accent }]}>
                {compatibility.copy}
              </Text>
            </View>
          </View>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.card}>
      <View style={styles.cardHeader}>
        <View style={styles.headerLeft}>
          <View style={[styles.platformBadge, { backgroundColor: platform.badge }]}>
            <Text style={[styles.platformBadgeText, { color: platform.accent }]}>
              {platform.shortLabel}
            </Text>
          </View>

          <View style={styles.headerText}>
            <Text style={styles.platformLabel}>{platform.label}</Text>
            <Text style={styles.headerSubcopy}>
              {new Date(order.timestamp).toLocaleTimeString([], {
                hour: '2-digit',
                minute: '2-digit',
              })}
              {order.isActive ? ' · protected route' : ''}
            </Text>
          </View>
        </View>

        <View style={styles.headerRight}>
          {rank ? (
            <View style={styles.rankBadge}>
              <Text style={styles.rankText}>#{rank}</Text>
            </View>
          ) : null}
          {order.isActive ? (
            <View style={styles.activeBadge}>
              <Text style={styles.activeBadgeText}>Active</Text>
            </View>
          ) : null}
        </View>
      </View>

      <View style={styles.chipRow}>
        <View style={[styles.primaryChip, { backgroundColor: recommendation.badge }]}>
          <Text style={[styles.primaryChipText, { color: recommendation.accent }]}>
            {recommendation.copy}
          </Text>
        </View>
        <View style={styles.secondaryChip}>
          <Text style={[styles.secondaryChipText, { color: compatibility.accent }]}>
            {compatibility.copy}
          </Text>
        </View>
      </View>

      <View style={styles.metricRow}>
        <View style={[styles.metricTile, { backgroundColor: platform.soft, borderColor: platform.badge }]}>
          <Text style={styles.metricValue}>{formatMoney(order.pay)}</Text>
          <Text style={styles.metricLabel}>Offer pay</Text>
        </View>
        <View style={styles.metricTile}>
          <Text style={styles.metricValue}>{distanceLine}</Text>
          <Text style={styles.metricLabel}>{durationLine}</Text>
        </View>
        <View style={styles.metricTile}>
          <Text style={styles.metricValue}>{formatMoney(order.profitScore)}/km</Text>
          <Text style={styles.metricLabel}>Final score</Text>
        </View>
      </View>

      <View style={styles.signalPanel}>
        <Text style={styles.signalEyebrow}>Route signal</Text>
        <Text style={styles.summaryText}>{order.routeSignal.summary}</Text>
        <Text style={styles.signalCopy}>{routeEstimateText}</Text>
      </View>

      <View style={styles.detailStack}>
        <View style={styles.detailBlock}>
          <Text style={styles.detailLabel}>Pickup fit</Text>
          <Text style={styles.detailText}>{order.pickupReason}</Text>
        </View>
        <View style={styles.detailBlock}>
          <Text style={styles.detailLabel}>Route fit</Text>
          <Text style={styles.detailText}>{order.routeReason}</Text>
        </View>
        <View style={styles.detailBlock}>
          <Text style={styles.detailLabel}>Score breakdown</Text>
          <Text style={styles.detailText}>{order.baseScoreReason}</Text>
        </View>
      </View>

      <View style={styles.analysisRow}>
        <Text style={styles.analysisText}>
          Base {formatMoney(order.baseProfitScore)}/km
          {' · '}Pickup {order.pickupAdjustment >= 0 ? '+' : ''}
          {order.pickupAdjustment.toFixed(2)}
          {' · '}Route {order.routeAdjustment >= 0 ? '+' : ''}
          {order.routeAdjustment.toFixed(2)}
        </Text>
      </View>

      {(mapPrimaryActionLabel && onMapPrimaryAction) || (mapSecondaryActionLabel && onMapSecondaryAction) ? (
        <View style={styles.mapPanel}>
          <Text style={styles.mapEyebrow}>Map handoff</Text>
          <View style={styles.mapActionRow}>
            {mapPrimaryActionLabel && onMapPrimaryAction ? (
              <Pressable onPress={onMapPrimaryAction} style={styles.mapPrimaryButton}>
                <Text style={styles.mapPrimaryButtonText}>{mapPrimaryActionLabel}</Text>
              </Pressable>
            ) : null}
            {mapSecondaryActionLabel && onMapSecondaryAction ? (
              <Pressable onPress={onMapSecondaryAction} style={styles.mapSecondaryButton}>
                <Text style={styles.mapSecondaryButtonText}>{mapSecondaryActionLabel}</Text>
              </Pressable>
            ) : null}
          </View>
          {mapActionNote ? <Text style={styles.mapNote}>{mapActionNote}</Text> : null}
        </View>
      ) : null}

      {(primaryActionLabel && onPrimaryAction) || (secondaryActionLabel && onSecondaryAction) ? (
        <View style={styles.actionRow}>
          {secondaryActionLabel && onSecondaryAction ? (
            <Pressable onPress={onSecondaryAction} style={styles.secondaryButton}>
              <Text style={styles.secondaryButtonText}>{secondaryActionLabel}</Text>
            </Pressable>
          ) : null}
          {primaryActionLabel && onPrimaryAction ? (
            <Pressable onPress={onPrimaryAction} style={styles.primaryButton}>
              <Text style={styles.primaryButtonText}>{primaryActionLabel}</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  actionRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 18,
  },
  activeBadge: {
    backgroundColor: '#E0F2E6',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  activeBadgeText: {
    color: '#1E633F',
    fontSize: 12,
    fontWeight: '800',
  },
  analysisRow: {
    borderTopColor: '#E3E8ED',
    borderTopWidth: 1,
    marginTop: 16,
    paddingTop: 12,
  },
  analysisText: {
    color: '#516071',
    fontSize: 12,
    lineHeight: 18,
  },
  card: {
    backgroundColor: '#FFFEFB',
    borderColor: '#DCE3EA',
    borderRadius: 26,
    borderWidth: 1,
    padding: 18,
    shadowColor: '#102638',
    shadowOffset: {
      height: 10,
      width: 0,
    },
    shadowOpacity: 0.06,
    shadowRadius: 18,
  },
  cardHeader: {
    alignItems: 'flex-start',
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 14,
  },
  compactBadge: {
    alignItems: 'center',
    borderRadius: 16,
    height: 44,
    justifyContent: 'center',
    width: 44,
  },
  compactBadgeText: {
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  compactBody: {
    flex: 1,
    gap: 6,
  },
  compactCard: {
    alignItems: 'center',
    borderRadius: 20,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 12,
    padding: 14,
  },
  compactChip: {
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  compactChipNeutral: {
    backgroundColor: '#FFFFFF',
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  compactChipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  compactChipText: {
    fontSize: 11,
    fontWeight: '700',
  },
  compactHeadlineRow: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  compactMeta: {
    color: '#52606D',
    fontSize: 12,
  },
  compactPlatform: {
    color: '#16212E',
    fontSize: 15,
    fontWeight: '700',
  },
  compactValue: {
    color: '#16212E',
    fontSize: 15,
    fontWeight: '800',
  },
  detailBlock: {
    gap: 4,
  },
  detailLabel: {
    color: '#6A7A8D',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.6,
    textTransform: 'uppercase',
  },
  detailStack: {
    gap: 12,
    marginTop: 16,
  },
  detailText: {
    color: '#50606F',
    fontSize: 13,
    lineHeight: 18,
  },
  headerLeft: {
    alignItems: 'center',
    flex: 1,
    flexDirection: 'row',
    gap: 12,
  },
  headerRight: {
    alignItems: 'flex-end',
    gap: 8,
  },
  headerSubcopy: {
    color: '#687687',
    fontSize: 12,
  },
  headerText: {
    flex: 1,
    gap: 2,
  },
  metricLabel: {
    color: '#617183',
    fontSize: 11,
    textAlign: 'center',
  },
  mapActionRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  mapEyebrow: {
    color: '#5A6A7B',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.6,
    textTransform: 'uppercase',
  },
  mapNote: {
    color: '#617183',
    fontSize: 12,
    lineHeight: 17,
  },
  mapPanel: {
    backgroundColor: '#F8FAFC',
    borderColor: '#E3E8ED',
    borderRadius: 20,
    borderWidth: 1,
    gap: 10,
    marginTop: 16,
    padding: 14,
  },
  mapPrimaryButton: {
    alignItems: 'center',
    backgroundColor: '#E7F0F7',
    borderRadius: 15,
    justifyContent: 'center',
    minHeight: 44,
    paddingHorizontal: 14,
  },
  mapPrimaryButtonText: {
    color: '#20425A',
    fontSize: 13,
    fontWeight: '800',
  },
  mapSecondaryButton: {
    alignItems: 'center',
    backgroundColor: '#F0F4F7',
    borderRadius: 15,
    justifyContent: 'center',
    minHeight: 44,
    paddingHorizontal: 14,
  },
  mapSecondaryButtonText: {
    color: '#425264',
    fontSize: 13,
    fontWeight: '700',
  },
  metricRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 16,
  },
  metricTile: {
    backgroundColor: '#F5F7FA',
    borderColor: '#E2E8EE',
    borderRadius: 18,
    borderWidth: 1,
    flex: 1,
    gap: 4,
    justifyContent: 'center',
    minHeight: 82,
    paddingHorizontal: 10,
    paddingVertical: 12,
  },
  metricValue: {
    color: '#16212E',
    fontSize: 15,
    fontWeight: '800',
    textAlign: 'center',
  },
  platformBadge: {
    alignItems: 'center',
    borderRadius: 18,
    height: 48,
    justifyContent: 'center',
    width: 48,
  },
  platformBadgeText: {
    fontSize: 14,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  platformLabel: {
    color: '#16212E',
    fontSize: 18,
    fontWeight: '800',
  },
  primaryButton: {
    alignItems: 'center',
    backgroundColor: '#153E5D',
    borderRadius: 15,
    flex: 1,
    justifyContent: 'center',
    minHeight: 48,
    paddingHorizontal: 14,
  },
  primaryButtonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
  },
  primaryChip: {
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  primaryChipText: {
    fontSize: 12,
    fontWeight: '800',
  },
  rankBadge: {
    backgroundColor: '#F3E8C4',
    borderRadius: 999,
    minWidth: 38,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  rankText: {
    color: '#7A5600',
    fontSize: 12,
    fontWeight: '800',
    textAlign: 'center',
  },
  secondaryButton: {
    alignItems: 'center',
    backgroundColor: '#EEF2F6',
    borderRadius: 15,
    justifyContent: 'center',
    minHeight: 48,
    paddingHorizontal: 14,
  },
  secondaryButtonText: {
    color: '#324355',
    fontSize: 14,
    fontWeight: '700',
  },
  secondaryChip: {
    backgroundColor: '#F6F8FA',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  secondaryChipText: {
    fontSize: 12,
    fontWeight: '700',
  },
  signalCopy: {
    color: '#617183',
    fontSize: 13,
    lineHeight: 18,
  },
  signalEyebrow: {
    color: '#5A6A7B',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.6,
    textTransform: 'uppercase',
  },
  signalPanel: {
    backgroundColor: '#F4F7FA',
    borderColor: '#E3E8ED',
    borderRadius: 20,
    borderWidth: 1,
    gap: 4,
    marginTop: 16,
    padding: 14,
  },
  summaryText: {
    color: '#16212E',
    fontSize: 15,
    fontWeight: '800',
    lineHeight: 22,
  },
});
