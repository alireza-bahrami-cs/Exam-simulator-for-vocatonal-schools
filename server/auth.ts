import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { getDb, hashOpaqueToken, mutateDb, type UserRecord } from './store';

const SESSION_DAYS = 14;
const DEVICE_COOKIE_DAYS = 365 * 2;
export const SESSION_COOKIE_NAME = 'pya_session';
export const DEVICE_COOKIE_NAME = 'pya_device_id';

export interface AuthenticatedRequest extends Request {
  authUser?: UserRecord;
  authToken?: string;
  deviceId?: string | null;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [salt, expectedHex] = stored.split(':');
  if (!salt || !expectedHex) return false;
  try {
    const expected = Buffer.from(expectedHex, 'hex');
    const actual = crypto.scryptSync(password, salt, expected.length);
    return expected.length === actual.length && crypto.timingSafeEqual(expected, actual);
  } catch {
    return false;
  }
}

/** Safe constant-time string comparison using SHA-256 digests so UTF-8 byte lengths never throw RangeError. */
export function safeEqualStrings(a: string, b: string): boolean {
  const ha = crypto.createHash('sha256').update(String(a), 'utf8').digest();
  const hb = crypto.createHash('sha256').update(String(b), 'utf8').digest();
  return crypto.timingSafeEqual(ha, hb);
}

export function hashDeviceId(deviceId: string): string {
  return hashOpaqueToken(`device:${deviceId}`);
}

export function createSessionToken(userId: string): string {
  const token = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashOpaqueToken(token);
  const now = Date.now();
  const expiresAt = new Date(now + SESSION_DAYS * 24 * 60 * 60 * 1000).toISOString();
  mutateDb((db) => {
    for (const [k, s] of Object.entries(db.sessions)) {
      if (new Date(s.expiresAt).getTime() <= now) {
        delete db.sessions[k];
      }
    }
    db.sessions[tokenHash] = {
      userId,
      createdAt: new Date(now).toISOString(),
      expiresAt,
    };
  });
  return token;
}

export function destroySessionToken(token: string): void {
  const tokenHash = hashOpaqueToken(token);
  mutateDb((db) => {
    delete db.sessions[tokenHash];
    delete db.sessions[token]; // clean legacy plaintext session if any
  });
}

function parseCookies(header?: string): Record<string, string> {
  if (!header) return {};
  const result: Record<string, string> = {};
  header.split(';').forEach((pair) => {
    const idx = pair.indexOf('=');
    if (idx === -1) return;
    const key = pair.slice(0, idx).trim();
    const val = pair.slice(idx + 1).trim();
    try {
      result[key] = decodeURIComponent(val);
    } catch {
      result[key] = val;
    }
  });
  return result;
}

export function readRequestToken(req: Request): { token: string | null; viaCookie: boolean } {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const t = authHeader.slice(7).trim();
    if (t) return { token: t, viaCookie: false };
  }
  const cookies = parseCookies(req.headers.cookie);
  const c = cookies[SESSION_COOKIE_NAME];
  if (c) return { token: c, viaCookie: true };
  return { token: null, viaCookie: false };
}

export function readRequestDeviceId(req: Request): string | null {
  const headerId = req.headers['x-device-id'];
  if (typeof headerId === 'string' && /^[a-zA-Z0-9_-]{16,128}$/.test(headerId.trim())) {
    return headerId.trim();
  }
  const cookies = parseCookies(req.headers.cookie);
  const c = cookies[DEVICE_COOKIE_NAME];
  if (c && /^[a-zA-Z0-9_-]{16,128}$/.test(c.trim())) {
    return c.trim();
  }
  return null;
}

function buildCookieString(req: Request, name: string, value: string, maxAgeSeconds: number): string {
  const proto = String(req.headers['x-forwarded-proto'] || req.protocol || 'http');
  const isHttps = proto.includes('https');
  return [
    `${name}=${encodeURIComponent(value)}`,
    'Path=/',
    `Max-Age=${maxAgeSeconds}`,
    'HttpOnly',
    ...(isHttps ? ['Secure', 'SameSite=None', 'Partitioned'] : ['SameSite=Lax']),
  ].join('; ');
}

function appendSetCookie(res: Response, cookieValue: string) {
  const prev = res.getHeader('Set-Cookie');
  if (!prev) {
    res.setHeader('Set-Cookie', cookieValue);
  } else if (Array.isArray(prev)) {
    res.setHeader('Set-Cookie', [...prev.map(String), cookieValue]);
  } else {
    res.setHeader('Set-Cookie', [String(prev), cookieValue]);
  }
}

export function setSessionCookie(req: Request, res: Response, token: string): void {
  appendSetCookie(res, buildCookieString(req, SESSION_COOKIE_NAME, token, SESSION_DAYS * 24 * 60 * 60));
}

export function setDeviceCookie(req: Request, res: Response, deviceId: string): void {
  appendSetCookie(
    res,
    buildCookieString(req, DEVICE_COOKIE_NAME, deviceId, DEVICE_COOKIE_DAYS * 24 * 60 * 60),
  );
}

export function clearSessionCookie(req: Request, res: Response): void {
  appendSetCookie(res, buildCookieString(req, SESSION_COOKIE_NAME, '', 0));
}

/** Verifies Origin matching Host or X-Requested-With on cookie-authenticated state-changing requests. */
export function verifyCsrfForCookies(req: Request, res: Response, next: NextFunction): void {
  const method = req.method.toUpperCase();
  if (['GET', 'HEAD', 'OPTIONS'].includes(method)) {
    next();
    return;
  }
  const { viaCookie } = readRequestToken(req);
  if (!viaCookie) {
    next();
    return;
  }
  const origin = req.headers.origin;
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || '');
  if (origin && host) {
    try {
      const originHost = new URL(origin).host;
      if (originHost === host) {
        next();
        return;
      }
    } catch {
      // fall through
    }
  }
  if (req.headers['x-requested-with'] === 'XMLHttpRequest') {
    next();
    return;
  }
  res.status(403).json({ error: 'درخواست نامعتبر است.' });
}

export function attachAuth(req: AuthenticatedRequest, _res: Response, next: NextFunction): void {
  req.deviceId = readRequestDeviceId(req);
  const { token } = readRequestToken(req);
  const db = getDb();
  if (token) {
    const tokenHash = hashOpaqueToken(token);
    const session = db.sessions[tokenHash] ?? db.sessions[token];
    if (session && new Date(session.expiresAt).getTime() > Date.now()) {
      const user = db.users.find((u) => u.id === session.userId);
      if (user) {
        req.authUser = user;
        req.authToken = token;
      }
    }
  }
  // Automatic recovery from bound Device ID if cookie/token is missing for a locked student
  if (!req.authUser && req.deviceId) {
    const dHash = hashDeviceId(req.deviceId);
    const bound = db.users.find((u) => u.role === 'student' && !u.isGuest && u.deviceIdHash === dHash);
    if (bound) {
      req.authUser = bound;
    }
  }
  next();
}

export function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  if (!req.authUser) {
    res.status(401).json({ error: 'برای ادامه لطفاً وارد حساب خود شوید.' });
    return;
  }
  next();
}

export function requireAdmin(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  if (!req.authUser || req.authUser.role !== 'admin') {
    res.status(403).json({ error: 'دسترسی به این بخش فقط برای مدیر سامانه مجاز است.' });
    return;
  }
  next();
}

export function isAdminEnvPasscodeConfigured(): boolean {
  return Boolean(process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim().length > 0);
}

export function hasAdminAccountClaimed(): boolean {
  return getDb().users.some((u) => u.role === 'admin' && Boolean(u.passwordHash));
}

// Lightweight in-memory rate limiter suitable for low-resource Node.js hosts
const rateBuckets = new Map<string, { count: number; resetAt: number }>();

export function createRateLimiter(opts: { windowMs: number; max: number; keyPrefix: string }) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const now = Date.now();
    // Periodic cleanup to keep memory tiny
    if (rateBuckets.size > 1000) {
      for (const [k, v] of rateBuckets) {
        if (v.resetAt <= now) rateBuckets.delete(k);
      }
    }
    const clientKey = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'local')
      .split(',')[0]
      .trim();
    const bucketKey = `${opts.keyPrefix}:${clientKey}`;
    const current = rateBuckets.get(bucketKey);
    if (!current || current.resetAt <= now) {
      rateBuckets.set(bucketKey, { count: 1, resetAt: now + opts.windowMs });
      next();
      return;
    }
    if (current.count >= opts.max) {
      res.status(429).json({ error: 'تعداد درخواست‌ها زیاد است. لطفاً کمی بعد دوباره تلاش کنید.' });
      return;
    }
    current.count += 1;
    next();
  };
}
