import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

type HeroPillTone = 'mist' | 'mint' | 'amber' | 'rose';

export type HeroPill = {
  label: string;
  tone?: HeroPillTone;
  value: string;
};

type ScreenHeroProps = {
  copy: string;
  eyebrow: string;
  pills?: HeroPill[];
  subtitle?: string;
  title: string;
};

const pillToneStyles: Record<
  HeroPillTone,
  { backgroundColor: string; borderColor: string; labelColor: string; valueColor: string }
> = {
  amber: {
    backgroundColor: 'rgba(255, 214, 153, 0.16)',
    borderColor: 'rgba(255, 214, 153, 0.28)',
    labelColor: '#F9D7A0',
    valueColor: '#FFF1D8',
  },
  mint: {
    backgroundColor: 'rgba(143, 220, 177, 0.16)',
    borderColor: 'rgba(143, 220, 177, 0.28)',
    labelColor: '#A9E0C1',
    valueColor: '#E8FFF0',
  },
  mist: {
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    borderColor: 'rgba(255, 255, 255, 0.14)',
    labelColor: '#BDD0DE',
    valueColor: '#F4F8FC',
  },
  rose: {
    backgroundColor: 'rgba(247, 173, 191, 0.15)',
    borderColor: 'rgba(247, 173, 191, 0.24)',
    labelColor: '#F5C3D2',
    valueColor: '#FFF0F5',
  },
};

export function ScreenHero({ copy, eyebrow, pills, subtitle, title }: ScreenHeroProps) {
  return (
    <View style={styles.hero}>
      <View pointerEvents="none" style={styles.orbTop} />
      <View pointerEvents="none" style={styles.orbBottom} />
      <View pointerEvents="none" style={styles.ring} />

      <Text style={styles.eyebrow}>{eyebrow}</Text>
      <Text style={styles.title}>{title}</Text>
      {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
      <Text style={styles.copy}>{copy}</Text>

      {pills?.length ? (
        <View style={styles.pillRow}>
          {pills.map((pill) => {
            const tone = pill.tone ?? 'mist';
            const palette = pillToneStyles[tone];

            return (
              <View
                key={`${pill.label}-${pill.value}`}
                style={[
                  styles.pill,
                  {
                    backgroundColor: palette.backgroundColor,
                    borderColor: palette.borderColor,
                  },
                ]}
              >
                <Text numberOfLines={1} style={[styles.pillLabel, { color: palette.labelColor }]}>
                  {pill.label}
                </Text>
                <Text numberOfLines={1} style={[styles.pillValue, { color: palette.valueColor }]}>
                  {pill.value}
                </Text>
              </View>
            );
          })}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  copy: {
    color: '#DCE8F0',
    fontSize: 15,
    lineHeight: 22,
  },
  eyebrow: {
    color: '#B0C7D6',
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.7,
    textTransform: 'uppercase',
  },
  hero: {
    backgroundColor: '#112739',
    borderColor: '#17344A',
    borderRadius: 30,
    borderWidth: 1,
    gap: 8,
    overflow: 'hidden',
    padding: 22,
    position: 'relative',
  },
  orbBottom: {
    backgroundColor: 'rgba(39, 96, 76, 0.34)',
    borderRadius: 140,
    bottom: -72,
    height: 180,
    position: 'absolute',
    right: -34,
    width: 180,
  },
  orbTop: {
    backgroundColor: 'rgba(223, 162, 86, 0.16)',
    borderRadius: 90,
    height: 120,
    position: 'absolute',
    right: 18,
    top: -30,
    width: 120,
  },
  pill: {
    borderRadius: 18,
    borderWidth: 1,
    flexShrink: 1,
    gap: 3,
    maxWidth: '100%',
    minWidth: 108,
    paddingHorizontal: 12,
    paddingVertical: 11,
  },
  pillLabel: {
    flexShrink: 1,
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.55,
    textTransform: 'uppercase',
  },
  pillRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginTop: 6,
  },
  pillValue: {
    flexShrink: 1,
    fontSize: 14,
    fontWeight: '800',
  },
  ring: {
    borderColor: 'rgba(255, 255, 255, 0.08)',
    borderRadius: 150,
    borderWidth: 1,
    height: 210,
    position: 'absolute',
    right: -80,
    top: 36,
    width: 210,
  },
  subtitle: {
    color: '#FFF3E2',
    fontSize: 16,
    fontWeight: '700',
  },
  title: {
    color: '#FFF6EA',
    fontSize: 34,
    fontWeight: '800',
  },
});
