import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  Eye,
  EyeOff,
  Loader2,
  LogOut,
} from 'lucide-react';
import { AdminRequestError, AdminUserSession, adminFetch } from '../../lib/api';

interface AdminLoginScreenProps {
  onAuthenticated: (user: AdminUserSession) => void;
  notice?: string | null;
}

export const AdminLoginScreen: React.FC<AdminLoginScreenProps> = ({
  onAuthenticated,
  notice,
}) => {
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting || !name.trim() || !password) return;

    setSubmitting(true);
    setError(null);
    try {
      const res = await adminFetch<{ ok: boolean; user: AdminUserSession }>(
        '/api/admin/auth',
        {
          method: 'POST',
          body: JSON.stringify({
            action: 'login',
            name: name.trim(),
            password,
          }),
        },
      );
      if (res.user) {
        onAuthenticated(res.user);
      }
    } catch (err) {
      if (err instanceof AdminRequestError && err.retryAfter) {
        const mins = Math.ceil(err.retryAfter / 60);
        setError(`${err.message} Try again in about ${mins} min.`);
      } else {
        setError(err instanceof Error ? err.message : 'Unable to sign in.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="cnx-auth-stage relative flex min-h-screen flex-col items-center justify-center px-5 py-12 text-white">
      <div
        aria-hidden="true"
        className="cnx-auth-grid-overlay pointer-events-none absolute inset-0"
      />

      <div className="relative z-10 w-full max-w-[432px]">
        <div className="mb-6 flex items-center justify-between">
          <Link
            to="/"
            className="inline-flex items-center gap-2 text-xs font-medium text-[#8B8F9E] hover:text-white transition-colors"
          >
            <ArrowLeft size={14} />
            Back to CodeNeuraX
          </Link>
          <span className="text-[11px] font-medium tracking-[0.12em] uppercase text-[#5E6273]">
            Restricted Access
          </span>
        </div>

        <div className="cnx-auth-clay relative overflow-hidden rounded-[26px] p-7 sm:p-9">
          <span
            aria-hidden="true"
            className="cnx-auth-prism-seam pointer-events-none absolute top-0 left-6 right-6 h-[1.5px]"
          />

          <div className="mb-7 flex flex-col items-center text-center">
            <div className="cnx-auth-emblem mb-4 flex h-14 w-14 items-center justify-center rounded-2xl">
              <img
                src="/images/codeneurax-mark.png"
                alt="CodeNeuraX"
                className="h-9 w-9 object-contain"
              />
            </div>

            <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#7B8094]">
              CodeNeuraX
            </p>
            <h1 className="mt-1.5 text-[26px] font-bold tracking-[-0.025em] text-white">
              Admin Console
            </h1>
            <p className="mt-1.5 max-w-[290px] text-[13px] leading-relaxed text-[#8C90A1]">
              Sign in with your username and password to manage site content and team roles.
            </p>
          </div>

          {error || notice ? (
            <div
              role="alert"
              className="mb-5 flex items-start gap-2.5 rounded-2xl border border-rose-500/30 bg-rose-950/35 px-3.5 py-3 text-xs leading-relaxed text-rose-200"
            >
              <AlertCircle size={15} className="mt-0.5 shrink-0 text-rose-300" />
              <span>{error || notice}</span>
            </div>
          ) : null}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label
                htmlFor="cnx-admin-name"
                className="block text-[11px] font-semibold uppercase tracking-[0.12em] text-[#9A9EB0]"
              >
                Username
              </label>
              <input
                id="cnx-admin-name"
                name="username"
                type="text"
                autoComplete="username"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Username"
                className="cnx-auth-input"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="cnx-admin-password"
                className="block text-[11px] font-semibold uppercase tracking-[0.12em] text-[#9A9EB0]"
              >
                Password
              </label>
              <div className="relative">
                <input
                  id="cnx-admin-password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Password"
                  className="cnx-auth-input pr-11"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg p-1 text-[#6F7385] hover:text-white transition-colors"
                >
                  {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              </div>
            </div>

            <div className="pt-2">
              <button
                type="submit"
                disabled={submitting || !name.trim() || !password}
                className="cnx-auth-btn flex w-full items-center justify-center gap-2 rounded-2xl px-5 py-3 text-sm font-semibold"
              >
                {submitting ? (
                  <>
                    <Loader2 size={16} className="animate-spin" />
                    Verifying session
                  </>
                ) : (
                  <>
                    Sign in to console
                    <ArrowRight size={15} />
                  </>
                )}
              </button>
            </div>
          </form>

          <div className="mt-7 flex items-center justify-between border-t border-white/[0.07] pt-4 text-[11px] text-[#666A7A]">
            <span>HttpOnly Session · Locked After 5 Attempts</span>
            <span className="h-1.5 w-1.5 rounded-full bg-[#4353FF]" aria-hidden="true" />
          </div>
        </div>
      </div>
    </div>
  );
};

interface MandatoryPasswordResetScreenProps {
  user: AdminUserSession;
  onPasswordUpdated: (user: AdminUserSession) => void;
  onLogout: () => Promise<void>;
}

export const MandatoryPasswordResetScreen: React.FC<
  MandatoryPasswordResetScreenProps
> = ({ user, onPasswordUpdated, onLogout }) => {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const checks = [
    { label: '10+ characters', ok: newPassword.length >= 10 },
    { label: 'Uppercase letter', ok: /[A-Z]/.test(newPassword) },
    { label: 'Lowercase letter', ok: /[a-z]/.test(newPassword) },
    { label: 'Numeric digit', ok: /\d/.test(newPassword) },
    {
      label: 'Differs from current',
      ok: Boolean(newPassword) && newPassword !== currentPassword,
    },
    {
      label: 'Confirmation matches',
      ok: Boolean(confirmPassword) && newPassword === confirmPassword,
    },
  ];

  const allPassed = Boolean(currentPassword) && checks.every((c) => c.ok);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting || !allPassed) return;

    setSubmitting(true);
    setError(null);
    try {
      const res = await adminFetch<{ ok: boolean; user: AdminUserSession }>(
        '/api/admin/auth',
        {
          method: 'POST',
          body: JSON.stringify({
            action: 'change-password',
            currentPassword,
            newPassword,
            confirmPassword,
          }),
        },
      );
      if (res.user) {
        onPasswordUpdated(res.user);
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to update password.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="cnx-auth-stage relative flex min-h-screen flex-col items-center justify-center px-5 py-12 text-white">
      <div
        aria-hidden="true"
        className="cnx-auth-grid-overlay pointer-events-none absolute inset-0"
      />

      <div className="relative z-10 w-full max-w-[492px]">
        <div className="cnx-auth-clay relative overflow-hidden rounded-[26px] p-7 sm:p-9">
          <span
            aria-hidden="true"
            className="cnx-auth-prism-seam pointer-events-none absolute top-0 left-6 right-6 h-[1.5px]"
          />

          <div className="mb-6 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <div className="cnx-auth-emblem flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl">
                <img
                  src="/images/codeneurax-mark.png"
                  alt="CodeNeuraX"
                  className="h-8 w-8 object-contain"
                />
              </div>
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#7B8094]">
                  Credential Update
                </p>
                <h1 className="text-xl font-bold tracking-[-0.02em] text-white">
                  Set Private Password
                </h1>
              </div>
            </div>

            <button
              type="button"
              onClick={() => void onLogout()}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-white/[0.1] bg-white/[0.03] px-3 py-1.5 text-xs font-medium text-[#A4A8BA] hover:border-white/[0.2] hover:text-white transition-colors"
            >
              <LogOut size={13} />
              Sign out
            </button>
          </div>

          <div className="cnx-auth-well mb-6 rounded-2xl px-4 py-3.5 text-xs leading-relaxed">
            <p className="font-semibold text-white">
              Temporary credential active for {user.name}
            </p>
            <p className="mt-1 text-[#8D91A3]">
              Replace your temporary or bootstrap password before accessing content,
              uploads, or role management.
            </p>
          </div>

          {error ? (
            <div
              role="alert"
              className="mb-5 flex items-start gap-2.5 rounded-2xl border border-rose-500/30 bg-rose-950/35 px-3.5 py-3 text-xs leading-relaxed text-rose-200"
            >
              <AlertCircle size={15} className="mt-0.5 shrink-0 text-rose-300" />
              <span>{error}</span>
            </div>
          ) : null}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label
                htmlFor="cnx-reset-current"
                className="block text-[11px] font-semibold uppercase tracking-[0.12em] text-[#9A9EB0]"
              >
                Current / Temporary Password
              </label>
              <div className="relative">
                <input
                  id="cnx-reset-current"
                  type={showCurrent ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  className="cnx-auth-input pr-11"
                />
                <button
                  type="button"
                  onClick={() => setShowCurrent((p) => !p)}
                  aria-label={showCurrent ? 'Hide current password' : 'Show current password'}
                  className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg p-1 text-[#6F7385] hover:text-white transition-colors"
                >
                  {showCurrent ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              </div>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="cnx-reset-new"
                className="block text-[11px] font-semibold uppercase tracking-[0.12em] text-[#9A9EB0]"
              >
                New Private Password
              </label>
              <div className="relative">
                <input
                  id="cnx-reset-new"
                  type={showNew ? 'text' : 'password'}
                  required
                  autoComplete="new-password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="cnx-auth-input pr-11"
                />
                <button
                  type="button"
                  onClick={() => setShowNew((p) => !p)}
                  aria-label={showNew ? 'Hide new password' : 'Show new password'}
                  className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg p-1 text-[#6F7385] hover:text-white transition-colors"
                >
                  {showNew ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              </div>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="cnx-reset-confirm"
                className="block text-[11px] font-semibold uppercase tracking-[0.12em] text-[#9A9EB0]"
              >
                Confirm New Password
              </label>
              <div className="relative">
                <input
                  id="cnx-reset-confirm"
                  type={showConfirm ? 'text' : 'password'}
                  required
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="cnx-auth-input pr-11"
                />
                <button
                  type="button"
                  onClick={() => setShowConfirm((p) => !p)}
                  aria-label={showConfirm ? 'Hide confirmation' : 'Show confirmation'}
                  className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg p-1 text-[#6F7385] hover:text-white transition-colors"
                >
                  {showConfirm ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              </div>
            </div>

            <div className="cnx-auth-well grid grid-cols-1 gap-x-4 gap-y-2 rounded-2xl p-4 sm:grid-cols-2">
              {checks.map((item) => (
                <div
                  key={item.label}
                  className={`flex items-center gap-2 text-xs transition-colors ${
                    item.ok ? 'text-white font-medium' : 'text-[#6A6E80]'
                  }`}
                >
                  <span
                    className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full border transition-colors ${
                      item.ok
                        ? 'border-[#4353FF]/60 bg-[#4353FF]/20 text-[#9DA8FF]'
                        : 'border-white/[0.12] bg-white/[0.02] text-transparent'
                    }`}
                  >
                    <Check size={10} strokeWidth={2.5} />
                  </span>
                  <span>{item.label}</span>
                </div>
              ))}
            </div>

            <div className="pt-1">
              <button
                type="submit"
                disabled={!allPassed || submitting}
                className="cnx-auth-btn flex w-full items-center justify-center gap-2 rounded-2xl px-5 py-3 text-sm font-semibold"
              >
                {submitting ? (
                  <>
                    <Loader2 size={16} className="animate-spin" />
                    Securing credentials
                  </>
                ) : (
                  <>
                    Update Password &amp; Enter Console
                    <ArrowRight size={15} />
                  </>
                )}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};
