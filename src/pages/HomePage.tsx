import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion, useScroll, useTransform } from 'framer-motion';
import { ArrowRight, ArrowUpRight, Cpu, Minus, Plus, Users } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useContent } from '../context/ContentContext';
import {
  type AmbassadorStatusResult,
  fetchAmbassadorApplicationStatus,
  readAmbassadorReceipt,
  submitPublicForm,
} from '../lib/api';
import { CoreTeamCarousel } from '../components/home/CoreTeamCarousel';
import {
  AI_SPARKS_SPEAKERS,
  COMMUNITY_PARTNERS,
} from '../data/team';
import { RoleApplicationModal } from '../components/shared/RoleApplicationModal';
import { DraggableMarquee } from '../components/ui/DraggableMarquee';
import { HeroMount, RevealBlock } from '../components/ui/MotionPrimitives';
import { PartnerLogoMark } from '../components/ui/PartnerLogoMark';
import { WhatsAppJoinModal } from '../components/ui/WhatsAppJoinModal';

interface PhotoBubble {
  id: string;
  name: string;
  sub: string;
  src: string;
  pos?: string;
}

const COMMUNITY_PHOTOS: PhotoBubble[] = [
  { id: 'c1', name: 'Dinesh Yadav', sub: 'Founder · CNX', src: '/images/dinesh-yadav.jpg', pos: '52% 28%' },
  { id: 'c2', name: 'Parth Singh', sub: 'Agentic AI', src: '/images/speaker-parth.jpg', pos: '50% 20%' },
  { id: 'c3', name: 'Prachi Doshi', sub: 'Web Dev Lead', src: '/images/prachi-doshi.jpg', pos: '50% 22%' },
  { id: 'c4', name: 'Builders Cohort', sub: 'Rajkot Chapter', src: '/images/ai-sparks-stage.jpg', pos: '0% 45%' },
  { id: 'c5', name: 'Dev Anand', sub: 'Unstop Speaker', src: '/images/speaker-dev.jpg', pos: '50% 20%' },
  { id: 'c6', name: 'Mitali Desai', sub: 'Operations', src: '/images/mitali-desai.jpg', pos: '50% 20%' },
  { id: 'c7', name: 'Auditorium Cohort', sub: 'Marwadi Univ.', src: '/images/ai-sparks-audience.jpg', pos: '15% 58%' },
  { id: 'c8', name: 'Convener Team', sub: 'CNX Core', src: '/images/mitali-desai.jpg', pos: '50% 20%' },
  { id: 'c9', name: 'Workshop Hall', sub: '360+ Builders', src: '/images/ai-sparks-audience.jpg', pos: '45% 58%' },
  { id: 'c10', name: 'Varun Poladiya', sub: 'navan.ai · GDG', src: '/images/speaker-varun.jpg', pos: '50% 20%' },
  { id: 'c11', name: 'Intellify 4.0', sub: '1st Prize', src: '/images/intellify-win.jpg', pos: '50% 26%' },
  { id: 'c12', name: 'AI Sparks Stage', sub: 'Keynote Track', src: '/images/ai-sparks-speaker.jpg', pos: '45% 24%' },
  { id: 'c13', name: 'Prof. Akshay R.', sub: 'AI Faculty', src: '/images/speaker-akshay.jpg', pos: '50% 20%' },
  { id: 'c14', name: 'Closing Ceremony', sub: 'AI Sparks ’26', src: '/images/ai-sparks-closing.jpg', pos: '36% 26%' },
  { id: 'c15', name: 'Faculty Track', sub: 'AI & ML Dept.', src: '/images/speaker-akshay.jpg', pos: '50% 20%' },
  { id: 'c16', name: 'Stage Felicitation', sub: 'Marwadi Univ.', src: '/images/ai-sparks-closing.jpg', pos: '62% 28%' },
  { id: 'c17', name: 'Community Ops', sub: 'Rajkot', src: '/images/dinesh-yadav.jpg', pos: '52% 28%' },
  { id: 'c18', name: 'Agentic Labs', sub: 'Day 1 Track', src: '/images/speaker-parth.jpg', pos: '50% 20%' },
  { id: 'c19', name: 'Events Host', sub: 'CNX Core', src: '/images/prachi-doshi.jpg', pos: '50% 22%' },
  { id: 'c20', name: 'Summit Cohort', sub: 'AI Sparks ’26', src: '/images/ai-sparks-stage.jpg', pos: '22% 45%' },
  { id: 'c21', name: 'Applied AI', sub: 'Keynote', src: '/images/speaker-dev.jpg', pos: '50% 20%' },
  { id: 'c22', name: 'Chapter Organizers', sub: 'Rajkot Hub', src: '/images/ai-sparks-stage.jpg', pos: '70% 45%' },
  { id: 'c23', name: 'Career Clinic', sub: 'Unstop Track', src: '/images/speaker-dev.jpg', pos: '50% 20%' },
  { id: 'c24', name: 'Chapter Ops', sub: 'Pan-India', src: '/images/mitali-desai.jpg', pos: '50% 20%' },
  { id: 'c25', name: 'Student Builders', sub: 'Day 2 Labs', src: '/images/ai-sparks-audience.jpg', pos: '75% 58%' },
  { id: 'c26', name: 'Cloud Mentors', sub: 'GDG Rajkot', src: '/images/speaker-varun.jpg', pos: '50% 20%' },
  { id: 'c27', name: 'Hackathon Squad', sub: 'Intellify', src: '/images/intellify-win.jpg', pos: '50% 26%' },
  { id: 'c28', name: 'Guest Clinic', sub: 'Marwadi Univ.', src: '/images/ai-sparks-speaker.jpg', pos: '45% 24%' },
  { id: 'c29', name: 'National Track', sub: 'Intellify 4.0', src: '/images/intellify-win.jpg', pos: '50% 26%' },
  { id: 'c30', name: 'Live Workshop', sub: 'AI Sparks ’26', src: '/images/ai-sparks-speaker.jpg', pos: '45% 24%' },
  { id: 'c31', name: 'ML Mentorship', sub: 'Dept. of AI', src: '/images/speaker-akshay.jpg', pos: '50% 20%' },
  { id: 'c32', name: 'Closing Token', sub: 'Marwadi Univ.', src: '/images/ai-sparks-closing.jpg', pos: '48% 26%' },
  { id: 'c33', name: 'Builders Meetup', sub: 'CNX Rajkot', src: '/images/dinesh-yadav.jpg', pos: '52% 28%' },
  { id: 'c34', name: 'LLM Systems', sub: 'Workshop', src: '/images/speaker-parth.jpg', pos: '50% 20%' },
  { id: 'c35', name: 'Campus Crew', sub: 'Gujarat Hub', src: '/images/prachi-doshi.jpg', pos: '50% 22%' },
  { id: 'c36', name: 'AI Systems', sub: 'Keynote Stage', src: '/images/speaker-parth.jpg', pos: '50% 20%' },
  { id: 'c37', name: 'Web Sprint', sub: 'Marwadi Univ.', src: '/images/prachi-doshi.jpg', pos: '50% 22%' },
  { id: 'c38', name: 'Core Team', sub: 'AI Sparks ’26', src: '/images/ai-sparks-stage.jpg', pos: '100% 45%' },
  { id: 'c39', name: 'Product Prep', sub: 'Unstop Clinic', src: '/images/speaker-dev.jpg', pos: '50% 20%' },
  { id: 'c40', name: 'Ops & Growth', sub: 'CNX Core', src: '/images/mitali-desai.jpg', pos: '50% 20%' },
  { id: 'c41', name: 'Front Row Q&A', sub: 'AI Sparks ’26', src: '/images/ai-sparks-audience.jpg', pos: '30% 62%' },
  { id: 'c42', name: 'Automation Lab', sub: 'navan.ai', src: '/images/speaker-varun.jpg', pos: '50% 20%' },
  { id: 'c43', name: 'Builders Hall', sub: 'Rajkot Chapter', src: '/images/ai-sparks-audience.jpg', pos: '60% 55%' },
  { id: 'c44', name: 'Growth & AI', sub: 'GDG Cloud', src: '/images/speaker-varun.jpg', pos: '50% 20%' },
  { id: 'c45', name: 'Demo Winner', sub: 'Hackathon', src: '/images/intellify-win.jpg', pos: '50% 26%' },
  { id: 'c46', name: 'Stage Host', sub: 'Marwadi Univ.', src: '/images/ai-sparks-speaker.jpg', pos: '45% 24%' },
  { id: 'c47', name: 'Research Track', sub: 'AI & DS', src: '/images/speaker-akshay.jpg', pos: '50% 20%' },
  { id: 'c48', name: 'Summit Wrap', sub: 'AI Sparks ’26', src: '/images/ai-sparks-closing.jpg', pos: '38% 28%' },
  { id: 'c49', name: 'CNX Community', sub: 'Pan-India', src: '/images/dinesh-yadav.jpg', pos: '52% 28%' },
];

interface FeaturedMentor {
  name: string;
  company: string;
}

const FEATURED_MENTORS: FeaturedMentor[] = [
  { name: 'Divanshi Jain', company: 'Google' },
  { name: 'Nidhi Singh', company: 'Amazon' },
  { name: 'Parth Thakrar', company: 'Microsoft' },
  { name: 'Varun Poladiya', company: 'navan.ai' },
  { name: 'Dev Anand', company: 'Unstop' },
];

const EVENT_POSTER_DECK = [
  { title: 'AI Sparks', src: '/images/speaker-parth.jpg', z: 'z-10', offset: '-mr-5 translate-y-3 scale-[0.86]' },
  { title: 'Keynotes', src: '/images/speaker-varun.jpg', z: 'z-20', offset: '-mr-4 translate-y-1.5 scale-[0.93]' },
  { title: 'AI Sparks ’26', src: '/images/ai-sparks-stage.jpg', z: 'z-30', offset: 'scale-100 shadow-[0_14px_28px_rgba(0,0,0,0.75)]' },
  { title: 'Workshops', src: '/images/speaker-dev.jpg', z: 'z-20', offset: '-ml-4 translate-y-1.5 scale-[0.93]' },
  { title: 'ML Labs', src: '/images/speaker-akshay.jpg', z: 'z-10', offset: '-ml-5 translate-y-3 scale-[0.86]' },
];

const SPECIALIST_TRACKS = [
  {
    name: 'AI Sparks',
    desc: 'Agentic AI & automation',
    icon: Cpu,
    tint: 'bg-[#4353FF]/18 text-[#818CF8] border-[#4353FF]/35',
    to: '/aispark',
  },
  {
    name: 'BuddyKid',
    desc: 'Hackathon squad finder',
    icon: Users,
    tint: 'bg-[#E1498A]/18 text-[#F472B6] border-[#E1498A]/30',
    to: '/buddykid',
  },
];

const HOME_FAQS = [
  {
    q: 'Who can join CodeNeuraX and is membership free?',
    a: 'Any undergraduate, postgraduate, or early-career CS/AI student across India can join our WhatsApp groups, Opportunity Feed, BuddyKid Squad Finder, and CodeNeuraX Library completely free of cost.',
  },
  {
    q: 'What is CodeNeuraX’s relationship with Marwadi University?',
    a: 'CodeNeuraX was founded in June 2025 by Dinesh Yadav at Marwadi University in Rajkot and collaborates directly with the Department of AI, ML & Data Science on flagship summits like AI Sparks ’26.',
  },
  {
    q: 'How does BuddyKid help with hackathon team formation?',
    a: 'BuddyKid lets you browse verified squads by hackathon and skill gap, join instantly via invite code like CNX-ROACH, or create your own team and approve applicants.',
  },
  {
    q: 'What is included in the CodeNeuraX Library?',
    a: 'Curated company-wise DSA problem sheets with direct LeetCode URLs (Google, Microsoft, Amazon, LinkedIn, Adobe, TCS), GATE CS & DA previous year archives, and concise system notes.',
  },
  {
    q: 'How do Campus Ambassador applications work?',
    a: 'Students across Indian engineering institutes can apply through the Campus Ambassadors or Work With Us pages before Dec 15, 2026 to launch study jams, events, and hackathon squads on campus.',
  },
];

const CircularPhotoMosaic: React.FC<{ items: PhotoBubble[] }> = React.memo(({ items }) => {
  const rows = Array.from({ length: Math.ceil(items.length / 7) }, (_, rowIdx) =>
    items.slice(rowIdx * 7, rowIdx * 7 + 7),
  );

  return (
    <div className="flex flex-col -space-y-1.5">
      {rows.map((row, rowIdx) => (
        <div key={rowIdx} className="flex items-center -space-x-2">
          {row.map((person) => (
            <div
              key={person.id}
              className="pointer-events-none relative flex-1 aspect-square rounded-full overflow-hidden ring-2 ring-[#15151B] bg-[#1A1B22]"
            >
              <img
                src={person.src}
                alt={person.name}
                width={44}
                height={44}
                loading="lazy"
                decoding="async"
                draggable={false}
                style={{ objectPosition: person.pos || '50% 20%' }}
                className="w-full h-full object-cover"
              />
            </div>
          ))}
        </div>
      ))}
    </div>
  );
});

export const HomePage: React.FC = () => {
  const { user, isSignedIn, pushToast, squads } = useApp();
  const { teamMembers } = useContent();
  const [openFaq, setOpenFaq] = useState<number | null>(null);
  const [whatsAppOpen, setWhatsAppOpen] = useState(false);
  const [roleModalTarget, setRoleModalTarget] = useState<{
    id: string;
    title: string;
  } | null>(null);
  const [ambStatus, setAmbStatus] = useState<AmbassadorStatusResult | null>(null);

  useEffect(() => {
    if (roleModalTarget) return;
    let active = true;
    const receipt = readAmbassadorReceipt();
    const targetEmail = receipt?.email || (isSignedIn && user ? user.email : '');
    if (!targetEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(targetEmail.trim())) {
      return;
    }
    void fetchAmbassadorApplicationStatus({
      email: targetEmail.trim(),
      id: targetEmail === receipt?.email ? receipt?.id : undefined,
      statusToken: targetEmail === receipt?.email ? receipt?.statusToken : undefined,
    }).then((res) => {
      if (active && res.ok) setAmbStatus(res);
    });
    return () => {
      active = false;
    };
  }, [roleModalTarget, isSignedIn, user]);

  const [contactName, setContactName] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [contactTopic, setContactTopic] = useState('Community & Campus Chapter');
  const [contactMessage, setContactMessage] = useState('');
  const [contactWebsite, setContactWebsite] = useState('');
  const [contactSent, setContactSent] = useState(false);
  const [submittingContact, setSubmittingContact] = useState(false);

  const heroRef = useRef<HTMLElement>(null);
  const { scrollYProgress: heroProgress } = useScroll({
    target: heroRef,
    offset: ['start start', 'end start'],
  });
  const heroBgY = useTransform(heroProgress, [0, 1], [0, 72]);
  const heroContentOpacity = useTransform(heroProgress, [0, 0.75], [1, 0.2]);

  const handleContactSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submittingContact) return;
    const nameSnap = contactName.trim();
    const emailSnap = contactEmail.trim();
    const topicSnap = contactTopic;
    const messageSnap = contactMessage.trim();
    const trapSnap = contactWebsite;

    if (
      nameSnap.length < 2 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailSnap) ||
      messageSnap.length < 10
    ) {
      pushToast({
        title: 'Complete contact form',
        description: 'Enter your full name, valid email, and at least 10 characters on what you need.',
        variant: 'warning',
      });
      return;
    }

    setSubmittingContact(true);
    try {
      const res = await submitPublicForm({
        submissionType: 'inquiry',
        source_section: 'contact',
        name: nameSnap,
        email: emailSnap,
        topic: topicSnap,
        message: messageSnap,
        company_website: trapSnap,
      });

      if (!res.ok && res.status !== 0 && res.status !== 404) {
        pushToast({
          title: 'Could not send inquiry',
          description: res.error || 'Please try again in a moment.',
          variant: 'warning',
        });
        return;
      }

      setContactSent(true);
      pushToast({
        title: 'Inquiry sent to CodeNeuraX',
        description: `Confirmation sent to ${emailSnap}.`,
        variant: 'success',
      });
      setContactName('');
      setContactEmail('');
      setContactMessage('');
      setContactWebsite('');
    } finally {
      setSubmittingContact(false);
    }
  };

  return (
    <div className="bg-[#0E0E10] text-white">
      {/* 1. CINEMATIC 100SVH FULL-BLEED HERO */}
      <section
        ref={heroRef}
        className="relative min-h-[100svh] flex flex-col justify-end overflow-hidden bg-[#0E0E10]"
      >
        <motion.div
          style={{ y: heroBgY }}
          className="absolute inset-0 -top-4 -bottom-10 will-change-transform"
        >
          <img
            src="/images/ai-sparks-stage.jpg"
            alt="CodeNeuraX builders and speakers on stage at Marwadi University"
            loading="eager"
            fetchPriority="high"
            decoding="async"
            className="w-full h-full object-cover object-[center_36%]"
          />
        </motion.div>

        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              'linear-gradient(180deg, rgba(14,14,16,0.58) 0%, rgba(14,14,16,0.16) 30%, rgba(14,14,16,0.44) 64%, rgba(14,14,16,0.96) 100%)',
          }}
        />

        <motion.div
          style={{ opacity: heroContentOpacity }}
          className="relative z-10 max-w-[1160px] w-full mx-auto px-5 sm:px-8 pt-36 pb-16 sm:pb-24 text-center"
        >
          <HeroMount>
            <h1 className="font-bold tracking-[-0.035em] text-white leading-[1.02] overflow-visible">
              <span className="block text-[clamp(3.15rem,6.8vw,5.75rem)] drop-shadow-[0_4px_24px_rgba(0,0,0,0.4)]">
                Build with
              </span>
              <span className="block font-editorial text-[clamp(3.6rem,7.8vw,6.5rem)] leading-[1.06] pb-2 pr-1 overflow-visible text-white drop-shadow-[0_4px_24px_rgba(0,0,0,0.4)]">
                Community
              </span>
            </h1>

            <p className="mt-4 max-w-md mx-auto text-sm sm:text-[15px] text-white/80 font-normal leading-relaxed">
              India’s student-led engineering &amp; AI collective.
            </p>

            <div className="mt-8 flex flex-wrap items-center justify-center gap-4">
              <button
                type="button"
                onClick={() => setWhatsAppOpen(true)}
                className="cnx-clay-btn-white inline-flex items-center gap-2 px-7 py-3.5 rounded-2xl text-sm font-semibold"
              >
                Join Us
                <ArrowRight className="w-4 h-4" strokeWidth={1.75} />
              </button>

              <Link
                to="/events"
                className="group inline-flex items-center gap-1.5 px-4 py-3 text-sm font-medium text-white/85 hover:text-white transition-colors"
              >
                <span>Explore events</span>
                <ArrowUpRight
                  className="w-4 h-4 opacity-80 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                  strokeWidth={1.75}
                />
              </Link>
            </div>
          </HeroMount>
        </motion.div>
      </section>

      {/* 2. REFERENCE-MATCHED 4-COLUMN CLAY BENTO GRID ("Why CodeNeuraX") */}
      <section className="py-28 sm:py-32 bg-[#0E0E10]">
        <div className="max-w-[1220px] mx-auto px-5 sm:px-8">
          <RevealBlock className="text-center max-w-xl mx-auto mb-14">
            <h2 className="text-[clamp(2rem,3.6vw,2.9rem)] font-bold tracking-[-0.03em] text-white leading-[1.1]">
              Why <span className="cnx-accent-gradient-dark">CodeNeuraX</span>
            </h2>
            <p className="mt-2.5 text-sm sm:text-[15px] text-neutral-400">
              Find your people. Learn by doing. Build together.
            </p>
          </RevealBlock>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-4">
            {/* Col 1 (Tall Left, 3 cols): Static 7x7 Overlapping Portrait Wall */}
            <RevealBlock className="lg:col-span-3 lg:row-span-2 rounded-[26px] cnx-clay-dark p-6 flex flex-col justify-between gap-5">
              <div>
                <p className="text-4xl font-extrabold tracking-[-0.035em] text-white leading-none">
                  7,000+
                </p>
                <p className="mt-2 text-sm text-neutral-400">Students in the community</p>
              </div>

              <CircularPhotoMosaic items={COMMUNITY_PHOTOS} />

              <div className="pt-3.5 border-t border-white/[0.07] flex items-center justify-between gap-2 text-[11px] text-neutral-400">
                <span className="truncate">Rajkot · Noida · Hyderabad</span>
                <span className="font-semibold text-white/85 shrink-0">8+ Hubs</span>
              </div>
            </RevealBlock>

            {/* Col 2–3 Top (Wide Center-Top, 6 cols) */}
            <RevealBlock
              delay={0.04}
              className="md:col-span-2 lg:col-span-6 rounded-[26px] cnx-clay-dark p-6 flex flex-col justify-between gap-5"
            >
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-4xl font-extrabold tracking-[-0.035em] text-white leading-none">
                    360+
                  </p>
                  <p className="mt-2 text-sm text-neutral-400">Flagship summit builders</p>
                </div>
                <Link
                  to="/aispark"
                  className="text-xs font-medium text-neutral-400 hover:text-white inline-flex items-center gap-1 transition-colors shrink-0"
                >
                  <span>AI Sparks ’26</span>
                  <ArrowUpRight className="w-3.5 h-3.5" strokeWidth={1.75} />
                </Link>
              </div>

              <div className="grid grid-cols-3 sm:grid-cols-5 gap-2.5">
                {['Google', 'Amazon', 'Microsoft', 'Unstop', 'GfG'].map((org) => (
                  <div
                    key={org}
                    className="h-12 rounded-xl bg-[#101014] border border-white/[0.06] shadow-[inset_0_2px_6px_rgba(0,0,0,0.45)] flex items-center justify-center px-2"
                  >
                    <span className="text-xs font-semibold tracking-tight text-neutral-300">
                      {org}
                    </span>
                  </div>
                ))}
              </div>
            </RevealBlock>

            {/* Col 4 (Tall Right, 3 cols): Calm 5-Row Swiss-Editorial Mentor Roster */}
            <RevealBlock
              delay={0.08}
              className="lg:col-span-3 lg:row-span-2 rounded-[26px] cnx-clay-dark p-6 flex flex-col justify-between gap-5"
            >
              <div>
                <p className="text-4xl font-extrabold tracking-[-0.035em] text-white leading-none">
                  15+
                </p>
                <p className="mt-2 text-sm text-neutral-400">Industry mentors &amp; leads</p>
              </div>

              <div className="flex-1 flex flex-col justify-center">
                <ul
                  aria-label="Featured industry mentors and speakers"
                  className="border-y border-white/[0.07] divide-y divide-white/[0.07]"
                >
                  {FEATURED_MENTORS.map((mentor, idx) => (
                    <li
                      key={mentor.name}
                      className="group/row flex items-center justify-between gap-3 py-3.5 px-2 -mx-2 rounded-lg transition-colors duration-200 hover:bg-white/[0.035]"
                    >
                      <div className="flex items-baseline gap-3 min-w-0">
                        <span className="text-[12px] font-medium tabular-nums text-neutral-500 w-3.5 text-right select-none transition-colors duration-200 group-hover/row:text-neutral-300">
                          {idx + 1}
                        </span>
                        <span className="text-[15px] font-medium text-white/95 tracking-[-0.015em] whitespace-nowrap">
                          {mentor.name}
                        </span>
                      </div>
                      <span className="shrink-0 text-[13px] font-medium text-neutral-400 whitespace-nowrap transition-colors duration-200 group-hover/row:text-white">
                        {mentor.company}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="pt-3.5 border-t border-white/[0.07] flex items-center justify-between gap-2">
                <span className="text-xs text-neutral-500 whitespace-nowrap">Live clinics</span>
                <Link
                  to="/events"
                  className="text-xs font-medium text-neutral-300 hover:text-white inline-flex items-center gap-1 transition-colors whitespace-nowrap"
                >
                  <span>Sessions</span>
                  <ArrowUpRight className="w-3.5 h-3.5" strokeWidth={1.75} />
                </Link>
              </div>
            </RevealBlock>

            {/* Col 2 Mid (3 cols): Fanned Event Poster Deck */}
            <RevealBlock delay={0.1} className="lg:col-span-3">
              <Link
                to="/events"
                className="group h-full rounded-[26px] cnx-clay-dark p-6 flex flex-col justify-between gap-6"
              >
                <div>
                  <p className="text-4xl font-extrabold tracking-[-0.035em] text-white leading-none">
                    10+
                  </p>
                  <p className="mt-2 text-sm text-neutral-400">Community events</p>
                </div>

                <div className="flex items-end justify-center pt-2 pb-1">
                  {EVENT_POSTER_DECK.map((poster) => (
                    <div
                      key={poster.title}
                      className={`relative w-[62px] sm:w-[68px] aspect-[3/4] rounded-xl overflow-hidden border border-white/[0.14] bg-[#111115] transition-transform duration-300 group-hover:-translate-y-1.5 ${poster.z} ${poster.offset}`}
                    >
                      <img
                        src={poster.src}
                        alt={poster.title}
                        loading="lazy"
                        decoding="async"
                        className="w-full h-full object-cover object-top"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent" />
                    </div>
                  ))}
                </div>
              </Link>
            </RevealBlock>

            {/* Col 3 Mid (3 cols): 3 Specialist Tracks */}
            <RevealBlock
              delay={0.12}
              className="lg:col-span-3 rounded-[26px] cnx-clay-dark p-6 flex flex-col justify-between gap-5"
            >
              <div>
                <p className="text-4xl font-extrabold tracking-[-0.035em] text-white leading-none">
                  {SPECIALIST_TRACKS.length}
                </p>
                <p className="mt-2 text-sm text-neutral-400">Specialist tracks</p>
              </div>

              <div className="space-y-3">
                {SPECIALIST_TRACKS.map((track) => {
                  const Icon = track.icon;
                  return (
                    <Link
                      key={track.name}
                      to={track.to}
                      className="group flex items-center gap-3 transition-transform duration-200 hover:translate-x-1"
                    >
                      <span
                        className={`w-8 h-8 rounded-full border flex items-center justify-center shrink-0 ${track.tint}`}
                      >
                        <Icon className="w-3.5 h-3.5" strokeWidth={1.75} />
                      </span>
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-white group-hover:text-[#818CF8] transition-colors truncate">
                          {track.name}
                        </p>
                        <p className="text-[11px] text-neutral-400 truncate">{track.desc}</p>
                      </div>
                    </Link>
                  );
                })}
              </div>
            </RevealBlock>
          </div>

          {/* Bottom Full-Width Partners Card */}
          <div className="mt-4 grid grid-cols-1 lg:grid-cols-12 gap-4">
            {/* Smooth Infinite Looping Partner Logo Marquee */}
            <RevealBlock
              delay={0.14}
              className="lg:col-span-12 rounded-[26px] cnx-clay-dark p-6 flex flex-col justify-between gap-5 overflow-hidden"
            >
              <div className="flex items-center justify-between gap-4">
                <h3 className="text-base font-bold text-white">Campus chapters &amp; partners</h3>
                <Link
                  to="/campus-ambassadors"
                  className="text-xs font-medium text-neutral-400 hover:text-white inline-flex items-center gap-1 shrink-0 transition-colors"
                >
                  <span>Directory</span>
                  <ArrowUpRight className="w-3.5 h-3.5" strokeWidth={1.75} />
                </Link>
              </div>

              <DraggableMarquee
                speed={42}
                repeatCount={4}
                ariaLabel="Campus chapters and partners"
                className="-mx-1 py-1.5"
              >
                {COMMUNITY_PARTNERS.map((partner) => (
                  <div
                    key={partner.id}
                    className="cnx-marquee-tile h-14 min-w-[132px] px-4 rounded-xl flex items-center justify-center shrink-0"
                  >
                    <PartnerLogoMark partner={partner} surface="dark" />
                  </div>
                ))}
              </DraggableMarquee>
            </RevealBlock>
          </div>
        </div>
      </section>

      {/* 3. FLAGSHIP EVENTS STAGE */}
      <section className="py-28 sm:py-32 cnx-prism-hero border-t border-white/[0.06]">
        <div className="max-w-[1220px] mx-auto px-5 sm:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-16 items-center">
            <RevealBlock className="lg:col-span-6 space-y-8">
              <h2 className="text-[clamp(2.1rem,3.8vw,3.15rem)] font-bold tracking-[-0.03em] text-white leading-[1.1]">
                Learn from builders{' '}
                <span className="cnx-accent-gradient-dark">shipping at scale</span>
              </h2>

              <div className="flex items-center gap-3.5">
                <div className="flex -space-x-2">
                  {AI_SPARKS_SPEAKERS.map((spk) => (
                    <img
                      key={spk.id}
                      src={spk.avatar}
                      alt={spk.name}
                      loading="lazy"
                      decoding="async"
                      className="w-9 h-9 rounded-full object-cover object-top ring-2 ring-[#0E0E10]"
                    />
                  ))}
                </div>
                <span className="text-xs text-neutral-400">
                  Parth Singh · Dev Anand · Varun Poladiya · Prof. Akshay
                </span>
              </div>
            </RevealBlock>

            <div className="lg:col-span-6">
              <div className="rounded-[28px] overflow-hidden cnx-clay-dark-static">
                <div className="relative aspect-[16/10] overflow-hidden">
                  <img
                    src="/images/ai-sparks-speakers-banner.webp"
                    alt="AI Sparks 2026 Speakers"
                    loading="lazy"
                    decoding="async"
                    className="w-full h-full object-cover"
                  />
                </div>

                <div className="p-7 space-y-5">
                  <div>
                    <h3 className="text-2xl font-bold tracking-[-0.02em] text-white">
                      AI Sparks ’26 Summit
                    </h3>
                    <p className="text-sm text-neutral-400 mt-1.5 leading-relaxed">
                      360+ builders, Agentic AI labs, $30 Devnovate credits &amp; GATE DA awards.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-4">
                    <Link
                      to="/aispark"
                      className="cnx-clay-btn-white inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-semibold"
                    >
                      Explore AI Sparks ’26
                      <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.75} />
                    </Link>
                    <Link
                      to="/events"
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-neutral-300 hover:text-white transition-colors"
                    >
                      Archive
                      <ArrowUpRight className="w-3.5 h-3.5" strokeWidth={1.75} />
                    </Link>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 4. PORCELAIN CERAMIC CLAY ECOSYSTEM SECTION */}
      <section className="cnx-light-band py-28 sm:py-32 bg-[#F3F4F8] text-[#0E0E10]">
        <div className="max-w-[1220px] mx-auto px-5 sm:px-8">
          <RevealBlock className="text-center max-w-xl mx-auto mb-16">
            <h2 className="text-[clamp(2rem,3.8vw,3rem)] font-bold tracking-[-0.03em] text-[#0E0E10] leading-[1.1]">
              Built for <span className="cnx-accent-gradient-light">signal</span>, not noise
            </h2>
          </RevealBlock>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <RevealBlock className="group rounded-[26px] cnx-clay-light p-9 flex flex-col justify-between min-h-[250px]">
              <div>
                <h3 className="text-2xl font-bold tracking-[-0.02em] text-[#0E0E10]">
                  Opportunity Feed
                </h3>
                <p className="mt-3 text-sm text-neutral-600 leading-relaxed">
                  Daily vetted hackathons, internships, and technical briefs filtered by deadline.
                </p>
              </div>

              <Link
                to="/feed"
                className="mt-10 inline-flex items-center gap-2 text-sm font-semibold text-[#0E0E10] underline underline-offset-4 hover:text-[#4353FF] transition-colors w-fit"
              >
                <span>Explore Feed</span>
                <span className="transition-transform duration-200 group-hover:translate-x-1.5">
                  →
                </span>
              </Link>
            </RevealBlock>

            <RevealBlock
              delay={0.06}
              className="group rounded-[26px] cnx-clay-light p-9 flex flex-col justify-between min-h-[250px]"
            >
              <div>
                <h3 className="text-2xl font-bold tracking-[-0.02em] text-[#0E0E10]">BuddyKid</h3>
                <p className="mt-3 text-sm text-neutral-600 leading-relaxed">
                  {squads.length} active squads across Indian campuses. Match by role or join via
                  invite code.
                </p>
              </div>

              <Link
                to="/buddykid"
                className="mt-10 inline-flex items-center gap-2 text-sm font-semibold text-[#0E0E10] underline underline-offset-4 hover:text-[#4353FF] transition-colors w-fit"
              >
                <span>Open BuddyKid</span>
                <span className="transition-transform duration-200 group-hover:translate-x-1.5">
                  →
                </span>
              </Link>
            </RevealBlock>

            <RevealBlock
              delay={0.12}
              className="group rounded-[26px] cnx-clay-light p-9 flex flex-col justify-between min-h-[250px]"
            >
              <div>
                <h3 className="text-2xl font-bold tracking-[-0.02em] text-[#0E0E10]">
                  Engineering Library
                </h3>
                <p className="mt-3 text-sm text-neutral-600 leading-relaxed">
                  150+ company DSA sheets, direct LeetCode links, and official GATE CS &amp; DA
                  papers.
                </p>
              </div>

              <Link
                to="/library"
                className="mt-10 inline-flex items-center gap-2 text-sm font-semibold text-[#0E0E10] underline underline-offset-4 hover:text-[#4353FF] transition-colors w-fit"
              >
                <span>Browse Library</span>
                <span className="transition-transform duration-200 group-hover:translate-x-1.5">
                  →
                </span>
              </Link>
            </RevealBlock>
          </div>
        </div>
      </section>

      {/* 5. OUR TEAM ONLY (Single-Line Tactile Carousel) */}
      <section className="py-28 sm:py-32 bg-[#0E0E10]">
        <div className="max-w-[1220px] mx-auto px-5 sm:px-8">
          <RevealBlock>
            <CoreTeamCarousel members={teamMembers} />
          </RevealBlock>

          <div className="mt-8 flex flex-wrap items-center justify-between gap-4 border-t border-white/[0.08] pt-6">
            <p className="text-xs sm:text-sm text-neutral-400">
              Want to organize summits, developer clinics, or ship products with the Core Team?
            </p>
            <div className="flex items-center gap-4">
              <button
                type="button"
                onClick={() =>
                  setRoleModalTarget({
                    id: 'role-core-team-general',
                    title: 'CodeNeuraX Core Team',
                  })
                }
                className="cnx-clay-btn-primary inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-semibold"
              >
                <span>Apply for Core Team</span>
                <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.85} />
              </button>
              <Link
                to="/work-with-us"
                className="text-xs font-semibold text-neutral-300 hover:text-white underline underline-offset-4 transition-colors"
              >
                Explore open roles
              </Link>
            </div>
          </div>
        </div>

        {/* 6. SCULPTED CERAMIC WHITE EDITORIAL SPREAD (Campus Ambassador) */}
        <div className="max-w-[1220px] mx-auto px-5 sm:px-8 mt-24">
          <RevealBlock className="rounded-[28px] cnx-clay-light-static text-[#0E0E10] overflow-hidden grid grid-cols-1 lg:grid-cols-12">
            <div className="lg:col-span-7 p-9 sm:p-12 lg:p-16 flex flex-col justify-between">
              <div>
                <h2 className="text-[clamp(2rem,3.5vw,2.9rem)] font-bold tracking-[-0.03em] text-[#0E0E10] leading-[1.1]">
                  Become a <span className="cnx-accent-gradient-light">Campus Ambassador</span>
                </h2>
                <p className="mt-4 text-sm sm:text-base text-neutral-600 leading-relaxed max-w-lg">
                  Lead workshops, organize hackathon squads, and represent CodeNeuraX on your
                  campus.
                </p>
                {ambStatus?.found && ambStatus.applicationStatus ? (
                  <button
                    type="button"
                    onClick={() =>
                      setRoleModalTarget({
                        id: 'role-campus-ambassador-2027',
                        title: 'CodeNeuraX Campus Ambassador 2027',
                      })
                    }
                    className={`mt-4 inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-semibold transition ${
                      ambStatus.applicationStatus === 'accepted'
                        ? 'border-emerald-500/35 bg-emerald-500/12 text-emerald-800'
                        : ambStatus.applicationStatus === 'rejected'
                          ? 'border-rose-500/30 bg-rose-500/10 text-rose-800'
                          : 'border-[#4353FF]/30 bg-[#EEF0FF] text-[#3546E0]'
                    }`}
                  >
                    <span>
                      Application Status:{' '}
                      {ambStatus.applicationStatus === 'accepted'
                        ? 'Accepted'
                        : ambStatus.applicationStatus === 'rejected'
                          ? 'Not Selected'
                          : ambStatus.applicationStatus === 'under_review'
                            ? 'Under Review'
                            : 'Pending Review'}
                    </span>
                  </button>
                ) : null}
              </div>

              <div className="mt-10 flex flex-wrap items-center gap-5 sm:gap-6">
                <button
                  type="button"
                  onClick={() =>
                    setRoleModalTarget({
                      id: 'role-campus-ambassador-2027',
                      title: 'CodeNeuraX Campus Ambassador 2027',
                    })
                  }
                  className="cnx-clay-btn-dark px-6 py-3 rounded-xl text-sm font-semibold"
                >
                  {ambStatus?.found && ambStatus.applicationStatus ? 'View Application' : 'Apply Now'}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setRoleModalTarget({
                      id: 'role-campus-ambassador-2027',
                      title: 'CodeNeuraX Campus Ambassador 2027',
                    })
                  }
                  className="text-sm font-semibold text-neutral-700 hover:text-[#4353FF] transition-colors"
                >
                  Check status
                </button>
                <Link
                  to="/campus-ambassadors"
                  className="group inline-flex items-center gap-1.5 text-sm font-semibold text-[#0E0E10] underline underline-offset-4 hover:text-[#4353FF] transition-colors"
                >
                  <span>View directory</span>
                  <ArrowRight
                    className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-1"
                    strokeWidth={1.75}
                  />
                </Link>
              </div>
            </div>

            <div className="lg:col-span-5 relative min-h-[280px] lg:min-h-[360px] bg-[#0E0E10]">
              <img
                src="/images/ai-sparks-speaker.jpg"
                alt="CodeNeuraX campus leader speaking on stage"
                loading="lazy"
                decoding="async"
                className="absolute inset-0 w-full h-full object-cover object-top"
              />
            </div>
          </RevealBlock>
        </div>
      </section>

      {/* 7. PORCELAIN FAQ ACCORDION + QUIET STUDIO CONTACT BAND */}
      <section className="cnx-light-band py-28 sm:py-32 bg-[#F3F4F8] text-[#0E0E10]">
        <div className="max-w-[900px] mx-auto px-5 sm:px-8">
          <RevealBlock className="text-center mb-14">
            <h2 className="text-[clamp(2rem,3.5vw,2.9rem)] font-bold tracking-[-0.03em] text-[#0E0E10]">
              Frequently asked <span className="cnx-accent-gradient-light">questions</span>
            </h2>
          </RevealBlock>

          <div className="rounded-[26px] cnx-clay-light-static px-6 sm:px-10 py-2 divide-y divide-black/[0.08]">
            {HOME_FAQS.map((item, index) => {
              const isOpen = openFaq === index;
              return (
                <div key={item.q}>
                  <button
                    type="button"
                    onClick={() => setOpenFaq(isOpen ? null : index)}
                    className="w-full py-5 flex items-center justify-between gap-4 text-left group"
                    aria-expanded={isOpen}
                  >
                    <span className="text-base font-semibold text-[#0E0E10] group-hover:text-[#4353FF] transition-colors">
                      {item.q}
                    </span>
                    <span className="text-[#0E0E10] shrink-0">
                      {isOpen ? (
                        <Minus className="w-4 h-4" strokeWidth={1.75} />
                      ) : (
                        <Plus className="w-4 h-4" strokeWidth={1.75} />
                      )}
                    </span>
                  </button>
                  <div
                    className={`grid transition-[grid-template-rows,opacity] duration-300 ease-out ${
                      isOpen ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
                    }`}
                  >
                    <div className="overflow-hidden">
                      <p className="pb-5 text-sm text-neutral-600 leading-relaxed">{item.a}</p>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Quiet Editorial Contact Band */}
        <div className="max-w-[1200px] mx-auto px-5 sm:px-8 mt-28 pt-24 border-t border-black/10">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-14 lg:gap-16">
            <RevealBlock className="lg:col-span-5 flex flex-col justify-between space-y-10">
              <div>
                <h3 className="text-[clamp(2rem,3.6vw,2.9rem)] font-bold tracking-[-0.03em] text-[#0E0E10] leading-[1.08]">
                  Let’s <span className="cnx-accent-gradient-light">talk.</span>
                </h3>
                <p className="mt-3 text-sm sm:text-base text-neutral-600 leading-relaxed max-w-sm">
                  Chapters, sponsorships, or events. Write directly to the core team.
                </p>
              </div>

              <dl className="space-y-5 text-sm">
                <div>
                  <dt className="text-xs font-medium text-neutral-500">Email</dt>
                  <dd className="mt-1">
                    <a
                      href="mailto:team@codeneurax.in"
                      className="font-medium text-[#0E0E10] underline underline-offset-4 hover:text-[#4353FF] transition-colors"
                    >
                      team@codeneurax.in
                    </a>
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-medium text-neutral-500">Location</dt>
                  <dd className="mt-1 text-neutral-700">Marwadi University, Rajkot</dd>
                </div>
              </dl>
            </RevealBlock>

            <RevealBlock delay={0.08} className="lg:col-span-7">
              {contactSent ? (
                <div className="py-12 border-t border-black/15 space-y-4">
                  <h4 className="text-xl font-bold text-[#0E0E10]">Message received.</h4>
                  <p className="text-sm text-neutral-600 max-w-md leading-relaxed">
                    Your note has been routed to team@codeneurax.in.
                  </p>
                  <button
                    type="button"
                    onClick={() => setContactSent(false)}
                    className="text-sm font-semibold text-[#0E0E10] underline underline-offset-4 hover:text-[#4353FF] transition-colors"
                  >
                    Send another note
                  </button>
                </div>
              ) : (
                <form onSubmit={handleContactSubmit} className="space-y-6">
                  <input
                    type="text"
                    name="company_website"
                    value={contactWebsite}
                    onChange={(e) => setContactWebsite(e.target.value)}
                    tabIndex={-1}
                    autoComplete="off"
                    aria-hidden="true"
                    className="sr-only"
                  />
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-8">
                    <div>
                      <label
                        htmlFor="cnx-contact-name"
                        className="block text-xs font-medium text-neutral-500 mb-1"
                      >
                        Your name
                      </label>
                      <input
                        id="cnx-contact-name"
                        type="text"
                        value={contactName}
                        onChange={(e) => setContactName(e.target.value)}
                        placeholder="Full name"
                        className="w-full bg-transparent border-0 border-b border-black/15 focus:border-[#0E0E10] rounded-none px-0 py-3.5 text-[15px] text-[#0E0E10] placeholder:text-black/35 transition-colors outline-none"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="cnx-contact-email"
                        className="block text-xs font-medium text-neutral-500 mb-1"
                      >
                        Email address
                      </label>
                      <input
                        id="cnx-contact-email"
                        type="email"
                        value={contactEmail}
                        onChange={(e) => setContactEmail(e.target.value)}
                        placeholder="you@college.edu"
                        className="w-full bg-transparent border-0 border-b border-black/15 focus:border-[#0E0E10] rounded-none px-0 py-3.5 text-[15px] text-[#0E0E10] placeholder:text-black/35 transition-colors outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="cnx-contact-topic"
                      className="block text-xs font-medium text-neutral-500 mb-1"
                    >
                      Topic
                    </label>
                    <select
                      id="cnx-contact-topic"
                      value={contactTopic}
                      onChange={(e) => setContactTopic(e.target.value)}
                      className="w-full bg-transparent border-0 border-b border-black/15 focus:border-[#0E0E10] rounded-none px-0 py-3.5 text-[15px] text-[#0E0E10] transition-colors outline-none"
                    >
                      <option>Community &amp; Campus Chapter</option>
                      <option>Speaker / Mentorship Proposal</option>
                      <option>Event Sponsorship &amp; Partner Credits</option>
                      <option>Engineering Services Inquiry</option>
                      <option>Library / Technical Support</option>
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="cnx-contact-message"
                      className="block text-xs font-medium text-neutral-500 mb-1"
                    >
                      Message
                    </label>
                    <textarea
                      id="cnx-contact-message"
                      rows={3}
                      value={contactMessage}
                      onChange={(e) => setContactMessage(e.target.value)}
                      placeholder="Tell us what you're working on..."
                      className="w-full bg-transparent border-0 border-b border-black/15 focus:border-[#0E0E10] rounded-none px-0 py-3.5 text-[15px] text-[#0E0E10] placeholder:text-black/35 transition-colors outline-none resize-none"
                    />
                  </div>

                  <div className="pt-2">
                    <button
                      type="submit"
                      disabled={submittingContact}
                      className="cnx-clay-btn-dark px-7 py-3 rounded-xl text-sm font-medium disabled:opacity-60"
                    >
                      {submittingContact ? 'Sending...' : 'Send inquiry'}
                    </button>
                  </div>
                </form>
              )}
            </RevealBlock>
          </div>
        </div>
      </section>

      <WhatsAppJoinModal open={whatsAppOpen} onClose={() => setWhatsAppOpen(false)} />
      <RoleApplicationModal
        open={Boolean(roleModalTarget)}
        roleId={roleModalTarget?.id || 'role-campus-ambassador-2027'}
        roleTitle={roleModalTarget?.title || 'CodeNeuraX Campus Ambassador 2027'}
        onClose={() => setRoleModalTarget(null)}
      />
    </div>
  );
};
