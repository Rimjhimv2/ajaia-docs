import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import type Database from 'better-sqlite3';
import { requireAuth, signAuthToken, toPublicUser } from '../auth.js';
import { hashPassword, verifyPassword } from '../db.js';
import type { AuthenticatedRequest, UserRow } from '../types.js';

const loginSchema = z.object({
  email: z.string().trim().email('Please provide a valid email address.'),
  password: z.string().min(1, 'Password is required.'),
});

const registerSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters.').max(80),
  email: z.string().trim().email('Please provide a valid email address.'),
  password: z.string().min(6, 'Password must be at least 6 characters.').max(128),
  roleTitle: z.string().trim().min(2).max(60).optional(),
});

const AVATAR_COLORS = ['#2563EB', '#0D9488', '#7C3AED', '#DB2777', '#D97706', '#059669'];

export function createAuthRouter(db: Database.Database, sessionSecret: string): Router {
  const router = Router();
  const authMiddleware = requireAuth(db, sessionSecret);

  router.get('/demo-users', (_req, res) => {
    const rows = db
      .prepare('SELECT * FROM users WHERE is_demo = 1 ORDER BY created_at ASC, name ASC')
      .all() as UserRow[];
    res.json({ users: rows.map(toPublicUser) });
  });

  router.post('/login', (req, res) => {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: {
          code: 'VALIDATION_ERROR',
          message: parsed.error.issues[0]?.message ?? 'Invalid login credentials.',
        },
      });
      return;
    }

    const email = parsed.data.email.toLowerCase();
    const userRow = db.prepare('SELECT * FROM users WHERE LOWER(email) = ?').get(email) as
      | UserRow
      | undefined;

    if (!userRow || !verifyPassword(parsed.data.password, userRow.password_hash)) {
      res.status(401).json({
        error: {
          code: 'INVALID_CREDENTIALS',
          message: 'Incorrect email or password.',
        },
      });
      return;
    }

    const token = signAuthToken(userRow.id, sessionSecret);
    res.json({ token, user: toPublicUser(userRow) });
  });

  router.post('/register', (req, res) => {
    const parsed = registerSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: {
          code: 'VALIDATION_ERROR',
          message: parsed.error.issues[0]?.message ?? 'Invalid registration details.',
        },
      });
      return;
    }

    const email = parsed.data.email.toLowerCase();
    const existing = db.prepare('SELECT id FROM users WHERE LOWER(email) = ?').get(email);
    if (existing) {
      res.status(409).json({
        error: {
          code: 'EMAIL_EXISTS',
          message: 'An account with this email already exists.',
        },
      });
      return;
    }

    const id = `user-${crypto.randomUUID()}`;
    const color = AVATAR_COLORS[Math.floor(Math.random() * AVATAR_COLORS.length)];
    const now = new Date().toISOString();
    const passwordHash = hashPassword(parsed.data.password);
    const roleTitle = parsed.data.roleTitle ?? 'Team Member';

    db.prepare(
      `
      INSERT INTO users (id, name, email, password_hash, avatar_color, role_title, is_demo, created_at)
      VALUES (?, ?, ?, ?, ?, ?, 0, ?)
    `
    ).run(id, parsed.data.name, email, passwordHash, color, roleTitle, now);

    const created = db.prepare('SELECT * FROM users WHERE id = ?').get(id) as UserRow;
    const token = signAuthToken(created.id, sessionSecret);
    res.status(201).json({ token, user: toPublicUser(created) });
  });

  router.get('/me', authMiddleware, (req: AuthenticatedRequest, res) => {
    res.json({ user: req.user });
  });

  router.get('/users', authMiddleware, (req: AuthenticatedRequest, res) => {
    const rows = db.prepare('SELECT * FROM users ORDER BY name ASC').all() as UserRow[];
    res.json({
      users: rows.map(toPublicUser).filter((u) => u.id !== req.user?.id),
    });
  });

  return router;
}
