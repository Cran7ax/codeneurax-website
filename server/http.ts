import type { VercelRequest, VercelResponse } from '@vercel/node';
import { ensureLocalEnvLoaded } from './env.js';

function firstHeader(value: string | string[] | undefined): string {
  if (Array.isArray(value)) return value[0] ?? '';
  return value ?? '';
}

export function getClientIp(req: VercelRequest): string {
  const vercelForwarded = firstHeader(req.headers['x-vercel-forwarded-for']);
  if (vercelForwarded) {
    const first = vercelForwarded.split(',')[0]?.trim();
    if (first) return first;
  }
  const xff = firstHeader(req.headers['x-forwarded-for']);
  if (xff) {
    const first = xff.split(',')[0]?.trim();
    if (first) return first;
  }
  const realIp = firstHeader(req.headers['x-real-ip']).trim();
  if (realIp) return realIp;
  return req.socket?.remoteAddress || 'unknown';
}

export function getUserAgentSummary(req: VercelRequest): string {
  return firstHeader(req.headers['user-agent']).slice(0, 240);
}

export function setSecurityHeaders(res: VercelResponse, isAdmin = true): void {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  if (isAdmin) {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  }
}

export function validateCsrfAndOrigin(req: VercelRequest, res: VercelResponse): boolean {
  ensureLocalEnvLoaded();
  const method = (req.method || 'GET').toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
    return true;
  }

  const csrfHeader = firstHeader(req.headers['x-cnx-requested-with']).trim();
  if (csrfHeader !== 'fetch') {
    res.status(403).json({ error: 'Missing required CSRF verification header.' });
    return false;
  }

  const originHeader = firstHeader(req.headers.origin).trim();
  const refererHeader = firstHeader(req.headers.referer).trim();
  const candidate = originHeader || refererHeader;
  if (!candidate) {
    res.status(403).json({ error: 'Origin verification failed.' });
    return false;
  }

  let candidateUrl: URL;
  try {
    candidateUrl = new URL(candidate);
  } catch {
    res.status(403).json({ error: 'Invalid request origin.' });
    return false;
  }

  const candidateOrigin = candidateUrl.origin.toLowerCase();
  const candidateHost = candidateUrl.host.toLowerCase();
  const candidateHostname = candidateUrl.hostname.toLowerCase();

  const reqHostRaw = (
    firstHeader(req.headers['x-forwarded-host']).trim() ||
    firstHeader(req.headers.host).trim()
  )
    .split(',')[0]
    ?.trim()
    .toLowerCase() || '';

  const reqHost = reqHostRaw.replace(/:(80|443)$/, '');
  const requireHttps = isHttpsRequest(req);

  const sameHost =
    reqHost !== '' &&
    candidateHost === reqHost &&
    (!requireHttps || candidateUrl.protocol === 'https:');

  const configuredOrigins = (process.env.ALLOWED_ORIGIN || '')
    .split(',')
    .map((entry) => entry.trim().replace(/\/+$/, ''))
    .filter(Boolean);

  const matchesConfiguredOrigin = configuredOrigins.some((entry) => {
    try {
      const parsed = new URL(entry);
      return candidateOrigin === parsed.origin.toLowerCase();
    } catch {
      const hostOnly = entry.replace(/^https?:\/\//i, '').split('/')[0]?.toLowerCase() || '';
      return hostOnly !== '' && (candidateHost === hostOnly || candidateHostname === hostOnly);
    }
  });

  if (!sameHost && !matchesConfiguredOrigin) {
    res.status(403).json({ error: 'Cross-origin request rejected.' });
    return false;
  }

  return true;
}

export function parseCookies(req: VercelRequest): Record<string, string> {
  const header = firstHeader(req.headers.cookie);
  if (!header) return {};

  const out: Record<string, string> = {};
  for (const part of header.split(';')) {
    const eqIdx = part.indexOf('=');
    if (eqIdx <= 0) continue;
    const key = part.slice(0, eqIdx).trim();
    const val = part.slice(eqIdx + 1).trim();
    if (key) out[key] = val;
  }
  return out;
}

function isHttpsRequest(req: VercelRequest): boolean {
  const proto =
    firstHeader(req.headers['x-forwarded-proto']).split(',')[0]?.trim().toLowerCase() || '';
  const reqHostRaw = (
    firstHeader(req.headers['x-forwarded-host']).trim() ||
    firstHeader(req.headers.host).trim()
  )
    .split(',')[0]
    ?.trim()
    .toLowerCase() || '';
  const reqHostname = reqHostRaw.split(':')[0] || '';
  const isLocalHost = reqHostname === 'localhost' || reqHostname === '127.0.0.1';

  if (isLocalHost && proto !== 'https') {
    return false;
  }
  return true;
}

export function buildSessionCookie(
  name: string,
  token: string,
  req: VercelRequest,
  maxAgeSeconds = 28800,
): string {
  const parts = [
    `${name}=${token}`,
    'HttpOnly',
    'Path=/',
    'SameSite=Strict',
    `Max-Age=${maxAgeSeconds}`,
  ];
  if (isHttpsRequest(req)) {
    parts.push('Secure');
  }
  return parts.join('; ');
}

export function buildClearSessionCookie(name: string, req: VercelRequest): string {
  const parts = [`${name}=`, 'HttpOnly', 'Path=/', 'SameSite=Strict', 'Max-Age=0'];
  if (isHttpsRequest(req)) {
    parts.push('Secure');
  }
  return parts.join('; ');
}

export function readJsonBody(req: VercelRequest): unknown {
  if (req.body === undefined || req.body === null) return {};
  if (typeof req.body === 'string') {
    try {
      return JSON.parse(req.body);
    } catch {
      return {};
    }
  }
  if (Buffer.isBuffer(req.body)) {
    try {
      return JSON.parse(req.body.toString('utf8'));
    } catch {
      return {};
    }
  }
  return req.body;
}

export function sendMethodNotAllowed(res: VercelResponse, allowed: string[]): void {
  res.setHeader('Allow', allowed.join(', '));
  res.status(405).json({ error: `Method not allowed. Allowed: ${allowed.join(', ')}` });
}

export function csvEscape(value: unknown): string {
  const raw = String(value ?? '').replace(/\r?\n/g, ' ');
  const safe = /^(?:[=+\-@\t\r]|\s+[=+\-@])/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function withErrorBoundary(
  fn: (req: VercelRequest, res: VercelResponse) => Promise<void>,
  isAdmin = true,
): (req: VercelRequest, res: VercelResponse) => Promise<void> {
  return async (req, res) => {
    try {
      await fn(req, res);
    } catch (err) {
      console.error(
        '[CNX API error]',
        err instanceof Error ? err.message : 'Unexpected server error',
      );
      if (!res.headersSent) {
        setSecurityHeaders(res, isAdmin);
        res.status(500).json({ error: 'An internal server error occurred.' });
      }
    }
  };
}
