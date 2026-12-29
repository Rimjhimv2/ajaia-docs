export type AccessRole = 'owner' | 'editor' | 'viewer';
export type ShareRole = 'editor' | 'viewer';
export type SourceType = 'blank' | 'import_txt' | 'import_md' | 'import_docx';

export interface PublicUser {
  id: string;
  name: string;
  email: string;
  avatarColor: string;
  roleTitle: string;
  isDemo: boolean;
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
  contentJson: Record<string, unknown> | null;
  contentHtml: string;
  plainText: string;
  shares: ShareResponse[];
  attachments: AttachmentResponse[];
}

export interface ApiErrorPayload {
  error?: {
    code?: string;
    message?: string;
  };
}
