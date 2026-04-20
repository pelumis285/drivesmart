import { createServer } from 'node:http';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  authenticateDriver,
  buildAuthConfig,
  issueAccessToken,
  requireAuthenticatedDriver,
} from './auth.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));

loadEnvFiles([
  join(__dirname, '.env.local'),
  join(__dirname, '.env'),
  join(__dirname, '..', '.env.local'),
  join(__dirname, '..', '.env'),
]);

const config = {
  host: process.env.ROUTES_PROXY_HOST || '0.0.0.0',
  port: Number(process.env.ROUTES_PROXY_PORT || 8787),
  googleApiKey: process.env.GOOGLE_MAPS_API_KEY || '',
  timeoutMs: Number(process.env.ROUTES_PROXY_TIMEOUT_MS || 10_000),
  cacheTtlMs: Number(process.env.ROUTES_PROXY_CACHE_TTL_MS || 45_000),
  allowOrigin: process.env.ROUTES_PROXY_ALLOW_ORIGIN || '*',
};

const authConfig = buildAuthConfig(process.env);

if (!authConfig.tokenSecret) {
  console.error('Missing DRIVESMART_AUTH_TOKEN_SECRET. Copy server/.env.example to server/.env and set it.');
  process.exit(1);
}

if (!authConfig.users.length) {
  console.error('Missing driver credentials. Set DRIVESMART_DRIVER_EMAIL and DRIVESMART_DRIVER_PASSWORD_HASH, or DRIVESMART_AUTH_USERS_JSON.');
  process.exit(1);
}

const GOOGLE_ROUTES_URL = 'https://routes.googleapis.com/directions/v2:computeRoutes';
const routeCache = new Map();

const server = createServer(async (req, res) => {
  setCorsHeaders(res);

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  if (req.url === '/health' && req.method === 'GET') {
    sendJson(res, 200, {
      ok: true,
      service: 'drive-smart-routes-proxy',
      provider: 'google-routes',
      now: new Date().toISOString(),
      cacheEntries: routeCache.size,
      authUsers: authConfig.users.length,
      routesReady: Boolean(config.googleApiKey),
    });
    return;
  }

  if (req.url === '/auth/login' && req.method === 'POST') {
    await handleLogin(req, res);
    return;
  }

  if (req.url === '/auth/me' && req.method === 'GET') {
    await handleMe(req, res);
    return;
  }

  if (req.url === '/routes/estimate' && req.method === 'POST') {
    await handleRouteEstimate(req, res);
    return;
  }

  sendJson(res, 404, { error: 'Not found' });
});

server.listen(config.port, config.host, () => {
  console.log(`DriveSmart backend listening on http://${config.host}:${config.port}`);
});

async function handleLogin(req, res) {
  try {
    const body = await readJsonBody(req);
    const email = typeof body.email === 'string' ? body.email : '';
    const password = typeof body.password === 'string' ? body.password : '';
    const driver = authenticateDriver(authConfig, email, password);
    const session = issueAccessToken(authConfig, driver);

    sendJson(res, 200, {
      driver,
      ...session,
    });
  } catch (error) {
    sendHandledError(res, error);
  }
}

async function handleMe(req, res) {
  try {
    const driver = requireAuthenticatedDriver(req, authConfig);

    sendJson(res, 200, {
      driver,
    });
  } catch (error) {
    sendHandledError(res, error);
  }
}

async function handleRouteEstimate(req, res) {
  try {
    if (!config.googleApiKey) {
      const error = new Error('Missing GOOGLE_MAPS_API_KEY on the backend');
      error.statusCode = 503;
      throw error;
    }

    const driver = requireAuthenticatedDriver(req, authConfig);
    const body = await readJsonBody(req);
    const origin = validatePoint('origin', body.origin);
    const pickup = validatePoint('pickup', body.pickup);
    const destination = body.destination ? validatePoint('destination', body.destination) : undefined;
    const options = normalizeOptions(body.options);
    const cacheKey = JSON.stringify({
      driverId: driver.id,
      origin,
      pickup,
      destination,
      options,
    });
    const cached = routeCache.get(cacheKey);

    if (cached && cached.expiresAt > Date.now()) {
      sendJson(res, 200, {
        ...cached.payload,
        cached: true,
      });
      return;
    }

    const [pickupLeg, tripLeg] = await Promise.all([
      computeRoute(origin, pickup, options),
      destination ? computeRoute(pickup, destination, options) : Promise.resolve(undefined),
    ]);

    const payload = {
      provider: 'google-routes',
      cached: false,
      driver: {
        id: driver.id,
        email: driver.email,
      },
      pickupLeg,
      ...(tripLeg
        ? {
            tripLeg,
            totalDistanceMeters: pickupLeg.distanceMeters + tripLeg.distanceMeters,
            totalDurationSeconds: pickupLeg.durationSeconds + tripLeg.durationSeconds,
          }
        : {}),
      routingPreference: options.routingPreference,
    };

    routeCache.set(cacheKey, {
      expiresAt: Date.now() + config.cacheTtlMs,
      payload,
    });

    sendJson(res, 200, payload);
  } catch (error) {
    sendHandledError(res, error);
  }
}

function loadEnvFiles(paths) {
  for (const filePath of paths) {
    if (!existsSync(filePath)) continue;

    const lines = readFileSync(filePath, 'utf8').split(/\r?\n/);

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;

      const separatorIndex = trimmed.indexOf('=');
      if (separatorIndex === -1) continue;

      const key = trimmed.slice(0, separatorIndex).trim();
      const rawValue = trimmed.slice(separatorIndex + 1).trim();
      const value = rawValue.replace(/^['"]|['"]$/g, '');

      if (!process.env[key]) {
        process.env[key] = value;
      }
    }
  }
}

function setCorsHeaders(res) {
  res.setHeader('Access-Control-Allow-Origin', config.allowOrigin);
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
}

function sendJson(res, statusCode, payload) {
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(JSON.stringify(payload));
}

function sendHandledError(res, error) {
  const statusCode =
    typeof error === 'object' && error && 'statusCode' in error
      ? Number(error.statusCode)
      : 500;
  const detail = error instanceof Error ? error.message : 'Unexpected backend failure';

  sendJson(res, statusCode || 500, {
    error: 'Request failed',
    detail,
  });
}

async function readJsonBody(req) {
  const chunks = [];
  let size = 0;

  for await (const chunk of req) {
    size += chunk.length;

    if (size > 64 * 1024) {
      const error = new Error('Request body is too large');
      error.statusCode = 413;
      throw error;
    }

    chunks.push(chunk);
  }

  if (!chunks.length) {
    const error = new Error('Request body is required');
    error.statusCode = 400;
    throw error;
  }

  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    const error = new Error('Request body must be valid JSON');
    error.statusCode = 400;
    throw error;
  }
}

function validatePoint(label, value) {
  if (!value || typeof value !== 'object') {
    const error = new Error(`${label} is required`);
    error.statusCode = 400;
    throw error;
  }

  const lat = Number(value.lat);
  const lng = Number(value.lng);

  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    const error = new Error(`${label} must include numeric lat and lng`);
    error.statusCode = 400;
    throw error;
  }

  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) {
    const error = new Error(`${label} is outside valid latitude/longitude bounds`);
    error.statusCode = 400;
    throw error;
  }

  return {
    lat,
    lng,
    label: typeof value.label === 'string' ? value.label : label,
  };
}

function normalizeOptions(value) {
  const input = value && typeof value === 'object' ? value : {};

  return {
    travelMode: 'DRIVE',
    routingPreference:
      input.routingPreference === 'TRAFFIC_AWARE_OPTIMAL' ||
      input.routingPreference === 'TRAFFIC_UNAWARE'
        ? input.routingPreference
        : 'TRAFFIC_AWARE',
    avoidTolls: Boolean(input.avoidTolls),
    avoidHighways: Boolean(input.avoidHighways),
    avoidFerries: Boolean(input.avoidFerries),
  };
}

async function computeRoute(origin, destination, options) {
  if (pointsMatch(origin, destination)) {
    return {
      distanceMeters: 0,
      durationSeconds: 0,
    };
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), config.timeoutMs);

  try {
    const response = await fetch(GOOGLE_ROUTES_URL, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': config.googleApiKey,
        'X-Goog-FieldMask': 'routes.distanceMeters,routes.duration',
      },
      body: JSON.stringify({
        origin: buildWaypoint(origin),
        destination: buildWaypoint(destination),
        travelMode: options.travelMode,
        routingPreference: options.routingPreference,
        computeAlternativeRoutes: false,
        units: 'METRIC',
        routeModifiers: {
          avoidTolls: options.avoidTolls,
          avoidHighways: options.avoidHighways,
          avoidFerries: options.avoidFerries,
        },
      }),
    });

    if (!response.ok) {
      const text = await response.text();
      const error = new Error(
        summarizeGoogleRoutesError(response.status, text || response.statusText)
      );
      error.statusCode = 502;
      throw error;
    }

    const payload = await response.json();
    const route = payload?.routes?.[0];
    const distanceMeters = Number(route?.distanceMeters);
    const durationSeconds = parseGoogleDurationSeconds(route?.duration);

    if (!Number.isFinite(distanceMeters) || !Number.isFinite(durationSeconds)) {
      const error = new Error('Google Routes response was missing distance or duration');
      error.statusCode = 502;
      throw error;
    }

    return {
      distanceMeters: Math.round(distanceMeters),
      durationSeconds: Math.round(durationSeconds),
    };
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') {
      const timeoutError = new Error('Google Routes request timed out');
      timeoutError.statusCode = 504;
      throw timeoutError;
    }

    throw error;
  } finally {
    clearTimeout(timeoutId);
  }
}

function buildWaypoint(point) {
  return {
    location: {
      latLng: {
        latitude: point.lat,
        longitude: point.lng,
      },
    },
  };
}

function pointsMatch(left, right) {
  const epsilon = 1e-6;
  return (
    Math.abs(Number(left?.lat) - Number(right?.lat)) <= epsilon &&
    Math.abs(Number(left?.lng) - Number(right?.lng)) <= epsilon
  );
}

function summarizeGoogleRoutesError(status, rawText) {
  const fallback = `Google Routes ${status}: ${rawText}`;
  const text = String(rawText || '').trim();

  if (!text) {
    return fallback;
  }

  let payload;
  try {
    payload = JSON.parse(text);
  } catch {
    payload = undefined;
  }

  const googleError = payload?.error;
  const message = typeof googleError?.message === 'string' ? googleError.message : '';
  const statusText = typeof googleError?.status === 'string' ? googleError.status : '';
  const details = Array.isArray(googleError?.details) ? googleError.details : [];
  const reason =
    typeof details[0]?.reason === 'string'
      ? details[0].reason
      : typeof details[1]?.reason === 'string'
        ? details[1].reason
        : '';
  const ipMatch = text.match(
    /Original(?:ing)? IP address of the call \(([0-9a-fA-F:.]+)\)/
  );
  const blockedIp = ipMatch?.[1];

  if (
    reason === 'API_KEY_IP_ADDRESS_BLOCKED' ||
    message.includes('IP address restriction')
  ) {
    return blockedIp
      ? `Google Routes blocked this backend IP (${blockedIp}). Add it to your API key IP restrictions in Google Cloud, or use a separate dev key.`
      : 'Google Routes blocked this backend IP. Add your current public backend IP to the API key IP restrictions in Google Cloud, or use a separate dev key.';
  }

  if (statusText === 'PERMISSION_DENIED' && message) {
    return `Google Routes permission denied: ${message}`;
  }

  if (message) {
    return `Google Routes ${status}: ${message}`;
  }

  return fallback;
}

function parseGoogleDurationSeconds(value) {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value !== 'string') return NaN;

  const match = value.match(/(-?\d+(?:\.\d+)?)s$/);
  return match ? Number(match[1]) : NaN;
}
