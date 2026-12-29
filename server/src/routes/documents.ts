import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { Router, type NextFunction, type Request, type Response } from 'express';
import multer from 'multer';
import mammoth from 'mammoth';
import { marked } from 'marked';
import { z } from 'zod';
import type Database from 'better-sqlite3';
import {
  ALLOWED_ATTACHMENT_EXTENSIONS,
  ALLOWED_IMPORT_EXTENSIONS,
  MAX_UPLOAD_BYTES,
} from '../config.js';
import {
  getDocumentAccess,
  getFullDocumentDetail,
  getSharesForDocument,
  listDocumentsForUser,
} from '../services/documentService.js';
import type { AuthenticatedRequest, ShareRole, SourceType, UserRow } from '../types.js';
import { htmlToPlainText, plainTextToHtml, sanitizeDocumentHtml } from '../utils/html.js';
import { tiptapJsonToMarkdown } from '../utils/markdown.js';

const createDocSchema = z.object({
  title: z.string().trim().min(1, 'Title cannot be empty.').max(200).optional(),
  contentHtml: z.string().optional(),
  contentJson: z.unknown().optional(),
});

const updateDocSchema = z
  .object({
    title: z.string().trim().min(1, 'Title cannot be empty.').max(200).optional(),
    contentJson: z.unknown().optional(),
    contentHtml: z.string().optional(),
    plainText: z.string().optional(),
  })
  .refine(
    (val) =>
      val.title !== undefined ||
      val.contentJson !== undefined ||
      val.contentHtml !== undefined ||
      val.plainText !== undefined,
    { message: 'At least one field must be provided to update.' }
  );

const shareCreateSchema = z.object({
  email: z.string().trim().email('Please enter a valid user email.'),
  role: z.enum(['editor', 'viewer']).default('viewer'),
});

const sharePatchSchema = z.object({
  role: z.enum(['editor', 'viewer']),
});

function slugifyFilename(title: string): string {
  const cleaned = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
  return cleaned || 'document';
}

function sendError(res: Response, status: number, code: string, message: string): void {
  res.status(status).json({ error: { code, message } });
}

function requireDocAccess(
  db: Database.Database,
  documentId: string,
  userId: string,
  allowedRoles: Array<'owner' | 'editor' | 'viewer'>,
  res: Response
) {
  const access = getDocumentAccess(db, documentId, userId);
  if (!access) {
    sendError(res, 404, 'DOC_NOT_FOUND', 'Document not found.');
    return null;
  }
  if (!access.accessRole || !allowedRoles.includes(access.accessRole)) {
    sendError(
      res,
      403,
      'FORBIDDEN',
      'You do not have permission to perform this action on this document.'
    );
    return null;
  }
  return access;
}

export function createDocumentsRouter(db: Database.Database, uploadDir: string): Router {
  const router = Router();
  fs.mkdirSync(uploadDir, { recursive: true });

  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: MAX_UPLOAD_BYTES },
  });

  function handleSingleUpload(fieldName: string) {
    return (req: Request, res: Response, next: NextFunction): void => {
      upload.single(fieldName)(req, res, (err: unknown) => {
        if (err instanceof multer.MulterError) {
          if (err.code === 'LIMIT_FILE_SIZE') {
            sendError(res, 413, 'FILE_TOO_LARGE', 'File exceeds the 5 MB upload limit.');
            return;
          }
          sendError(res, 400, 'UPLOAD_ERROR', err.message);
          return;
        }
        if (err) {
          sendError(res, 400, 'UPLOAD_ERROR', 'Unable to process uploaded file.');
          return;
        }
        next();
      });
    };
  }

  // List accessible documents
  router.get('/', (req: AuthenticatedRequest, res) => {
    const scopeParam = typeof req.query.scope === 'string' ? req.query.scope : 'all';
    const scope =
      scopeParam === 'owned' || scopeParam === 'shared' || scopeParam === 'all'
        ? scopeParam
        : 'all';
    const q = typeof req.query.q === 'string' ? req.query.q : undefined;
    const documents = listDocumentsForUser(db, req.user!.id, scope, q);
    res.json({ documents });
  });

  // Create a new document
  router.post('/', (req: AuthenticatedRequest, res) => {
    const parsed = createDocSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      sendError(
        res,
        400,
        'VALIDATION_ERROR',
        parsed.error.issues[0]?.message ?? 'Invalid document payload.'
      );
      return;
    }

    const id = `doc-${crypto.randomUUID()}`;
    const now = new Date().toISOString();
    const title = parsed.data.title ?? 'Untitled Document';
    const html = sanitizeDocumentHtml(parsed.data.contentHtml ?? '<p></p>');
    const plain = htmlToPlainText(html);
    const jsonStr =
      parsed.data.contentJson !== undefined ? JSON.stringify(parsed.data.contentJson) : null;

    db.prepare(
      `
      INSERT INTO documents (id, title, content_json, content_html, plain_text, owner_id, source_type, source_filename, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, 'blank', NULL, ?, ?)
    `
    ).run(id, title, jsonStr, html, plain, req.user!.id, now, now);

    const { detail } = getFullDocumentDetail(db, id, req.user!.id);
    res.status(201).json({ document: detail });
  });

  // Import .txt, .md, or .docx into a new editable document
  router.post('/import', handleSingleUpload('file'), async (req: AuthenticatedRequest, res) => {
    const file = req.file;
    if (!file) {
      sendError(
        res,
        400,
        'NO_FILE',
        `Please select a file to import (${ALLOWED_IMPORT_EXTENSIONS.join(', ')}).`
      );
      return;
    }

    if (file.size === 0) {
      sendError(res, 400, 'EMPTY_FILE', 'Uploaded file is empty.');
      return;
    }

    const ext = path.extname(file.originalname).toLowerCase();
    if (!ALLOWED_IMPORT_EXTENSIONS.includes(ext as (typeof ALLOWED_IMPORT_EXTENSIONS)[number])) {
      sendError(
        res,
        400,
        'UNSUPPORTED_FILE_TYPE',
        `Unsupported file type "${ext || 'unknown'}". Allowed import formats: ${ALLOWED_IMPORT_EXTENSIONS.join(', ')}.`
      );
      return;
    }

    let rawHtml = '<p></p>';
    let sourceType: SourceType = 'import_txt';

    try {
      if (ext === '.txt') {
        sourceType = 'import_txt';
        rawHtml = plainTextToHtml(file.buffer.toString('utf8'));
      } else if (ext === '.md') {
        sourceType = 'import_md';
        const markdownText = file.buffer.toString('utf8');
        const rendered = marked.parse(markdownText, { async: false, gfm: true, breaks: false });
        rawHtml = typeof rendered === 'string' ? rendered : '<p></p>';
      } else if (ext === '.docx') {
        sourceType = 'import_docx';
        const result = await mammoth.convertToHtml({ buffer: file.buffer });
        rawHtml = result.value || '<p></p>';
      }
    } catch {
      sendError(
        res,
        400,
        'IMPORT_PARSE_FAILED',
        `Could not parse "${file.originalname}". Ensure it is a valid ${ext} file.`
      );
      return;
    }

    const cleanHtml = sanitizeDocumentHtml(rawHtml);
    const plain = htmlToPlainText(cleanHtml);
    const baseName = path.basename(file.originalname, path.extname(file.originalname)).trim();
    const customTitle =
      typeof req.body?.title === 'string' && req.body.title.trim() ? req.body.title.trim() : null;
    const title = ((customTitle ?? baseName) || 'Imported Document').slice(0, 200);

    const id = `doc-${crypto.randomUUID()}`;
    const now = new Date().toISOString();

    db.prepare(
      `
      INSERT INTO documents (id, title, content_json, content_html, plain_text, owner_id, source_type, source_filename, created_at, updated_at)
      VALUES (?, ?, NULL, ?, ?, ?, ?, ?, ?, ?)
    `
    ).run(id, title, cleanHtml, plain, req.user!.id, sourceType, file.originalname, now, now);

    const { detail } = getFullDocumentDetail(db, id, req.user!.id);
    res.status(201).json({ document: detail });
  });

  // Get single document detail
  router.get('/:id', (req: AuthenticatedRequest, res) => {
    const { detail, forbidden } = getFullDocumentDetail(db, req.params.id, req.user!.id);
    if (forbidden) {
      sendError(res, 403, 'FORBIDDEN', 'You do not have access to this document.');
      return;
    }
    if (!detail) {
      sendError(res, 404, 'DOC_NOT_FOUND', 'Document not found.');
      return;
    }
    res.json({ document: detail });
  });

  // Rename or update document content (owner or editor only)
  router.patch('/:id', (req: AuthenticatedRequest, res) => {
    const access = requireDocAccess(db, req.params.id, req.user!.id, ['owner', 'editor'], res);
    if (!access) return;

    const parsed = updateDocSchema.safeParse(req.body);
    if (!parsed.success) {
      sendError(
        res,
        400,
        'VALIDATION_ERROR',
        parsed.error.issues[0]?.message ?? 'Invalid document update.'
      );
      return;
    }

    const nextTitle = parsed.data.title ?? access.document.title;
    const nextJson =
      parsed.data.contentJson !== undefined
        ? JSON.stringify(parsed.data.contentJson)
        : access.document.content_json;
    const nextHtml =
      parsed.data.contentHtml !== undefined
        ? sanitizeDocumentHtml(parsed.data.contentHtml)
        : access.document.content_html;
    const nextPlain =
      parsed.data.plainText !== undefined
        ? parsed.data.plainText
        : parsed.data.contentHtml !== undefined
          ? htmlToPlainText(nextHtml)
          : access.document.plain_text;

    const now = new Date().toISOString();

    db.prepare(
      `
      UPDATE documents
      SET title = ?, content_json = ?, content_html = ?, plain_text = ?, updated_at = ?
      WHERE id = ?
    `
    ).run(nextTitle, nextJson, nextHtml, nextPlain, now, req.params.id);

    const { detail } = getFullDocumentDetail(db, req.params.id, req.user!.id);
    res.json({ document: detail });
  });

  // Delete document (owner only)
  router.delete('/:id', (req: AuthenticatedRequest, res) => {
    const access = requireDocAccess(db, req.params.id, req.user!.id, ['owner'], res);
    if (!access) return;

    const attachmentRows = db
      .prepare('SELECT stored_name FROM attachments WHERE document_id = ?')
      .all(req.params.id) as Array<{ stored_name: string }>;

    db.prepare('DELETE FROM documents WHERE id = ?').run(req.params.id);

    for (const row of attachmentRows) {
      const target = path.join(uploadDir, row.stored_name);
      if (fs.existsSync(target)) {
        fs.unlinkSync(target);
      }
    }

    res.json({ deleted: true, id: req.params.id });
  });

  // Export document as Markdown (owner, editor, or viewer)
  router.get('/:id/export/markdown', (req: AuthenticatedRequest, res) => {
    const access = requireDocAccess(
      db,
      req.params.id,
      req.user!.id,
      ['owner', 'editor', 'viewer'],
      res
    );
    if (!access) return;

    const markdown = tiptapJsonToMarkdown(
      access.document.title,
      access.document.content_json,
      access.document.plain_text || htmlToPlainText(access.document.content_html)
    );

    const filename = `${slugifyFilename(access.document.title)}.md`;
    res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(markdown);
  });

  // Get shares
  router.get('/:id/shares', (req: AuthenticatedRequest, res) => {
    const access = requireDocAccess(
      db,
      req.params.id,
      req.user!.id,
      ['owner', 'editor', 'viewer'],
      res
    );
    if (!access) return;

    const shares = getSharesForDocument(db, req.params.id);
    res.json({ owner: access.owner, shares });
  });

  // Grant or update share (owner only)
  router.post('/:id/shares', (req: AuthenticatedRequest, res) => {
    const access = requireDocAccess(db, req.params.id, req.user!.id, ['owner'], res);
    if (!access) return;

    const parsed = shareCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      sendError(
        res,
        400,
        'VALIDATION_ERROR',
        parsed.error.issues[0]?.message ?? 'Invalid sharing request.'
      );
      return;
    }

    const targetEmail = parsed.data.email.toLowerCase();
    const targetUser = db
      .prepare('SELECT * FROM users WHERE LOWER(email) = ?')
      .get(targetEmail) as UserRow | undefined;

    if (!targetUser) {
      sendError(
        res,
        404,
        'USER_NOT_FOUND',
        `No workspace member found with email "${parsed.data.email}".`
      );
      return;
    }

    if (targetUser.id === access.document.owner_id) {
      sendError(res, 400, 'CANNOT_SHARE_WITH_OWNER', 'You are already the owner of this document.');
      return;
    }

    const now = new Date().toISOString();
    const existing = db
      .prepare('SELECT id FROM document_shares WHERE document_id = ? AND user_id = ?')
      .get(req.params.id, targetUser.id) as { id: string } | undefined;

    if (existing) {
      db.prepare('UPDATE document_shares SET role = ? WHERE id = ?').run(
        parsed.data.role,
        existing.id
      );
    } else {
      db.prepare(
        `
        INSERT INTO document_shares (id, document_id, user_id, role, granted_by, created_at)
        VALUES (?, ?, ?, ?, ?, ?)
      `
      ).run(
        `share-${crypto.randomUUID()}`,
        req.params.id,
        targetUser.id,
        parsed.data.role as ShareRole,
        req.user!.id,
        now
      );
    }

    const shares = getSharesForDocument(db, req.params.id);
    res.status(201).json({ owner: access.owner, shares });
  });

  // Update share role (owner only)
  router.patch('/:id/shares/:userId', (req: AuthenticatedRequest, res) => {
    const access = requireDocAccess(db, req.params.id, req.user!.id, ['owner'], res);
    if (!access) return;

    const parsed = sharePatchSchema.safeParse(req.body);
    if (!parsed.success) {
      sendError(res, 400, 'VALIDATION_ERROR', 'Role must be either "editor" or "viewer".');
      return;
    }

    const result = db
      .prepare('UPDATE document_shares SET role = ? WHERE document_id = ? AND user_id = ?')
      .run(parsed.data.role, req.params.id, req.params.userId);

    if (result.changes === 0) {
      sendError(res, 404, 'SHARE_NOT_FOUND', 'Collaborator entry not found.');
      return;
    }

    const shares = getSharesForDocument(db, req.params.id);
    res.json({ owner: access.owner, shares });
  });

  // Revoke share (owner only)
  router.delete('/:id/shares/:userId', (req: AuthenticatedRequest, res) => {
    const access = requireDocAccess(db, req.params.id, req.user!.id, ['owner'], res);
    if (!access) return;

    const result = db
      .prepare('DELETE FROM document_shares WHERE document_id = ? AND user_id = ?')
      .run(req.params.id, req.params.userId);

    if (result.changes === 0) {
      sendError(res, 404, 'SHARE_NOT_FOUND', 'Collaborator entry not found.');
      return;
    }

    const shares = getSharesForDocument(db, req.params.id);
    res.json({ owner: access.owner, shares });
  });

  // Upload attachment (owner or editor only)
  router.post(
    '/:id/attachments',
    handleSingleUpload('file'),
    (req: AuthenticatedRequest, res) => {
      const access = requireDocAccess(db, req.params.id, req.user!.id, ['owner', 'editor'], res);
      if (!access) return;

      const file = req.file;
      if (!file) {
        sendError(res, 400, 'NO_FILE', 'Please select a file to attach.');
        return;
      }
      if (file.size === 0) {
        sendError(res, 400, 'EMPTY_FILE', 'Attached file is empty.');
        return;
      }

      const ext = path.extname(file.originalname).toLowerCase();
      if (
        !ALLOWED_ATTACHMENT_EXTENSIONS.includes(
          ext as (typeof ALLOWED_ATTACHMENT_EXTENSIONS)[number]
        )
      ) {
        sendError(
          res,
          400,
          'UNSUPPORTED_FILE_TYPE',
          `Unsupported attachment type "${ext || 'unknown'}". Allowed types: ${ALLOWED_ATTACHMENT_EXTENSIONS.join(', ')}.`
        );
        return;
      }

      const id = `att-${crypto.randomUUID()}`;
      const storedName = `${id}${ext}`;
      const targetPath = path.join(uploadDir, storedName);
      fs.writeFileSync(targetPath, file.buffer);

      const now = new Date().toISOString();
      db.prepare(
        `
        INSERT INTO attachments (id, document_id, uploaded_by, original_name, stored_name, mime_type, size_bytes, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `
      ).run(
        id,
        req.params.id,
        req.user!.id,
        file.originalname,
        storedName,
        file.mimetype || 'application/octet-stream',
        file.size,
        now
      );

      db.prepare('UPDATE documents SET updated_at = ? WHERE id = ?').run(now, req.params.id);

      const { detail } = getFullDocumentDetail(db, req.params.id, req.user!.id);
      res.status(201).json({ attachments: detail?.attachments ?? [] });
    }
  );

  // Download attachment (owner, editor, or viewer)
  router.get('/:id/attachments/:attachmentId/download', (req: AuthenticatedRequest, res) => {
    const access = requireDocAccess(
      db,
      req.params.id,
      req.user!.id,
      ['owner', 'editor', 'viewer'],
      res
    );
    if (!access) return;

    const attachment = db
      .prepare('SELECT * FROM attachments WHERE id = ? AND document_id = ?')
      .get(req.params.attachmentId, req.params.id) as
      | {
          id: string;
          original_name: string;
          stored_name: string;
          mime_type: string;
        }
      | undefined;

    if (!attachment) {
      sendError(res, 404, 'ATTACHMENT_NOT_FOUND', 'Attachment not found.');
      return;
    }

    const filePath = path.join(uploadDir, attachment.stored_name);
    if (!fs.existsSync(filePath)) {
      sendError(res, 404, 'ATTACHMENT_MISSING', 'Attachment file could not be found on disk.');
      return;
    }

    const safeName = attachment.original_name.replace(/["\r\n\\]/g, '_');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Type', attachment.mime_type || 'application/octet-stream');
    res.setHeader('Content-Disposition', `attachment; filename="${safeName}"`);
    res.sendFile(filePath);
  });

  // Delete attachment (owner or editor only)
  router.delete('/:id/attachments/:attachmentId', (req: AuthenticatedRequest, res) => {
    const access = requireDocAccess(db, req.params.id, req.user!.id, ['owner', 'editor'], res);
    if (!access) return;

    const attachment = db
      .prepare('SELECT id, stored_name FROM attachments WHERE id = ? AND document_id = ?')
      .get(req.params.attachmentId, req.params.id) as
      | { id: string; stored_name: string }
      | undefined;

    if (!attachment) {
      sendError(res, 404, 'ATTACHMENT_NOT_FOUND', 'Attachment not found.');
      return;
    }

    db.prepare('DELETE FROM attachments WHERE id = ?').run(attachment.id);
    const filePath = path.join(uploadDir, attachment.stored_name);
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }

    const { detail } = getFullDocumentDetail(db, req.params.id, req.user!.id);
    res.json({ attachments: detail?.attachments ?? [] });
  });

  return router;
}
