import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { get, nowIso, run } from './db';
import type { UserRow } from './models';

const SESSION_DAYS = 14;

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [salt, expectedHex] = stored.split(':');
  if (!salt || !expectedHex) return false;
  const expected = Buffer.from(expectedHex, 'hex');
  const actual = crypto.scryptSync(password, salt, expected.length);
  return expected.length === actual.length && crypto.timingSafeEqual(expected, actual);
}

export function createSession(userId: number): string {
  const token = crypto.randomBytes(32).toString('hex');
  const created = new Date();
  const expires = new Date(created.getTime() + SESSION_DAYS * 24 * 60 * 60 * 1000);
  run('INSERT INTO sessions (token, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)', [
    token,
    userId,
    created.toISOString(),
    expires.toISOString(),
  ]);
  return token;
}

export function destroySession(token: string): void {
  run('DELETE FROM sessions WHERE token = ?', [token]);
}

function readBearer(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  const token = header.slice(7).trim();
  return token || null;
}

export function optionalAuth(req: Request, _res: Response, next: NextFunction): void {
  const token = readBearer(req);
  if (token) {
    const session = get<{ user_id: number; expires_at: string }>(
      'SELECT user_id, expires_at FROM sessions WHERE token = ?',
      [token],
    );
    if (session && new Date(session.expires_at).getTime() > Date.now()) {
      const user = get<UserRow>('SELECT * FROM users WHERE id = ?', [session.user_id]);
      if (user) {
        req.authUser = user;
        req.authToken = token;
      }
    } else if (session) {
      run('DELETE FROM sessions WHERE token = ?', [token]);
    }
  }
  next();
}

export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  if (!req.authUser) {
    res.status(401).json({ error: 'برای ادامه باید وارد حساب کاربری خود شوید.' });
    return;
  }
  next();
}

export function requireStudent(req: Request, res: Response, next: NextFunction): void {
  if (!req.authUser) {
    res.status(401).json({ error: 'برای ادامه باید وارد حساب کاربری خود شوید.' });
    return;
  }
  if (req.authUser.role !== 'student') {
    res.status(403).json({ error: 'این بخش فقط برای هنرجویان در دسترس است.' });
    return;
  }
  next();
}

export function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  if (!req.authUser) {
    res.status(401).json({ error: 'برای دسترسی به پنل مدیریت باید وارد شوید.' });
    return;
  }
  if (req.authUser.role !== 'admin') {
    res.status(403).json({ error: 'دسترسی به این بخش فقط برای مدیر سامانه مجاز است.' });
    return;
  }
  next();
}

export function cleanupSessions(): void {
  run('DELETE FROM sessions WHERE expires_at <= ?', [nowIso()]);
}
