import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  FileText,
  FolderOpen,
  Paperclip,
  Pencil,
  Plus,
  Search,
  Share2,
  Trash2,
  Upload,
  Users,
} from 'lucide-react';
import { api, ApiError } from '../api/client';
import { ImportModal } from '../components/ImportModal';
import { ShareModal } from '../components/ShareModal';
import { UserMenu } from '../components/UserMenu';
import { useAuth } from '../context/AuthContext';
import type { DocumentDetail, DocumentSummary } from '../types';
import { formatRelativeTime, getInitials } from '../utils/format';

type ScopeFilter = 'all' | 'owned' | 'shared';

const SOURCE_LABELS: Record<string, string | null> = {
  blank: null,
  import_txt: 'Imported .txt',
  import_md: 'Imported .md',
  import_docx: 'Imported .docx',
};

export function DashboardPage() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [allDocs, setAllDocs] = useState<DocumentSummary[]>([]);
  const [scope, setScope] = useState<ScopeFilter>('all');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [importOpen, setImportOpen] = useState(false);
  const [renameTarget, setRenameTarget] = useState<DocumentSummary | null>(null);
  const [renameTitle, setRenameTitle] = useState('');
  const [renameSaving, setRenameSaving] = useState(false);

  const [shareDetail, setShareDetail] = useState<DocumentDetail | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<DocumentSummary | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadDocuments = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.listDocuments('all');
      setAllDocs(res.documents);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to load documents.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDocuments();
  }, [loadDocuments, user?.id]);

  const counts = useMemo(() => {
    const owned = allDocs.filter((d) => d.isOwner).length;
    const shared = allDocs.filter((d) => !d.isOwner).length;
    return { all: allDocs.length, owned, shared };
  }, [allDocs]);

  const filteredDocs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allDocs.filter((doc) => {
      if (scope === 'owned' && !doc.isOwner) return false;
      if (scope === 'shared' && doc.isOwner) return false;
      if (!q) return true;
      return (
        doc.title.toLowerCase().includes(q) ||
        doc.plainTextPreview.toLowerCase().includes(q) ||
        doc.owner.name.toLowerCase().includes(q)
      );
    });
  }, [allDocs, scope, search]);

  async function handleCreateDocument() {
    setCreating(true);
    setError(null);
    try {
      const { document } = await api.createDocument({ title: 'Untitled Document' });
      navigate(`/docs/${document.id}`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not create document.');
      setCreating(false);
    }
  }

  async function handleRenameSubmit(e: FormEvent) {
    e.preventDefault();
    if (!renameTarget) return;
    const trimmed = renameTitle.trim();
    if (!trimmed) return;

    setRenameSaving(true);
    try {
      await api.updateDocument(renameTarget.id, { title: trimmed });
      setRenameTarget(null);
      await loadDocuments();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Rename failed.');
    } finally {
      setRenameSaving(false);
    }
  }

  async function handleOpenShare(doc: DocumentSummary) {
    try {
      const res = await api.getDocument(doc.id);
      setShareDetail(res.document);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to open sharing settings.');
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.deleteDocument(deleteTarget.id);
      setDeleteTarget(null);
      await loadDocuments();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Delete failed.');
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-xs">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2.5 px-4 py-3 sm:gap-4 sm:px-6">
          <Link to="/" className="flex min-w-0 items-center gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-600 text-white shadow-xs">
              <FileText className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <span className="block truncate text-base font-bold tracking-tight text-slate-900">
                Ajaia Docs
              </span>
              <span className="hidden text-[11px] text-slate-500 sm:block">
                Team Document Workspace
              </span>
            </div>
          </Link>

          <div className="flex items-center gap-2 sm:gap-3">
            <button
              type="button"
              onClick={() => setImportOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-sm font-medium text-slate-700 shadow-xs transition hover:border-slate-300 hover:bg-slate-50 sm:px-3"
              data-testid="open-import-btn"
              title="Import .txt, .md, or .docx file"
            >
              <Upload className="h-4 w-4 text-slate-500" />
              <span className="hidden sm:inline">Import File</span>
            </button>
            <button
              type="button"
              disabled={creating}
              onClick={handleCreateDocument}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-2 text-sm font-semibold text-white shadow-xs transition hover:bg-blue-700 disabled:opacity-60 sm:px-3.5"
              data-testid="new-doc-btn"
            >
              <Plus className="h-4 w-4" />
              <span className="hidden sm:inline">
                {creating ? 'Creating...' : 'New Document'}
              </span>
              <span className="sm:hidden">{creating ? '...' : 'New'}</span>
            </button>
            <UserMenu onSwitched={loadDocuments} />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        {/* Controls Row */}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex w-full flex-wrap gap-1 rounded-xl border border-slate-200 bg-white p-1 shadow-xs sm:inline-flex sm:w-auto sm:flex-nowrap">
            {(
              [
                { id: 'all', label: 'All Documents', count: counts.all },
                { id: 'owned', label: 'Owned by me', count: counts.owned },
                { id: 'shared', label: 'Shared with me', count: counts.shared },
              ] as const
            ).map((tab) => {
              const active = scope === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setScope(tab.id)}
                  className={`inline-flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs font-medium transition sm:flex-initial sm:gap-2 sm:px-3 sm:text-sm ${
                    active
                      ? 'bg-blue-600 text-white shadow-xs'
                      : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                  }`}
                  data-testid={`scope-tab-${tab.id}`}
                >
                  <span>{tab.label}</span>
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[11px] font-semibold ${
                      active ? 'bg-blue-500 text-white' : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {tab.count}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="relative w-full sm:w-72">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search title, text, or owner..."
              className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 shadow-xs outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
            />
          </div>
        </div>

        {error && (
          <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">
            {error}
          </div>
        )}

        {/* Document List */}
        <div className="mt-6">
          {loading ? (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {[1, 2, 3].map((n) => (
                <div
                  key={n}
                  className="h-44 animate-pulse rounded-2xl border border-slate-200 bg-white p-5"
                />
              ))}
            </div>
          ) : filteredDocs.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-16 text-center">
              <span className="flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-slate-400">
                <FolderOpen className="h-6 w-6" />
              </span>
              <h3 className="mt-3 text-base font-semibold text-slate-900">
                {search.trim() ? 'No matching documents' : 'No documents in this view yet'}
              </h3>
              <p className="mt-1 max-w-sm text-sm text-slate-500">
                {scope === 'shared'
                  ? 'Documents shared with you by teammates will appear here with your Editor or Viewer role.'
                  : 'Create a blank document or import a .txt, .md, or .docx file to get started.'}
              </p>
              {scope !== 'shared' && (
                <div className="mt-5 flex gap-2.5">
                  <button
                    type="button"
                    onClick={() => setImportOpen(true)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <Upload className="h-4 w-4" />
                    Import File
                  </button>
                  <button
                    type="button"
                    onClick={handleCreateDocument}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-sm font-semibold text-white hover:bg-blue-700"
                  >
                    <Plus className="h-4 w-4" />
                    New Document
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {filteredDocs.map((doc) => {
                const sourceLabel = SOURCE_LABELS[doc.sourceType];
                const canRename = doc.accessRole === 'owner' || doc.accessRole === 'editor';
                return (
                  <article
                    key={doc.id}
                    className="group flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-xs transition hover:border-blue-300 hover:shadow-md"
                    data-testid={`doc-card-${doc.id}`}
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        {doc.isOwner ? (
                          <span className="inline-flex items-center rounded-full bg-blue-50 px-2.5 py-0.5 text-[11px] font-semibold text-blue-700 ring-1 ring-blue-200/70">
                            Owned by you
                          </span>
                        ) : (
                          <span
                            className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold ring-1 ${
                              doc.accessRole === 'editor'
                                ? 'bg-teal-50 text-teal-700 ring-teal-200/70'
                                : 'bg-violet-50 text-violet-700 ring-violet-200/70'
                            }`}
                          >
                            Shared · {doc.accessRole === 'editor' ? 'Editor' : 'Viewer'}
                          </span>
                        )}

                        {sourceLabel && (
                          <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                            {sourceLabel}
                          </span>
                        )}
                      </div>

                      <Link
                        to={`/docs/${doc.id}`}
                        className="mt-3 block text-base font-semibold leading-snug text-slate-900 transition group-hover:text-blue-600"
                      >
                        {doc.title}
                      </Link>

                      <p className="mt-1.5 line-clamp-2 min-h-[2.5rem] text-xs leading-relaxed text-slate-500">
                        {doc.plainTextPreview || 'Empty document — click to start writing.'}
                      </p>
                    </div>

                    <div className="mt-4 border-t border-slate-100 pt-3">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-2">
                          <span
                            className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[10px] font-semibold text-white"
                            style={{ backgroundColor: doc.owner.avatarColor }}
                          >
                            {getInitials(doc.owner.name)}
                          </span>
                          <span className="truncate text-xs text-slate-600">
                            {doc.isOwner ? 'You' : doc.owner.name} ·{' '}
                            {formatRelativeTime(doc.updatedAt)}
                          </span>
                        </div>

                        <div className="flex shrink-0 items-center gap-1">
                          {doc.shareCount > 0 && (
                            <span
                              className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-1.5 py-0.5 text-[11px] text-slate-600"
                              title={`Shared with ${doc.shareCount} collaborator(s)`}
                            >
                              <Users className="h-3 w-3" />
                              {doc.shareCount}
                            </span>
                          )}
                          {doc.attachmentCount > 0 && (
                            <span
                              className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-1.5 py-0.5 text-[11px] text-slate-600"
                              title={`${doc.attachmentCount} attachment(s)`}
                            >
                              <Paperclip className="h-3 w-3" />
                              {doc.attachmentCount}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="mt-3 flex items-center justify-between gap-2">
                        <Link
                          to={`/docs/${doc.id}`}
                          className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-blue-600"
                        >
                          {doc.accessRole === 'viewer' ? 'View Doc' : 'Open Editor'}
                        </Link>

                        <div className="flex items-center gap-1">
                          {canRename && (
                            <button
                              type="button"
                              onClick={() => {
                                setRenameTarget(doc);
                                setRenameTitle(doc.title);
                              }}
                              className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
                              title="Rename document"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                          )}
                          {doc.isOwner && (
                            <>
                              <button
                                type="button"
                                onClick={() => handleOpenShare(doc)}
                                className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-blue-600"
                                title="Share document"
                              >
                                <Share2 className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeleteTarget(doc)}
                                className="rounded-lg p-1.5 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600"
                                title="Delete document"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </main>

      <ImportModal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        onImported={(doc) => {
          setImportOpen(false);
          navigate(`/docs/${doc.id}`);
        }}
      />

      {shareDetail && (
        <ShareModal
          open={Boolean(shareDetail)}
          documentId={shareDetail.id}
          documentTitle={shareDetail.title}
          isOwner={shareDetail.isOwner}
          owner={shareDetail.owner}
          shares={shareDetail.shares}
          onClose={() => setShareDetail(null)}
          onSharesUpdated={(shares) => {
            setShareDetail((prev) => (prev ? { ...prev, shares } : null));
            loadDocuments();
          }}
        />
      )}

      {/* Rename Modal */}
      {renameTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <form
            onSubmit={handleRenameSubmit}
            className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl"
          >
            <h2 className="text-base font-semibold text-slate-900">Rename Document</h2>
            <input
              type="text"
              autoFocus
              required
              maxLength={200}
              value={renameTitle}
              onChange={(e) => setRenameTitle(e.target.value)}
              className="mt-3 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
            />
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRenameTarget(null)}
                className="rounded-lg border border-slate-200 px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={renameSaving || !renameTitle.trim()}
                className="rounded-lg bg-blue-600 px-3.5 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
              >
                {renameSaving ? 'Saving...' : 'Save Name'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
            <h2 className="text-base font-semibold text-slate-900">Delete Document?</h2>
            <p className="mt-2 text-sm text-slate-600">
              This will permanently delete <strong>{deleteTarget.title}</strong>, its sharing
              permissions, and any attached files.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="rounded-lg border border-slate-200 px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleConfirmDelete}
                className="rounded-lg bg-rose-600 px-3.5 py-2 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
              >
                {deleting ? 'Deleting...' : 'Delete Forever'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
