import type Database from 'better-sqlite3';
import { toPublicUser } from '../auth.js';
import type {
  AccessRole,
  AttachmentResponse,
  DocumentDetail,
  DocumentRow,
  DocumentSummary,
  PublicUser,
  ShareResponse,
  ShareRole,
  UserRow,
} from '../types.js';

interface DocumentAccessRow extends DocumentRow {
  owner_name: string;
  owner_email: string;
  owner_avatar_color: string;
  owner_role_title: string;
  owner_is_demo: number;
  owner_created_at: string;
  shared_role: ShareRole | null;
  share_count: number;
  attachment_count: number;
}

export interface DocumentAccessResult {
  document: DocumentRow;
  owner: PublicUser;
  accessRole: AccessRole | null;
  shareCount: number;
  attachmentCount: number;
}

const BASE_DOC_SELECT = `
  SELECT
    d.*,
    u.name AS owner_name,
    u.email AS owner_email,
    u.avatar_color AS owner_avatar_color,
    u.role_title AS owner_role_title,
    u.is_demo AS owner_is_demo,
    u.created_at AS owner_created_at,
    ds.role AS shared_role,
    (SELECT COUNT(*) FROM document_shares s2 WHERE s2.document_id = d.id) AS share_count,
    (SELECT COUNT(*) FROM attachments a2 WHERE a2.document_id = d.id) AS attachment_count
  FROM documents d
  JOIN users u ON u.id = d.owner_id
  LEFT JOIN document_shares ds ON ds.document_id = d.id AND ds.user_id = @userId
`;

function mapOwnerFromRow(row: DocumentAccessRow): PublicUser {
  return {
    id: row.owner_id,
    name: row.owner_name,
    email: row.owner_email,
    avatarColor: row.owner_avatar_color,
    roleTitle: row.owner_role_title,
    isDemo: Boolean(row.owner_is_demo),
  };
}

function resolveAccessRole(row: DocumentAccessRow, userId: string): AccessRole | null {
  if (row.owner_id === userId) return 'owner';
  if (row.shared_role === 'editor' || row.shared_role === 'viewer') return row.shared_role;
  return null;
}

export function buildSummary(row: DocumentAccessRow, accessRole: AccessRole): DocumentSummary {
  const snippet = row.plain_text.trim().replace(/\s+/g, ' ').slice(0, 160);
  return {
    id: row.id,
    title: row.title,
    plainTextPreview: snippet,
    sourceType: row.source_type,
    sourceFilename: row.source_filename,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    owner: mapOwnerFromRow(row),
    accessRole,
    isOwner: accessRole === 'owner',
    shareCount: row.share_count,
    attachmentCount: row.attachment_count,
  };
}

export function listDocumentsForUser(
  db: Database.Database,
  userId: string,
  scope: 'all' | 'owned' | 'shared',
  query?: string
): DocumentSummary[] {
  const conditions = ['(d.owner_id = @userId OR ds.user_id IS NOT NULL)'];
  const params: Record<string, string> = { userId };

  if (scope === 'owned') {
    conditions.push('d.owner_id = @userId');
  } else if (scope === 'shared') {
    conditions.push('d.owner_id != @userId AND ds.user_id IS NOT NULL');
  }

  if (query && query.trim()) {
    conditions.push('(LOWER(d.title) LIKE @search OR LOWER(d.plain_text) LIKE @search)');
    params.search = `%${query.trim().toLowerCase()}%`;
  }

  const sql = `
    ${BASE_DOC_SELECT}
    WHERE ${conditions.join(' AND ')}
    ORDER BY d.updated_at DESC
  `;

  const rows = db.prepare(sql).all(params) as DocumentAccessRow[];
  return rows.map((row) => {
    const role = resolveAccessRole(row, userId) ?? 'viewer';
    return buildSummary(row, role);
  });
}

export function getDocumentAccess(
  db: Database.Database,
  documentId: string,
  userId: string
): DocumentAccessResult | null {
  const row = db
    .prepare(`${BASE_DOC_SELECT} WHERE d.id = @documentId`)
    .get({ documentId, userId }) as DocumentAccessRow | undefined;

  if (!row) return null;

  return {
    document: row,
    owner: mapOwnerFromRow(row),
    accessRole: resolveAccessRole(row, userId),
    shareCount: row.share_count,
    attachmentCount: row.attachment_count,
  };
}

export function getSharesForDocument(db: Database.Database, documentId: string): ShareResponse[] {
  const rows = db
    .prepare(
      `
      SELECT
        ds.id,
        ds.user_id,
        ds.role,
        ds.created_at,
        u.id AS u_id,
        u.name,
        u.email,
        u.password_hash,
        u.avatar_color,
        u.role_title,
        u.is_demo,
        u.created_at AS u_created_at
      FROM document_shares ds
      JOIN users u ON u.id = ds.user_id
      WHERE ds.document_id = ?
      ORDER BY ds.created_at ASC
    `
    )
    .all(documentId) as Array<{
    id: string;
    user_id: string;
    role: ShareRole;
    created_at: string;
    u_id: string;
    name: string;
    email: string;
    password_hash: string;
    avatar_color: string;
    role_title: string;
    is_demo: number;
    u_created_at: string;
  }>;

  return rows.map((r) => {
    const userRow: UserRow = {
      id: r.u_id,
      name: r.name,
      email: r.email,
      password_hash: r.password_hash,
      avatar_color: r.avatar_color,
      role_title: r.role_title,
      is_demo: r.is_demo,
      created_at: r.u_created_at,
    };
    return {
      id: r.id,
      userId: r.user_id,
      role: r.role,
      createdAt: r.created_at,
      user: toPublicUser(userRow),
    };
  });
}

export function getAttachmentsForDocument(
  db: Database.Database,
  documentId: string
): AttachmentResponse[] {
  const rows = db
    .prepare(
      `
      SELECT
        a.id,
        a.document_id,
        a.original_name,
        a.mime_type,
        a.size_bytes,
        a.created_at,
        u.id AS uploader_id,
        u.name AS uploader_name
      FROM attachments a
      JOIN users u ON u.id = a.uploaded_by
      WHERE a.document_id = ?
      ORDER BY a.created_at DESC
    `
    )
    .all(documentId) as Array<{
    id: string;
    document_id: string;
    original_name: string;
    mime_type: string;
    size_bytes: number;
    created_at: string;
    uploader_id: string;
    uploader_name: string;
  }>;

  return rows.map((r) => ({
    id: r.id,
    documentId: r.document_id,
    originalName: r.original_name,
    mimeType: r.mime_type,
    sizeBytes: r.size_bytes,
    createdAt: r.created_at,
    uploadedBy: {
      id: r.uploader_id,
      name: r.uploader_name,
    },
  }));
}

export function getFullDocumentDetail(
  db: Database.Database,
  documentId: string,
  userId: string
): { detail: DocumentDetail | null; forbidden: boolean } {
  const access = getDocumentAccess(db, documentId, userId);
  if (!access) {
    return { detail: null, forbidden: false };
  }
  if (!access.accessRole) {
    return { detail: null, forbidden: true };
  }

  let parsedJson: unknown | null = null;
  if (access.document.content_json) {
    try {
      parsedJson = JSON.parse(access.document.content_json);
    } catch {
      parsedJson = null;
    }
  }

  const shares = getSharesForDocument(db, documentId);
  const attachments = getAttachmentsForDocument(db, documentId);
  const snippet = access.document.plain_text.trim().replace(/\s+/g, ' ').slice(0, 160);

  return {
    forbidden: false,
    detail: {
      id: access.document.id,
      title: access.document.title,
      plainTextPreview: snippet,
      sourceType: access.document.source_type,
      sourceFilename: access.document.source_filename,
      createdAt: access.document.created_at,
      updatedAt: access.document.updated_at,
      owner: access.owner,
      accessRole: access.accessRole,
      isOwner: access.accessRole === 'owner',
      shareCount: shares.length,
      attachmentCount: attachments.length,
      contentJson: parsedJson,
      contentHtml: access.document.content_html,
      plainText: access.document.plain_text,
      shares,
      attachments,
    },
  };
}
