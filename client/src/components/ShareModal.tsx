import { useEffect, useState, type FormEvent } from 'react';
import { Crown, ShieldCheck, Trash2, UserPlus, X } from 'lucide-react';
import { api, ApiError } from '../api/client';
import type { PublicUser, ShareResponse, ShareRole } from '../types';
import { getInitials } from '../utils/format';

interface ShareModalProps {
  open: boolean;
  documentId: string;
  documentTitle: string;
  isOwner: boolean;
  owner: PublicUser;
  shares: ShareResponse[];
  onClose: () => void;
  onSharesUpdated: (shares: ShareResponse[]) => void;
}

export function ShareModal({
  open,
  documentId,
  documentTitle,
  isOwner,
  owner,
  shares,
  onClose,
  onSharesUpdated,
}: ShareModalProps) {
  const [workspaceUsers, setWorkspaceUsers] = useState<PublicUser[]>([]);
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<ShareRole>('editor');
  const [submitting, setSubmitting] = useState(false);
  const [busyUserId, setBusyUserId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !isOwner) return;
    let active = true;
    api
      .getWorkspaceUsers()
      .then((res) => {
        if (active) setWorkspaceUsers(res.users);
      })
      .catch(() => {
        // ignore directory error
      });
    return () => {
      active = false;
    };
  }, [open, isOwner]);

  if (!open) return null;

  const sharedEmails = new Set(shares.map((s) => s.user.email.toLowerCase()));
  const quickPickUsers = workspaceUsers.filter(
    (u) => u.id !== owner.id && !sharedEmails.has(u.email.toLowerCase())
  );

  async function handleGrantAccess(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setFeedback(null);
    const trimmed = email.trim();
    if (!trimmed) {
      setError('Enter a teammate email address.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await api.shareDocument(documentId, trimmed, role);
      onSharesUpdated(res.shares);
      setEmail('');
      setFeedback(`Updated access for ${trimmed}.`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to share document.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleChangeRole(userId: string, nextRole: ShareRole) {
    setError(null);
    setFeedback(null);
    setBusyUserId(userId);
    try {
      const res = await api.updateShareRole(documentId, userId, nextRole);
      onSharesUpdated(res.shares);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to update permission.');
    } finally {
      setBusyUserId(null);
    }
  }

  async function handleRevoke(userId: string, name: string) {
    setError(null);
    setFeedback(null);
    setBusyUserId(userId);
    try {
      const res = await api.revokeShare(documentId, userId);
      onSharesUpdated(res.shares);
      setFeedback(`Removed ${name}'s access.`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to revoke access.');
    } finally {
      setBusyUserId(null);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-[1px]">
      <div
        className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white shadow-xl"
        role="dialog"
        aria-modal="true"
        aria-labelledby="share-modal-title"
      >
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
          <div className="min-w-0 pr-4">
            <h2 id="share-modal-title" className="truncate text-base font-semibold text-slate-900">
              Share &ldquo;{documentTitle}&rdquo;
            </h2>
            <p className="text-xs text-slate-500">
              {isOwner
                ? 'Grant Editor (edit & attach files) or Viewer (read-only) access'
                : 'Only the document owner can modify collaborator permissions'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
            aria-label="Close sharing dialog"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-5 px-6 py-5">
          {isOwner && (
            <form onSubmit={handleGrantAccess} className="space-y-3">
              <div className="flex gap-2">
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Teammate email (e.g. alex@ajaia.dev)"
                  className="min-w-0 flex-1 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
                  data-testid="share-email-input"
                />
                <select
                  value={role}
                  onChange={(e) => setRole(e.target.value as ShareRole)}
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-sm font-medium text-slate-700 outline-none focus:border-blue-500"
                  aria-label="Permission role"
                  data-testid="share-role-select"
                >
                  <option value="editor">Editor</option>
                  <option value="viewer">Viewer</option>
                </select>
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-sm font-medium text-white shadow-xs transition hover:bg-blue-700 disabled:opacity-50"
                  data-testid="share-submit-btn"
                >
                  <UserPlus className="h-4 w-4" />
                  Share
                </button>
              </div>

              {quickPickUsers.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-xs text-slate-400">Quick add:</span>
                  {quickPickUsers.map((candidate) => (
                    <button
                      key={candidate.id}
                      type="button"
                      onClick={() => setEmail(candidate.email)}
                      className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-xs font-medium text-slate-700 transition hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700"
                    >
                      <span
                        className="h-2 w-2 rounded-full"
                        style={{ backgroundColor: candidate.avatarColor }}
                      />
                      {candidate.name}
                    </button>
                  ))}
                </div>
              )}
            </form>
          )}

          {error && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
              {error}
            </div>
          )}

          {feedback && (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-700">
              {feedback}
            </div>
          )}

          <div>
            <div className="mb-2 flex items-center gap-1.5 text-xs font-medium uppercase tracking-wider text-slate-400">
              <ShieldCheck className="h-3.5 w-3.5" />
              People with access ({shares.length + 1})
            </div>

            <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
              {/* Owner row */}
              <div className="flex items-center justify-between gap-3 px-3.5 py-2.5">
                <div className="flex min-w-0 items-center gap-2.5">
                  <span
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-semibold text-white"
                    style={{ backgroundColor: owner.avatarColor }}
                  >
                    {getInitials(owner.name)}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-slate-900">{owner.name}</p>
                    <p className="truncate text-xs text-slate-500">{owner.email}</p>
                  </div>
                </div>
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-700 ring-1 ring-amber-200/70">
                  <Crown className="h-3 w-3" />
                  Owner
                </span>
              </div>

              {/* Collaborators */}
              {shares.length === 0 ? (
                <div className="px-3.5 py-3 text-xs text-slate-500">
                  Private document — not shared with anyone yet.
                </div>
              ) : (
                shares.map((share) => (
                  <div
                    key={share.id}
                    className="flex items-center justify-between gap-3 px-3.5 py-2.5"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-semibold text-white"
                        style={{ backgroundColor: share.user.avatarColor }}
                      >
                        {getInitials(share.user.name)}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-slate-900">
                          {share.user.name}
                        </p>
                        <p className="truncate text-xs text-slate-500">{share.user.email}</p>
                      </div>
                    </div>

                    {isOwner ? (
                      <div className="flex items-center gap-1.5">
                        <select
                          value={share.role}
                          disabled={busyUserId === share.userId}
                          onChange={(e) =>
                            handleChangeRole(share.userId, e.target.value as ShareRole)
                          }
                          className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-700 outline-none focus:border-blue-500"
                          aria-label={`Change role for ${share.user.name}`}
                        >
                          <option value="editor">Editor</option>
                          <option value="viewer">Viewer</option>
                        </select>
                        <button
                          type="button"
                          disabled={busyUserId === share.userId}
                          onClick={() => handleRevoke(share.userId, share.user.name)}
                          className="rounded-lg p-1.5 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600"
                          title={`Revoke access for ${share.user.name}`}
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    ) : (
                      <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium capitalize text-slate-700">
                        {share.role}
                      </span>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
