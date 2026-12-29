import { useState, type ChangeEvent, type DragEvent, type FormEvent } from 'react';
import { FileText, Upload, X } from 'lucide-react';
import { api, ApiError } from '../api/client';
import type { DocumentDetail } from '../types';
import { formatBytes } from '../utils/format';

interface ImportModalProps {
  open: boolean;
  onClose: () => void;
  onImported: (doc: DocumentDetail) => void;
}

const ACCEPTED_EXTENSIONS = ['.txt', '.md', '.docx'];
const MAX_BYTES = 5 * 1024 * 1024;

export function ImportModal({ open, onClose, onImported }: ImportModalProps) {
  const [file, setFile] = useState<File | null>(null);
  const [customTitle, setCustomTitle] = useState('');
  const [dragActive, setDragActive] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  function validateAndSelect(candidate: File | null) {
    setError(null);
    if (!candidate) return;

    const lower = candidate.name.toLowerCase();
    const hasValidExt = ACCEPTED_EXTENSIONS.some((ext) => lower.endsWith(ext));
    if (!hasValidExt) {
      setFile(null);
      setError('Unsupported file format. Please upload a .txt, .md, or .docx file.');
      return;
    }

    if (candidate.size === 0) {
      setFile(null);
      setError('Selected file is empty.');
      return;
    }

    if (candidate.size > MAX_BYTES) {
      setFile(null);
      setError('File exceeds the 5 MB upload limit.');
      return;
    }

    setFile(candidate);
    if (!customTitle.trim()) {
      setCustomTitle(candidate.name.replace(/\.[^.]+$/, ''));
    }
  }

  function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
    validateAndSelect(e.target.files?.[0] ?? null);
  }

  function handleDrop(e: DragEvent<HTMLLabelElement>) {
    e.preventDefault();
    setDragActive(false);
    validateAndSelect(e.dataTransfer.files?.[0] ?? null);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!file) {
      setError('Please choose a .txt, .md, or .docx file to import.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const { document } = await api.importDocument(file, customTitle.trim() || undefined);
      setFile(null);
      setCustomTitle('');
      onImported(document);
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : 'Unable to import file. Please try again.'
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-[1px]">
      <div
        className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white shadow-xl"
        role="dialog"
        aria-modal="true"
        aria-labelledby="import-modal-title"
      >
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
          <div>
            <h2 id="import-modal-title" className="text-base font-semibold text-slate-900">
              Import Document
            </h2>
            <p className="text-xs text-slate-500">
              Convert an existing file into a new editable document
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
            aria-label="Close import modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 px-6 py-5">
          <label
            onDragOver={(e) => {
              e.preventDefault();
              setDragActive(true);
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={handleDrop}
            className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-4 py-8 text-center transition ${
              dragActive
                ? 'border-blue-500 bg-blue-50/70'
                : 'border-slate-200 bg-slate-50/60 hover:border-slate-300 hover:bg-slate-50'
            }`}
          >
            <input
              type="file"
              accept=".txt,.md,.docx"
              onChange={handleFileChange}
              className="sr-only"
              data-testid="import-file-input"
            />
            {file ? (
              <div className="flex flex-col items-center gap-1.5">
                <span className="flex h-11 w-11 items-center justify-center rounded-full bg-blue-100 text-blue-600">
                  <FileText className="h-5 w-5" />
                </span>
                <p className="text-sm font-medium text-slate-900">{file.name}</p>
                <p className="text-xs text-slate-500">{formatBytes(file.size)} · Click to replace</p>
              </div>
            ) : (
              <div className="flex flex-col items-center gap-1.5">
                <span className="flex h-11 w-11 items-center justify-center rounded-full bg-white text-slate-500 shadow-xs ring-1 ring-slate-200">
                  <Upload className="h-5 w-5" />
                </span>
                <p className="text-sm font-medium text-slate-800">
                  Drop a file here, or <span className="text-blue-600">browse</span>
                </p>
                <p className="text-xs text-slate-500">
                  Supported formats: <span className="font-medium">.txt</span>,{' '}
                  <span className="font-medium">.md</span>,{' '}
                  <span className="font-medium">.docx</span> (max 5 MB)
                </p>
              </div>
            )}
          </label>

          <div>
            <label htmlFor="import-title" className="block text-xs font-medium text-slate-700">
              Document Title
            </label>
            <input
              id="import-title"
              type="text"
              value={customTitle}
              onChange={(e) => setCustomTitle(e.target.value)}
              placeholder="Defaults to uploaded filename"
              maxLength={200}
              className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
            />
          </div>

          {error && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
              {error}
            </div>
          )}

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || !file}
              className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white shadow-xs transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {submitting ? 'Importing...' : 'Import & Open'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
