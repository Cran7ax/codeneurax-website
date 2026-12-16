import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowRight, FileText, Loader2, Upload, X } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import {
  AmbassadorStatusResult,
  ApplicationTrack,
  fetchApplicationStatus,
  readApplicationReceipt,
  saveApplicationReceipt,
  submitPublicForm,
} from '../../lib/api';
import { AmbassadorStatusCard } from './AmbassadorStatusCard';
import { Modal } from '../ui/Modal';

const MAX_RESUME_BYTES = Math.floor(2.5 * 1024 * 1024);

interface SelectedResume {
  fileName: string;
  sizeBytes: number;
  dataBase64: string;
}

function formatFileSize(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

interface RoleApplicationModalProps {
  open: boolean;
  roleId: string;
  roleTitle: string;
  onClose: () => void;
}

export const RoleApplicationModal: React.FC<RoleApplicationModalProps> = ({
  open,
  roleId,
  roleTitle,
  onClose,
}) => {
  const { user, isSignedIn, applyForRole } = useApp();
  const isAmbassadorRole = roleId.includes('ambassador');
  const track: ApplicationTrack = isAmbassadorRole ? 'ambassador' : 'core-team';
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [name, setName] = useState(isSignedIn && user ? user.name : '');
  const [email, setEmail] = useState(isSignedIn && user ? user.email : '');
  const [college, setCollege] = useState('');
  const [linkedin, setLinkedin] = useState('');
  const [statement, setStatement] = useState('');
  const [resume, setResume] = useState<SelectedResume | null>(null);
  const [honeypot, setHoneypot] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const [statusLoading, setStatusLoading] = useState(false);
  const [statusResult, setStatusResult] = useState<AmbassadorStatusResult | null>(null);
  const [checkedEmail, setCheckedEmail] = useState('');
  const [reapplying, setReapplying] = useState(false);

  const runStatusCheck = useCallback(
    async (targetEmail: string, id?: string, token?: string, signal?: AbortSignal) => {
      if (!targetEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(targetEmail.trim())) return;
      setStatusLoading(true);
      try {
        const res = await fetchApplicationStatus({
          track,
          email: targetEmail.trim(),
          id,
          statusToken: token,
          signal,
        });
        if (signal?.aborted || res.aborted) return;
        setCheckedEmail(targetEmail.trim());
        setStatusResult(res);
      } finally {
        if (!signal?.aborted) {
          setStatusLoading(false);
        }
      }
    },
    [track],
  );

  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    setError('');
    setStatement('');
    setResume(null);
    setHoneypot('');
    setReapplying(false);
    setName(isSignedIn && user ? user.name : '');
    setEmail(isSignedIn && user ? user.email : '');
    setCollege('');
    setLinkedin('');
    if (fileInputRef.current) fileInputRef.current.value = '';

    const receipt = readApplicationReceipt(track);
    if (receipt) {
      void runStatusCheck(receipt.email, receipt.id, receipt.statusToken, controller.signal);
    } else if (isSignedIn && user?.email) {
      void runStatusCheck(user.email, undefined, undefined, controller.signal);
    } else {
      setStatusResult(null);
      setCheckedEmail('');
    }
    return () => controller.abort();
  }, [open, roleId, track, isSignedIn, user, runStatusCheck]);

  const foundStatus = statusResult?.found ? statusResult.applicationStatus : null;
  const showingRecordedCard = !reapplying && Boolean(foundStatus);

  const handleResumeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');

    const isPdf =
      file.type === 'application/pdf' || file.name.trim().toLowerCase().endsWith('.pdf');
    if (!isPdf) {
      setError('Only PDF resumes (.pdf) are supported.');
      e.target.value = '';
      return;
    }

    if (file.size > MAX_RESUME_BYTES) {
      setError('Resume PDF exceeds the 2.5 MB limit.');
      e.target.value = '';
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setResume({
          fileName: file.name,
          sizeBytes: file.size,
          dataBase64: reader.result,
        });
      } else {
        setError('Unable to read PDF file.');
      }
    };
    reader.onerror = () => setError('Unable to read PDF file.');
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    if (
      name.trim().length < 2 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) ||
      college.trim().length < 2 ||
      statement.trim().length < 20
    ) {
      setError('Complete all fields (valid email, college, and at least 20 characters about your work).');
      return;
    }

    const rawPortfolio = linkedin.trim();
    const safePortfolio =
      !rawPortfolio
        ? null
        : /^https:\/\//i.test(rawPortfolio)
          ? rawPortfolio
          : /^http:\/\//i.test(rawPortfolio)
            ? rawPortfolio.replace(/^http:\/\//i, 'https://')
            : `https://${rawPortfolio}`;

    setSubmitting(true);
    setError('');
    try {
      const cleanEmail = email.trim();
      const res = await submitPublicForm({
        submissionType: 'application',
        type: isAmbassadorRole ? 'ambassador' : 'role',
        target_id: roleId,
        target_title: roleTitle,
        applicant_name: name.trim(),
        applicant_email: cleanEmail,
        college: college.trim(),
        portfolio_url: safePortfolio,
        message: statement.trim(),
        resume: resume
          ? { fileName: resume.fileName, dataBase64: resume.dataBase64 }
          : undefined,
        company_website: honeypot,
      });

      if (!res.ok && res.status !== 0) {
        setError(res.error || 'Unable to submit application right now.');
        return;
      }

      if (res.ok && res.id) {
        saveApplicationReceipt(track, {
          id: res.id,
          email: cleanEmail,
          statusToken: res.statusToken,
          submittedAt: res.submittedAt,
        });
        setCheckedEmail(cleanEmail);
        setStatusResult({
          ok: true,
          status: res.status,
          found: true,
          applicationStatus: 'pending',
          roleTitle,
          submittedAt: res.submittedAt || new Date().toISOString(),
        });
        setReapplying(false);
      }

      applyForRole(roleId, roleTitle);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      subtitle="Core & Chapter Application"
      title={roleTitle}
      maxWidthClass="max-w-[840px]"
      footer={
        showingRecordedCard ? (
          <div className="flex justify-end">
            <button
              type="button"
              onClick={onClose}
              className="cnx-clay-btn-dark px-5 py-2 rounded-xl text-xs font-semibold"
            >
              Done
            </button>
          </div>
        ) : (
          <div className="flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={onClose}
              className="cnx-bento-btn-muted px-4 py-2 rounded-xl text-xs font-semibold"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="cnx-role-application-form"
              disabled={submitting}
              className="cnx-clay-btn-primary inline-flex items-center gap-2 px-5 py-2 rounded-xl text-xs font-semibold disabled:opacity-50"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Submitting...</span>
                </>
              ) : (
                <>
                  <span>Submit application</span>
                  <ArrowRight className="w-3.5 h-3.5" strokeWidth={2} />
                </>
              )}
            </button>
          </div>
        )
      }
    >
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-stretch">
        <div className="lg:col-span-4 rounded-[18px] cnx-bento-accent p-5 flex flex-col justify-between gap-4">
          <div>
            <p className="text-[11px] font-medium text-white/75">CodeNeuraX Network</p>
            <p className="mt-1.5 text-base font-bold text-white leading-snug">
              Build and lead on campus.
            </p>
          </div>
          <div className="pt-3 border-t border-white/15 space-y-1.5 text-xs text-white/80">
            <p>Weekly Core Team reviews</p>
            <p>Official leadership credentials</p>
            <p>Direct speaker &amp; partner access</p>
          </div>
        </div>

        <div className="lg:col-span-8 space-y-3">
          {!showingRecordedCard ? (
            <AmbassadorStatusCard
              track={track}
              statusResult={statusResult}
              checkedEmail={checkedEmail}
              loading={statusLoading}
              tone="light"
              compact
              onRefresh={() => {
                const receipt = readApplicationReceipt(track);
                const target = checkedEmail || receipt?.email || email.trim();
                if (target) {
                  void runStatusCheck(
                    target,
                    target === receipt?.email ? receipt.id : undefined,
                    target === receipt?.email ? receipt.statusToken : undefined,
                  );
                }
              }}
              onLookupEmail={(lookup) => runStatusCheck(lookup)}
            />
          ) : null}

          {showingRecordedCard ? (
            <AmbassadorStatusCard
              track={track}
              statusResult={statusResult}
              checkedEmail={checkedEmail}
              loading={statusLoading}
              tone="light"
              onRefresh={() => {
                const receipt = readApplicationReceipt(track);
                const target = checkedEmail || receipt?.email || email.trim();
                if (target) {
                  void runStatusCheck(
                    target,
                    target === receipt?.email ? receipt.id : undefined,
                    target === receipt?.email ? receipt.statusToken : undefined,
                  );
                }
              }}
              onLookupEmail={(lookup) => runStatusCheck(lookup)}
              onReapply={() => setReapplying(true)}
            />
          ) : (
            <form
              id="cnx-role-application-form"
              onSubmit={(e) => void handleSubmit(e)}
              className="rounded-[18px] cnx-bento-tile p-4 sm:p-5 space-y-3"
            >
              <input
                type="text"
                name="company_website"
                value={honeypot}
                onChange={(e) => setHoneypot(e.target.value)}
                tabIndex={-1}
                autoComplete="off"
                aria-hidden="true"
                className="sr-only"
              />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-neutral-600 mb-1">
                    Full name
                  </label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Full name"
                    className="cnx-bento-input"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-neutral-600 mb-1">
                    Email
                  </label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@college.edu"
                    className="cnx-bento-input"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-neutral-600 mb-1">
                    College &amp; branch
                  </label>
                  <input
                    type="text"
                    value={college}
                    onChange={(e) => setCollege(e.target.value)}
                    placeholder="College / University & branch"
                    className="cnx-bento-input"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-neutral-600 mb-1">
                    LinkedIn or GitHub
                  </label>
                  <input
                    type="url"
                    value={linkedin}
                    onChange={(e) => setLinkedin(e.target.value)}
                    placeholder="https://linkedin.com/in/..."
                    className="cnx-bento-input"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-neutral-600 mb-1">
                  Resume (PDF, max 2.5 MB · optional)
                </label>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".pdf,application/pdf"
                  onChange={handleResumeChange}
                  className="sr-only"
                  id="cnx-role-resume-input"
                />
                {resume ? (
                  <div className="flex items-center justify-between gap-3 rounded-xl cnx-bento-well px-3.5 py-2.5 text-xs">
                    <div className="flex items-center gap-2 min-w-0">
                      <FileText className="w-4 h-4 text-[#4353FF] shrink-0" strokeWidth={1.8} />
                      <span className="truncate font-semibold text-[#0E111B]">
                        {resume.fileName}
                      </span>
                      <span className="text-[11px] text-neutral-500 shrink-0">
                        ({formatFileSize(resume.sizeBytes)})
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setResume(null);
                        if (fileInputRef.current) fileInputRef.current.value = '';
                      }}
                      aria-label="Remove resume PDF"
                      className="rounded-lg p-1 text-neutral-500 hover:text-rose-600 transition-colors"
                    >
                      <X className="w-3.5 h-3.5" strokeWidth={2} />
                    </button>
                  </div>
                ) : (
                  <label
                    htmlFor="cnx-role-resume-input"
                    className="flex cursor-pointer items-center justify-between gap-3 rounded-xl cnx-bento-well px-3.5 py-2.5 text-xs text-neutral-600 hover:border-[#4353FF]/45 transition-colors"
                  >
                    <span className="inline-flex items-center gap-2 font-medium">
                      <Upload className="w-3.5 h-3.5 text-[#4353FF]" strokeWidth={1.85} />
                      Upload PDF resume
                    </span>
                    <span className="text-[11px] text-neutral-500">.pdf up to 2.5 MB</span>
                  </label>
                )}
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-neutral-600 mb-1">
                  Why do you want to lead with CodeNeuraX?
                </label>
                <textarea
                  rows={2}
                  value={statement}
                  onChange={(e) => setStatement(e.target.value)}
                  placeholder="Share campus events, open-source work, or shipped projects..."
                  className="cnx-bento-input resize-none"
                />
              </div>

              {error && <p className="text-xs font-semibold text-rose-600">{error}</p>}
            </form>
          )}
        </div>
      </div>
    </Modal>
  );
};
