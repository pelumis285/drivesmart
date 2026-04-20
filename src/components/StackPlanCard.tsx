import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Order, StackSuggestion } from '../types';
import { formatMoney, platformMeta } from '../utils/presentation';

type StackPlanCardProps = {
  candidateOrder?: Order;
  mapActionNote?: string;
  nextStopLabel?: string;
  onOpenFullRoute?: () => void;
  onOpenNextStop?: () => void;
  routeLabel?: string;
  suggestion: StackSuggestion;
};

export function StackPlanCard({
  candidateOrder,
  mapActionNote,
  nextStopLabel,
  onOpenFullRoute,
  onOpenNextStop,
  routeLabel,
  suggestion,
}: StackPlanCardProps) {
  const candidatePlatform = platformMeta[suggestion.candidatePlatform];

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <View style={[styles.badge, { backgroundColor: candidatePlatform.badge }]}>
          <Text style={[styles.badgeText, { color: candidatePlatform.accent }]}>
            {candidatePlatform.shortLabel}
          </Text>
        </View>

        <View style={styles.headerText}>
          <Text style={styles.title}>{suggestion.headline}</Text>
          <Text style={styles.subcopy}>
            {candidatePlatform.label}
            {candidateOrder
              ? ` · ${formatMoney(candidateOrder.pay)} · ${formatMoney(candidateOrder.profitScore)}/km`
              : ''}
          </Text>
        </View>
      </View>

      <Text style={styles.detail}>{suggestion.detail}</Text>

      <View style={styles.metaRow}>
        <View style={styles.metaChip}>
          <Text style={styles.metaLabel}>Stack distance</Text>
          <Text style={styles.metaValue}>{suggestion.totalDistanceKm.toFixed(1)} km</Text>
        </View>
        <View style={styles.metaChip}>
          <Text style={styles.metaLabel}>Handoff gap</Text>
          <Text style={styles.metaValue}>{suggestion.handoffGapKm.toFixed(1)} km</Text>
        </View>
      </View>

      <View style={styles.timeline}>
        {suggestion.steps.map((step, index) => {
          const stepPlatform = platformMeta[step.platform];
          const isLast = index === suggestion.steps.length - 1;

          return (
            <View key={`${step.orderId}-${step.kind}-${index}`} style={styles.stepRow}>
              <View style={styles.stepRail}>
                <View style={[styles.stepIndex, { backgroundColor: stepPlatform.badge }]}>
                  <Text style={[styles.stepIndexText, { color: stepPlatform.accent }]}>
                    {index + 1}
                  </Text>
                </View>
                {!isLast ? <View style={styles.stepLine} /> : null}
              </View>

              <View style={styles.stepCard}>
                <Text style={styles.stepTitle}>
                  {stepPlatform.label} {step.kind}
                </Text>
                <Text style={styles.stepLabel}>{step.label}</Text>
              </View>
            </View>
          );
        })}
      </View>

      {nextStopLabel && onOpenNextStop ? (
        <View style={styles.mapPanel}>
          <Text style={styles.mapEyebrow}>Maps</Text>
          <View style={styles.mapActions}>
            <Pressable onPress={onOpenNextStop} style={styles.mapPrimaryButton}>
              <Text style={styles.mapPrimaryButtonText}>{nextStopLabel}</Text>
            </Pressable>
            {routeLabel && onOpenFullRoute ? (
              <Pressable onPress={onOpenFullRoute} style={styles.mapSecondaryButton}>
                <Text style={styles.mapSecondaryButtonText}>{routeLabel}</Text>
              </Pressable>
            ) : null}
          </View>
          {mapActionNote ? <Text style={styles.mapNote}>{mapActionNote}</Text> : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    alignItems: 'center',
    borderRadius: 18,
    height: 44,
    justifyContent: 'center',
    width: 44,
  },
  badgeText: {
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: 0.4,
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
  detail: {
    color: '#516071',
    fontSize: 14,
    lineHeight: 20,
  },
  header: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 12,
  },
  headerText: {
    flex: 1,
    gap: 3,
  },
  metaChip: {
    backgroundColor: '#F4F7FA',
    borderColor: '#E1E8EF',
    borderRadius: 18,
    borderWidth: 1,
    flex: 1,
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 12,
  },
  metaLabel: {
    color: '#617183',
    fontSize: 11,
    fontWeight: '700',
    textTransform: 'uppercase',
  },
  metaRow: {
    flexDirection: 'row',
    gap: 10,
  },
  metaValue: {
    color: '#16212E',
    fontSize: 15,
    fontWeight: '800',
  },
  mapActions: {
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
  stepCard: {
    backgroundColor: '#F7F9FB',
    borderColor: '#E3E8ED',
    borderRadius: 18,
    borderWidth: 1,
    flex: 1,
    gap: 3,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  stepIndex: {
    alignItems: 'center',
    borderRadius: 17,
    height: 34,
    justifyContent: 'center',
    width: 34,
  },
  stepIndexText: {
    fontSize: 13,
    fontWeight: '800',
  },
  stepLabel: {
    color: '#607082',
    fontSize: 13,
    lineHeight: 18,
  },
  stepLine: {
    backgroundColor: '#D8E1E8',
    borderRadius: 999,
    flex: 1,
    marginVertical: 4,
    width: 2,
  },
  stepRail: {
    alignItems: 'center',
    width: 34,
  },
  stepRow: {
    flexDirection: 'row',
    gap: 12,
  },
  stepTitle: {
    color: '#16212E',
    fontSize: 14,
    fontWeight: '800',
  },
  subcopy: {
    color: '#687687',
    fontSize: 12,
  },
  timeline: {
    gap: 12,
  },
  title: {
    color: '#16212E',
    fontSize: 18,
    fontWeight: '800',
    lineHeight: 24,
  },
});
