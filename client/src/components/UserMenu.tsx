import { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, LogOut, Users } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { getInitials } from '../utils/format';

interface UserMenuProps {
  onBeforeSwitch?: () => void;
  onSwitched?: () => void;
}

export function UserMenu({ onBeforeSwitch, onSwitched }: UserMenuProps) {
  const { user, demoUsers, switchDemoUser, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const [switchingEmail, setSwitchingEmail] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    function handleOutsideClick(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  if (!user) return null;

  async function handleSwitch(email: string) {
    if (email === user?.email) {
      setOpen(false);
      return;
    }
    setSwitchingEmail(email);
    onBeforeSwitch?.();
    try {
      await switchDemoUser(email);
      setOpen(false);
      onSwitched?.();
    } finally {
      setSwitchingEmail(null);
    }
  }

  return (
    <div ref={containerRef} className="relative no-print">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="flex items-center gap-2.5 rounded-full border border-slate-200 bg-white py-1 pl-1.5 pr-3 text-left text-sm shadow-xs transition hover:border-slate-300 hover:bg-slate-50"
        aria-haspopup="menu"
        aria-expanded={open}
        data-testid="user-menu-trigger"
      >
        <span
          className="flex h-7 w-7 items-center justify-center rounded-full text-xs font-semibold text-white"
          style={{ backgroundColor: user.avatarColor }}
        >
          {getInitials(user.name)}
        </span>
        <span className="hidden sm:block leading-tight">
          <span className="block font-medium text-slate-800">{user.name}</span>
          <span className="block text-[11px] text-slate-500">{user.roleTitle}</span>
        </span>
        <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
      </button>

      {open && (
        <div
          className="absolute right-0 z-50 mt-2 w-72 rounded-xl border border-slate-200 bg-white p-2 shadow-lg"
          role="menu"
        >
          <div className="border-b border-slate-100 px-3 py-2">
            <p className="text-xs font-medium uppercase tracking-wider text-slate-400">
              Signed in as
            </p>
            <p className="mt-0.5 text-sm font-semibold text-slate-900">{user.name}</p>
            <p className="text-xs text-slate-500">{user.email}</p>
          </div>

          {demoUsers.length > 0 && (
            <div className="py-2">
              <div className="flex items-center gap-1.5 px-3 py-1 text-[11px] font-medium uppercase tracking-wider text-slate-400">
                <Users className="h-3 w-3" />
                Switch Demo Account
              </div>
              <div className="mt-1 space-y-0.5">
                {demoUsers.map((demo) => {
                  const isActive = demo.id === user.id;
                  const isSwitching = switchingEmail === demo.email;
                  return (
                    <button
                      key={demo.id}
                      type="button"
                      disabled={Boolean(switchingEmail)}
                      onClick={() => handleSwitch(demo.email)}
                      className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm transition ${
                        isActive ? 'bg-blue-50 text-blue-900' : 'text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <span
                        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold text-white"
                        style={{ backgroundColor: demo.avatarColor }}
                      >
                        {getInitials(demo.name)}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium">
                          {isSwitching ? 'Switching...' : demo.name}
                        </span>
                        <span className="block truncate text-xs text-slate-500">
                          {demo.roleTitle} · {demo.email}
                        </span>
                      </span>
                      {isActive && <Check className="h-4 w-4 shrink-0 text-blue-600" />}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="border-t border-slate-100 pt-1">
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                logout();
              }}
              className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm font-medium text-rose-600 transition hover:bg-rose-50"
            >
              <LogOut className="h-4 w-4" />
              Sign out
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
