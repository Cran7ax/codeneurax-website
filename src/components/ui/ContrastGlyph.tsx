import React from 'react';

interface ContrastGlyphProps {
  active?: boolean;
  className?: string;
}

/**
 * Minimal geometric half-eclipse contrast aperture glyph.
 * Replaces generic sun/moon iconography across surface theme controls.
 */
export const ContrastGlyph: React.FC<ContrastGlyphProps> = ({
  active = false,
  className = 'h-3.5 w-3.5',
}) => {
  return (
    <svg
      viewBox="0 0 16 16"
      fill="none"
      aria-hidden="true"
      className={`transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
        active ? 'rotate-180' : 'rotate-0'
      } ${className}`}
    >
      <circle cx="8" cy="8" r="6.25" stroke="currentColor" strokeWidth="1.35" />
      <path d="M8 1.75A6.25 6.25 0 0 1 8 14.25V1.75Z" fill="currentColor" />
    </svg>
  );
};
