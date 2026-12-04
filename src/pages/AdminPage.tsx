import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Award,
  BookOpen,
  CalendarDays,
  ExternalLink,
  Inbox,
  KeyRound,
  LayoutDashboard,
  Loader2,
  LogOut,
  Mail,
  Menu,
  Radio,
  Shield,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import {
  AdminLoginScreen,
  MandatoryPasswordResetScreen,
} from '../components/admin/AdminAuthScreens';
import {
  AdminContentManager,
  ContentSectionKey,
} from '../components/admin/AdminContentManagers';
import {
  AdminOverviewPanel,
  AdminTabKey,
  ApplicationsPanel,
  InquiriesPanel,
  ProfileSecurityPanel,
  RolesAccessPanel,
} from '../components/admin/AdminOperationsPanels';
import { useContent } from '../context/ContentContext';
import { AdminUserSession, adminFetch, onAdminUnauthorized } from '../lib/api';

interface NavGroup {
  heading: string;
  items: {
    key: AdminTabKey;
    label: string;
    icon: React.ReactNode;
    primaryOnly?: boolean;
  }[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    heading: 'Workspace',
    items: [
      { key: 'overview', label: 'Overview', icon: <LayoutDashboard size={16} /> },
    ],
  },
  {
    heading: 'Submissions',
    items: [
      { key: 'applications', label: 'Applications', icon: <Inbox size={16} /> },
      { key: 'inquiries', label: 'Inquiries', icon: <Mail size={16} /> },
    ],
  },
  {
    heading: 'Site Content',
    items: [
      { key: 'ambassadors', label: 'Ambassadors', icon: <Award size={16} /> },
      { key: 'broadcasts', label: 'Broadcasts', icon: <Radio size={16} /> },
      { key: 'events', label: 'Events', icon: <CalendarDays size={16} /> },
      { key: 'opportunities', label: 'Opportunity Feed', icon: <Sparkles size={16} /> },
      { key: 'team', label: 'Core Team', icon: <Users size={16} /> },
      { key: 'library', label: 'Prep Library', icon: <BookOpen size={16} /> },
    ],
  },
  {
    heading: 'Security',
    items: [
      {
        key: 'roles',
        label: 'Roles & Access',
        icon: <Shield size={16} />,
        primaryOnly: true,
      },
      { key: 'security', label: 'Profile & Security', icon: <KeyRound size={16} /> },
    ],
  },
];

const CONTENT_KEYS = new Set<ContentSectionKey>([
  'ambassadors',
  'broadcasts',
  'events',
  'opportunities',
  'team',
  'library',
]);

export const AdminPage: React.FC = () => {
  const { refreshContent } = useContent();
  const [bootstrapping, setBootstrapping] = useState(true);
  const [user, setUser] = useState<AdminUserSession | null>(null);
  const [sessionNotice, setSessionNotice] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<AdminTabKey>('overview');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [refreshSignal, setRefreshSignal] = useState(0);

  // Enforce noindex meta tag while /admin is mounted
  useEffect(() => {
    const existing = document.querySelector<HTMLMetaElement>('meta[name="robots"]');
    const previousContent = existing?.getAttribute('content') ?? null;
    const meta = existing ?? document.createElement('meta');
    meta.name = 'robots';
    meta.content = 'noindex, nofollow';
    if (!existing) {
      document.head.appendChild(meta);
    }

    return () => {
      if (existing) {
        if (previousContent !== null) {
          existing.setAttribute('content', previousContent);
        } else {
          existing.removeAttribute('content');
        }
      } else {
        meta.remove();
      }
    };
  }, []);

  const syncSession = useCallback(async () => {
    try {
      const res = await adminFetch<{
        authenticated: boolean;
        user: AdminUserSession | null;
      }>('/api/admin/auth');
      setUser(res.authenticated && res.user ? res.user : null);
    } catch {
      setUser(null);
    } finally {
      setBootstrapping(false);
    }
  }, []);

  useEffect(() => {
    void syncSession();
  }, [syncSession]);

  useEffect(() => {
    return onAdminUnauthorized(() => {
      setUser(null);
      setActiveTab('overview');
      setSessionNotice('Your admin session expired or was revoked. Sign in again to continue.');
    });
  }, []);

  const handleLogout = async () => {
    try {
      await adminFetch('/api/admin/auth', {
        method: 'POST',
        body: JSON.stringify({ action: 'logout' }),
      });
    } catch {
      /* ignore network issues when tearing down client session */
    }
    setUser(null);
    setSessionNotice(null);
    setActiveTab('overview');
  };

  const handlePasswordResetRequired = useCallback(() => {
    void syncSession();
  }, [syncSession]);

  const handleDataChanged = useCallback(() => {
    setRefreshSignal((n) => n + 1);
    void refreshContent();
  }, [refreshContent]);

  if (bootstrapping) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#0E0E10] text-white">
        <div className="flex items-center gap-3 text-sm font-medium text-[#B4B4C2]">
          <Loader2 size={20} className="animate-spin text-[#4353FF]" />
          Loading Console...
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <AdminLoginScreen
        notice={sessionNotice}
        onAuthenticated={(loggedInUser) => {
          setSessionNotice(null);
          setUser(loggedInUser);
          setActiveTab('overview');
        }}
      />
    );
  }

  if (user.mustChangePassword) {
    return (
      <MandatoryPasswordResetScreen
        user={user}
        onPasswordUpdated={(updated) => setUser(updated)}
        onLogout={handleLogout}
      />
    );
  }

  const resolvedTab: AdminTabKey =
    activeTab === 'roles' && user.role !== 'super_admin' ? 'overview' : activeTab;

  const isContentTab = CONTENT_KEYS.has(resolvedTab as ContentSectionKey);

  const renderSidebarContent = () => (
    <div className="flex h-full flex-col justify-between">
      <div className="space-y-6">
        <div className="flex items-center gap-3 px-2">
          <div className="cnx-auth-emblem flex h-10 w-10 shrink-0 items-center justify-center rounded-xl">
            <img
              src="/images/codeneurax-mark.png"
              alt="CodeNeuraX"
              className="h-7 w-7 object-contain"
            />
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-bold tracking-tight text-white">
              CodeNeuraX
            </p>
            <p className="text-[11px] font-medium text-[#858899]">
              Operations Console
            </p>
          </div>
        </div>

        <nav aria-label="Admin sections" className="space-y-5">
          {NAV_GROUPS.map((group) => {
            const visibleItems = group.items.filter(
              (item) => !item.primaryOnly || user.role === 'super_admin',
            );
            if (visibleItems.length === 0) return null;

            return (
              <div key={group.heading} className="space-y-1">
                <p className="px-3 text-[10px] font-bold uppercase tracking-[0.12em] text-[#66697B]">
                  {group.heading}
                </p>
                {visibleItems.map((item) => {
                  const active = resolvedTab === item.key;
                  return (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => {
                        setActiveTab(item.key);
                        setMobileNavOpen(false);
                      }}
                      className={`relative flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold transition ${
                        active
                          ? 'bg-[#1A1C26] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]'
                          : 'text-[#9A9DAC] hover:bg-white/[0.04] hover:text-white'
                      }`}
                    >
                      {active ? (
                        <span
                          aria-hidden="true"
                          className="absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-full"
                          style={{
                            background:
                              'linear-gradient(180deg, #2F7CF6 0%, #4353FF 58%, #5855FF 100%)',
                          }}
                        />
                      ) : null}
                      <span className={active ? 'text-[#8B92FF]' : 'text-[#737687]'}>
                        {item.icon}
                      </span>
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </div>
            );
          })}
        </nav>
      </div>

      <div className="space-y-2 border-t border-white/[0.07] pt-4">
        <Link
          to="/"
          className="flex items-center justify-between rounded-xl border border-white/[0.07] bg-white/[0.02] px-3 py-2 text-xs font-medium text-[#B4B4C2] transition hover:border-white/20 hover:text-white"
        >
          <span>View Public Site</span>
          <ExternalLink size={13} />
        </Link>
        <button
          type="button"
          onClick={() => void handleLogout()}
          className="flex w-full items-center justify-between rounded-xl border border-white/[0.07] bg-white/[0.02] px-3 py-2 text-xs font-medium text-[#B4B4C2] transition hover:border-rose-500/35 hover:bg-rose-500/10 hover:text-rose-200"
        >
          <span>Sign Out</span>
          <LogOut size={13} />
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#0E0E10] text-white flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:shrink-0 lg:flex-col border-r border-white/[0.07] bg-[#111217] p-5 sticky top-0 h-screen">
        {renderSidebarContent()}
      </aside>

      {/* Mobile Nav Drawer */}
      {mobileNavOpen ? (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm lg:hidden"
          onClick={() => setMobileNavOpen(false)}
        >
          <aside
            className="h-full w-72 border-r border-white/[0.08] bg-[#111217] p-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex justify-end">
              <button
                type="button"
                aria-label="Close navigation"
                onClick={() => setMobileNavOpen(false)}
                className="rounded-lg p-1.5 text-[#9A9DAC] hover:text-white"
              >
                <X size={18} />
              </button>
            </div>
            {renderSidebarContent()}
          </aside>
        </div>
      ) : null}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex items-center justify-between gap-4 border-b border-white/[0.07] bg-[#0E0E10]/90 px-4 py-3.5 backdrop-blur-xl sm:px-8">
          <div className="flex items-center gap-3">
            <button
              type="button"
              aria-label="Open navigation menu"
              onClick={() => setMobileNavOpen(true)}
              className="rounded-xl border border-white/[0.09] bg-[#16171F] p-2 text-white lg:hidden"
            >
              <Menu size={18} />
            </button>

            <div className="cnx-auth-emblem flex h-8 w-8 shrink-0 items-center justify-center rounded-lg lg:hidden">
              <img
                src="/images/codeneurax-mark.png"
                alt="CodeNeuraX"
                className="h-5 w-5 object-contain"
              />
            </div>

            <div>
              <p className="text-sm font-bold text-white">Hello {user.name}</p>
              <p className="text-[11px] text-[#858899]">
                Signed in as{' '}
                <span className="font-semibold text-[#A0AAFF]">
                  {user.role === 'super_admin' ? 'Primary Admin' : 'Editor'}
                </span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setActiveTab('security')}
              className="hidden sm:inline-flex items-center gap-1.5 rounded-xl border border-white/[0.08] bg-[#16171F] px-3 py-1.5 text-xs font-semibold text-[#C8CAD6] transition hover:border-white/20 hover:text-white"
            >
              <KeyRound size={13} />
              Security
            </button>

            <button
              type="button"
              onClick={() => void handleLogout()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/[0.08] bg-[#16171F] px-3 py-1.5 text-xs font-semibold text-[#C8CAD6] transition hover:border-rose-500/35 hover:text-rose-200"
            >
              <LogOut size={13} />
              <span className="hidden sm:inline">Sign Out</span>
            </button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-8 sm:py-8">
          {resolvedTab === 'overview' ? (
            <AdminOverviewPanel
              key="overview"
              user={user}
              refreshSignal={refreshSignal}
              onNavigate={setActiveTab}
              onPasswordResetRequired={handlePasswordResetRequired}
            />
          ) : null}

          {resolvedTab === 'applications' ? (
            <ApplicationsPanel
              key="applications"
              onPasswordResetRequired={handlePasswordResetRequired}
              onDataChanged={handleDataChanged}
            />
          ) : null}

          {resolvedTab === 'inquiries' ? (
            <InquiriesPanel
              key="inquiries"
              onPasswordResetRequired={handlePasswordResetRequired}
              onDataChanged={handleDataChanged}
            />
          ) : null}

          {isContentTab ? (
            <AdminContentManager
              key={resolvedTab}
              section={resolvedTab as ContentSectionKey}
              onPasswordResetRequired={handlePasswordResetRequired}
              onDataChanged={handleDataChanged}
            />
          ) : null}

          {resolvedTab === 'roles' && user.role === 'super_admin' ? (
            <RolesAccessPanel
              key="roles"
              onPasswordResetRequired={handlePasswordResetRequired}
            />
          ) : null}

          {resolvedTab === 'security' ? (
            <ProfileSecurityPanel
              key="security"
              user={user}
              onUserUpdated={(updated) => setUser(updated)}
            />
          ) : null}
        </main>
      </div>
    </div>
  );
};
