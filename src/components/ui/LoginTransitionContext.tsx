import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import { preloadRoute } from '../../routes/preload';
import { CurvedVeilPanel } from './CurtainVisuals';

export const LOGIN_TRANSITION_PENDING_KEY = 'cnx_login_transition_pending';

type TransitionPhase = 'idle' | 'cover' | 'reveal';

interface LoginTransitionContextValue {
  phase: TransitionPhase;
  isTransitioning: boolean;
  shouldAnimateEntry: boolean;
  startLoginTransition: (targetPath: string, onCommitRoute: () => void) => void;
  consumePendingReveal: () => void;
  consumeEntryAnimation: () => void;
}

const LoginTransitionContext = createContext<LoginTransitionContextValue | null>(null);

const COVER_DURATION_MS = 320;
const REVEAL_DURATION_MS = 680;
const COVER_EASE = 'cubic-bezier(0.22, 1, 0.36, 1)';
const REVEAL_EASE = 'cubic-bezier(0.65, 0, 0.35, 1)';

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

export const LoginTransitionProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [phase, setPhase] = useState<TransitionPhase>('idle');
  const [shouldAnimateEntry, setShouldAnimateEntry] = useState(false);

  const panelRef = useRef<HTMLDivElement | null>(null);
  const phaseRef = useRef<TransitionPhase>('idle');
  const activeAnimRef = useRef<Animation | null>(null);
  const rafA = useRef<number | null>(null);
  const rafB = useRef<number | null>(null);
  const timerRef = useRef<number | null>(null);
  const mountedRef = useRef(true);

  const setSyncedPhase = useCallback((next: TransitionPhase) => {
    phaseRef.current = next;
    setPhase(next);
  }, []);

  const clearScheduled = useCallback(() => {
    if (activeAnimRef.current) {
      try {
        activeAnimRef.current.cancel();
      } catch {
        /* ignore */
      }
      activeAnimRef.current = null;
    }
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (rafA.current !== null) {
      window.cancelAnimationFrame(rafA.current);
      rafA.current = null;
    }
    if (rafB.current !== null) {
      window.cancelAnimationFrame(rafB.current);
      rafB.current = null;
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      clearScheduled();
    };
  }, [clearScheduled]);

  const animatePanel = useCallback(
    (
      fromY: string,
      toY: string,
      duration: number,
      easing: string,
      onDone: () => void,
    ) => {
      const el = panelRef.current;
      if (!el || typeof el.animate !== 'function') {
        timerRef.current = window.setTimeout(() => {
          if (mountedRef.current) onDone();
        }, duration);
        return;
      }

      if (activeAnimRef.current) {
        try {
          activeAnimRef.current.cancel();
        } catch {
          /* ignore */
        }
      }

      const anim = el.animate(
        [
          { transform: `translate3d(0, ${fromY}, 0)` },
          { transform: `translate3d(0, ${toY}, 0)` },
        ],
        {
          duration,
          easing,
          fill: 'forwards',
        },
      );
      activeAnimRef.current = anim;

      anim.finished
        .then(() => {
          if (!mountedRef.current || activeAnimRef.current !== anim) return;
          activeAnimRef.current = null;
          onDone();
        })
        .catch(() => {
          /* cancelled intentionally */
        });
    },
    [],
  );

  const runReveal = useCallback(() => {
    clearScheduled();
    setSyncedPhase('reveal');
    setShouldAnimateEntry(true);

    // Wait two frames so the mounted veil element and route commit stabilize cleanly before lifting
    rafA.current = window.requestAnimationFrame(() => {
      rafA.current = null;
      if (!mountedRef.current || phaseRef.current !== 'reveal') return;
      animatePanel('0px', 'calc(-100vh - 110px)', REVEAL_DURATION_MS, REVEAL_EASE, () => {
        setSyncedPhase('idle');
      });
    });
  }, [animatePanel, clearScheduled, setSyncedPhase]);

  const startLoginTransition = useCallback(
    (targetPath: string, onCommitRoute: () => void) => {
      if (phaseRef.current !== 'idle') return;

      preloadRoute(targetPath);

      if (prefersReducedMotion()) {
        onCommitRoute();
        return;
      }

      clearScheduled();
      setSyncedPhase('cover');

      rafA.current = window.requestAnimationFrame(() => {
        rafA.current = null;
        if (!mountedRef.current || phaseRef.current !== 'cover') return;
        animatePanel('calc(100vh + 110px)', '0px', COVER_DURATION_MS, COVER_EASE, () => {
          if (panelRef.current) {
            panelRef.current.style.transform = 'translate3d(0, 0px, 0)';
          }
          onCommitRoute();
          // Let React commit & paint the destination route cleanly behind the still veil
          // before launching the off-thread compositor reveal animation.
          rafA.current = window.requestAnimationFrame(() => {
            rafA.current = null;
            rafB.current = window.requestAnimationFrame(() => {
              rafB.current = null;
              timerRef.current = window.setTimeout(() => {
                timerRef.current = null;
                if (mountedRef.current && phaseRef.current === 'cover') {
                  runReveal();
                }
              }, 85);
            });
          });
        });
      });
    },
    [animatePanel, clearScheduled, runReveal, setSyncedPhase],
  );

  const consumePendingReveal = useCallback(() => {
    try {
      const pending = sessionStorage.getItem(LOGIN_TRANSITION_PENDING_KEY);
      if (pending !== '1') return;
      sessionStorage.removeItem(LOGIN_TRANSITION_PENDING_KEY);
    } catch {
      return;
    }

    if (prefersReducedMotion()) return;
    if (phaseRef.current !== 'idle') return;
    runReveal();
  }, [runReveal]);

  const consumeEntryAnimation = useCallback(() => {
    setShouldAnimateEntry(false);
  }, []);

  return (
    <LoginTransitionContext.Provider
      value={{
        phase,
        isTransitioning: phase !== 'idle',
        shouldAnimateEntry,
        startLoginTransition,
        consumePendingReveal,
        consumeEntryAnimation,
      }}
    >
      {children}

      {phase !== 'idle' && <CurvedVeilPanel panelRef={panelRef} phase={phase} />}
    </LoginTransitionContext.Provider>
  );
};

export function useLoginTransition(): LoginTransitionContextValue {
  const ctx = useContext(LoginTransitionContext);
  if (!ctx) {
    throw new Error('useLoginTransition must be used within LoginTransitionProvider');
  }
  return ctx;
}
