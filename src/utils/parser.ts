import { Platform, RouteConfidence, RouteHeading, RouteSignal } from '../types';
import { bearingDegrees, headingFromBearing } from './geo';
import { resolveZone } from './zoneCatalog';

export const detectPlatform = (text: string): Platform | null => {
  const normalized = text.toLowerCase();
  if (normalized.includes('uber')) return 'uber';
  if (normalized.includes('doordash') || normalized.includes('door dash')) return 'doordash';
  if (normalized.includes('lyft')) return 'lyft';
  if (normalized.includes('skip')) return 'skip';
  return null;
};

export const extractPayAndDistance = (
  text: string
): { pay: number; distanceKm: number } | null => {
  const payMatch = text.match(/(?:\$|CA\$)\s?(\d+(?:\.\d{1,2})?)/i);
  const kmMatch = text.match(/(\d+(?:\.\d+)?)\s?km/i);

  if (!payMatch || !kmMatch) return null;

  const pay = Number(payMatch[1]);
  const distanceKm = Number(kmMatch[1]);

  if (Number.isNaN(pay) || Number.isNaN(distanceKm) || distanceKm <= 0) {
    return null;
  }

  return { pay, distanceKm };
};

const headingMatchers: Array<{ heading: Exclude<RouteHeading, 'unknown'>; pattern: RegExp }> = [
  { heading: 'north', pattern: /\bnorth(?:bound)?\b/i },
  { heading: 'south', pattern: /\bsouth(?:bound)?\b/i },
  { heading: 'east', pattern: /\beast(?:bound)?\b/i },
  { heading: 'west', pattern: /\bwest(?:bound)?\b/i },
];

const routePairPatterns = [
  {
    pattern:
      /\bfrom\s+([a-z0-9'&.\- ]{2,50})\s+(?:to|towards|toward)\s+([a-z0-9'&.\- ]{2,50})(?:$|[.,;]|\s+\$|\s+\d)/i,
    pickupIndex: 1,
    destinationIndex: 2,
  },
  {
    pattern:
      /\b(?:to|towards|toward)\s+([a-z0-9'&.\- ]{2,50})\s+from\s+([a-z0-9'&.\- ]{2,50})(?:$|[.,;]|\s+\$|\s+\d)/i,
    pickupIndex: 2,
    destinationIndex: 1,
  },
];

const destinationPatterns = [
  /(?:to|towards|toward|heading to|drop[\s-]?off(?: at| in)?|destination(?: is|:)?|deliver(?: to)?|ride to)\s+([a-z0-9'&.\- ]{2,50})/i,
];

const pickupPatterns = [
  /(?:from|pickup(?: at| in)?|pick up(?: at| in)?|near)\s+([a-z0-9'&.\- ]{2,50})/i,
];

const normalizeZone = (value?: string): string | undefined => {
  if (!value) return undefined;

  const cleaned = value
    .replace(/\b(now|today|asap|order|request|offer|trip)\b/gi, ' ')
    .replace(/[^a-z0-9'&.\- ]/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();

  if (!cleaned || cleaned.length < 3) return undefined;

  const clipped = cleaned
    .split(
      /\s+(?:for|with|and|via|using|from|pickup|pick up|near|heading|dropoff|drop off|deliver|ride)\s+/i
    )[0]
    ?.trim();

  return clipped || undefined;
};

const toTitleCase = (value: string): string =>
  value.replace(/\b\w/g, (character) => character.toUpperCase());

const formatZoneLabel = (value?: string): string | undefined => {
  const normalized = normalizeZone(value);
  return normalized ? toTitleCase(normalized) : undefined;
};

const extractZone = (text: string, patterns: RegExp[]): string | undefined => {
  for (const pattern of patterns) {
    const match = text.match(pattern);
    const zone = normalizeZone(match?.[1]);
    if (zone) return zone;
  }

  return undefined;
};

const extractPair = (
  text: string
): { pickupZone?: string; destinationZone?: string } | undefined => {
  for (const { pattern, pickupIndex, destinationIndex } of routePairPatterns) {
    const match = text.match(pattern);
    if (!match) continue;

    const pickupZone = normalizeZone(match[pickupIndex]);
    const destinationZone = normalizeZone(match[destinationIndex]);

    if (pickupZone || destinationZone) {
      return { pickupZone, destinationZone };
    }
  }

  return undefined;
};

const getConfidence = (params: {
  pickupResolved?: RouteSignal['pickupResolved'];
  destinationResolved?: RouteSignal['destinationResolved'];
  pickupZone?: string;
  destinationZone?: string;
  heading: RouteHeading;
}): RouteConfidence => {
  if (params.pickupResolved && params.destinationResolved) return 'HIGH';
  if (
    (params.pickupResolved && params.destinationZone) ||
    (params.destinationResolved && params.pickupZone) ||
    (params.heading !== 'unknown' && (params.pickupZone || params.destinationZone))
  ) {
    return 'MEDIUM';
  }

  return 'LOW';
};

export const extractRouteSignal = (text: string): RouteSignal => {
  const pair = extractPair(text);
  const rawPickupZone = pair?.pickupZone ?? extractZone(text, pickupPatterns);
  const rawDestinationZone = pair?.destinationZone ?? extractZone(text, destinationPatterns);

  const pickupResolved = resolveZone(rawPickupZone);
  const destinationResolved = resolveZone(rawDestinationZone);
  const inferredBearing =
    pickupResolved && destinationResolved
      ? bearingDegrees(pickupResolved.point, destinationResolved.point)
      : undefined;
  const explicitHeading =
    headingMatchers.find(({ pattern }) => pattern.test(text))?.heading ?? 'unknown';
  const heading =
    explicitHeading !== 'unknown'
      ? explicitHeading
      : inferredBearing !== undefined
        ? headingFromBearing(inferredBearing)
        : 'unknown';

  const pickupZone = pickupResolved?.label ?? formatZoneLabel(rawPickupZone);
  const destinationZone = destinationResolved?.label ?? formatZoneLabel(rawDestinationZone);
  const corridor = destinationResolved?.corridor ?? pickupResolved?.corridor;
  const confidence = getConfidence({
    pickupResolved,
    destinationResolved,
    pickupZone,
    destinationZone,
    heading,
  });

  const summaryParts: string[] = [];

  if (pickupZone && destinationZone) {
    summaryParts.push(`${pickupZone} -> ${destinationZone}`);
  } else if (destinationZone) {
    summaryParts.push(`Toward ${destinationZone}`);
  } else if (pickupZone) {
    summaryParts.push(`Near ${pickupZone}`);
  }

  if (heading !== 'unknown') {
    summaryParts.push(`${toTitleCase(heading)}bound`);
  }

  if (corridor) {
    summaryParts.push(`${toTitleCase(corridor.replace(/-/g, ' '))} corridor`);
  }

  summaryParts.push(`${confidence} confidence`);

  return {
    heading,
    pickupZone,
    destinationZone,
    pickupResolved,
    destinationResolved,
    corridor,
    bearing: inferredBearing,
    confidence,
    summary: summaryParts.join(' | ') || 'Route unknown',
  };
};
