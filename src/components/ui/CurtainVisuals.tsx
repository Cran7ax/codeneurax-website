import React from 'react';

interface CurvedVeilPanelProps {
  panelRef: React.RefObject<HTMLDivElement | null>;
  phase: 'cover' | 'reveal';
}

/**
 * GPU-composited Obsidian-Prism transition veil.
 * Uses fixed static curved SVG caps and pure CSS gradients so motion runs
 * 100% on the compositor via transform: translate3d(...) without per-frame
 * SVG clipPath re-rasterization or main-thread layout work.
 */
export const CurvedVeilPanel: React.FC<CurvedVeilPanelProps> = ({ panelRef, phase }) => {
  return (
    <div
      ref={panelRef}
      data-cnx-login-transition={phase}
      aria-hidden="true"
      className={`fixed inset-0 z-[115] will-change-transform select-none ${
        phase === 'reveal' ? 'pointer-events-none' : 'pointer-events-auto'
      }`}
      style={{
        transform:
          phase === 'cover' ? 'translate3d(0, calc(100vh + 110px), 0)' : 'translate3d(0, 0px, 0)',
        backgroundColor: '#0E0E10',
        backgroundImage: [
          'radial-gradient(ellipse 68% 54% at 16% 18%, rgba(27, 142, 242, 0.11), transparent 64%)',
          'radial-gradient(ellipse 62% 58% at 54% 44%, rgba(67, 83, 255, 0.12), transparent 66%)',
          'radial-gradient(ellipse 52% 48% at 88% 24%, rgba(225, 73, 138, 0.06), transparent 64%)',
          'linear-gradient(180deg, #16171C 0%, #111215 52%, #0E0E10 100%)',
        ].join(', '),
      }}
    >
      {/* Top curved obsidian crest leading upward during cover */}
      <svg
        className="pointer-events-none absolute -top-[88px] left-0 h-[89px] w-full block"
        viewBox="0 0 1000 90"
        preserveAspectRatio="none"
      >
        <defs>
          <linearGradient id="cnx-veil-top-edge" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.04" />
            <stop offset="30%" stopColor="#6374FF" stopOpacity="0.22" />
            <stop offset="52%" stopColor="#93C5FD" stopOpacity="0.28" />
            <stop offset="74%" stopColor="#E1498A" stopOpacity="0.16" />
            <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0.04" />
          </linearGradient>
        </defs>
        <path d="M 0,90 Q 500,-20 1000,90 L 1000,90 L 0,90 Z" fill="#16171C" />
        <path
          d="M 0,90 Q 500,-20 1000,90"
          fill="none"
          stroke="url(#cnx-veil-top-edge)"
          strokeWidth={1.25}
          vectorEffect="non-scaling-stroke"
        />
      </svg>

      {/* Bottom curved obsidian hem trailing upward during reveal */}
      <svg
        className="pointer-events-none absolute -bottom-[88px] left-0 h-[89px] w-full block"
        viewBox="0 0 1000 90"
        preserveAspectRatio="none"
      >
        <defs>
          <linearGradient id="cnx-veil-bottom-edge" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.04" />
            <stop offset="30%" stopColor="#6374FF" stopOpacity="0.2" />
            <stop offset="52%" stopColor="#93C5FD" stopOpacity="0.26" />
            <stop offset="74%" stopColor="#E1498A" stopOpacity="0.15" />
            <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0.04" />
          </linearGradient>
        </defs>
        <path d="M 0,0 L 1000,0 Q 500,110 0,0 Z" fill="#0E0E10" />
        <path
          d="M 0,0 Q 500,110 1000,0"
          fill="none"
          stroke="url(#cnx-veil-bottom-edge)"
          strokeWidth={1.25}
          vectorEffect="non-scaling-stroke"
        />
      </svg>
    </div>
  );
};
