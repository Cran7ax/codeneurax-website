import { createHash, createHmac, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { ensureLocalEnvLoaded } from './env.js';

const SCRYPT_N = 16384;
const SCRYPT_R = 8;
const SCRYPT_P = 1;
const KEY_LENGTH = 64;

// Constant-time dummy digest used when user lookup misses or account is disabled
export const DUMMY_PASSWORD_HASH =
  'scrypt$16384$8$1$000102030405060708090a0b0c0d0e0f$' + '00'.repeat(KEY_LENGTH);

export function normalizeAdminName(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, ' ');
}

function deriveScrypt(
  password: string,
  salt: Buffer,
  n: number,
  r: number,
  p: number,
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(
      password,
      salt,
      KEY_LENGTH,
      { N: n, r, p, maxmem: 32 * 1024 * 1024 },
      (err, derivedKey) => {
        if (err) reject(err);
        else resolve(derivedKey);
      },
    );
  });
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const derived = await deriveScrypt(password, salt, SCRYPT_N, SCRYPT_R, SCRYPT_P);
  return `scrypt$${SCRYPT_N}$${SCRYPT_R}$${SCRYPT_P}$${salt.toString('hex')}$${derived.toString('hex')}`;
}

export async function verifyPassword(
  password: string,
  storedHash: string,
): Promise<boolean> {
  const parts = storedHash.split('$');
  if (parts.length !== 6 || parts[0] !== 'scrypt') {
    await deriveScrypt(password, randomBytes(16), SCRYPT_N, SCRYPT_R, SCRYPT_P);
    return false;
  }

  const n = Number.parseInt(parts[1], 10);
  const r = Number.parseInt(parts[2], 10);
  const p = Number.parseInt(parts[3], 10);
  const saltHex = parts[4];
  const expectedHex = parts[5];

  if (
    !Number.isFinite(n) ||
    !Number.isFinite(r) ||
    !Number.isFinite(p) ||
    !saltHex ||
    !expectedHex
  ) {
    return false;
  }

  const salt = Buffer.from(saltHex, 'hex');
  const expected = Buffer.from(expectedHex, 'hex');
  if (salt.length === 0 || expected.length !== KEY_LENGTH) {
    return false;
  }

  const derived = await deriveScrypt(password, salt, n, r, p);
  if (derived.length !== expected.length) {
    return false;
  }

  return timingSafeEqual(derived, expected);
}

export function generateSessionToken(): string {
  return randomBytes(32).toString('hex');
}

export function hashSessionToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

function getServerSalt(): string {
  ensureLocalEnvLoaded();
  const configuredSalt = process.env.IP_HASH_SALT?.trim();
  const isProd =
    process.env.VERCEL_ENV === 'production' || process.env.NODE_ENV === 'production';
  if (!configuredSalt && isProd) {
    throw new Error('Missing IP_HASH_SALT environment variable in production.');
  }
  if (!configuredSalt) {
    const g = globalThis as { __cnxWarnedDefaultIpSalt?: boolean };
    if (!g.__cnxWarnedDefaultIpSalt) {
      g.__cnxWarnedDefaultIpSalt = true;
      console.warn(
        '[CNX security] IP_HASH_SALT is not set; using development fallback salt.',
      );
    }
  }
  return configuredSalt || 'cnx-default-ip-salt';
}

export function hashIpKey(raw: string): string {
  const salt = getServerSalt();
  return createHash('sha256').update(`${raw}${salt}`).digest('hex');
}

export function signAmbassadorReceiptToken(
  applicationId: string,
  emailNormalized: string,
): string {
  const secret = getServerSalt();
  return createHmac('sha256', secret)
    .update(`cnx-amb-status:v1:${applicationId}:${emailNormalized.trim().toLowerCase()}`)
    .digest('hex');
}

export function verifyAmbassadorReceiptToken(
  applicationId: string,
  emailNormalized: string,
  token: string,
): boolean {
  if (!/^[a-f0-9]{64}$/i.test(token)) return false;
  const expected = signAmbassadorReceiptToken(applicationId, emailNormalized);
  const actualBuf = Buffer.from(token.toLowerCase(), 'utf8');
  const expectedBuf = Buffer.from(expected, 'utf8');
  if (actualBuf.length !== expectedBuf.length) return false;
  return timingSafeEqual(actualBuf, expectedBuf);
}
