import express, { type NextFunction, type Request, type Response } from 'express';
import cors from 'cors';
import fs from 'node:fs';
import path from 'node:path';
import type Database from 'better-sqlite3';
import { requireAuth } from './auth.js';
import { createAuthRouter } from './routes/auth.js';
import { createDocumentsRouter } from './routes/documents.js';

export interface AppOptions {
  db: Database.Database;
  uploadDir: string;
  sessionSecret: string;
  clientDistDir?: string;
}

export function createApp(options: AppOptions): express.Express {
  const app = express();

  app.use(
    cors({
      origin: process.env.CORS_ORIGIN ? process.env.CORS_ORIGIN.split(',') : true,
      credentials: false,
    })
  );
  app.use(express.json({ limit: '2mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'ajaia-docs', timestamp: new Date().toISOString() });
  });

  app.use('/api/auth', createAuthRouter(options.db, options.sessionSecret));

  const authMiddleware = requireAuth(options.db, options.sessionSecret);
  app.use('/api/documents', authMiddleware, createDocumentsRouter(options.db, options.uploadDir));

  // Serve built React frontend in production when clientDistDir exists
  if (options.clientDistDir && fs.existsSync(path.join(options.clientDistDir, 'index.html'))) {
    app.use(express.static(options.clientDistDir));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api/')) {
        next();
        return;
      }
      res.sendFile(path.join(options.clientDistDir!, 'index.html'));
    });
  }

  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    console.error('Unhandled server error:', err);
    res.status(500).json({
      error: { code: 'INTERNAL_ERROR', message: 'An unexpected server error occurred.' },
    });
  });

  return app;
}
