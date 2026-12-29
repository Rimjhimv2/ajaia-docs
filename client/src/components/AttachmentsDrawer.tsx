import { useState, type ChangeEvent } from 'react';
import { Download, Paperclip, Trash2, Upload, X } from 'lucide-react';
import { api, ApiError } from '../api/client';
import type { AttachmentResponse } from '../types';
import { formatBytes, formatRelativeTime } from '../utils/format';

interface AttachmentsDrawerProps {
  open: boolean;
  documentId: string;
  canEdit: boolean;
  attachments: AttachmentResponse[];
  onClose: () => void;
  onAttachmentsUpdated: (attachments: AttachmentResponse[]) => void;
}

const ACCEPTED_TYPES = '.txt,.md,.docx,.pdf,.png,.jpg,.jpeg,.webp,.csv,.json';
const MAX_BYTES = 5 * 1024 * 1024;

export function AttachmentsDrawer({
  open,
  documentId,
  canEdit,
  attachments,
  onClose,
  onAttachmentsUpdated,
}: AttachmentsDrawerProps) {
  const [uploading, setUploading] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  async function handleFileSelect(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setError(null);
    if (file.size === 0) {
      setError('Cannot attach an empty file.');
      return;
    }
    if (file.size > MAX_BYTES) {
      setError('Attachment exceeds the 5 MB limit.');
      return;
    }

    setUploading(true);
    try {
      const res = await api.uploadAttachment(documentId, file);
      onAttachmentsUpdated(res.attachments);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to upload attachment.');
    } finally {
      setUploading(false);
    }
  }

  async function handleDownload(att: AttachmentResponse) {
    setError(null);
    setBusyId(att.id);
    try {
      await api.downloadAttachment(documentId, att.id, att.originalName);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to download attachment.');
    } finally {
      setBusyId(null);
    }
  }

  async function handleDelete(att: AttachmentResponse) {
    setError(null);
    setBusyId(att.id);
    try {
      const res = await api.deleteAttachment(documentId, att.id);
      onAttachmentsUpdated(res.attachments);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to delete attachment.');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <aside className="no-print flex w-full shrink-0 flex-col border-l border-slate-200 bg-white sm:w-80">
      <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
        <div className="flex items-center gap-2">
          <Paperclip className="h-4 w-4 text-slate-500" />
          <h3 className="text-sm font-semibold text-slate-900">
            Attachments ({attachments.length})
          </h3>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
          aria-label="Close attachments panel"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="flex-1 space-y-4 overflow-y-auto p-4">
        {canEdit ? (
          <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50/70 px-3 py-4 text-center transition hover:border-blue-400 hover:bg-blue-50/40">
            <input
              type="file"
              accept={ACCEPTED_TYPES}
              disabled={uploading}
              onChange={handleFileSelect}
              className="sr-only"
              data-testid="attachment-file-input"
            />
            <Upload className="h-4 w-4 text-blue-600" />
            <span className="mt-1.5 text-xs font-medium text-slate-800">
              {uploading ? 'Uploading attachment...' : 'Attach a file to this document'}
            </span>
            <span className="mt-0.5 text-[11px] text-slate-500">
              .txt, .md, .docx, .pdf, images, .csv, .json (max 5 MB)
            </span>
          </label>
        ) : (
          <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs text-slate-600">
            Read-only viewers can download attachments but cannot upload or remove files.
          </div>
        )}

        {error && (
          <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
            {error}
          </div>
        )}

        {attachments.length === 0 ? (
          <p className="py-6 text-center text-xs text-slate-400">
            No files attached to this document yet.
          </p>
        ) : (
          <ul className="space-y-2">
            {attachments.map((att) => (
              <li
                key={att.id}
                className="flex items-start justify-between gap-2 rounded-xl border border-slate-200 bg-white p-3 transition hover:border-slate-300"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-semibold text-slate-800">
                    {att.originalName}
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-500">
                    {formatBytes(att.sizeBytes)} · {att.uploadedBy.name} ·{' '}
                    {formatRelativeTime(att.createdAt)}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    disabled={busyId === att.id}
                    onClick={() => handleDownload(att)}
                    className="rounded-lg p-1.5 text-slate-500 transition hover:bg-slate-100 hover:text-blue-600"
                    title="Download attachment"
                  >
                    <Download className="h-3.5 w-3.5" />
                  </button>
                  {canEdit && (
                    <button
                      type="button"
                      disabled={busyId === att.id}
                      onClick={() => handleDelete(att)}
                      className="rounded-lg p-1.5 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600"
                      title="Delete attachment"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </aside>
  );
}
