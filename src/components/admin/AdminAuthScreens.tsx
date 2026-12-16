import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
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
import { EDITORIAL_EASE } from '../ui/MotionPrimitives';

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
  const [logoBroken, setLogoBroken] = useState(false);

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
    <div className="min-h-[100dvh] w-full grid grid-cols-1 lg:grid-cols-2 bg-[#0E0E10] text-white overflow-x-clip">
      {/* Left Half: Restrained Monochrome Obsidian Auth Column matching /login */}
      <main className="flex flex-col justify-between px-7 sm:px-12 lg:px-16 py-8 bg-[#0E0E10]">
        <div>
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-neutral-400 hover:text-white transition-colors"
          >
            <ArrowLeft size={14} />
            Back to CodeNeuraX
          </Link>
        </div>

        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{
            opacity: { duration: 0.65, ease: 'easeOut' },
            y: { duration: 0.56, ease: EDITORIAL_EASE },
          }}
          className="w-full max-w-[344px] mx-auto my-12"
        >
          <div className="flex items-center gap-2 mb-7">
            {!logoBroken ? (
              <img
                src="/images/codeneurax-mark.png"
                alt="CodeNeuraX"
                onError={() => setLogoBroken(true)}
                className="h-5 w-5 object-contain"
              />
            ) : (
              <span className="text-xs font-extrabold tracking-tight text-white">CNX</span>
            )}
            <span className="text-[14.5px] font-bold tracking-[-0.02em] text-white">
              CodeNeuraX
            </span>
          </div>

          <div>
            <h1 className="text-[32px] sm:text-[36px] font-bold tracking-[-0.03em] leading-[1.08] text-white">
              Admin console
            </h1>
            <p className="mt-2 text-[13.5px] text-[#9499AC]">
              Sign in with your operator credentials.
            </p>
          </div>

          {error || notice ? (
            <div
              role="alert"
              className="mt-5 flex items-start gap-2.5 rounded-2xl border border-rose-500/25 bg-rose-950/35 px-3.5 py-2.5 text-xs leading-relaxed text-rose-200"
            >
              <AlertCircle size={15} className="mt-0.5 shrink-0 text-rose-300" />
              <span>{error || notice}</span>
            </div>
          ) : null}

          <form onSubmit={handleSubmit} className="mt-7 space-y-4">
            <div className="space-y-1.5">
              <label
                htmlFor="cnx-admin-name"
                className="block text-xs font-medium text-[#A4A8B8]"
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
                placeholder="Operator username"
                className="cnx-auth-input"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="cnx-admin-password"
                className="block text-xs font-medium text-[#A4A8B8]"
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
                className="cnx-auth-btn flex h-[46px] w-full items-center justify-center gap-2 rounded-full px-5 text-sm font-semibold"
              >
                {submitting ? (
                  <>
                    <Loader2 size={15} className="animate-spin" />
                    Verifying session
                  </>
                ) : (
                  <>
                    Sign in
                    <ArrowRight size={15} />
                  </>
                )}
              </button>
            </div>
          </form>

          <p className="mt-6 text-[11.5px] text-[#666A7A]">
            HttpOnly session cookie · Rate-limited after 5 failed attempts
          </p>
        </motion.div>

        <div className="text-[11px] text-[#535766]">CodeNeuraX Operations</div>
      </main>

      {/* Right Half: Quiet Dark Obsidian Fluted Backdrop aligned to /login */}
      <motion.aside
        aria-hidden="true"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.75, delay: 0.05, ease: 'easeOut' }}
        className="cnx-admin-art-stage relative hidden lg:block overflow-hidden"
      >
        <div className="cnx-login-fluted-glass pointer-events-none absolute inset-0 opacity-75" />
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            boxShadow: 'inset 24px 0 60px -24px rgba(10, 12, 20, 0.7)',
          }}
        />
      </motion.aside>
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
    <div className="min-h-[100dvh] w-full bg-[#0E0E10] px-6 py-12 text-white flex flex-col justify-center">
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{
          opacity: { duration: 0.6, ease: 'easeOut' },
          y: { duration: 0.54, ease: EDITORIAL_EASE },
        }}
        className="w-full max-w-[440px] mx-auto space-y-6"
      >
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <img
              src="/images/codeneurax-mark.png"
              alt="CodeNeuraX"
              className="h-5 w-5 object-contain"
            />
            <span className="text-sm font-bold tracking-tight text-white">
              CodeNeuraX
            </span>
          </div>

          <button
            type="button"
            onClick={() => void onLogout()}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-white/[0.09] bg-[#14151A] px-3 py-1.5 text-xs font-medium text-[#A4A8B8] hover:border-white/[0.2] hover:text-white transition-colors"
          >
            <LogOut size={13} />
            Sign out
          </button>
        </div>

        <div>
          <h1 className="text-[28px] font-bold tracking-[-0.025em] text-white">
            Set private password
          </h1>
          <p className="mt-1.5 text-[13px] leading-relaxed text-[#9499AC]">
            Temporary credential active for{' '}
            <span className="font-medium text-white">{user.name}</span>. Set a
            private password before accessing console operations.
          </p>
        </div>

        {error ? (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-2xl border border-rose-500/25 bg-rose-950/35 px-3.5 py-2.5 text-xs leading-relaxed text-rose-200"
          >
            <AlertCircle size={15} className="mt-0.5 shrink-0 text-rose-300" />
            <span>{error}</span>
          </div>
        ) : null}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor="cnx-reset-current"
              className="block text-xs font-medium text-[#A4A8B8]"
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
              className="block text-xs font-medium text-[#A4A8B8]"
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
              className="block text-xs font-medium text-[#A4A8B8]"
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

          <div className="grid grid-cols-1 gap-x-4 gap-y-2 rounded-2xl border border-white/[0.07] bg-[#14151A] p-4 sm:grid-cols-2">
            {checks.map((item) => (
              <div
                key={item.label}
                className={`flex items-center gap-2 text-xs transition-colors ${
                  item.ok ? 'text-white font-medium' : 'text-[#6A6E80]'
                }`}
              >
                <Check
                  size={13}
                  strokeWidth={2.2}
                  className={item.ok ? 'text-white shrink-0' : 'text-white/20 shrink-0'}
                />
                <span>{item.label}</span>
              </div>
            ))}
          </div>

          <div className="pt-1">
            <button
              type="submit"
              disabled={!allPassed || submitting}
              className="cnx-auth-btn flex h-[46px] w-full items-center justify-center gap-2 rounded-full px-5 text-sm font-semibold"
            >
              {submitting ? (
                <>
                  <Loader2 size={15} className="animate-spin" />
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
      </motion.div>
    </div>
  );
};
