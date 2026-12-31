import { createHash, randomBytes } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { z } from 'zod';
import type { UserDto } from '@auction/contracts';
import { DomainError, zodToDomainError } from './errors';

export interface RequestWithUser extends Request {
  user?: UserDto | null;
  requestId?: string;
}

export function parseWith<T>(schema: z.ZodType<T>, input: unknown): T {
  const parsed = schema.safeParse(input);
  if (!parsed.success) throw zodToDomainError(parsed.error);
  return parsed.data;
}

/** Parse a positive whole-number page query value. Bad or missing values fall back to the default. */
export function parsePage(value: unknown, fallback = 1): number {
  const n = Number(value);
  return Number.isFinite(n) && n >= 1 ? Math.min(Math.trunc(n), 1_000_000) : fallback;
}

export function requireUser(req: RequestWithUser): UserDto {
  if (!req.user) throw new DomainError('UNAUTHENTICATED', 401, 'Please sign in to continue.');
  return req.user;
}

export function requireRole(req: RequestWithUser, ...roles: UserDto['role'][]): UserDto {
  const user = requireUser(req);
  if (!roles.includes(user.role)) {
    throw new DomainError('FORBIDDEN', 403, 'You do not have permission to do that.');
  }
  return user;
}

export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export function newSessionToken(): string {
  return randomBytes(32).toString('base64url');
}

export const SESSION_COOKIE = 'ahd_session';
export const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export function parseCookies(header: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!header) return out;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) out[key] = decodeURIComponent(val);
  }
  return out;
}

function cookieIsSecure(webUrl: string): boolean {
  return webUrl.startsWith('https://') || process.env.NODE_ENV === 'production';
}

export function setSessionCookie(res: Response, token: string, webUrl: string): void {
  const parts = [
    `${SESSION_COOKIE}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${Math.floor(SESSION_TTL_MS / 1000)}`,
  ];
  if (cookieIsSecure(webUrl)) parts.push('Secure');
  res.setHeader('Set-Cookie', parts.join('; '));
}

export function clearSessionCookie(res: Response, webUrl: string): void {
  const secure = cookieIsSecure(webUrl) ? '; Secure' : '';
  res.setHeader('Set-Cookie', `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure}`);
}

/* ----------------------------- rate limiting ------------------------------ */

interface Bucket {
  count: number;
  resetAt: number;
}

const buckets = new Map<string, Bucket>();

/** Simple in-memory fixed-window limiter. Single instance demo only. */
export function rateLimit(key: string, limit: number, windowMs: number): void {
  const now = Date.now();
  // Keep memory bounded: drop expired buckets when the map grows large.
  if (buckets.size > 10000) {
    for (const [k, v] of buckets) if (v.resetAt <= now) buckets.delete(k);
  }
  const b = buckets.get(key);
  if (!b || b.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return;
  }
  b.count += 1;
  if (b.count > limit) {
    const secs = Math.ceil((b.resetAt - now) / 1000);
    throw new DomainError(
      'RATE_LIMITED',
      429,
      `Too many requests. Please wait ${secs} seconds and try again.`,
    );
  }
}

export function resetRateLimits(): void {
  buckets.clear();
}

/* --------------------------- security middleware -------------------------- */

export function securityHeaders(req: Request, res: Response, next: NextFunction): void {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Cross-Origin-Resource-Policy', 'same-site');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=()');
  if (req.secure || req.headers['x-forwarded-proto'] === 'https') {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }
  next();
}

export function originCheck(webUrl: string) {
  const allowed = new Set([webUrl]);
  return (req: Request, _res: Response, next: NextFunction): void => {
    const method = req.method.toUpperCase();
    if (['GET', 'HEAD', 'OPTIONS'].includes(method)) return next();
    const origin = req.headers.origin;
    if (origin && !allowed.has(origin)) {
      next(new DomainError('FORBIDDEN_ORIGIN', 403, 'Request origin is not allowed.'));
      return;
    }
    next();
  };
}

/** Valid bcrypt hash of a random value. Compared when an email is unknown so login timing does not reveal emails. */
export const DUMMY_PASSWORD_HASH = '$2b$12$m//XVI3aAufXxWhHhUShA.RDsMBVkMMnC0tUfX5KFso3.56Ry.X12';
export function randomId(): string {
  return randomBytes(8).toString('hex');
}
