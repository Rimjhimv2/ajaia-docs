import Database from 'better-sqlite3';
import crypto from 'node:crypto';
import path from 'node:path';
import fs from 'node:fs';
import { DEMO_PASSWORD } from './config.js';
import { htmlToPlainText } from './utils/html.js';

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const parts = stored.split(':');
  if (parts.length !== 2) return false;
  const [salt, originalHex] = parts;
  const derived = crypto.scryptSync(password, salt, 64);
  const original = Buffer.from(originalHex, 'hex');
  if (derived.length !== original.length) return false;
  return crypto.timingSafeEqual(derived, original);
}

export function createDatabase(dbPath: string): Database.Database {
  if (dbPath !== ':memory:') {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  }
  const db = new Database(dbPath);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');

  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      avatar_color TEXT NOT NULL,
      role_title TEXT NOT NULL,
      is_demo INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS documents (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      content_json TEXT,
      content_html TEXT NOT NULL DEFAULT '<p></p>',
      plain_text TEXT NOT NULL DEFAULT '',
      owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      source_type TEXT NOT NULL DEFAULT 'blank',
      source_filename TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS document_shares (
      id TEXT PRIMARY KEY,
      document_id TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      role TEXT NOT NULL CHECK (role IN ('editor', 'viewer')),
      granted_by TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL,
      UNIQUE(document_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS attachments (
      id TEXT PRIMARY KEY,
      document_id TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
      uploaded_by TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      original_name TEXT NOT NULL,
      stored_name TEXT NOT NULL,
      mime_type TEXT NOT NULL,
      size_bytes INTEGER NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_documents_owner ON documents(owner_id);
    CREATE INDEX IF NOT EXISTS idx_documents_updated ON documents(updated_at DESC);
    CREATE INDEX IF NOT EXISTS idx_shares_user ON document_shares(user_id);
    CREATE INDEX IF NOT EXISTS idx_shares_doc ON document_shares(document_id);
    CREATE INDEX IF NOT EXISTS idx_attachments_doc ON attachments(document_id);
  `);

  seedInitialData(db);
  return db;
}

function seedInitialData(db: Database.Database): void {
  const existingCount = db.prepare('SELECT COUNT(*) as count FROM users').get() as { count: number };
  if (existingCount.count > 0) return;

  const now = new Date().toISOString();
  const passwordHash = hashPassword(DEMO_PASSWORD);

  const users = [
    {
      id: 'user-maya',
      name: 'Maya Lin',
      email: 'maya@ajaia.dev',
      avatarColor: '#2563EB',
      roleTitle: 'Product Lead',
    },
    {
      id: 'user-alex',
      name: 'Alex Rivera',
      email: 'alex@ajaia.dev',
      avatarColor: '#0D9488',
      roleTitle: 'Staff Engineer',
    },
    {
      id: 'user-sam',
      name: 'Samira Patel',
      email: 'sam@ajaia.dev',
      avatarColor: '#7C3AED',
      roleTitle: 'Design Ops',
    },
  ];

  const insertUser = db.prepare(`
    INSERT INTO users (id, name, email, password_hash, avatar_color, role_title, is_demo, created_at)
    VALUES (?, ?, ?, ?, ?, ?, 1, ?)
  `);

  const doc1Html = [
    '<h1>Q1 Product Collaboration Spec</h1>',
    '<p>This workspace captures the core priorities for <strong>Ajaia Docs</strong> — fast editing, crisp formatting, and frictionless team sharing.</p>',
    '<h2>Core Milestones</h2>',
    '<ul>',
    '<li><p><strong>Rich-text editor</strong> with headings, <em>inline formatting</em>, <u>underline</u>, and structured lists.</p></li>',
    '<li><p><strong>File imports</strong> supporting <code>.txt</code>, <code>.md</code>, and <code>.docx</code> directly into editable documents.</p></li>',
    '<li><p><strong>Role-based sharing</strong> distinguishing owners, editors, and read-only viewers.</p></li>',
    '</ul>',
    '<h2>Open Decisions</h2>',
    '<ol>',
    '<li><p>Finalize document export templates for stakeholder reviews.</p></li>',
    '<li><p>Collect team feedback on attachment drawer workflow.</p></li>',
    '</ol>',
  ].join('\n');

  const doc2Html = [
    '<h1>Engineering Onboarding Checklist</h1>',
    '<p>Welcome to the engineering team! Use this guide to set up your local environment and review our working norms.</p>',
    '<h2>Day One Setup</h2>',
    '<ol>',
    '<li><p>Verify <strong>Node.js 20+</strong> and run local dev services.</p></li>',
    '<li><p>Read the <u>Architecture Decision Log</u> attached to your onboarding packet.</p></li>',
    '<li><p>Pair with an onboarding buddy on your first PR.</p></li>',
    '</ol>',
    '<h2>Engineering Principles</h2>',
    '<ul>',
    '<li><p><em>Ship small, testable slices</em> rather than sprawling PRs.</p></li>',
    '<li><p>Validate permissions on the server before exposing UI controls.</p></li>',
    '</ul>',
  ].join('\n');

  const doc3Html = [
    '<h1>Design Critique Notes — Editor Surface</h1>',
    '<p>Key takeaways from our usability pass on toolbar density, page width, and document status indicators.</p>',
    '<ul>',
    '<li><p>Keep the writing canvas centered at <strong>760px–816px</strong> for comfortable reading.</p></li>',
    '<li><p>Make autosave state and <u>permission badges</u> immediately scannable in the top bar.</p></li>',
    '</ul>',
  ].join('\n');

  const insertDoc = db.prepare(`
    INSERT INTO documents (id, title, content_json, content_html, plain_text, owner_id, source_type, source_filename, created_at, updated_at)
    VALUES (?, ?, NULL, ?, ?, ?, 'blank', NULL, ?, ?)
  `);

  const insertShare = db.prepare(`
    INSERT INTO document_shares (id, document_id, user_id, role, granted_by, created_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `);

  const transaction = db.transaction(() => {
    for (const u of users) {
      insertUser.run(u.id, u.name, u.email, passwordHash, u.avatarColor, u.roleTitle, now);
    }

    insertDoc.run(
      'doc-q1-spec',
      'Q1 Product Collaboration Spec',
      doc1Html,
      htmlToPlainText(doc1Html),
      'user-maya',
      now,
      now
    );

    insertDoc.run(
      'doc-eng-onboarding',
      'Engineering Onboarding Checklist',
      doc2Html,
      htmlToPlainText(doc2Html),
      'user-alex',
      now,
      now
    );

    insertDoc.run(
      'doc-design-critique',
      'Design Critique Notes — Editor Surface',
      doc3Html,
      htmlToPlainText(doc3Html),
      'user-sam',
      now,
      now
    );

    // Maya shares Q1 Spec with Alex (Editor) and Samira (Viewer)
    insertShare.run('share-1', 'doc-q1-spec', 'user-alex', 'editor', 'user-maya', now);
    insertShare.run('share-2', 'doc-q1-spec', 'user-sam', 'viewer', 'user-maya', now);

    // Alex shares Engineering Onboarding with Maya (Viewer)
    insertShare.run('share-3', 'doc-eng-onboarding', 'user-maya', 'viewer', 'user-alex', now);
  });

  transaction();
}
