import crypto from 'node:crypto';
import type { NextFunction, Response } from 'express';
import type Database from 'better-sqlite3';
import type { AuthenticatedRequest, PublicUser, UserRow } from './types.js';

interface TokenPayload {
  sub: string;
  exp: number;
}

const TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

export function toPublicUser(row: UserRow): PublicUser {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    avatarColor: row.avatar_color,
    roleTitle: row.role_title,
    isDemo: Boolean(row.is_demo),
  };
}

export function signAuthToken(userId: string, secret: string): string {
  const payload: TokenPayload = {
    sub: userId,
    exp: Date.now() + TOKEN_TTL_MS,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', secret).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifyAuthToken(token: string, secret: string): TokenPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', secret).update(encoded).digest('base64url');

  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expectedBuf)) return null;

  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as TokenPayload;
    if (!parsed.sub || typeof parsed.exp !== 'number' || parsed.exp < Date.now()) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function requireAuth(db: Database.Database, secret: string) {
  const selectUser = db.prepare('SELECT * FROM users WHERE id = ?');

  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    const authHeader = req.headers.authorization;
    const queryToken = typeof req.query.token === 'string' ? req.query.token : undefined;
    const rawToken =
      authHeader && authHeader.startsWith('Bearer ')
        ? authHeader.slice('Bearer '.length).trim()
        : queryToken;

    if (!rawToken) {
      res.status(401).json({
        error: { code: 'UNAUTHORIZED', message: 'Authentication required. Please sign in.' },
      });
      return;
    }

    const payload = verifyAuthToken(rawToken, secret);
    if (!payload) {
      res.status(401).json({
        error: { code: 'INVALID_TOKEN', message: 'Session is invalid or expired. Please sign in again.' },
      });
      return;
    }

    const userRow = selectUser.get(payload.sub) as UserRow | undefined;
    if (!userRow) {
      res.status(401).json({
        error: { code: 'USER_NOT_FOUND', message: 'Account no longer exists.' },
      });
      return;
    }

    req.user = toPublicUser(userRow);
    next();
  };
}
