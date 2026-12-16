import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useApp } from '../../context/AppContext';
import { useSmoothScroll } from '../../context/ScrollContext';
import { ContrastGlyph } from '../ui/ContrastGlyph';
import { WHATSAPP_CHANNEL_URL } from '../ui/WhatsAppJoinModal';

const FOOTER_SOCIALS = [
  { label: 'WhatsApp', href: WHATSAPP_CHANNEL_URL },
  { label: 'LinkedIn', href: 'https://www.linkedin.com/company/codeneurax' },
  { label: 'Instagram', href: 'https://www.instagram.com/codeneurax' },
  { label: 'Unstop', href: 'https://unstop.com' },
];

export const Footer: React.FC = () => {
  const { fullDarkMode, toggleFullDarkMode } = useApp();
  const { pathname } = useLocation();
  const { scrollToTopSmooth } = useSmoothScroll();

  const handleSameRouteClick = (targetTo: string) => {
    const targetPath = targetTo.split('?')[0].split('#')[0];
    if (pathname === targetPath) {
      scrollToTopSmooth();
    }
  };

  return (
    <footer className="bg-[#08080A] text-white border-t border-white/[0.08] pt-16 sm:pt-20 overflow-hidden">
      <div className="max-w-[1200px] mx-auto px-5 sm:px-8">
        {/* Top Row: Brand + Community Summary | Bare Horizontal Links */}
        <div className="flex flex-col md:flex-row md:items-start justify-between gap-8 pb-11 border-b border-white/[0.08]">
          <div className="max-w-sm">
            <Link
              to="/"
              onClick={() => handleSameRouteClick('/')}
              className="inline-flex items-center gap-2.5 group"
            >
              <img
                src="/images/codeneurax-mark.png"
                alt="CodeNeuraX"
                className="w-8 h-8 object-contain"
              />
              <span className="text-[17px] font-bold tracking-[-0.02em] text-white">
                CodeNeuraX
              </span>
            </Link>
            <p className="mt-3.5 text-sm text-neutral-400 leading-relaxed">
              A student-led engineering collective associated with Marwadi University, Rajkot —
              built around practical software, hackathons, AI, and peer mentorship.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-6 pt-1" aria-label="Community links">
            {FOOTER_SOCIALS.map((item) => (
              <a
                key={item.label}
                href={item.href}
                target="_blank"
                rel="noopener noreferrer"
                className="text-sm font-medium text-neutral-400 hover:text-white transition-colors"
              >
                {item.label}
              </a>
            ))}
          </div>
        </div>

        {/* Middle: Clean 4-Column Sitemap Matching Reference Balance */}
        <div className="py-11 grid grid-cols-2 lg:grid-cols-4 gap-8">
          <div>
            <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-neutral-500 mb-4">
              Community
            </p>
            <ul className="space-y-2.5 text-sm text-neutral-300">
              <li>
                <Link
                  to="/feed"
                  onClick={() => handleSameRouteClick('/feed')}
                  className="hover:text-white transition-colors"
                >
                  Opportunity Feed
                </Link>
              </li>
              <li>
                <Link
                  to="/buddykid"
                  onClick={() => handleSameRouteClick('/buddykid')}
                  className="hover:text-white transition-colors"
                >
                  BuddyKid
                </Link>
              </li>
              <li>
                <Link
                  to="/campus-ambassadors"
                  onClick={() => handleSameRouteClick('/campus-ambassadors')}
                  className="hover:text-white transition-colors"
                >
                  Campus Ambassadors
                </Link>
              </li>
              <li>
                <Link
                  to="/work-with-us"
                  onClick={() => handleSameRouteClick('/work-with-us')}
                  className="hover:text-white transition-colors"
                >
                  Work With Us
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-neutral-500 mb-4">
              Programs
            </p>
            <ul className="space-y-2.5 text-sm text-neutral-300">
              <li>
                <Link
                  to="/aispark"
                  onClick={() => handleSameRouteClick('/aispark')}
                  className="hover:text-white transition-colors"
                >
                  AI Sparks ’26
                </Link>
              </li>
              <li>
                <Link
                  to="/events"
                  onClick={() => handleSameRouteClick('/events')}
                  className="hover:text-white transition-colors"
                >
                  All CNX Events
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-neutral-500 mb-4">
              Platform
            </p>
            <ul className="space-y-2.5 text-sm text-neutral-300">
              <li>
                <Link
                  to="/"
                  onClick={() => handleSameRouteClick('/')}
                  className="hover:text-white transition-colors"
                >
                  Overview
                </Link>
              </li>
              <li>
                <Link
                  to="/library"
                  onClick={() => handleSameRouteClick('/library')}
                  className="hover:text-white transition-colors"
                >
                  CNX Library
                </Link>
              </li>
              <li>
                <Link
                  to="/library?tab=pyqs"
                  onClick={() => handleSameRouteClick('/library?tab=pyqs')}
                  className="hover:text-white transition-colors"
                >
                  GATE CS &amp; DA PYQs
                </Link>
              </li>
              <li>
                <Link
                  to="/services"
                  onClick={() => handleSameRouteClick('/services')}
                  className="hover:text-white transition-colors"
                >
                  Services
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-neutral-500 mb-4">
              Contact
            </p>
            <ul className="space-y-2.5 text-sm text-neutral-300">
              <li>
                <a
                  href="mailto:team@codeneurax.in"
                  className="hover:text-white transition-colors"
                >
                  team@codeneurax.in
                </a>
              </li>
              <li>
                <a
                  href="https://codeneurax.in"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-white transition-colors"
                >
                  codeneurax.in
                </a>
              </li>
              <li>
                <span className="text-neutral-400">Marwadi University</span>
              </li>
              <li>
                <span className="text-neutral-400">Rajkot, Gujarat, India</span>
              </li>
            </ul>
          </div>
        </div>

        {/* Meta Strip */}
        <div className="py-6 border-t border-white/[0.08] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-neutral-500">
          <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1">
            <p>© {new Date().getFullYear()} CodeNeuraX. All rights reserved.</p>
            <span aria-hidden="true" className="hidden sm:inline text-white/15">·</span>
            <p>Associated with Marwadi University, Rajkot, Gujarat.</p>
            <span aria-hidden="true" className="hidden sm:inline text-white/15">·</span>
            <nav aria-label="Legal" className="inline-flex items-center gap-3.5">
              <Link
                to="/privacy"
                onClick={() => handleSameRouteClick('/privacy')}
                className="text-neutral-400 hover:text-white transition-colors"
              >
                Privacy
              </Link>
              <Link
                to="/terms"
                onClick={() => handleSameRouteClick('/terms')}
                className="text-neutral-400 hover:text-white transition-colors"
              >
                Terms
              </Link>
            </nav>
          </div>

          <div
            role="group"
            aria-label="Surface theme"
            className="inline-flex items-center gap-0.5 rounded-full border border-white/[0.08] bg-[#111217] p-[3px] shrink-0"
          >
            <span className="pl-2 pr-1 text-neutral-400">
              <ContrastGlyph active={fullDarkMode} className="w-3.5 h-3.5" />
            </span>
            <button
              type="button"
              onClick={() => {
                if (fullDarkMode) toggleFullDarkMode();
              }}
              aria-pressed={!fullDarkMode}
              className={`px-2.5 py-1 rounded-full text-[11px] font-medium transition-colors ${
                !fullDarkMode
                  ? 'bg-white/[0.11] text-white'
                  : 'text-neutral-400 hover:text-white'
              }`}
            >
              Light
            </button>
            <button
              type="button"
              onClick={() => {
                if (!fullDarkMode) toggleFullDarkMode();
              }}
              aria-pressed={fullDarkMode}
              className={`px-2.5 py-1 rounded-full text-[11px] font-medium transition-colors ${
                fullDarkMode
                  ? 'bg-[#4353FF]/25 text-[#A5B4FC] border border-[#6374FF]/30'
                  : 'text-neutral-400 hover:text-white'
              }`}
            >
              Dark
            </button>
          </div>
        </div>
      </div>

      {/* Full-Width Responsive Vector Wordmark with Architectural Diagonal Hatch & Bottom Dissolve */}
      <div className="w-full max-w-[1440px] mx-auto px-2 sm:px-6 pb-4 sm:pb-6 pt-2 select-none">
        <svg
          viewBox="0 0 1200 228"
          className="w-full h-auto block select-none"
          role="img"
          aria-label="CodeNeuraX"
        >
          <defs>
            <linearGradient id="cnx-footer-base-tone" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#3B3D45" />
              <stop offset="60%" stopColor="#26282E" />
              <stop offset="100%" stopColor="#141519" />
            </linearGradient>

            <pattern
              id="cnx-footer-hatch"
              width="7"
              height="7"
              patternTransform="rotate(42)"
              patternUnits="userSpaceOnUse"
            >
              <line
                x1="0"
                y1="0"
                x2="0"
                y2="7"
                stroke="rgba(8, 8, 10, 0.42)"
                strokeWidth="2.4"
              />
              <line
                x1="3.5"
                y1="0"
                x2="3.5"
                y2="7"
                stroke="rgba(255, 255, 255, 0.04)"
                strokeWidth="1"
              />
            </pattern>

            <pattern
              id="cnx-footer-surface"
              patternUnits="userSpaceOnUse"
              x="0"
              y="0"
              width="1200"
              height="228"
            >
              <rect width="1200" height="228" fill="url(#cnx-footer-base-tone)" />
              <rect width="1200" height="228" fill="url(#cnx-footer-hatch)" />
            </pattern>

            <linearGradient
              id="cnx-footer-fade"
              gradientUnits="userSpaceOnUse"
              x1="0"
              y1="30"
              x2="0"
              y2="196"
            >
              <stop offset="0%" stopColor="white" stopOpacity="0.96" />
              <stop offset="35%" stopColor="white" stopOpacity="0.72" />
              <stop offset="68%" stopColor="white" stopOpacity="0.34" />
              <stop offset="90%" stopColor="white" stopOpacity="0.08" />
              <stop offset="100%" stopColor="white" stopOpacity="0" />
            </linearGradient>

            <mask
              id="cnx-wordmark-mask"
              maskUnits="userSpaceOnUse"
              x="0"
              y="0"
              width="1200"
              height="228"
            >
              <rect x="0" y="0" width="1200" height="228" fill="url(#cnx-footer-fade)" />
            </mask>
          </defs>

          <g
            mask="url(#cnx-wordmark-mask)"
            transform="translate(600 112) scale(1, 1.18) translate(-600 -112)"
          >
            <text
              x="600"
              y="182"
              textAnchor="middle"
              fill="url(#cnx-footer-surface)"
              fontFamily="'Manrope', sans-serif"
              fontWeight="800"
              fontSize="190"
              letterSpacing="-9.5"
            >
              CodeNeuraX
            </text>
          </g>
        </svg>
      </div>
    </footer>
  );
};
