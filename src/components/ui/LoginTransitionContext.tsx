import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import { preloadRoute } from '../../routes/preload';

export const LOGIN_TRANSITION_PENDING_KEY = 'cnx_login_transition_pending';

type TransitionPhase = 'idle' | 'cover' | 'reveal';

interface LoginTransitionContextValue {
  isTransitioning: boolean;
  shouldAnimateEntry: boolean;
  startLoginTransition: (targetPath: string, onCommitRoute: () => void) => void;
  consumePendingReveal: () => void;
  consumeEntryAnimation: () => void;
}

const LoginTransitionContext = createContext<LoginTransitionContextValue | null>(null);

const COVER_DURATION_MS = 270;
const HOLD_MS = 55;
const REVEAL_DURATION_MS = 760;
const BOTTOM_Y = 1024;
const TOP_Y = -24;

function easeOutCubic(t: number): number {
  const x = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - x, 3);
}

function easeInOutQuart(t: number): number {
  const x = Math.max(0, Math.min(1, t));
  return x < 0.5 ? 8 * x * x * x * x : 1 - Math.pow(-2 * x + 2, 4) / 2;
}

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

  const fillPathRef = useRef<SVGPathElement | null>(null);
  const edgePathRef = useRef<SVGPathElement | null>(null);
  const phaseRef = useRef<TransitionPhase>('idle');
  const timerRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);

  const setSyncedPhase = useCallback((next: TransitionPhase) => {
    phaseRef.current = next;
    setPhase(next);
  }, []);

  const clearScheduled = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }, []);

  useEffect(() => clearScheduled, [clearScheduled]);

  const runReveal = useCallback(() => {
    clearScheduled();
    setSyncedPhase('reveal');
    setShouldAnimateEntry(true);

    const startTime = performance.now();
    const step = (now: number) => {
      const elapsed = Math.max(0, now - startTime);
      const p = Math.min(1, elapsed / REVEAL_DURATION_MS);

      // Center opens smoothly upward ahead of the trailing left/right corners.
      const centerT = Math.min(1, p / 0.88);
      const cornerT = Math.max(0, (p - 0.1) / 0.9);

      const centerApexY = BOTTOM_Y - easeInOutQuart(centerT) * (BOTTOM_Y - TOP_Y);
      const cornerY = BOTTOM_Y - easeInOutQuart(cornerT) * (BOTTOM_Y - TOP_Y);
      const controlY = 2 * centerApexY - cornerY;

      const cY = cornerY.toFixed(2);
      const ctrlY = controlY.toFixed(2);

      if (fillPathRef.current) {
        fillPathRef.current.setAttribute(
          'd',
          `M 0,${TOP_Y} L 1000,${TOP_Y} L 1000,${cY} Q 500,${ctrlY} 0,${cY} Z`,
        );
      }

      if (edgePathRef.current) {
        edgePathRef.current.setAttribute('d', `M 0,${cY} Q 500,${ctrlY} 1000,${cY}`);
        const edgeOpacity = p > 0.88 ? Math.max(0, 1 - (p - 0.88) / 0.12) : 1;
        edgePathRef.current.setAttribute('stroke-opacity', edgeOpacity.toFixed(3));
      }

      if (p >= 1) {
        setSyncedPhase('idle');
        return;
      }

      rafRef.current = window.requestAnimationFrame(step);
    };

    rafRef.current = window.requestAnimationFrame(step);
  }, [clearScheduled, setSyncedPhase]);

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

      const startTime = performance.now();
      const stepCover = (now: number) => {
        const elapsed = Math.max(0, now - startTime);
        const p = Math.min(1, elapsed / COVER_DURATION_MS);

        // Smooth curved sapphire dome rising upward to bridge /login cleanly into target route.
        const centerT = Math.min(1, p / 0.86);
        const cornerT = Math.max(0, (p - 0.12) / 0.88);

        const centerApexY = BOTTOM_Y - easeOutCubic(centerT) * (BOTTOM_Y - TOP_Y);
        const cornerY = BOTTOM_Y - easeOutCubic(cornerT) * (BOTTOM_Y - TOP_Y);
        const controlY = 2 * centerApexY - cornerY;

        const cY = cornerY.toFixed(2);
        const ctrlY = controlY.toFixed(2);

        if (fillPathRef.current) {
          fillPathRef.current.setAttribute(
            'd',
            `M 0,${cY} Q 500,${ctrlY} 1000,${cY} L 1000,${BOTTOM_Y} L 0,${BOTTOM_Y} Z`,
          );
        }

        if (edgePathRef.current) {
          edgePathRef.current.setAttribute('d', `M 0,${cY} Q 500,${ctrlY} 1000,${cY}`);
          edgePathRef.current.setAttribute('stroke-opacity', p > 0.85 ? '0.65' : '0.95');
        }

        if (p >= 1) {
          onCommitRoute();
          timerRef.current = window.setTimeout(() => {
            runReveal();
          }, HOLD_MS);
          return;
        }

        rafRef.current = window.requestAnimationFrame(stepCover);
      };

      rafRef.current = window.requestAnimationFrame(stepCover);
    },
    [clearScheduled, runReveal, setSyncedPhase],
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

  const initialPath =
    phase === 'reveal'
      ? `M 0,${TOP_Y} L 1000,${TOP_Y} L 1000,${BOTTOM_Y} Q 500,${BOTTOM_Y} 0,${BOTTOM_Y} Z`
      : `M 0,${BOTTOM_Y} Q 500,${BOTTOM_Y} 1000,${BOTTOM_Y} L 1000,${BOTTOM_Y} L 0,${BOTTOM_Y} Z`;
  const initialEdge = `M 0,${BOTTOM_Y} Q 500,${BOTTOM_Y} 1000,${BOTTOM_Y}`;

  return (
    <LoginTransitionContext.Provider
      value={{
        isTransitioning: phase !== 'idle',
        shouldAnimateEntry,
        startLoginTransition,
        consumePendingReveal,
        consumeEntryAnimation,
      }}
    >
      {children}

      {phase !== 'idle' && (
        <div
          data-cnx-login-transition={phase}
          aria-hidden="true"
          className={`fixed inset-0 z-[115] overflow-hidden select-none ${
            phase === 'reveal' ? 'pointer-events-none' : 'pointer-events-auto'
          }`}
        >
          <svg
            className="fixed inset-0 h-full w-full block will-change-transform"
            viewBox="0 0 1000 1000"
            preserveAspectRatio="none"
          >
            <defs>
              <linearGradient id="cnx-login-bridge-fill" x1="0" y1="0" x2="0.16" y2="1">
                <stop offset="0%" stopColor="#1B2559" />
                <stop offset="52%" stopColor="#141A3F" />
                <stop offset="100%" stopColor="#0D1024" />
              </linearGradient>
              <linearGradient id="cnx-login-bridge-edge" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.1" />
                <stop offset="32%" stopColor="#818CF8" stopOpacity="0.34" />
                <stop offset="50%" stopColor="#93C5FD" stopOpacity="0.52" />
                <stop offset="68%" stopColor="#818CF8" stopOpacity="0.34" />
                <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0.1" />
              </linearGradient>
            </defs>

            <path
              ref={fillPathRef}
              data-bridge-path="fill"
              d={initialPath}
              fill="url(#cnx-login-bridge-fill) #141A3F"
            />
            <path
              ref={edgePathRef}
              data-bridge-path="edge"
              d={initialEdge}
              fill="none"
              stroke="url(#cnx-login-bridge-edge)"
              strokeWidth={1.5}
              strokeOpacity={1}
              vectorEffect="non-scaling-stroke"
            />
          </svg>
        </div>
      )}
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
