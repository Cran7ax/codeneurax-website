import React, { useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Loader2,
  RefreshCw,
  Search,
  Sparkles,
  XCircle,
} from 'lucide-react';
import type {
  AmbassadorStatusResult,
  ApplicationTrack,
  PublicAmbassadorStatusValue,
} from '../../lib/api';

interface AmbassadorStatusCardProps {
  track?: ApplicationTrack;
  statusResult: AmbassadorStatusResult | null;
  checkedEmail: string;
  loading: boolean;
  tone?: 'light' | 'dark';
  compact?: boolean;
  onRefresh: () => void;
  onLookupEmail: (email: string) => Promise<void>;
  onReapply?: () => void;
  onOpenModal?: () => void;
}

function getStatusMeta(
  status: PublicAmbassadorStatusValue,
  trackLabel: string,
): {
  label: string;
  headline: string;
  description: string;
  badgeLight: string;
  badgeDark: string;
  Icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
} {
  if (status === 'under_review') {
    return {
      label: 'Under Review',
      headline: `Your ${trackLabel} application is currently being evaluated`,
      description:
        'A reviewer has picked up your profile and resume for shortlist assessment.',
      badgeLight: 'bg-[#EEF0FF] text-[#3546E0] border-[#4353FF]/30',
      badgeDark: 'bg-[#4353FF]/20 text-[#A5B4FC] border-[#4353FF]/40',
      Icon: Sparkles,
    };
  }
  if (status === 'accepted') {
    return {
      label: 'Accepted',
      headline: `Accepted — Welcome to the CodeNeuraX ${trackLabel}!`,
      description:
        `Your ${trackLabel} application has been approved. Check your inbox for onboarding details and team channels.`,
      badgeLight: 'bg-emerald-500/14 text-emerald-800 border-emerald-500/35',
      badgeDark: 'bg-emerald-500/18 text-emerald-300 border-emerald-400/35',
      Icon: CheckCircle2,
    };
  }
  if (status === 'rejected') {
    return {
      label: 'Not Selected',
      headline: 'Application Not Selected',
      description:
        'We were unable to include your application in this cycle. You are welcome to reapply with updated projects or experience.',
      badgeLight: 'bg-rose-500/12 text-rose-800 border-rose-500/30',
      badgeDark: 'bg-rose-500/15 text-rose-300 border-rose-400/30',
      Icon: XCircle,
    };
  }
  return {
    label: 'Pending Review',
    headline: `Your ${trackLabel} application is in queue`,
    description:
      'Thank you for applying. The CodeNeuraX Core Team reviews new nominations weekly.',
    badgeLight: 'bg-amber-500/12 text-amber-800 border-amber-500/30',
    badgeDark: 'bg-amber-500/15 text-amber-300 border-amber-400/30',
    Icon: Clock,
  };
}

function formatStatusDate(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export const AmbassadorStatusCard: React.FC<AmbassadorStatusCardProps> = ({
  track = 'ambassador',
  statusResult,
  checkedEmail,
  loading,
  tone = 'light',
  compact = false,
  onRefresh,
  onLookupEmail,
  onReapply,
  onOpenModal,
}) => {
  const [lookupOpen, setLookupOpen] = useState(false);
  const [emailDraft, setEmailDraft] = useState(checkedEmail || '');
  const [inputError, setInputError] = useState<string | null>(null);

  const trackLabel = track === 'core-team' ? 'Core Team' : 'Campus Ambassador';
  const isDark = tone === 'dark';
  const foundStatus = statusResult?.found ? statusResult.applicationStatus : null;
  const meta = foundStatus ? getStatusMeta(foundStatus, trackLabel) : null;
  const StatusIcon = meta?.Icon;

  const handleLookupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = emailDraft.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleaned)) {
      setInputError('Enter a valid applicant email address.');
      return;
    }
    setInputError(null);
    await onLookupEmail(cleaned);
  };

  const containerClass = isDark
    ? 'rounded-[20px] border border-white/[0.1] bg-[#14161E]/95 p-4 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]'
    : 'rounded-[18px] cnx-bento-tile p-4 sm:p-5';

  const mutedText = isDark ? 'text-neutral-400' : 'text-neutral-600';
  const strongText = isDark ? 'text-white' : 'text-[#0E111B]';
  const inputClass = isDark
    ? 'w-full rounded-xl border border-white/[0.12] bg-[#0B0C11] px-3 py-2 text-xs text-white placeholder:text-neutral-500 focus:border-[#4353FF] focus:outline-none'
    : 'cnx-bento-input';

  return (
    <div className={containerClass}>
      {loading && !foundStatus ? (
        <div className="flex items-center gap-2.5 text-xs font-medium py-1">
          <Loader2 className={`w-4 h-4 animate-spin ${isDark ? 'text-[#60A5FA]' : 'text-[#4353FF]'}`} />
          <span className={mutedText}>Checking latest {trackLabel} application status...</span>
        </div>
      ) : foundStatus && meta && StatusIcon ? (
        <div className="space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1 min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                    isDark ? meta.badgeDark : meta.badgeLight
                  }`}
                >
                  <StatusIcon className="w-3.5 h-3.5 shrink-0" strokeWidth={2} />
                  {meta.label}
                </span>
                {statusResult?.submittedAt ? (
                  <span className={`text-[11px] ${mutedText}`}>
                    Submitted {formatStatusDate(statusResult.submittedAt)}
                  </span>
                ) : null}
              </div>

              <h4 className={`text-sm font-bold leading-snug ${strongText}`}>
                {meta.headline}
              </h4>

              {!compact ? (
                <p className={`text-xs leading-relaxed ${mutedText}`}>{meta.description}</p>
              ) : null}

              {checkedEmail ? (
                <p className={`text-[11px] ${mutedText}`}>
                  Checked for <span className={`font-medium ${strongText}`}>{checkedEmail}</span>
                </p>
              ) : null}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={onRefresh}
                disabled={loading}
                aria-label="Refresh application status"
                className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-[11px] font-semibold transition ${
                  isDark
                    ? 'border-white/[0.12] bg-white/[0.04] text-neutral-300 hover:text-white'
                    : 'border-black/[0.1] bg-white/70 text-neutral-700 hover:text-[#0E111B]'
                } disabled:opacity-50`}
              >
                <RefreshCw className={`w-3 h-3 ${loading ? 'animate-spin' : ''}`} strokeWidth={2} />
                <span>Refresh</span>
              </button>

              {onOpenModal ? (
                <button
                  type="button"
                  onClick={onOpenModal}
                  className="cnx-clay-btn-primary rounded-xl px-3 py-1.5 text-[11px] font-semibold"
                >
                  Details
                </button>
              ) : null}
            </div>
          </div>

          {foundStatus === 'rejected' && onReapply ? (
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-black/[0.07] pt-3">
              <p className={`text-[11px] ${mutedText}`}>
                Ready to submit an updated nomination?
              </p>
              <button
                type="button"
                onClick={onReapply}
                className="cnx-clay-btn-primary rounded-xl px-4 py-1.5 text-xs font-semibold"
              >
                Submit a Fresh Application
              </button>
            </div>
          ) : null}
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-0.5">
            <p className={`text-xs font-semibold ${strongText}`}>
              {statusResult?.error
                ? statusResult.error
                : statusResult?.ok && !statusResult.found && checkedEmail
                  ? `No ${trackLabel} application found for ${checkedEmail}.`
                  : `Already applied ${track === 'core-team' ? 'for Core Team' : 'as a Campus Ambassador'}?`}
            </p>
            <p className={`text-[11px] ${mutedText}`}>
              Check whether your nomination is Pending, Under Review, Accepted, or Not Selected.
            </p>
          </div>
          {onOpenModal && !lookupOpen ? (
            <button
              type="button"
              onClick={onOpenModal}
              className="cnx-clay-btn-primary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold shrink-0"
            >
              <Search className="w-3.5 h-3.5" strokeWidth={2} />
              Check Status
            </button>
          ) : null}
        </div>
      )}

      {/* Check status with another email toggle */}
      <div
        className={`mt-3 pt-2.5 border-t ${
          isDark ? 'border-white/[0.08]' : 'border-black/[0.07]'
        }`}
      >
        <button
          type="button"
          onClick={() => {
            setLookupOpen((prev) => !prev);
            setInputError(null);
          }}
          className={`inline-flex items-center gap-1.5 text-[11px] font-semibold transition-colors ${
            isDark
              ? 'text-[#93C5FD] hover:text-white'
              : 'text-[#3546E0] hover:text-[#0E111B]'
          }`}
        >
          <Search className="w-3 h-3" strokeWidth={2} />
          <span>
            {lookupOpen ? 'Hide email lookup' : 'Check status with another email'}
          </span>
        </button>

        {lookupOpen ? (
          <form onSubmit={(e) => void handleLookupSubmit(e)} className="mt-2.5 space-y-2">
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="email"
                value={emailDraft}
                onChange={(e) => setEmailDraft(e.target.value)}
                placeholder="you@college.edu"
                aria-label="Applicant email address"
                className={inputClass}
              />
              <button
                type="submit"
                disabled={loading}
                className="cnx-clay-btn-primary inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold disabled:opacity-50"
              >
                {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
                <span>Check Status</span>
              </button>
            </div>
            {inputError ? (
              <p className="text-[11px] font-semibold text-rose-500">{inputError}</p>
            ) : null}
            {statusResult && !statusResult.ok && statusResult.error ? (
              <p className="text-[11px] font-semibold text-rose-500">
                {statusResult.error}
              </p>
            ) : null}
          </form>
        ) : null}
      </div>
    </div>
  );
};
