import React from 'react';
import {
  LegalContactLinks,
  LegalDocumentShell,
  LegalSection,
} from '../components/shared/LegalDocumentShell';

const PRIVACY_SECTIONS: LegalSection[] = [
  {
    heading: '1. Information We Collect',
    paragraphs: [
      'When you use CodeNeuraX (codeneurax.in), we collect information you provide directly or through third-party authentication:',
    ],
    bullets: [
      {
        label: 'Account Data',
        text: 'When signing in via Google OAuth (through Supabase Auth), we receive your name, email address, and avatar image.',
      },
      {
        label: 'Form & Application Submissions',
        text: 'Information provided when submitting contact inquiries, consultation requests, event registrations, speaker applications, core role applications, or Campus Ambassador requests (including optional links or uploaded resume PDFs).',
      },
      {
        label: 'Usage & Device Information',
        text: 'Standard access logs, browser type, device information, and interaction data to maintain security and optimize website performance.',
      },
    ],
  },
  {
    heading: '2. How We Use Your Information',
    paragraphs: ['We utilize your collected information to:'],
    bullets: [
      {
        text: 'Provide and personalize platform access, learning resources, and community features.',
      },
      {
        text: 'Deliver opportunity updates, hackathon announcements, internships, and platform newsletters.',
      },
      {
        text: 'Respond to inquiries, support requests, event registrations, and application reviews.',
      },
      {
        text: 'Ensure platform security, prevent unauthorized activities, and enforce our terms.',
      },
    ],
  },
  {
    heading: '3. Cookies & Session Management',
    paragraphs: [
      'We use essential session storage and cookies (including Supabase Auth session tokens and temporary browser sessionStorage for guest mode preferences) to keep your session active. These essential mechanisms are required for core platform navigation.',
    ],
  },
  {
    heading: '4. Data Sharing & Protection',
    paragraphs: [
      'We do not sell, rent, or trade your personal information to third parties. We employ modern cryptographic safeguards and Row Level Security (RLS) across our databases to protect your data from unauthorized access or breaches.',
    ],
  },
  {
    heading: '5. Your Rights & Choices',
    paragraphs: [
      'You have the right to request access to, correction of, or deletion of your personal account information. You may opt out of automated marketing or update emails by contacting our team or using the contact form on our website.',
    ],
  },
  {
    heading: '6. Contact Us',
    customBody: (
      <p className="text-sm leading-relaxed text-[#A1A5B5]">
        If you have any questions or concerns regarding this Privacy Policy or your Google
        account data, please contact us at <LegalContactLinks />.
      </p>
    ),
  },
];

export const PrivacyPage: React.FC = () => (
  <LegalDocumentShell
    titleLeading="Privacy"
    titleEmphasis="Policy"
    lastUpdated="September 2026"
    sections={PRIVACY_SECTIONS}
    companionRoute="/terms"
    companionLabel="Terms of Service"
  />
);
