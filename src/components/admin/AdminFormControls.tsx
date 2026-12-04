import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, CheckCircle2, X } from 'lucide-react';
import { useScrollLock } from '../../context/ScrollContext';
import { AdminRequestError } from '../../lib/api';

export function isPasswordResetRequiredError(err: unknown): boolean {
  return (
    err instanceof AdminRequestError &&
    err.status === 403 &&
    err.code === 'PASSWORD_RESET_REQUIRED'
  );
}

export function slugifyText(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}

export function parseCsvLines(raw: string): string[] {
  return raw
    .split('\n')
    .map((s) => s.trim())
    .filter(Boolean);
}

export function parseCommaTags(raw: string): string[] {
  return raw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

export function formatAdminTimestamp(iso: string | null | undefined): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function isoToLocalDatetimeInput(iso: string | null | undefined): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function localDatetimeInputToIso(localValue: string): string | null {
  const trimmed = localValue.trim();
  if (!trimmed) return null;
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toISOString();
}

export const AdminNoticeBanner: React.FC<{
  kind: 'error' | 'success';
  message: string;
  onDismiss?: () => void;
}> = ({ kind, message, onDismiss }) => (
  <div
    className={`flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-xs font-medium ${
      kind === 'error'
        ? 'border-rose-500/30 bg-rose-500/10 text-rose-200'
        : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200'
    }`}
  >
    <div className="flex items-center gap-2.5">
      {kind === 'error' ? (
        <AlertTriangle size={15} className="shrink-0 text-rose-400" />
      ) : (
        <CheckCircle2 size={15} className="shrink-0 text-emerald-400" />
      )}
      <span>{message}</span>
    </div>
    {onDismiss ? (
      <button
        type="button"
        onClick={onDismiss}
        className="rounded-lg p-1 text-white/60 transition hover:bg-white/10 hover:text-white"
      >
        <X size={14} />
      </button>
    ) : null}
  </div>
);

interface AdminFieldProps {
  label: string;
  required?: boolean;
  hint?: string;
  children: React.ReactNode;
}

export const AdminField: React.FC<AdminFieldProps> = ({
  label,
  required,
  hint,
  children,
}) => (
  <div className="space-y-1.5">
    <div className="flex items-center justify-between gap-2">
      <label className="text-xs font-semibold uppercase tracking-[0.08em] text-[#B4B4C2]">
        {label}
        {required ? <span className="ml-1 text-rose-400">*</span> : null}
      </label>
      {hint ? <span className="text-[11px] text-[#7D8091]">{hint}</span> : null}
    </div>
    {children}
  </div>
);

export const adminInputClass =
  'w-full rounded-2xl border border-white/[0.09] bg-[#16171F] px-3.5 py-2.5 text-sm text-white placeholder-[#5D6070] outline-none transition focus:border-[#4353FF]/80';

export const AdminToggleSwitch: React.FC<{
  label: string;
  description?: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}> = ({ label, description, checked, onChange }) => (
  <label className="flex cursor-pointer items-center justify-between gap-4 rounded-2xl border border-white/[0.08] bg-[#16171F]/80 px-4 py-3">
    <div>
      <p className="text-sm font-medium text-white">{label}</p>
      {description ? (
        <p className="text-xs text-[#8C8F9F]">{description}</p>
      ) : null}
    </div>
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition ${
        checked ? 'cnx-prism-switch-on' : 'bg-white/15'
      }`}
    >
      <span
        className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition ${
          checked ? 'translate-x-6' : 'translate-x-1'
        }`}
      />
    </button>
  </label>
);

export const AdminModalForm: React.FC<{
  onSubmit: (e: React.FormEvent) => void;
  footer: React.ReactNode;
  children: React.ReactNode;
}> = ({ onSubmit, footer, children }) => (
  <form onSubmit={onSubmit} className="flex flex-col flex-1 min-h-0 overflow-hidden">
    <div
      data-lenis-prevent
      className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-6 py-5 space-y-4 cnx-modal-scroll"
    >
      {children}
    </div>
    <div className="shrink-0 border-t border-white/[0.08] bg-[#12131A]/95 px-6 py-4">
      {footer}
    </div>
  </form>
);

export const AdminModalDialog: React.FC<{
  open: boolean;
  title: string;
  subtitle?: string;
  maxWidthClass?: string;
  bodyLayout?: 'scroll' | 'flex';
  onClose: () => void;
  children: React.ReactNode;
}> = ({
  open,
  title,
  subtitle,
  maxWidthClass = 'max-w-2xl',
  bodyLayout = 'scroll',
  onClose,
  children,
}) => {
  useScrollLock(open);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open || typeof document === 'undefined') return null;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      data-lenis-prevent
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 sm:p-4 backdrop-blur-md"
      onClick={onClose}
    >
      <div
        className={`cnx-clay-dark-static max-h-[90dvh] w-full ${maxWidthClass} flex flex-col overflow-hidden rounded-[26px] border border-white/[0.11] text-white shadow-2xl`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="shrink-0 flex items-start justify-between gap-4 border-b border-white/[0.08] px-6 py-4">
          <div className="min-w-0">
            <h3 className="text-lg font-bold text-white">{title}</h3>
            {subtitle ? (
              <p className="text-xs text-[#8C8F9F]">{subtitle}</p>
            ) : null}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="shrink-0 rounded-xl border border-white/[0.08] bg-white/[0.04] p-2 text-[#B4B4C2] transition hover:bg-white/[0.1] hover:text-white"
          >
            <X size={16} />
          </button>
        </div>
        {bodyLayout === 'flex' ? (
          <div className="flex flex-col flex-1 min-h-0 overflow-hidden">{children}</div>
        ) : (
          <div
            data-lenis-prevent
            className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-6 py-5 cnx-modal-scroll"
          >
            {children}
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
};
