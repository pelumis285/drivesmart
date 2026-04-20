import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

type Tone = 'forest' | 'ocean' | 'sun' | 'ink';

type MetricCardProps = {
  helper: string;
  label: string;
  tone?: Tone;
  value: string;
};

const toneStyles: Record<
  Tone,
  {
    backgroundColor: string;
    borderColor: string;
    helperBackground: string;
    helperColor: string;
    valueColor: string;
  }
> = {
  forest: {
    backgroundColor: '#F2FAF5',
    borderColor: '#D4EBDD',
    helperBackground: '#E0F2E6',
    helperColor: '#29563B',
    valueColor: '#173726',
  },
  ink: {
    backgroundColor: '#F5F7FA',
    borderColor: '#DCE4EB',
    helperBackground: '#E6EBF0',
    helperColor: '#465467',
    valueColor: '#1C2632',
  },
  ocean: {
    backgroundColor: '#F1F7FD',
    borderColor: '#D9E6F2',
    helperBackground: '#E3EEF8',
    helperColor: '#305A7E',
    valueColor: '#163B59',
  },
  sun: {
    backgroundColor: '#FFF7EB',
    borderColor: '#F2DEC1',
    helperBackground: '#FCE9C9',
    helperColor: '#875A13',
    valueColor: '#5E3B14',
  },
};

export function MetricCard({ helper, label, tone = 'ink', value }: MetricCardProps) {
  const palette = toneStyles[tone];

  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: palette.backgroundColor,
          borderColor: palette.borderColor,
        },
      ]}
    >
      <View style={[styles.helperPill, { backgroundColor: palette.helperBackground }]}>
        <Text style={[styles.helper, { color: palette.helperColor }]}>{helper}</Text>
      </View>
      <Text numberOfLines={1} style={[styles.value, { color: palette.valueColor }]}>
        {value}
      </Text>
      <Text numberOfLines={2} style={styles.label}>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 24,
    borderWidth: 1,
    flex: 1,
    gap: 10,
    minHeight: 122,
    padding: 16,
    shadowColor: '#102638',
    shadowOffset: {
      height: 6,
      width: 0,
    },
    shadowOpacity: 0.05,
    shadowRadius: 12,
  },
  helper: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.6,
    textTransform: 'uppercase',
  },
  helperPill: {
    alignSelf: 'flex-start',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  label: {
    color: '#5B6979',
    fontSize: 13,
    lineHeight: 18,
  },
  value: {
    fontSize: 25,
    fontWeight: '800',
    lineHeight: 30,
  },
});
