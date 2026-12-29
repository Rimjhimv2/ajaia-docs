import type {
  ApiErrorPayload,
  AttachmentResponse,
  DocumentDetail,
  DocumentSummary,
  PublicUser,
  ShareResponse,
  ShareRole,
} from '../types';

const API_BASE = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, '') ?? '';
const TOKEN_STORAGE_KEY = 'ajaia_docs_token';

export class ApiError extends Error {
  status: number;
  code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export function getStoredToken(): string | null {
  return sessionStorage.getItem(TOKEN_STORAGE_KEY);
}

export function setStoredToken(token: string | null): void {
  if (token) {
    sessionStorage.setItem(TOKEN_STORAGE_KEY, token);
  } else {
    sessionStorage.removeItem(TOKEN_STORAGE_KEY);
  }
}

async function requestJson<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = getStoredToken();
  const headers = new Headers(init.headers);
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  if (init.body && !(init.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(`${API_BASE}${path}`, { ...init, headers });
  if (!res.ok) {
    let payload: ApiErrorPayload | null = null;
    try {
      payload = (await res.json()) as ApiErrorPayload;
    } catch {
      // ignore parse failure
    }
    throw new ApiError(
      res.status,
      payload?.error?.code ?? 'REQUEST_FAILED',
      payload?.error?.message ?? `Request failed (${res.status})`
    );
  }

  return (await res.json()) as T;
}

async function downloadBinary(path: string, fallbackFilename: string): Promise<void> {
  const token = getStoredToken();
  const headers = new Headers();
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  const res = await fetch(`${API_BASE}${path}`, { headers });
  if (!res.ok) {
    let payload: ApiErrorPayload | null = null;
    try {
      payload = (await res.json()) as ApiErrorPayload;
    } catch {
      // ignore
    }
    throw new ApiError(
      res.status,
      payload?.error?.code ?? 'DOWNLOAD_FAILED',
      payload?.error?.message ?? 'Could not download file.'
    );
  }

  const disposition = res.headers.get('Content-Disposition') ?? '';
  const match = disposition.match(/filename="([^"]+)"/);
  const filename = match?.[1] ?? fallbackFilename;

  const blob = await res.blob();
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(objectUrl);
}

export const api = {
  getDemoUsers(): Promise<{ users: PublicUser[] }> {
    return requestJson('/api/auth/demo-users');
  },

  login(email: string, password: string): Promise<{ token: string; user: PublicUser }> {
    return requestJson('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
  },

  register(payload: {
    name: string;
    email: string;
    password: string;
    roleTitle?: string;
  }): Promise<{ token: string; user: PublicUser }> {
    return requestJson('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  getMe(): Promise<{ user: PublicUser }> {
    return requestJson('/api/auth/me');
  },

  getWorkspaceUsers(): Promise<{ users: PublicUser[] }> {
    return requestJson('/api/auth/users');
  },

  listDocuments(scope: 'all' | 'owned' | 'shared', q?: string): Promise<{ documents: DocumentSummary[] }> {
    const params = new URLSearchParams({ scope });
    if (q && q.trim()) params.set('q', q.trim());
    return requestJson(`/api/documents?${params.toString()}`);
  },

  createDocument(payload: { title?: string }): Promise<{ document: DocumentDetail }> {
    return requestJson('/api/documents', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  importDocument(file: File, title?: string): Promise<{ document: DocumentDetail }> {
    const formData = new FormData();
    formData.append('file', file);
    if (title && title.trim()) {
      formData.append('title', title.trim());
    }
    return requestJson('/api/documents/import', {
      method: 'POST',
      body: formData,
    });
  },

  getDocument(id: string): Promise<{ document: DocumentDetail }> {
    return requestJson(`/api/documents/${encodeURIComponent(id)}`);
  },

  updateDocument(
    id: string,
    payload: {
      title?: string;
      contentJson?: Record<string, unknown>;
      contentHtml?: string;
      plainText?: string;
    }
  ): Promise<{ document: DocumentDetail }> {
    return requestJson(`/api/documents/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  deleteDocument(id: string): Promise<{ deleted: boolean; id: string }> {
    return requestJson(`/api/documents/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },

  exportMarkdown(id: string, title: string): Promise<void> {
    const safeSlug = title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'document';
    return downloadBinary(`/api/documents/${encodeURIComponent(id)}/export/markdown`, `${safeSlug}.md`);
  },

  shareDocument(
    id: string,
    email: string,
    role: ShareRole
  ): Promise<{ owner: PublicUser; shares: ShareResponse[] }> {
    return requestJson(`/api/documents/${encodeURIComponent(id)}/shares`, {
      method: 'POST',
      body: JSON.stringify({ email, role }),
    });
  },

  updateShareRole(
    id: string,
    userId: string,
    role: ShareRole
  ): Promise<{ owner: PublicUser; shares: ShareResponse[] }> {
    return requestJson(
      `/api/documents/${encodeURIComponent(id)}/shares/${encodeURIComponent(userId)}`,
      {
        method: 'PATCH',
        body: JSON.stringify({ role }),
      }
    );
  },

  revokeShare(
    id: string,
    userId: string
  ): Promise<{ owner: PublicUser; shares: ShareResponse[] }> {
    return requestJson(
      `/api/documents/${encodeURIComponent(id)}/shares/${encodeURIComponent(userId)}`,
      {
        method: 'DELETE',
      }
    );
  },

  uploadAttachment(id: string, file: File): Promise<{ attachments: AttachmentResponse[] }> {
    const formData = new FormData();
    formData.append('file', file);
    return requestJson(`/api/documents/${encodeURIComponent(id)}/attachments`, {
      method: 'POST',
      body: formData,
    });
  },

  downloadAttachment(id: string, attachmentId: string, filename: string): Promise<void> {
    return downloadBinary(
      `/api/documents/${encodeURIComponent(id)}/attachments/${encodeURIComponent(attachmentId)}/download`,
      filename
    );
  },

  deleteAttachment(id: string, attachmentId: string): Promise<{ attachments: AttachmentResponse[] }> {
    return requestJson(
      `/api/documents/${encodeURIComponent(id)}/attachments/${encodeURIComponent(attachmentId)}`,
      {
        method: 'DELETE',
      }
    );
  },
};
