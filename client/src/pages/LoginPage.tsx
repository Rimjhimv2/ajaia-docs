import { useState, type FormEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowRight, FileText, Lock, ShieldCheck, Sparkles, Upload } from 'lucide-react';
import { ApiError } from '../api/client';
import { DEMO_PASSWORD, useAuth } from '../context/AuthContext';
import { getInitials } from '../utils/format';

export function LoginPage() {
  const { demoUsers, login, register, switchDemoUser } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const redirectTo = searchParams.get('redirect') || '/';

  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [roleTitle, setRoleTitle] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [switchingEmail, setSwitchingEmail] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleDemoLogin(demoEmail: string) {
    setError(null);
    setSwitchingEmail(demoEmail);
    try {
      await switchDemoUser(demoEmail);
      navigate(redirectTo, { replace: true });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to sign in with demo account.');
    } finally {
      setSwitchingEmail(null);
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      if (mode === 'login') {
        await login(email.trim(), password);
      } else {
        await register({
          name: name.trim(),
          email: email.trim(),
          password,
          roleTitle: roleTitle.trim() || undefined,
        });
      }
      navigate(redirectTo, { replace: true });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Authentication failed.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-blue-50/40 to-slate-100 px-4 py-10">
      <div className="mx-auto grid max-w-5xl items-start gap-8 lg:grid-cols-12">
        {/* Product intro + 1-click demo accounts */}
        <div className="space-y-6 lg:col-span-7">
          <div className="inline-flex items-center gap-2 rounded-full border border-blue-200 bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700">
            <Sparkles className="h-3.5 w-3.5" />
            Ajaia Internal Productivity Prototype
          </div>

          <div>
            <div className="flex items-center gap-3">
              <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-600 text-white shadow-sm">
                <FileText className="h-6 w-6" />
              </span>
              <h1 className="text-3xl font-bold tracking-tight text-slate-900">Ajaia Docs</h1>
            </div>
            <p className="mt-3 max-w-xl text-base leading-relaxed text-slate-600">
              A lightweight collaborative document workspace built for focused drafting, structured
              file imports, and role-based team sharing.
            </p>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-xl border border-slate-200/80 bg-white p-4 shadow-xs">
              <FileText className="h-5 w-5 text-blue-600" />
              <h3 className="mt-2 text-sm font-semibold text-slate-900">Rich-Text Canvas</h3>
              <p className="mt-1 text-xs text-slate-500">
                Headings, inline marks, lists, autosave, and Markdown/PDF export.
              </p>
            </div>
            <div className="rounded-xl border border-slate-200/80 bg-white p-4 shadow-xs">
              <Upload className="h-5 w-5 text-teal-600" />
              <h3 className="mt-2 text-sm font-semibold text-slate-900">Import & Attach</h3>
              <p className="mt-1 text-xs text-slate-500">
                Convert .txt, .md, and .docx into editable docs and attach supporting files.
              </p>
            </div>
            <div className="rounded-xl border border-slate-200/80 bg-white p-4 shadow-xs">
              <ShieldCheck className="h-5 w-5 text-violet-600" />
              <h3 className="mt-2 text-sm font-semibold text-slate-900">Role-Based Access</h3>
              <p className="mt-1 text-xs text-slate-500">
                Owner, Editor, and Read-only Viewer permissions enforced by the API.
              </p>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  Quick Sign-In (Seeded Team Accounts)
                </h2>
                <p className="text-xs text-slate-500">
                  Click any teammate to sign in immediately, or use password{' '}
                  <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] text-slate-700">
                    {DEMO_PASSWORD}
                  </code>
                </p>
              </div>
            </div>

            <div className="mt-4 grid gap-2.5 sm:grid-cols-3">
              {demoUsers.map((demo) => (
                <button
                  key={demo.id}
                  type="button"
                  disabled={Boolean(switchingEmail)}
                  onClick={() => handleDemoLogin(demo.email)}
                  className="group flex flex-col justify-between rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 text-left transition hover:border-blue-400 hover:bg-blue-50/50 disabled:opacity-60"
                  data-testid={`demo-login-${demo.id}`}
                >
                  <div className="flex items-center gap-2.5">
                    <span
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-semibold text-white"
                      style={{ backgroundColor: demo.avatarColor }}
                    >
                      {getInitials(demo.name)}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-slate-900">{demo.name}</p>
                      <p className="truncate text-[11px] text-slate-500">{demo.roleTitle}</p>
                    </div>
                  </div>
                  <div className="mt-3 flex items-center justify-between text-xs font-medium text-blue-600">
                    <span className="truncate text-[11px] text-slate-500">{demo.email}</span>
                    <ArrowRight className="h-3.5 w-3.5 shrink-0 transition-transform group-hover:translate-x-0.5" />
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Standard Email/Password Auth Card */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-5">
          <div className="flex rounded-lg bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError(null);
              }}
              className={`flex-1 rounded-md py-1.5 text-sm font-medium transition ${
                mode === 'login' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              Sign in
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError(null);
              }}
              className={`flex-1 rounded-md py-1.5 text-sm font-medium transition ${
                mode === 'register' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              Create account
            </button>
          </div>

          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            {mode === 'register' && (
              <>
                <div>
                  <label htmlFor="auth-name" className="block text-xs font-medium text-slate-700">
                    Full Name
                  </label>
                  <input
                    id="auth-name"
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Jordan Lee"
                    className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
                  />
                </div>
                <div>
                  <label htmlFor="auth-role" className="block text-xs font-medium text-slate-700">
                    Team Role <span className="text-slate-400">(optional)</span>
                  </label>
                  <input
                    id="auth-role"
                    type="text"
                    value={roleTitle}
                    onChange={(e) => setRoleTitle(e.target.value)}
                    placeholder="Product Engineer"
                    className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
                  />
                </div>
              </>
            )}

            <div>
              <label htmlFor="auth-email" className="block text-xs font-medium text-slate-700">
                Work Email
              </label>
              <input
                id="auth-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="maya@ajaia.dev"
                className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
              />
            </div>

            <div>
              <label htmlFor="auth-password" className="block text-xs font-medium text-slate-700">
                Password
              </label>
              <input
                id="auth-password"
                type="password"
                required
                minLength={mode === 'register' ? 6 : 1}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={mode === 'login' ? DEMO_PASSWORD : 'At least 6 characters'}
                className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
              />
            </div>

            {error && (
              <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-blue-700 disabled:opacity-50"
            >
              <Lock className="h-4 w-4" />
              {submitting
                ? 'Authenticating...'
                : mode === 'login'
                  ? 'Sign in to Workspace'
                  : 'Create Workspace Account'}
            </button>
          </form>

          <p className="mt-4 text-center text-xs text-slate-400">
            Sessions are isolated per browser tab so you can test two collaborators side-by-side.
          </p>
        </div>
      </div>
    </div>
  );
}
