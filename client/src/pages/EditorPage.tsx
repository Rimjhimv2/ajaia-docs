import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { EditorContent, useEditor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Underline from '@tiptap/extension-underline';
import Placeholder from '@tiptap/extension-placeholder';
import {
  AlertCircle,
  ArrowLeft,
  Check,
  ChevronDown,
  Download,
  Eye,
  FileDown,
  FileText,
  Paperclip,
  Printer,
  Save,
  Share2,
} from 'lucide-react';
import { api, ApiError } from '../api/client';
import { AttachmentsDrawer } from '../components/AttachmentsDrawer';
import { EditorToolbar } from '../components/EditorToolbar';
import { ShareModal } from '../components/ShareModal';
import { UserMenu } from '../components/UserMenu';
import { useAuth } from '../context/AuthContext';
import type { DocumentDetail } from '../types';
import { formatRelativeTime } from '../utils/format';

type SaveState = 'saved' | 'unsaved' | 'saving' | 'error';

export function EditorPage() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();

  const [doc, setDoc] = useState<DocumentDetail | null>(null);
  const [titleInput, setTitleInput] = useState('');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<{ status: number; message: string } | null>(null);

  const [saveState, setSaveState] = useState<SaveState>('saved');
  const [saveError, setSaveError] = useState<string | null>(null);
  const [shareOpen, setShareOpen] = useState(false);
  const [attachmentsOpen, setAttachmentsOpen] = useState(false);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);

  const autosaveTimerRef = useRef<number | null>(null);
  const exportMenuRef = useRef<HTMLDivElement | null>(null);
  const docRef = useRef<DocumentDetail | null>(null);
  const hydratingRef = useRef(false);
  const activeUserIdRef = useRef<string | null>(null);
  const loadedForUserIdRef = useRef<string | null>(null);

  docRef.current = doc;
  activeUserIdRef.current = user?.id ?? null;

  const canEdit = doc?.accessRole === 'owner' || doc?.accessRole === 'editor';

  const cancelPendingAutosave = useCallback(() => {
    if (autosaveTimerRef.current !== null) {
      window.clearTimeout(autosaveTimerRef.current);
      autosaveTimerRef.current = null;
    }
  }, []);

  const persistContent = useCallback(
    async (payload: {
      title?: string;
      contentJson?: Record<string, unknown>;
      contentHtml?: string;
      plainText?: string;
    }) => {
      if (!id) return;
      if (loadedForUserIdRef.current !== activeUserIdRef.current) return;
      setSaveState('saving');
      setSaveError(null);
      try {
        const res = await api.updateDocument(id, payload);
        setDoc(res.document);
        setSaveState('saved');
      } catch (err) {
        setSaveState('error');
        setSaveError(err instanceof ApiError ? err.message : 'Failed to save changes.');
      }
    },
    [id]
  );

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: { levels: [1, 2, 3] },
      }),
      Underline,
      Placeholder.configure({
        placeholder: 'Start writing your document...',
      }),
    ],
    content: '<p></p>',
    editable: false,
    onUpdate: ({ editor: instance }) => {
      if (hydratingRef.current) return;
      if (loadedForUserIdRef.current !== activeUserIdRef.current) return;
      const activeDoc = docRef.current;
      if (!activeDoc || (activeDoc.accessRole !== 'owner' && activeDoc.accessRole !== 'editor')) {
        return;
      }

      setSaveState('unsaved');
      cancelPendingAutosave();

      autosaveTimerRef.current = window.setTimeout(() => {
        persistContent({
          contentJson: instance.getJSON() as Record<string, unknown>,
          contentHtml: instance.getHTML(),
          plainText: instance.getText(),
        });
      }, 800);
    },
  });

  const loadDocument = useCallback(async () => {
    if (!id) return;
    const requestedForUserId = activeUserIdRef.current;
    loadedForUserIdRef.current = null;
    cancelPendingAutosave();
    setLoading(true);
    setLoadError(null);
    try {
      const res = await api.getDocument(id);
      if (activeUserIdRef.current !== requestedForUserId) return;
      loadedForUserIdRef.current = requestedForUserId;
      setDoc(res.document);
      setTitleInput(res.document.title);
      setSaveState('saved');
    } catch (err) {
      if (activeUserIdRef.current !== requestedForUserId) return;
      if (err instanceof ApiError) {
        setLoadError({ status: err.status, message: err.message });
      } else {
        setLoadError({ status: 500, message: 'Unable to load document.' });
      }
      setDoc(null);
    } finally {
      setLoading(false);
    }
  }, [id, cancelPendingAutosave]);

  useEffect(() => {
    cancelPendingAutosave();
    loadDocument();
  }, [loadDocument, user?.id, cancelPendingAutosave]);

  // Sync editor content & editability without triggering update/unsaved state
  useEffect(() => {
    if (!editor || !doc) return;
    const editable = doc.accessRole === 'owner' || doc.accessRole === 'editor';
    hydratingRef.current = true;
    editor.setEditable(editable, false);
    const targetContent = doc.contentJson ?? doc.contentHtml ?? '<p></p>';
    editor.commands.setContent(targetContent, false);
    setSaveState('saved');
    queueMicrotask(() => {
      hydratingRef.current = false;
    });
  }, [editor, doc?.id, doc?.accessRole, user?.id]);

  useEffect(() => {
    return () => {
      cancelPendingAutosave();
    };
  }, [cancelPendingAutosave]);

  useEffect(() => {
    function handleOutsideClick(e: MouseEvent) {
      if (exportMenuRef.current && !exportMenuRef.current.contains(e.target as Node)) {
        setExportMenuOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  const handleManualSave = useCallback(async () => {
    if (!editor || !canEdit || !doc) return;
    if (autosaveTimerRef.current !== null) {
      window.clearTimeout(autosaveTimerRef.current);
      autosaveTimerRef.current = null;
    }

    const trimmedTitle = titleInput.trim();
    const payload: {
      title?: string;
      contentJson: Record<string, unknown>;
      contentHtml: string;
      plainText: string;
    } = {
      contentJson: editor.getJSON() as Record<string, unknown>,
      contentHtml: editor.getHTML(),
      plainText: editor.getText(),
    };
    if (trimmedTitle && trimmedTitle !== doc.title) {
      payload.title = trimmedTitle;
    }
    await persistContent(payload);
  }, [editor, canEdit, doc, titleInput, persistContent]);

  // Ctrl/Cmd + S shortcut
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        handleManualSave();
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleManualSave]);

  async function commitTitleRename() {
    if (!doc || !canEdit) return;
    const trimmed = titleInput.trim();
    if (!trimmed) {
      setTitleInput(doc.title);
      return;
    }
    if (trimmed === doc.title) return;
    await persistContent({ title: trimmed });
  }

  async function handleExportMarkdown() {
    if (!doc) return;
    setExportMenuOpen(false);
    try {
      await api.exportMarkdown(doc.id, doc.title);
    } catch (err) {
      setSaveError(err instanceof ApiError ? err.message : 'Export failed.');
    }
  }

  function handleExportPdf() {
    setExportMenuOpen(false);
    window.print();
  }

  if (loading) {
    return (
      <div className="flex min-h-screen flex-col bg-slate-100">
        <div className="h-14 border-b border-slate-200 bg-white" />
        <div className="mx-auto mt-10 h-[600px] w-full max-w-[816px] animate-pulse rounded-xl bg-white shadow-sm" />
      </div>
    );
  }

  if (loadError || !doc) {
    return (
      <div className="min-h-screen bg-slate-50">
        <header className="border-b border-slate-200 bg-white px-6 py-3">
          <div className="mx-auto flex max-w-5xl items-center justify-between">
            <Link
              to="/"
              className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-slate-900"
            >
              <ArrowLeft className="h-4 w-4" />
              Back to Documents
            </Link>
            <UserMenu onSwitched={loadDocument} />
          </div>
        </header>
        <div className="mx-auto mt-20 max-w-md rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-xs">
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-rose-50 text-rose-600">
            <AlertCircle className="h-6 w-6" />
          </span>
          <h1 className="mt-4 text-lg font-semibold text-slate-900">
            {loadError?.status === 403 ? 'Access Restricted' : 'Document Not Found'}
          </h1>
          <p className="mt-2 text-sm text-slate-600">
            {loadError?.message ?? 'This document does not exist or could not be opened.'}
          </p>
          <p className="mt-2 text-xs text-slate-400">
            Currently signed in as <strong>{user?.name}</strong> ({user?.email}). You can switch
            accounts above or return to your workspace.
          </p>
          <Link
            to="/"
            className="mt-6 inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
          >
            <ArrowLeft className="h-4 w-4" />
            Go to Workspace
          </Link>
        </div>
      </div>
    );
  }

  const plainText = editor?.getText() ?? doc.plainText;
  const wordCount = plainText.trim() ? plainText.trim().split(/\s+/).length : 0;
  const charCount = plainText.length;

  return (
    <div className="flex min-h-screen flex-col bg-slate-100">
      {/* Top Document Bar */}
      <header className="no-print sticky top-0 z-30 border-b border-slate-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <Link
              to="/"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-600 transition hover:bg-slate-50 hover:text-slate-900"
              title="Back to all documents"
              aria-label="Back to all documents"
            >
              <ArrowLeft className="h-4 w-4" />
            </Link>

            <span className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-600 text-white sm:flex">
              <FileText className="h-5 w-5" />
            </span>

            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                {canEdit ? (
                  <input
                    type="text"
                    value={titleInput}
                    maxLength={200}
                    onChange={(e) => setTitleInput(e.target.value)}
                    onBlur={commitTitleRename}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.currentTarget.blur();
                      }
                    }}
                    aria-label="Document title"
                    data-testid="doc-title-input"
                    className="w-full max-w-md truncate rounded-md border border-transparent px-1.5 py-0.5 text-base font-semibold text-slate-900 outline-none transition hover:border-slate-200 focus:border-blue-500 focus:bg-white focus:ring-2 focus:ring-blue-500/20"
                  />
                ) : (
                  <h1 className="truncate px-1 text-base font-semibold text-slate-900">
                    {doc.title}
                  </h1>
                )}

                {doc.isOwner ? (
                  <span className="hidden shrink-0 rounded-full bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-blue-700 ring-1 ring-blue-200/70 md:inline-flex">
                    Owner
                  </span>
                ) : (
                  <span
                    className={`hidden shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 md:inline-flex ${
                      doc.accessRole === 'editor'
                        ? 'bg-teal-50 text-teal-700 ring-teal-200/70'
                        : 'bg-violet-50 text-violet-700 ring-violet-200/70'
                    }`}
                  >
                    Shared by {doc.owner.name} ·{' '}
                    {doc.accessRole === 'editor' ? 'Editor' : 'Read-only Viewer'}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-3 px-1.5 text-[11px] text-slate-500">
                {canEdit ? (
                  <span className="inline-flex items-center gap-1" data-testid="save-status">
                    {saveState === 'saving' && 'Saving changes...'}
                    {saveState === 'unsaved' && 'Unsaved changes'}
                    {saveState === 'error' && (
                      <span className="font-medium text-rose-600">{saveError || 'Save failed'}</span>
                    )}
                    {saveState === 'saved' && (
                      <>
                        <Check className="h-3 w-3 text-emerald-600" />
                        Saved {formatRelativeTime(doc.updatedAt)}
                      </>
                    )}
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-violet-700">
                    <Eye className="h-3 w-3" />
                    Read-only view
                  </span>
                )}
                {doc.sourceFilename && (
                  <span className="hidden sm:inline">Source: {doc.sourceFilename}</span>
                )}
              </div>
            </div>
          </div>

          {/* Right Action Controls */}
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            {canEdit && (
              <button
                type="button"
                onClick={handleManualSave}
                disabled={saveState === 'saving'}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50"
                title="Save now (Ctrl/Cmd+S)"
                data-testid="manual-save-btn"
              >
                <Save className="h-3.5 w-3.5 text-slate-500" />
                <span className="hidden sm:inline">Save</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setAttachmentsOpen((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
                attachmentsOpen
                  ? 'border-blue-300 bg-blue-50 text-blue-700'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
              data-testid="toggle-attachments-btn"
            >
              <Paperclip className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Attachments</span>
              <span className="rounded-full bg-slate-100 px-1.5 py-0.2 text-[11px] font-semibold text-slate-700">
                {doc.attachments.length}
              </span>
            </button>

            <div ref={exportMenuRef} className="relative">
              <button
                type="button"
                onClick={() => setExportMenuOpen((prev) => !prev)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50"
                data-testid="export-menu-btn"
              >
                <Download className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Export</span>
                <ChevronDown className="h-3 w-3 text-slate-400" />
              </button>

              {exportMenuOpen && (
                <div className="absolute right-0 z-40 mt-1.5 w-52 rounded-xl border border-slate-200 bg-white p-1.5 shadow-lg">
                  <button
                    type="button"
                    onClick={handleExportMarkdown}
                    className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <FileDown className="h-4 w-4 text-slate-500" />
                    Download Markdown (.md)
                  </button>
                  <button
                    type="button"
                    onClick={handleExportPdf}
                    className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <Printer className="h-4 w-4 text-slate-500" />
                    Print / Save as PDF
                  </button>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => setShareOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-2.5 py-1.5 text-xs font-semibold text-white shadow-xs transition hover:bg-blue-700 sm:px-3"
              data-testid="open-share-btn"
            >
              <Share2 className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Share</span>
              {doc.shares.length > 0 && (
                <span className="rounded-full bg-blue-500 px-1.5 text-[10px]">
                  {doc.shares.length}
                </span>
              )}
            </button>

            <UserMenu onBeforeSwitch={cancelPendingAutosave} />
          </div>
        </div>

        {/* Formatting Toolbar or Read-Only Banner */}
        {canEdit ? (
          <EditorToolbar editor={editor} readOnly={false} />
        ) : (
          <div className="flex items-center justify-between border-t border-violet-100 bg-violet-50/80 px-4 py-2 text-xs text-violet-900">
            <span className="flex items-center gap-2 font-medium">
              <Eye className="h-3.5 w-3.5 text-violet-600" />
              You have <strong>Viewer (read-only)</strong> access to this document owned by{' '}
              {doc.owner.name}.
            </span>
            <span className="hidden text-violet-700 sm:inline">
              You can read, export, and download attachments.
            </span>
          </div>
        )}
      </header>

      {/* Main Canvas + Optional Attachments Sidebar */}
      <div className="flex flex-1 overflow-hidden">
        <main className="flex-1 overflow-y-auto px-4 py-8 sm:px-8">
          <div className="print-canvas mx-auto max-w-[816px] rounded-xl border border-slate-200/90 bg-white px-8 py-10 shadow-sm sm:px-14 sm:py-12">
            {/* Title rendered only in printed PDF */}
            <div className="hidden print:mb-6 print:block print:border-b print:border-slate-200 print:pb-3">
              <h1 className="text-3xl font-bold text-slate-900">{doc.title}</h1>
              <p className="mt-1 text-xs text-slate-500">
                Owner: {doc.owner.name} ({doc.owner.email})
              </p>
            </div>

            <div className="ajaia-editor">
              <EditorContent editor={editor} />
            </div>

            <div className="no-print mt-10 flex items-center justify-between border-t border-slate-100 pt-4 text-xs text-slate-400">
              <span>
                {wordCount} {wordCount === 1 ? 'word' : 'words'} · {charCount} characters
              </span>
              <span>Owner: {doc.owner.name}</span>
            </div>
          </div>
        </main>

        <AttachmentsDrawer
          open={attachmentsOpen}
          documentId={doc.id}
          canEdit={Boolean(canEdit)}
          attachments={doc.attachments}
          onClose={() => setAttachmentsOpen(false)}
          onAttachmentsUpdated={(attachments) =>
            setDoc((prev) =>
              prev ? { ...prev, attachments, attachmentCount: attachments.length } : null
            )
          }
        />
      </div>

      <ShareModal
        open={shareOpen}
        documentId={doc.id}
        documentTitle={doc.title}
        isOwner={doc.isOwner}
        owner={doc.owner}
        shares={doc.shares}
        onClose={() => setShareOpen(false)}
        onSharesUpdated={(shares) =>
          setDoc((prev) => (prev ? { ...prev, shares, shareCount: shares.length } : null))
        }
      />
    </div>
  );
}
