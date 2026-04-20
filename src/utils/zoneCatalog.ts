import { GeoPoint, ResolvedZone } from '../types';
import { distanceKm } from './geo';

type ZoneDefinition = ResolvedZone & {
  aliases: string[];
};

const zoneCatalog: ZoneDefinition[] = [
  {
    id: 'downtown',
    label: 'Downtown',
    corridor: 'core',
    point: { lat: 43.6487, lng: -79.3817 },
    aliases: ['downtown', 'financial district', 'union station', 'king west', 'bay street'],
  },
  {
    id: 'queen-west',
    label: 'Queen West',
    corridor: 'core',
    point: { lat: 43.6469, lng: -79.4083 },
    aliases: ['queen west', 'queen street west', 'queen st west', 'queen street'],
  },
  {
    id: 'liberty-village',
    label: 'Liberty Village',
    corridor: 'core',
    point: { lat: 43.6394, lng: -79.4217 },
    aliases: ['liberty village', 'exhibition place', 'exhibition'],
  },
  {
    id: 'riverside',
    label: 'Riverside',
    corridor: 'east-core',
    point: { lat: 43.6645, lng: -79.3514 },
    aliases: ['riverside', 'leslieville', 'queen east'],
  },
  {
    id: 'lakeshore',
    label: 'Lakeshore',
    corridor: 'waterfront',
    point: { lat: 43.6369, lng: -79.4073 },
    aliases: ['lakeshore', 'lake shore', 'harbourfront', 'waterfront'],
  },
  {
    id: 'midtown',
    label: 'Midtown',
    corridor: 'north',
    point: { lat: 43.7061, lng: -79.3984 },
    aliases: ['midtown', 'yonge eglinton', 'eglinton', 'yonge and eglinton'],
  },
  {
    id: 'north-york',
    label: 'North York',
    corridor: 'north',
    point: { lat: 43.7615, lng: -79.4111 },
    aliases: ['north york', 'yonge sheppard', 'sheppard', 'yonge and sheppard'],
  },
  {
    id: 'yorkdale',
    label: 'Yorkdale',
    corridor: 'northwest',
    point: { lat: 43.7258, lng: -79.4524 },
    aliases: ['yorkdale', 'yorkdale mall'],
  },
  {
    id: 'airport',
    label: 'Airport',
    corridor: 'airport-west',
    point: { lat: 43.6777, lng: -79.6248 },
    aliases: ['airport', 'pearson', 'pearson airport', 'yyz'],
  },
  {
    id: 'etobicoke',
    label: 'Etobicoke',
    corridor: 'west',
    point: { lat: 43.6205, lng: -79.5132 },
    aliases: ['etobicoke', 'kipling', 'islington'],
  },
  {
    id: 'mississauga',
    label: 'Mississauga',
    corridor: 'west',
    point: { lat: 43.589, lng: -79.6441 },
    aliases: ['mississauga', 'sauga', 'square one'],
  },
  {
    id: 'scarborough',
    label: 'Scarborough',
    corridor: 'east',
    point: { lat: 43.7764, lng: -79.2318 },
    aliases: ['scarborough', 'scarb', 'scarborough town centre'],
  },
  {
    id: 'markham',
    label: 'Markham',
    corridor: 'northeast',
    point: { lat: 43.8561, lng: -79.337 },
    aliases: ['markham', 'downtown markham', 'markham centre'],
  },
];

export const marketZones: ResolvedZone[] = zoneCatalog.map(({ aliases: _aliases, ...zone }) => zone);

export const getZoneById = (id?: string): ResolvedZone | undefined =>
  marketZones.find((zone) => zone.id === id);

export const findNearestZone = (
  point: GeoPoint,
  maxDistanceKm = 8
): { zone: ResolvedZone; distanceKm: number } | undefined => {
  const matches = marketZones
    .map((zone) => ({
      zone,
      distanceKm: distanceKm(point, zone.point),
    }))
    .sort((left, right) => left.distanceKm - right.distanceKm);

  const nearest = matches[0];
  if (!nearest || nearest.distanceKm > maxDistanceKm) return undefined;
  return nearest;
};

const normalizeZoneSearchText = (value: string): string =>
  value
    .toLowerCase()
    .replace(/\bst\b/g, 'street')
    .replace(/\brd\b/g, 'road')
    .replace(/\bave\b/g, 'avenue')
    .replace(/[^a-z0-9 ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const tokenize = (value: string): string[] =>
  normalizeZoneSearchText(value)
    .split(' ')
    .filter((token) => token.length > 1);

const scoreAliasMatch = (input: string, alias: string): number => {
  if (!input) return 0;
  if (input === alias) return 100;
  if (input.includes(alias) || alias.includes(input)) return 88;

  const inputTokens = tokenize(input);
  const aliasTokens = tokenize(alias);

  if (!inputTokens.length || !aliasTokens.length) return 0;

  const overlap = aliasTokens.filter((token) => inputTokens.includes(token)).length;
  const ratio = overlap / Math.max(inputTokens.length, aliasTokens.length);

  if (ratio >= 0.8) return 78;
  if (ratio >= 0.6) return 68;
  if (ratio >= 0.4) return 58;

  return 0;
};

export const resolveZone = (text?: string): ResolvedZone | undefined => {
  if (!text) return undefined;

  const normalized = normalizeZoneSearchText(text);
  if (!normalized) return undefined;

  let bestMatch: { zone: ZoneDefinition; score: number } | undefined;

  zoneCatalog.forEach((zone) => {
    zone.aliases.forEach((alias) => {
      const score = scoreAliasMatch(normalized, normalizeZoneSearchText(alias));
      if (!bestMatch || score > bestMatch.score) {
        bestMatch = { zone, score };
      }
    });
  });

  if (!bestMatch || bestMatch.score < 58) return undefined;

  return {
    id: bestMatch.zone.id,
    label: bestMatch.zone.label,
    corridor: bestMatch.zone.corridor,
    point: bestMatch.zone.point,
  };
};
