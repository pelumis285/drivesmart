export type RoutesApiMode = 'disabled' | 'proxy' | 'direct';

export type RoutesApiConfig = {
  mode: RoutesApiMode;
  proxyUrl: string;
  googleApiKey: string;
  timeoutMs: number;
  maxTrackedOffers: number;
  avoidTolls: boolean;
  avoidHighways: boolean;
  avoidFerries: boolean;
  routingPreference: 'TRAFFIC_AWARE' | 'TRAFFIC_AWARE_OPTIMAL' | 'TRAFFIC_UNAWARE';
};

export const routesApiConfig: RoutesApiConfig = {
  // Android emulator note: 10.0.2.2 maps back to your host machine's 127.0.0.1.
  // Replace this with your LAN IP when testing on a physical device.
  mode: 'proxy',
  proxyUrl: 'http://10.0.2.2:8787/routes/estimate',

  // Dev-only fallback for direct mobile calls if you explicitly choose mode: 'direct'.
  googleApiKey: '',

  timeoutMs: 8_000,
  maxTrackedOffers: 4,
  avoidTolls: false,
  avoidHighways: false,
  avoidFerries: false,
  routingPreference: 'TRAFFIC_AWARE',
};

export const routesApiModeLabel = (mode: RoutesApiMode): string => {
  switch (mode) {
    case 'proxy':
      return 'Secure proxy';
    case 'direct':
      return 'Direct Google call';
    default:
      return 'Disabled';
  }
};

export const getBackendBaseUrl = (): string => {
  const trimmed = routesApiConfig.proxyUrl.trim();
  return trimmed.replace(/\/routes\/estimate\/?$/, '');
};
