import type { Request, Response, NextFunction } from 'express';
import { getAuth } from 'firebase-admin/auth';
import type { Firestore } from 'firebase-admin/firestore';

export type Role = 'ADMIN' | 'SELLER' | 'BUYER';

export interface AuthedRequest extends Request {
  user?: { uid: string; email?: string; role: Role };
}

/**
 * Comma-separated list of emails that are always treated as ADMIN.
 * Handy for bootstrapping the very first admin before any role is set in Firestore.
 */
const ADMIN_EMAILS = (process.env.ADMIN_EMAILS || '')
  .split(',')
  .map(e => e.trim().toLowerCase())
  .filter(Boolean);

async function resolveRole(db: Firestore, uid: string, email?: string, emailVerified?: boolean): Promise<Role> {
  if (email && emailVerified && ADMIN_EMAILS.includes(email.toLowerCase())) return 'ADMIN';
  try {
    const snap = await db.collection('users').doc(uid).get();
    const role = snap.data()?.role;
    if (role === 'ADMIN' || role === 'SELLER') return role;
  } catch (e) {
    console.error('Role lookup failed:', e);
  }
  return 'BUYER';
}

/** Verifies the Firebase ID token in `Authorization: Bearer <token>`. */
export function requireAuth(db: Firestore) {
  return async (req: AuthedRequest, res: Response, next: NextFunction) => {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : null;
    if (!token) return res.status(401).json({ error: 'Sign in required' });
    try {
      const decoded = await getAuth().verifyIdToken(token);
      const role = await resolveRole(db, decoded.uid, decoded.email, decoded.email_verified);
      req.user = { uid: decoded.uid, email: decoded.email, role };
      next();
    } catch {
      res.status(401).json({ error: 'Invalid or expired session' });
    }
  };
}

/** Must run after requireAuth. */
export function requireRole(...roles: Role[]) {
  return (req: AuthedRequest, res: Response, next: NextFunction) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({ error: 'You do not have access to this action' });
    }
    next();
  };
}

/**
 * Small in-memory fixed-window rate limiter (per IP + route).
 * Good enough for a single instance; swap for Redis if you scale out.
 */
export function rateLimit({ windowMs, max }: { windowMs: number; max: number }) {
  const hits = new Map<string, { count: number; resetAt: number }>();
  setInterval(() => {
    const now = Date.now();
    for (const [k, v] of hits) if (v.resetAt <= now) hits.delete(k);
  }, windowMs).unref();

  return (req: Request, res: Response, next: NextFunction) => {
    const key = `${req.ip}:${req.baseUrl}${req.path}`;
    const now = Date.now();
    const entry = hits.get(key);
    if (!entry || entry.resetAt <= now) {
      hits.set(key, { count: 1, resetAt: now + windowMs });
      return next();
    }
    entry.count++;
    if (entry.count > max) {
      res.setHeader('Retry-After', Math.ceil((entry.resetAt - now) / 1000));
      return res.status(429).json({ error: 'Too many requests, please slow down' });
    }
    next();
  };
}

/** Basic security headers without pulling in another dependency. */
export function securityHeaders(_req: Request, res: Response, next: NextFunction) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  next();
}

/** Trim and cap untrusted text before it goes into an AI prompt. */
export function cleanText(value: unknown, maxLen = 500): string {
  if (typeof value !== 'string') return '';
  return value.replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, maxLen);
}

/** Sends a safe error to the client and logs the real one. */
export function sendError(res: Response, error: any, status = 500) {
  console.error(error?.response?.data || error);
  const message = status >= 500 ? 'Something went wrong. Please try again.' : (error?.message || 'Bad request');
  res.status(status).json({ error: message });
}
