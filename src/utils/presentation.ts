import { Platform, Recommendation, RouteCompatibility } from '../types';

type PlatformMeta = {
  accent: string;
  badge: string;
  label: string;
  soft: string;
  shortLabel: string;
};

type RecommendationMeta = {
  accent: string;
  badge: string;
  copy: string;
};

type CompatibilityMeta = {
  accent: string;
  copy: string;
};

export const platformMeta: Record<Platform, PlatformMeta> = {
  uber: {
    accent: '#173A2D',
    badge: '#D8EFE4',
    label: 'Uber',
    soft: '#F3FBF7',
    shortLabel: 'UB',
  },
  doordash: {
    accent: '#A22B1E',
    badge: '#FCE1DA',
    label: 'DoorDash',
    soft: '#FFF5F1',
    shortLabel: 'DD',
  },
  lyft: {
    accent: '#7A2757',
    badge: '#F6DDEC',
    label: 'Lyft',
    soft: '#FFF6FB',
    shortLabel: 'LY',
  },
  skip: {
    accent: '#8A4D13',
    badge: '#FBE2CC',
    label: 'Skip',
    soft: '#FFF8F0',
    shortLabel: 'SK',
  },
};

export const recommendationMeta: Record<Recommendation, RecommendationMeta> = {
  GOOD: {
    accent: '#17603A',
    badge: '#DCF4E6',
    copy: 'Good order',
  },
  BAD: {
    accent: '#932D2D',
    badge: '#F9E0E0',
    copy: 'Skip this one',
  },
};

export const compatibilityMeta: Record<RouteCompatibility, CompatibilityMeta> = {
  ALIGNED: {
    accent: '#17603A',
    copy: 'Aligned with your active route',
  },
  NEUTRAL: {
    accent: '#50606F',
    copy: 'Neutral route fit',
  },
  OPPOSITE: {
    accent: '#932D2D',
    copy: 'Pulls you the opposite way',
  },
  UNKNOWN: {
    accent: '#8A6417',
    copy: 'Needs more route detail',
  },
};

export const formatMoney = (value: number) => `$${value.toFixed(2)}`;
