import { createHmac, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';

const TOKEN_ALGORITHM = 'HS256';
const TOKEN_TYPE = 'JWT';

export function buildAuthConfig(env) {
  return {
    tokenSecret: env.DRIVESMART_AUTH_TOKEN_SECRET || '',
    accessTokenTtlSec: Number(env.DRIVESMART_AUTH_TOKEN_TTL_SEC || 8 * 60 * 60),
    users: loadUsers(env),
  };
}

export function issueAccessToken(authConfig, user) {
  const issuedAtSec = Math.floor(Date.now() / 1000);
  const expiresAtSec = issuedAtSec + authConfig.accessTokenTtlSec;
  const payload = {
    sub: user.id,
    email: user.email,
    name: user.name,
    role: 'driver',
    iat: issuedAtSec,
    exp: expiresAtSec,
  };

  return {
    accessToken: signPayload(payload, authConfig.tokenSecret),
    expiresAt: new Date(expiresAtSec * 1000).toISOString(),
  };
}

export function verifyAccessToken(authConfig, token) {
  if (!authConfig.tokenSecret) {
    throw new Error('Missing DRIVESMART_AUTH_TOKEN_SECRET');
  }

  if (!token) {
    const error = new Error('Missing access token');
    error.statusCode = 401;
    throw error;
  }

  const segments = token.split('.');
  if (segments.length !== 3) {
    const error = new Error('Invalid access token format');
    error.statusCode = 401;
    throw error;
  }

  const [headerSegment, payloadSegment, signatureSegment] = segments;
  const signingInput = `${headerSegment}.${payloadSegment}`;
  const expectedSignature = signSegment(signingInput, authConfig.tokenSecret);

  if (!secureCompare(signatureSegment, expectedSignature)) {
    const error = new Error('Invalid access token signature');
    error.statusCode = 401;
    throw error;
  }

  let payload;

  try {
    payload = JSON.parse(fromBase64Url(payloadSegment));
  } catch {
    const error = new Error('Access token payload is malformed');
    error.statusCode = 401;
    throw error;
  }

  if (typeof payload.exp !== 'number' || payload.exp * 1000 <= Date.now()) {
    const error = new Error('Access token has expired');
    error.statusCode = 401;
    throw error;
  }

  return payload;
}

export function requireAuthenticatedDriver(req, authConfig) {
  const authHeader = req.headers.authorization || '';
  const bearerToken = authHeader.startsWith('Bearer ')
    ? authHeader.slice('Bearer '.length).trim()
    : '';
  const payload = verifyAccessToken(authConfig, bearerToken);

  return {
    id: String(payload.sub),
    email: String(payload.email),
    name: String(payload.name),
    role: String(payload.role),
  };
}

export function authenticateDriver(authConfig, email, password) {
  const normalizedEmail = normalizeEmail(email);
  const user = authConfig.users.find((entry) => entry.email === normalizedEmail);

  if (!user || !verifyPassword(password, user.passwordHash)) {
    const error = new Error('Incorrect email or password');
    error.statusCode = 401;
    throw error;
  }

  return {
    id: user.id,
    email: user.email,
    name: user.name,
  };
}

export function createPasswordHash(password) {
  const salt = randomBytes(16).toString('hex');
  const derivedKey = scryptSync(password, salt, 64).toString('hex');
  return `scrypt:${salt}:${derivedKey}`;
}

export function verifyPassword(password, passwordHash) {
  if (!passwordHash || typeof passwordHash !== 'string') return false;

  const [scheme, salt, storedHash] = passwordHash.split(':');
  if (scheme !== 'scrypt' || !salt || !storedHash) return false;

  const candidateHash = scryptSync(password || '', salt, 64).toString('hex');
  return secureCompare(candidateHash, storedHash);
}

function loadUsers(env) {
  if (env.DRIVESMART_AUTH_USERS_JSON) {
    const parsed = JSON.parse(env.DRIVESMART_AUTH_USERS_JSON);
    if (!Array.isArray(parsed)) {
      throw new Error('DRIVESMART_AUTH_USERS_JSON must be an array of users');
    }

    return parsed.map(normalizeUserRecord);
  }

  const email = env.DRIVESMART_DRIVER_EMAIL || '';
  const passwordHash = env.DRIVESMART_DRIVER_PASSWORD_HASH || '';

  if (!email || !passwordHash) {
    return [];
  }

  return [
    normalizeUserRecord({
      id: env.DRIVESMART_DRIVER_ID || 'driver-demo',
      name: env.DRIVESMART_DRIVER_NAME || 'DriveSmart Driver',
      email,
      passwordHash,
    }),
  ];
}

function normalizeUserRecord(value) {
  if (!value || typeof value !== 'object') {
    throw new Error('Auth user records must be objects');
  }

  return {
    id: String(value.id || `driver-${normalizeEmail(value.email || '')}`),
    name: String(value.name || 'DriveSmart Driver'),
    email: normalizeEmail(value.email || ''),
    passwordHash: String(value.passwordHash || ''),
  };
}

function normalizeEmail(email) {
  return String(email || '').trim().toLowerCase();
}

function signPayload(payload, secret) {
  const headerSegment = toBase64Url(
    JSON.stringify({
      alg: TOKEN_ALGORITHM,
      typ: TOKEN_TYPE,
    })
  );
  const payloadSegment = toBase64Url(JSON.stringify(payload));
  const signingInput = `${headerSegment}.${payloadSegment}`;
  const signatureSegment = signSegment(signingInput, secret);
  return `${signingInput}.${signatureSegment}`;
}

function signSegment(signingInput, secret) {
  return toBase64Url(
    createHmac('sha256', secret).update(signingInput).digest()
  );
}

function secureCompare(left, right) {
  const leftBuffer = Buffer.from(String(left));
  const rightBuffer = Buffer.from(String(right));
  if (leftBuffer.length !== rightBuffer.length) return false;
  return timingSafeEqual(leftBuffer, rightBuffer);
}

function toBase64Url(value) {
  const buffer = Buffer.isBuffer(value) ? value : Buffer.from(String(value), 'utf8');
  return buffer
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

function fromBase64Url(value) {
  const normalized = String(value).replace(/-/g, '+').replace(/_/g, '/');
  const padding = normalized.length % 4 === 0 ? '' : '='.repeat(4 - (normalized.length % 4));
  return Buffer.from(`${normalized}${padding}`, 'base64').toString('utf8');
}
