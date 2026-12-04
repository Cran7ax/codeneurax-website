import React, { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { ArrowRight, Loader2, Moon, Sun } from 'lucide-react';
import { useApp } from '../context/AppContext';

export const LoginPage: React.FC = () => {
  const {
    signInWithGoogle,
    enterGuestMode,
    isSignedIn,
    fullDarkMode,
    toggleFullDarkMode,
    pushToast,
  } = useApp();
  const navigate = useNavigate();
  const location = useLocation();
  const [googleBusy, setGoogleBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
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
    <div className="cnx-light-page cnx-light-band relative min-h-screen bg-[#F3F4F8] text-[#0E0E10] flex flex-col justify-between overflow-x-clip">
      {/* Subtle CNX radial depth matching site prism tokens */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0"
        style={{
          backgroundImage: fullDarkMode
            ? 'radial-gradient(60% 50% at 15% 15%, rgba(47, 124, 246, 0.12), transparent 65%), radial-gradient(50% 45% at 88% 82%, rgba(88, 85, 255, 0.1), transparent 65%)'
            : 'radial-gradient(60% 50% at 15% 15%, rgba(47, 124, 246, 0.08), transparent 65%), radial-gradient(50% 45% at 88% 82%, rgba(67, 83, 255, 0.06), transparent 65%)',
        }}
      />

      {/* Minimal Top Bar: Theme Switch Only */}
      <header className="relative z-10 w-full max-w-[1160px] mx-auto px-5 sm:px-8 pt-6 flex items-center justify-end">
        <button
          type="button"
          role="switch"
          aria-checked={fullDarkMode}
          aria-label="Toggle full dark mode"
          onClick={toggleFullDarkMode}
          className="cnx-bento-btn-muted inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold"
        >
          {fullDarkMode ? (
            <>
              <Sun className="w-3.5 h-3.5" strokeWidth={1.85} />
              <span>Light mode</span>
            </>
          ) : (
            <>
              <Moon className="w-3.5 h-3.5" strokeWidth={1.85} />
              <span>Dark mode</span>
            </>
          )}
        </button>
      </header>

      {/* Main Balanced Two-Column Layout */}
      <main className="relative z-10 w-full max-w-[1160px] mx-auto px-5 sm:px-8 py-10 sm:py-12 my-auto">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-center">
          {/* Editorial Left Column */}
          <div className="lg:col-span-6 space-y-8">
            <div className="inline-flex items-center gap-2.5">
              {!logoBroken ? (
                <img
                  src="/images/codeneurax-mark.png"
                  alt="CodeNeuraX"
                  onError={() => setLogoBroken(true)}
                  className="h-8 w-8 object-contain"
                />
              ) : (
                <span className="text-xs font-extrabold tracking-tight text-[#0E0E10]">
                  CNX
                </span>
              )}
              <span className="text-lg font-bold tracking-[-0.025em] text-[#0E0E10]">
                CodeNeuraX
              </span>
            </div>

            <div className="space-y-4">
              <h1 className="font-bold tracking-[-0.035em] text-[#0E0E10] leading-[1.06] overflow-visible">
                <span className="block text-[clamp(2.25rem,3.6vw,3.3rem)]">
                  Build, ship, and grow
                </span>
                <span className="block font-editorial text-[clamp(3rem,5.2vw,4.5rem)] leading-[1.08] pb-2 pr-1 overflow-visible cnx-accent-gradient-light">
                  together.
                </span>
              </h1>
              <p className="max-w-md text-sm sm:text-base text-neutral-600 leading-relaxed">
                India&apos;s student-led engineering &amp; AI community.
              </p>
            </div>

            <div className="border-t border-black/[0.08] pt-6 grid grid-cols-3 gap-3 sm:gap-5 max-w-lg">
              <div>
                <p className="text-xl sm:text-2xl font-extrabold tracking-[-0.03em] text-[#0E0E10] tabular-nums">
                  7,000+
                </p>
                <p className="mt-1 font-mono text-[9.5px] sm:text-[11px] font-medium uppercase tracking-[0.06em] sm:tracking-[0.12em] text-neutral-500">
                  Members
                </p>
              </div>
              <div className="border-x border-black/[0.08] px-3 sm:px-5">
                <p className="text-xl sm:text-2xl font-extrabold tracking-[-0.03em] text-[#0E0E10] tabular-nums">
                  50+
                </p>
                <p className="mt-1 font-mono text-[9.5px] sm:text-[11px] font-medium uppercase tracking-[0.06em] sm:tracking-[0.12em] text-neutral-500">
                  Partners &amp; Internships
                </p>
              </div>
              <div className="pl-1">
                <p className="text-xl sm:text-2xl font-extrabold tracking-[-0.03em] text-[#0E0E10] tabular-nums">
                  20+
                </p>
                <p className="mt-1 font-mono text-[9.5px] sm:text-[11px] font-medium uppercase tracking-[0.06em] sm:tracking-[0.12em] text-neutral-500">
                  Annual Events
                </p>
              </div>
            </div>
          </div>

          {/* Sculpted Claymorphic Right Card */}
          <div className="lg:col-span-6 lg:pl-6">
            <div className="mx-auto w-full max-w-[460px] rounded-3xl cnx-clay-light-static p-7 sm:p-9 space-y-6">
              <div className="space-y-2">
                <h2 className="text-2xl sm:text-[26px] font-bold tracking-[-0.025em] text-[#0E0E10] leading-tight">
                  Welcome to CodeNeuraX
                </h2>
                <p className="text-sm text-neutral-600 leading-relaxed">
                  Sign in with Google to stay logged in, or continue as a guest.
                </p>
              </div>

              {errorMsg ? (
                <div
                  role="alert"
                  className="rounded-2xl border border-rose-500/25 bg-rose-500/10 px-4 py-3 text-xs font-medium leading-relaxed text-rose-600"
                >
                  {errorMsg}
                </div>
              ) : null}

              <div className="space-y-3.5">
                <button
                  type="button"
                  onClick={() => void handleGoogleLogin()}
                  disabled={googleBusy}
                  className="cnx-clay-btn-primary group flex w-full items-center justify-center gap-3 rounded-2xl px-5 py-3.5 text-sm font-semibold disabled:opacity-65"
                >
                  <span
                    style={{ backgroundColor: '#FFFFFF' }}
                    className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full shadow-xs"
                  >
                    {googleBusy ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-[#4353FF]" />
                    ) : (
                      <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" aria-hidden="true">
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
                  </span>
                  <span>{googleBusy ? 'Connecting to Google...' : 'Continue with Google'}</span>
                  <ArrowRight
                    className="h-4 w-4 text-white/85 transition-transform group-hover:translate-x-0.5"
                    strokeWidth={2}
                  />
                </button>

                <div className="flex items-center gap-3 py-0.5">
                  <div className="h-px flex-1 border-t border-black/[0.08]" />
                  <span className="text-xs font-medium text-neutral-500">or</span>
                  <div className="h-px flex-1 border-t border-black/[0.08]" />
                </div>

                <button
                  type="button"
                  onClick={handleGuestContinue}
                  className="cnx-bento-btn-muted group flex w-full items-center justify-center gap-2 rounded-2xl px-5 py-3.5 text-sm font-semibold"
                >
                  <span>Continue as Guest</span>
                  <ArrowRight
                    className="h-4 w-4 opacity-70 transition-transform group-hover:translate-x-0.5"
                    strokeWidth={2}
                  />
                </button>
              </div>

              <p className="border-t border-black/[0.08] pt-4 text-center text-xs text-neutral-500">
                Guest access lasts for this session · Google stays signed in.
              </p>
            </div>
          </div>
        </div>
      </main>

      <div aria-hidden="true" className="h-4" />
    </div>
  );
};
