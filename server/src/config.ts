import path from 'node:path';
import fs from 'node:fs';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const SERVER_ROOT = path.resolve(__dirname, '..');

export const PORT = Number(process.env.PORT ?? 3001);
export const NODE_ENV = process.env.NODE_ENV ?? 'development';
export const DATA_DIR = path.resolve(process.env.DATA_DIR ?? path.join(SERVER_ROOT, 'data'));
export const DB_PATH = path.resolve(process.env.DB_PATH ?? path.join(DATA_DIR, 'ajaia_docs.db'));
export const UPLOAD_DIR = path.resolve(process.env.UPLOAD_DIR ?? path.join(DATA_DIR, 'uploads'));
export const CLIENT_DIST_DIR = path.resolve(
  process.env.CLIENT_DIST_DIR ?? path.resolve(SERVER_ROOT, '..', 'client', 'dist')
);

export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB
export const ALLOWED_IMPORT_EXTENSIONS = ['.txt', '.md', '.docx'] as const;
export const ALLOWED_ATTACHMENT_EXTENSIONS = [
  '.txt',
  '.md',
  '.docx',
  '.pdf',
  '.png',
  '.jpg',
  '.jpeg',
  '.webp',
  '.csv',
  '.json',
] as const;

export const DEMO_PASSWORD = 'ajaia-demo';

export function ensureDataDirs(): void {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}

export function getSessionSecret(): string {
  if (process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 16) {
    return process.env.SESSION_SECRET;
  }
  ensureDataDirs();
  const secretPath = path.join(DATA_DIR, '.session-secret');
  if (fs.existsSync(secretPath)) {
    return fs.readFileSync(secretPath, 'utf8').trim();
  }
  const generated = crypto.randomBytes(32).toString('hex');
  fs.writeFileSync(secretPath, generated, { mode: 0o600 });
  return generated;
}
