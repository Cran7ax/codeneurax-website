import React from 'react';
import { Link } from 'react-router-dom';
import {
  LegalContactLinks,
  LegalDocumentShell,
  LegalSection,
} from '../components/shared/LegalDocumentShell';

const TERMS_SECTIONS: LegalSection[] = [
  {
    heading: '1. Acceptance of Terms',
    paragraphs: [
      'By accessing or using the CodeNeuraX platform ("Service"), including signing in via Google OAuth or browsing as a guest, you agree to be bound by these Terms of Service. If you do not agree to these terms, please discontinue use of the Service immediately.',
    ],
  },
  {
    heading: '2. Use of Service',
    paragraphs: [
      'CodeNeuraX is a student-led technology community platform associated with Marwadi University, Rajkot, that provides access to learning resources, career opportunities, events, hackathons, squad participation tools, and networking. You agree to use the Service for lawful purposes only and in compliance with all applicable laws and regulations.',
    ],
  },
  {
    heading: '3. Account & Authentication',
    paragraphs: [
      'When you sign in using Google OAuth, we collect and store your name, email address, and profile information as provided by Google. You are responsible for maintaining the security of your account credentials and for all activities that occur under your account.',
    ],
  },
  {
    heading: '4. Communications & Notifications',
    paragraphs: [
      'By creating an account or signing in to CodeNeuraX, you consent to receive electronic communications from us, including platform updates, new opportunity alerts (internships, hackathons, jobs, and tech news), curated career content, event announcements, and occasional community messages sent to the email address associated with your account. You may contact us to adjust your communication preferences at any time.',
    ],
  },
  {
    heading: '5. Intellectual Property',
    paragraphs: [
      'All content, design, code, branding, and materials on the CodeNeuraX platform are the property of CodeNeuraX and its contributors. You may not reproduce, distribute, or create derivative works from our content without prior written consent.',
    ],
  },
  {
    heading: '6. Privacy',
    customBody: (
      <p className="text-sm leading-relaxed text-[#A1A5B5]">
        Your privacy is important to us. Please review our{' '}
        <Link
          to="/privacy"
          className="text-white underline decoration-white/25 underline-offset-4 transition-colors hover:decoration-white"
        >
          Privacy Policy
        </Link>{' '}
        to understand how we collect, use, and protect your personal information, including
        your email address and account data.
      </p>
    ),
  },
  {
    heading: '7. Limitation of Liability',
    paragraphs: [
      'CodeNeuraX is provided "as is" without any warranties, express or implied. We do not guarantee the accuracy, completeness, or reliability of any content, opportunities, or third-party links shared on the platform. CodeNeuraX shall not be liable for any damages arising from your use of the Service.',
    ],
  },
  {
    heading: '8. Modifications to Terms',
    paragraphs: [
      'We reserve the right to modify these Terms at any time. Continued use of the Service after changes constitutes acceptance of the updated Terms. We encourage you to review this page periodically.',
    ],
  },
  {
    heading: '9. Contact Us',
    customBody: (
      <p className="text-sm leading-relaxed text-[#A1A5B5]">
        If you have any questions about these Terms, please contact us at{' '}
        <LegalContactLinks />.
      </p>
    ),
  },
];

export const TermsPage: React.FC = () => (
  <LegalDocumentShell
    titleLeading="Terms of"
    titleEmphasis="Service"
    lastUpdated="September 2026"
    sections={TERMS_SECTIONS}
    companionRoute="/privacy"
    companionLabel="Privacy Policy"
  />
);
