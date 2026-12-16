import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { AlertCircle, Loader2 } from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  LOGIN_TRANSITION_PENDING_KEY,
  useLoginTransition,
} from '../components/ui/LoginTransitionContext';
import { EDITORIAL_EASE } from '../components/ui/MotionPrimitives';

export const LoginPage: React.FC = () => {
  const { signInWithGoogle, enterGuestMode, isSignedIn, pushToast } = useApp();
  const { startLoginTransition, isTransitioning } = useLoginTransition();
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
    if (isSignedIn && !isTransitioning) {
      navigate(targetPath, { replace: true });
    }
  }, [isSignedIn, isTransitioning, navigate, targetPath]);

  // Pre-decode primary hero stage photo while user is on /login so entering / triggers zero decode stutter
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const timer = window.setTimeout(() => {
      const preloadImg = new Image();
      preloadImg.src = '/images/ai-sparks-stage.jpg';
    }, 300);
    return () => window.clearTimeout(timer);
  }, []);

  const handleGoogleLogin = async () => {
    if (googleBusy || isTransitioning) return;
    setErrorMsg(null);
    setGoogleBusy(true);
    try {
      sessionStorage.setItem(LOGIN_TRANSITION_PENDING_KEY, '1');
    } catch {
      /* ignore storage errors */
    }
    try {
      const res = await signInWithGoogle(targetPath);
      if (res.error) {
        try {
          sessionStorage.removeItem(LOGIN_TRANSITION_PENDING_KEY);
        } catch {
          /* ignore */
        }
        setErrorMsg(res.error);
        pushToast({
          title: 'Google sign-in unavailable',
          description: res.error,
          variant: 'warning',
        });
        setGoogleBusy(false);
      }
    } catch {
      try {
        sessionStorage.removeItem(LOGIN_TRANSITION_PENDING_KEY);
      } catch {
        /* ignore */
      }
      setErrorMsg('Unable to start Google sign-in. Please try again or continue as Guest.');
      setGoogleBusy(false);
    }
  };

  const handleGuestContinue = () => {
    if (googleBusy || isTransitioning) return;
    startLoginTransition(targetPath, () => {
      enterGuestMode();
      navigate(targetPath, { replace: true });
    });
  };

  return (
    <div className="min-h-[100dvh] w-full grid grid-cols-1 lg:grid-cols-2 bg-[#0E0E10] text-white overflow-x-clip">
      {/* Left Half: Obsidian Auth Column aligned cleanly to --color-dark-canvas (#0E0E10) */}
      <main className="cnx-login-left flex flex-col justify-center px-7 sm:px-12 lg:px-16 py-10">
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{
            opacity: { duration: 0.72, ease: 'easeOut' },
            y: { duration: 0.64, ease: EDITORIAL_EASE },
          }}
          className="w-full max-w-[336px] mx-auto"
        >
          {/* Compact Left-Aligned Brand Lockup */}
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

          {/* Crisp Left-Aligned Editorial Title */}
          <div>
            <h1 className="text-[36px] sm:text-[40px] font-bold tracking-[-0.03em] leading-[1.08] text-white">
              Sign in
            </h1>
            <p className="mt-2 text-[13.5px] text-[#9499AC]">
              Continue with Google or explore as a guest.
            </p>
          </div>

          {errorMsg ? (
            <div
              role="alert"
              className="mt-5 flex items-start gap-2.5 rounded-2xl border border-rose-500/25 bg-rose-950/35 px-3.5 py-2.5 text-xs leading-relaxed text-rose-200"
            >
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-300" />
              <span>{errorMsg}</span>
            </div>
          ) : null}

          {/* Clean Full-Pill Action Stack */}
          <div className="mt-7 space-y-3">
            <button
              type="button"
              onClick={() => void handleGoogleLogin()}
              disabled={googleBusy}
              className="cnx-clay-btn-white flex h-[46px] w-full items-center justify-center gap-2.5 rounded-full px-5 text-sm font-semibold disabled:opacity-65"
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
            </button>

            <div className="flex items-center gap-3 py-1">
              <div className="h-px flex-1 bg-white/[0.1]" />
              <span className="text-[10.5px] font-medium uppercase tracking-[0.14em] text-[#7A7F94]">
                OR
              </span>
              <div className="h-px flex-1 bg-white/[0.1]" />
            </div>

            <button
              type="button"
              onClick={handleGuestContinue}
              className="cnx-login-guest-pill flex h-[46px] w-full items-center justify-center rounded-full px-5 text-sm font-semibold"
            >
              Continue as Guest
            </button>
          </div>

          <div className="mt-6 flex items-center gap-3 text-[11.5px] text-[#6E7385]">
            <Link to="/privacy" className="transition-colors hover:text-[#B8BCCB]">
              Privacy
            </Link>
            <span aria-hidden="true" className="text-white/15">
              ·
            </span>
            <Link to="/terms" className="transition-colors hover:text-[#B8BCCB]">
              Terms
            </Link>
          </div>
        </motion.div>
      </main>

      {/* Right Half: Full-Bleed Edge-to-Edge CodeNeuraX Fluted Optical Prism Artwork */}
      <motion.aside
        aria-hidden="true"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.85, delay: 0.08, ease: 'easeOut' }}
        className="cnx-login-art-stage relative hidden lg:block overflow-hidden"
      >
        {/* Seamless Soft-Blended Light Fields Refracted Through Fluted Glass */}
        <div className="pointer-events-none absolute -inset-12 blur-[68px] scale-105">
          <div
            className="absolute top-[2%] left-[14%] h-[420px] w-[420px] rounded-full opacity-80"
            style={{
              background:
                'radial-gradient(circle at 42% 38%, #DBEAFE 0%, #60A5FA 34%, #2F7CF6 66%, rgba(30, 58, 138, 0) 88%)',
            }}
          />
          <div
            className="absolute top-[20%] right-[2%] h-[460px] w-[460px] rounded-full opacity-80"
            style={{
              background:
                'radial-gradient(circle at 46% 42%, #F472B6 0%, #E1498A 46%, #4353FF 78%, transparent 94%)',
            }}
          />
          <div
            className="absolute bottom-[6%] left-[24%] h-[450px] w-[450px] rounded-full opacity-90"
            style={{
              background:
                'radial-gradient(circle at 42% 38%, #A5B4FC 0%, #4353FF 52%, #1E1B4B 86%, transparent 100%)',
            }}
          />
          <div
            className="absolute -bottom-[8%] -left-[4%] h-[360px] w-[360px] rounded-full opacity-80"
            style={{
              background:
                'radial-gradient(circle at 50% 50%, #60A5FA 0%, #1D4ED8 58%, transparent 88%)',
            }}
          />
        </div>

        {/* Diagonal Silk Specular Refraction Sweep */}
        <div
          className="pointer-events-none absolute inset-0 opacity-45"
          style={{
            background:
              'linear-gradient(128deg, rgba(255,255,255,0.28) 0%, transparent 36%, rgba(96,165,250,0.18) 64%, rgba(255,255,255,0.12) 100%)',
          }}
        />

        {/* Fluted Optical Glass Ribs — pure CSS gradients without live SVG filter cost */}
        <div className="cnx-login-fluted-glass pointer-events-none absolute inset-0" />

        {/* Soft Edge Vignette Depth */}
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            boxShadow: 'inset 24px 0 60px -24px rgba(10, 12, 24, 0.55)',
          }}
        />
      </motion.aside>
    </div>
  );
};
