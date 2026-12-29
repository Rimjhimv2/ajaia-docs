import type { Request } from 'express';

export type AccessRole = 'owner' | 'editor' | 'viewer';
export type ShareRole = 'editor' | 'viewer';
export type SourceType = 'blank' | 'import_txt' | 'import_md' | 'import_docx';

export interface UserRow {
  id: string;
  name: string;
  email: string;
  password_hash: string;
  avatar_color: string;
  role_title: string;
  is_demo: number;
  created_at: string;
}

export interface PublicUser {
  id: string;
  name: string;
  email: string;
  avatarColor: string;
  roleTitle: string;
  isDemo: boolean;
}

export interface DocumentRow {
  id: string;
  title: string;
  content_json: string | null;
  content_html: string;
  plain_text: string;
  owner_id: string;
  source_type: SourceType;
  source_filename: string | null;
  created_at: string;
  updated_at: string;
}

export interface ShareResponse {
  id: string;
  userId: string;
  role: ShareRole;
  createdAt: string;
  user: PublicUser;
}

export interface AttachmentResponse {
  id: string;
  documentId: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  createdAt: string;
  uploadedBy: {
    id: string;
    name: string;
  };
}

export interface DocumentSummary {
  id: string;
  title: string;
  plainTextPreview: string;
  sourceType: SourceType;
  sourceFilename: string | null;
  createdAt: string;
  updatedAt: string;
  owner: PublicUser;
  accessRole: AccessRole;
  isOwner: boolean;
  shareCount: number;
  attachmentCount: number;
}

export interface DocumentDetail extends DocumentSummary {
  contentJson: unknown | null;
  contentHtml: string;
  plainText: string;
  shares: ShareResponse[];
  attachments: AttachmentResponse[];
}

export interface AuthenticatedRequest extends Request {
  user?: PublicUser;
}
