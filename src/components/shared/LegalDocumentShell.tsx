import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { useApp } from '../../context/AppContext';

export interface LegalListItem {
  label?: string;
  text: string;
}

export interface LegalSection {
  heading: string;
  paragraphs?: string[];
  bullets?: LegalListItem[];
  customBody?: React.ReactNode;
}

interface LegalDocumentShellProps {
  titleLeading: string;
  titleEmphasis: string;
  lastUpdated: string;
  sections: LegalSection[];
  companionRoute: '/privacy' | '/terms';
  companionLabel: string;
}

const LEGAL_CONTACT_EMAILS = [
  'codeneurax@gmail.com',
  'craniax1143@gmail.com',
  'team@codeneurax.in',
] as const;

export const LegalContactLinks: React.FC = () => (
  <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-1">
    {LEGAL_CONTACT_EMAILS.map((email, index) => (
      <React.Fragment key={email}>
        <a
          href={`mailto:${email}`}
          className="text-white underline decoration-white/25 underline-offset-4 transition-colors hover:decoration-white"
        >
          {email}
        </a>
        {index < LEGAL_CONTACT_EMAILS.length - 1 ? (
          <span aria-hidden="true" className="text-white/25">
            ·
          </span>
        ) : null}
      </React.Fragment>
    ))}
  </span>
);

export const LegalDocumentShell: React.FC<LegalDocumentShellProps> = ({
  titleLeading,
  titleEmphasis,
  lastUpdated,
  sections,
  companionRoute,
  companionLabel,
}) => {
  const { authReady, isSignedIn, isGuest } = useApp();
  const hasSessionChrome = authReady && (isSignedIn || isGuest);
  const backTarget = hasSessionChrome ? '/' : '/login';
  const backLabel = hasSessionChrome ? 'Back to Home' : 'Back to Sign in';

  return (
    <div
      className={`min-h-screen bg-[#0E0E10] text-white ${
        hasSessionChrome ? 'pt-28 pb-20 sm:pt-32' : 'pt-8 pb-16 sm:pt-12'
      }`}
    >
      <div className="mx-auto max-w-3xl px-5 sm:px-8">
        {!hasSessionChrome ? (
          <header className="mb-10 flex items-center justify-between gap-4 border-b border-white/[0.07] pb-5">
            <Link to="/login" className="inline-flex items-center gap-2.5 text-white">
              <img
                src="/images/codeneurax-mark.png"
                alt="CodeNeuraX"
                className="h-6 w-6 object-contain"
              />
              <span className="text-[15px] font-bold tracking-[-0.02em]">CodeNeuraX</span>
            </Link>
            <Link
              to="/login"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#9499AC] transition-colors hover:text-white"
            >
              <ArrowLeft size={13} />
              <span>Sign in</span>
            </Link>
          </header>
        ) : null}

        <div className="mb-8 space-y-3">
          <p className="cnx-section-label text-neutral-500">Legal</p>
          <h1 className="text-4xl font-bold tracking-[-0.03em] leading-[1.08] text-white sm:text-5xl">
            {titleLeading}{' '}
            <span className="font-editorial font-normal text-neutral-300">
              {titleEmphasis}
            </span>
          </h1>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#8E93A4]">
            <span className="font-mono">Last updated: {lastUpdated}</span>
            <span aria-hidden="true" className="text-white/20">
              ·
            </span>
            <span>CodeNeuraX (codeneurax.in)</span>
          </div>
        </div>

        <article className="divide-y divide-white/[0.06] rounded-2xl border border-white/[0.07] bg-[#14151A] px-6 py-2 sm:px-9">
          {sections.map((section) => (
            <section key={section.heading} className="space-y-3 py-6 first:pt-7 last:pb-7">
              <h2 className="text-[17px] font-semibold tracking-[-0.015em] text-white">
                {section.heading}
              </h2>

              {section.paragraphs?.map((paragraph) => (
                <p
                  key={paragraph}
                  className="text-sm leading-relaxed text-[#A1A5B5]"
                >
                  {paragraph}
                </p>
              ))}

              {section.bullets ? (
                <ul className="list-disc space-y-2 pl-5 text-sm leading-relaxed text-[#A1A5B5]">
                  {section.bullets.map((item) => (
                    <li key={item.text}>
                      {item.label ? (
                        <strong className="font-semibold text-[#E6E8F0]">
                          {item.label}:{' '}
                        </strong>
                      ) : null}
                      {item.text}
                    </li>
                  ))}
                </ul>
              ) : null}

              {section.customBody}
            </section>
          ))}
        </article>

        <nav
          aria-label="Legal navigation"
          className="mt-8 flex flex-wrap items-center justify-between gap-4 border-t border-white/[0.07] pt-6 text-xs text-[#9499AC]"
        >
          <Link
            to={backTarget}
            className="inline-flex items-center gap-1.5 font-medium transition-colors hover:text-white"
          >
            <ArrowLeft size={14} />
            <span>{backLabel}</span>
          </Link>

          <Link
            to={companionRoute}
            className="inline-flex items-center gap-1.5 font-medium transition-colors hover:text-white"
          >
            <span>{companionLabel}</span>
            <ArrowRight size={14} />
          </Link>
        </nav>

        {!hasSessionChrome ? (
          <footer className="mt-6 text-[11.5px] text-neutral-500">
            © {new Date().getFullYear()} CodeNeuraX · Associated with Marwadi University,
            Rajkot, Gujarat.
          </footer>
        ) : null}
      </div>
    </div>
  );
};
