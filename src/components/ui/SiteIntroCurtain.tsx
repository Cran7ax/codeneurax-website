import React, { useEffect, useRef, useState } from 'react';

const INTRO_STORAGE_KEY = 'cnx_intro_seen_v1';
const HOLD_DURATION_MS = 140;
const DROP_DURATION_MS = 1420;
const TARGET_Y = 1030;
const INITIAL_FILL_PATH = `M 0,0 Q 500,0 1000,0 L 1000,${TARGET_Y} L 0,${TARGET_Y} Z`;
const INITIAL_EDGE_PATH = 'M 0,0 Q 500,0 1000,0';

interface SiteIntroCurtainProps {
  disabled?: boolean;
}

function shouldSkipCurtain(disabled: boolean): boolean {
  if (disabled || typeof window === 'undefined') return true;
  try {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return true;
    }
    return sessionStorage.getItem(INTRO_STORAGE_KEY) === '1';
  } catch {
    return true;
  }
}

/**
 * Smooth cubic-bezier S-curve easing for weighted silk deceleration
 * without abrupt velocity discontinuities at either end.
 */
function easeInOutQuart(t: number): number {
  const x = Math.max(0, Math.min(1, t));
  return x < 0.5 ? 8 * x * x * x * x : 1 - Math.pow(-2 * x + 2, 4) / 2;
}

/**
 * First-visit SiteIntroCurtain.
 * Full-viewport vibrant CNX cobalt-blue silk veil (no logos or text)
 * curving smoothly downward from the top center ahead of the corners.
 */
export const SiteIntroCurtain: React.FC<SiteIntroCurtainProps> = ({ disabled = false }) => {
  const [phase, setPhase] = useState<'hold' | 'drop' | 'done'>(() =>
    shouldSkipCurtain(disabled) ? 'done' : 'hold',
  );

  const fillPathRef = useRef<SVGPathElement | null>(null);
  const edgePathRef = useRef<SVGPathElement | null>(null);

  useEffect(() => {
    if (disabled) {
      setPhase('done');
    }
  }, [disabled]);

  useEffect(() => {
    if (phase !== 'hold') return;

    const holdTimer = window.setTimeout(() => {
      try {
        sessionStorage.setItem(INTRO_STORAGE_KEY, '1');
      } catch {
        /* ignore storage failures */
      }
      setPhase('drop');
    }, HOLD_DURATION_MS);

    return () => {
      window.clearTimeout(holdTimer);
    };
  }, [phase]);

  useEffect(() => {
    if (phase !== 'drop') return;

    let rafId = 0;
    const startTime = performance.now();

    const step = (now: number) => {
      const elapsed = Math.max(0, now - startTime);
      const p = Math.min(1, elapsed / DROP_DURATION_MS);

      // Center releases smoothly first while top corners follow 10% behind
      // on a unified easeInOutQuart velocity curve for liquid smoothness.
      const centerT = Math.min(1, p / 0.88);
      const cornerT = Math.max(0, (p - 0.1) / 0.9);

      const centerApexY = easeInOutQuart(centerT) * TARGET_Y;
      const cornerY = easeInOutQuart(cornerT) * TARGET_Y;
      const controlY = 2 * centerApexY - cornerY;

      const cY = cornerY.toFixed(2);
      const ctrlY = controlY.toFixed(2);

      if (fillPathRef.current) {
        fillPathRef.current.setAttribute(
          'd',
          `M 0,${cY} Q 500,${ctrlY} 1000,${cY} L 1000,${TARGET_Y} L 0,${TARGET_Y} Z`,
        );
      }

      if (edgePathRef.current) {
        edgePathRef.current.setAttribute('d', `M 0,${cY} Q 500,${ctrlY} 1000,${cY}`);
        const edgeOpacity = p > 0.92 ? Math.max(0, 1 - (p - 0.92) / 0.08) : 1;
        edgePathRef.current.setAttribute('stroke-opacity', edgeOpacity.toFixed(3));
      }

      if (p >= 1) {
        setPhase('done');
        return;
      }

      rafId = window.requestAnimationFrame(step);
    };

    rafId = window.requestAnimationFrame(step);

    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [phase]);

  if (phase === 'done') {
    return null;
  }

  const isDropping = phase === 'drop';

  return (
    <div
      data-cnx-intro="active"
      data-phase={phase}
      aria-hidden="true"
      className={`fixed inset-0 z-[120] overflow-hidden select-none ${
        isDropping ? 'pointer-events-none' : 'pointer-events-auto'
      }`}
    >
      <svg
        className="fixed inset-0 w-full h-full block will-change-transform"
        viewBox="0 0 1000 1000"
        preserveAspectRatio="none"
      >
        <defs>
          <linearGradient id="cnx-curtain-fill" x1="0" y1="0" x2="0.16" y2="1">
            <stop offset="0%" stopColor="#1E2B66" />
            <stop offset="48%" stopColor="#18214F" />
            <stop offset="100%" stopColor="#0E122B" />
          </linearGradient>
          <linearGradient id="cnx-curtain-edge" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.1" />
            <stop offset="30%" stopColor="#818CF8" stopOpacity="0.32" />
            <stop offset="50%" stopColor="#93C5FD" stopOpacity="0.48" />
            <stop offset="70%" stopColor="#818CF8" stopOpacity="0.32" />
            <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0.1" />
          </linearGradient>
        </defs>

        <path
          ref={fillPathRef}
          data-curtain-path="fill"
          d={INITIAL_FILL_PATH}
          fill="url(#cnx-curtain-fill) #18214F"
        />

        <path
          ref={edgePathRef}
          data-curtain-path="edge"
          d={INITIAL_EDGE_PATH}
          fill="none"
          stroke="url(#cnx-curtain-edge)"
          strokeWidth={1.5}
          strokeOpacity={1}
          vectorEffect="non-scaling-stroke"
        />
      </svg>
    </div>
  );
};
