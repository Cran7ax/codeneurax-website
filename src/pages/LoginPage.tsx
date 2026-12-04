import React, { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { ArrowRight, Loader2, ShieldCheck, Sparkles, UserCheck } from 'lucide-react';
import { useApp } from '../context/AppContext';

const AVATAR_STACK = [
  { src: '/images/dinesh-yadav.jpg', alt: 'Community lead portrait' },
  { src: '/images/mitali-desai.jpg', alt: 'Operations lead portrait' },
  { src: '/images/prachi-doshi.jpg', alt: 'Engineering host portrait' },
  { src: '/images/speaker-parth.jpg', alt: 'Speaker portrait' },
];

export const LoginPage: React.FC = () => {
  const { signInWithGoogle, enterGuestMode, isSignedIn, pushToast } = useApp();
  const navigate = useNavigate();
  const location = useLocation();
  const [googleBusy, setGoogleBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [brokenAvatars, setBrokenAvatars] = useState<Record<string, boolean>>({});
  const [logoBroken, setLogoBroken] = useState(false);

  const stateFrom =
    location.state &&
    typeof (location.state as { from?: unknown }).from === 'string'
      ? (location.state as { from: string }).from
      : '/';
  const targetPath = stateFrom.startsWith('/login') ? '/' : stateFrom || '/';

  useEffect(() => {
    if (isSignedIn) {
      navigate(targetPath, { replace: true });
    }
  }, [isSignedIn, navigate, targetPath]);

  const handleGoogleLogin = async () => {
    if (googleBusy) return;
    setErrorMsg(null);
    setGoogleBusy(true);
    try {
      const res = await signInWithGoogle(targetPath);
      if (res.error) {
        setErrorMsg(res.error);
        pushToast({
          title: 'Google sign-in unavailable',
          description: res.error,
          variant: 'warning',
        });
        setGoogleBusy(false);
      }
    } catch {
      setErrorMsg('Unable to start Google sign-in. Please try again or continue as Guest.');
      setGoogleBusy(false);
    }
  };

  const handleGuestContinue = () => {
    enterGuestMode();
    navigate(targetPath, { replace: true });
  };

  return (
    <div className="relative min-h-screen overflow-hidden bg-[#090A0F] text-white flex items-center">
      {/* Subtle CNX obsidian ambient glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(62% 58% at 18% 22%, rgba(67, 83, 255, 0.14) 0%, rgba(67, 83, 255, 0) 70%), radial-gradient(48% 44% at 84% 78%, rgba(245, 184, 76, 0.08) 0%, rgba(245, 184, 76, 0) 72%)',
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-[0.16]"
        style={{
          backgroundImage:
            'linear-gradient(rgba(255,255,255,0.05) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.05) 1px, transparent 1px)',
          backgroundSize: '44px 44px',
        }}
      />

      <div className="relative z-10 w-full max-w-[1160px] mx-auto px-5 sm:px-8 py-12 lg:py-16">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-center">
          {/* Left Column — Editorial Value & Community Proof */}
          <div className="lg:col-span-7 space-y-8">
            <div className="inline-flex items-center gap-2 rounded-full border border-[#F5B84C]/30 bg-[#F5B84C]/10 px-3.5 py-1.5 text-[11px] font-semibold uppercase tracking-[0.16em] text-[#F7CA6F]">
              <Sparkles className="w-3.5 h-3.5 shrink-0" strokeWidth={2} />
              <span>Student Led Tech Community</span>
            </div>

            <div className="space-y-4">
              <h1 className="text-[clamp(2.6rem,5.4vw,4.35rem)] font-extrabold tracking-[-0.04em] leading-[1.03]">
                <span className="text-white">CodeNeura</span>
                <span
                  className="bg-clip-text text-transparent"
                  style={{
                    backgroundImage:
                      'linear-gradient(135deg, #F8D37D 0%, #F5B84C 52%, #E59B38 100%)',
                  }}
                >
                  X
                </span>
              </h1>
              <p className="max-w-xl text-base sm:text-[17px] text-[#A4A8B8] leading-relaxed">
                Connect, inspire, and empower the next generation of coders, developers,
                and innovators.
              </p>
            </div>

            {/* 3-Column Metrics */}
            <div className="grid grid-cols-3 gap-4 border-y border-white/[0.08] py-6 max-w-xl">
              <div>
                <p className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white tabular-nums">
                  7,000+
                </p>
                <p className="mt-1 text-[10px] sm:text-[11px] font-semibold uppercase tracking-[0.14em] text-[#7F8497]">
                  Members
                </p>
              </div>
              <div className="border-x border-white/[0.08] px-3 sm:px-5">
                <p className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white tabular-nums">
                  50+
                </p>
                <p className="mt-1 text-[10px] sm:text-[11px] font-semibold uppercase tracking-[0.14em] text-[#7F8497]">
                  Internship Support
                </p>
              </div>
              <div className="pl-1 sm:pl-3">
                <p className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white tabular-nums">
                  20+
                </p>
                <p className="mt-1 text-[10px] sm:text-[11px] font-semibold uppercase tracking-[0.14em] text-[#7F8497]">
                  Events / Year
                </p>
              </div>
            </div>

            {/* Circular Avatar Stack */}
            <div className="flex flex-wrap items-center gap-4">
              <div className="flex -space-x-2.5">
                {AVATAR_STACK.map((avatar, idx) => (
                  <div
                    key={avatar.src}
                    className="h-10 w-10 rounded-full border-2 border-[#090A0F] bg-[#171A24] overflow-hidden flex items-center justify-center text-xs font-bold text-white"
                  >
                    {!brokenAvatars[avatar.src] ? (
                      <img
                        src={avatar.src}
                        alt={avatar.alt}
                        onError={() =>
                          setBrokenAvatars((prev) => ({ ...prev, [avatar.src]: true }))
                        }
                        className="h-full w-full object-cover object-top"
                      />
                    ) : (
                      <span>{['D', 'M', 'P', 'S'][idx] || 'C'}</span>
                    )}
                  </div>
                ))}
                <div className="h-10 w-10 rounded-full border-2 border-[#090A0F] bg-[#1B1F30] flex items-center justify-center text-[11px] font-bold text-[#9DA9FF]">
                  +7k
                </div>
              </div>
              <p className="text-xs sm:text-sm font-medium text-[#9CA1B2]">
                Trusted by <span className="text-white font-semibold">7,000+ students</span>{' '}
                nationwide
              </p>
            </div>
          </div>

          {/* Right Column — Sculpted Obsidian Auth Card */}
          <div className="lg:col-span-5">
            <div className="relative rounded-[28px] border border-white/[0.1] bg-[#12141C]/95 p-7 sm:p-8 shadow-[0_30px_70px_-20px_rgba(0,0,0,0.85),inset_0_1px_0_rgba(255,255,255,0.08)]">
              {/* macOS Window Chrome Dots */}
              <div className="mb-7 flex items-center justify-between">
                <div className="flex items-center gap-2" aria-hidden="true">
                  <span className="h-2.5 w-2.5 rounded-full bg-[#FF5F56]" />
                  <span className="h-2.5 w-2.5 rounded-full bg-[#FFBD2E]" />
                  <span className="h-2.5 w-2.5 rounded-full bg-[#27C93F]" />
                </div>
                <span className="text-[11px] font-medium text-[#6B7082]">
                  Member Portal
                </span>
              </div>

              {/* Emblem + Title */}
              <div className="flex flex-col items-center text-center">
                <div className="mb-5 flex h-14 w-14 items-center justify-center rounded-2xl border border-white/[0.1] bg-[#181B26] shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]">
                  {!logoBroken ? (
                    <img
                      src="/images/codeneurax-mark.png"
                      alt="CodeNeuraX"
                      onError={() => setLogoBroken(true)}
                      className="h-9 w-9 object-contain"
                    />
                  ) : (
                    <span className="text-sm font-extrabold text-white">CNX</span>
                  )}
                </div>

                <h2 className="text-2xl font-bold tracking-[-0.025em] text-white">
                  Join Our Community
                </h2>
                <p className="mt-2 max-w-xs text-xs sm:text-[13px] text-[#9095A6] leading-relaxed">
                  Sign in with your Google account to access the CodeNeuraX ecosystem
                </p>
              </div>

              {errorMsg ? (
                <div
                  role="alert"
                  className="mt-5 rounded-2xl border border-amber-400/30 bg-amber-500/10 px-4 py-3 text-xs leading-relaxed text-amber-200"
                >
                  {errorMsg}
                </div>
              ) : null}

              {/* Two Clean Actions Only: Google OAuth & Session Guest */}
              <div className="mt-7 space-y-3.5">
                <button
                  type="button"
                  onClick={() => void handleGoogleLogin()}
                  disabled={googleBusy}
                  className="group flex w-full items-center justify-center gap-3 rounded-2xl bg-white px-5 py-3.5 text-sm font-semibold text-[#0E0E10] shadow-[0_10px_28px_-10px_rgba(255,255,255,0.45)] transition hover:bg-[#F3F4F8] active:scale-[0.99] disabled:opacity-65"
                >
                  {googleBusy ? (
                    <Loader2 className="h-4 w-4 animate-spin text-[#0E0E10]" />
                  ) : (
                    <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                      <path
                        fill="#4285F4"
                        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                      />
                      <path
                        fill="#34A853"
                        d="M12 24c3.3 0 6.08-1.09 8.1-2.96l-3.88-3.05c-1.09.73-2.48 1.16-4.22 1.16-3.24 0-5.99-2.19-6.97-5.14H1.02v3.14C3.03 21.14 7.19 24 12 24Z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M5.03 14.01c-.25-.73-.39-1.51-.39-2.31s.14-1.58.39-2.31V6.25H1.02A11.98 11.98 0 0 0 0 11.7c0 1.93.46 3.76 1.02 5.45l4.01-3.14Z"
                      />
                      <path
                        fill="#EA4335"
                        d="M12 4.75c1.8 0 3.41.62 4.68 1.84l3.51-3.51C18.07 1.19 15.3 0 12 0 7.19 0 3.03 2.86 1.02 7.05l4.01 3.14c.98-2.95 3.73-5.14 6.97-5.14Z"
                      />
                    </svg>
                  )}
                  <span>{googleBusy ? 'Connecting to Google...' : 'Continue with Google'}</span>
                  <ArrowRight
                    className="h-4 w-4 text-neutral-600 transition-transform group-hover:translate-x-0.5"
                    strokeWidth={2}
                  />
                </button>

                <div className="flex items-center gap-3 py-1">
                  <div className="h-px flex-1 bg-white/[0.08]" />
                  <span className="text-[11px] font-medium uppercase tracking-[0.14em] text-[#666B7D]">
                    or
                  </span>
                  <div className="h-px flex-1 bg-white/[0.08]" />
                </div>

                <button
                  type="button"
                  onClick={handleGuestContinue}
                  className="group flex w-full items-center justify-center gap-2.5 rounded-2xl border border-white/[0.1] bg-white/[0.04] px-5 py-3.5 text-sm font-semibold text-[#D6D9E4] transition hover:border-white/[0.2] hover:bg-white/[0.08] hover:text-white active:scale-[0.99]"
                >
                  <UserCheck className="h-4 w-4 text-[#8B92FF]" strokeWidth={1.85} />
                  <span>Continue as Guest</span>
                  <ArrowRight
                    className="h-4 w-4 text-[#7D8296] transition-transform group-hover:translate-x-0.5 group-hover:text-white"
                    strokeWidth={2}
                  />
                </button>
              </div>

              <div className="mt-7 space-y-2 border-t border-white/[0.08] pt-5 text-center">
                <p className="inline-flex items-center justify-center gap-1.5 text-[11px] font-medium text-[#84899C]">
                  <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" strokeWidth={2} />
                  <span>End-to-end encrypted</span>
                </p>
                <p className="text-[11px] text-[#606578]">
                  Guest sessions last for this browser tab. Google sessions stay signed in.
                </p>
                <p className="text-[11px] text-[#5B6073]">
                  Terms of Service &amp; Privacy Policy
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
