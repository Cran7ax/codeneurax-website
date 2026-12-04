import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { INITIAL_INCOMING_REQUESTS, INITIAL_SQUADS } from '../data/buddykid';
import { getSupabaseBrowserClient } from '../lib/supabaseClient';
import { ContentProvider, useContent } from './ContentContext';
import type { User as SupabaseAuthUser } from '@supabase/supabase-js';
import type { JoinRequest, Squad, UserProfile } from '../types';

export interface ToastMessage {
  id: string;
  title: string;
  description?: string;
  variant?: 'default' | 'success' | 'warning';
}

interface CreateSquadInput {
  name: string;
  hackathon: string;
  maxSize: number;
  skills: string[];
  lookingFor: string;
  college: string;
  mode: 'Offline' | 'Online' | 'Hybrid';
  description: string;
}

interface ToastContextValue {
  toasts: ToastMessage[];
  pushToast: (toast: Omit<ToastMessage, 'id'>) => void;
  dismissToast: (id: string) => void;
}

interface AppContextValue {
  user: UserProfile | null;
  isSignedIn: boolean;
  isGuest: boolean;
  authReady: boolean;
  signInWithGoogle: (redirectPath?: string) => Promise<{ error?: string }>;
  enterGuestMode: () => void;
  signOut: () => Promise<void>;
  updateUserProfile: (partial: Partial<UserProfile>) => void;
  bookmarkedIds: string[];
  toggleBookmark: (id: string) => void;
  squads: Squad[];
  incomingRequests: JoinRequest[];
  outgoingRequests: JoinRequest[];
  requestJoinSquad: (squadId: string, note: string, roleRequested: string) => boolean;
  joinWithCode: (code: string) => { ok: boolean; message: string; squad?: Squad };
  createSquad: (input: CreateSquadInput) => Squad;
  handleIncomingRequest: (requestId: string, action: 'accept' | 'decline') => void;
  withdrawOutgoingRequest: (requestId: string) => void;
  registeredEvents: string[];
  registerForEvent: (eventId: string, eventTitle: string) => void;
  appliedRoles: string[];
  applyForRole: (roleId: string, roleTitle: string) => void;
  fullDarkMode: boolean;
  toggleFullDarkMode: () => void;
  pushToast: (toast: Omit<ToastMessage, 'id'>) => void;
  dismissToast: (id: string) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);
const AppContext = createContext<AppContextValue | null>(null);

const GUEST_SESSION_KEY = 'cnx_guest_session';
export const POST_LOGIN_REDIRECT_KEY = 'cnx_post_login_redirect';

function readGuestSession(): boolean {
  try {
    return sessionStorage.getItem(GUEST_SESSION_KEY) === '1';
  } catch {
    return false;
  }
}

function writeGuestSession(active: boolean): void {
  try {
    if (active) {
      sessionStorage.setItem(GUEST_SESSION_KEY, '1');
    } else {
      sessionStorage.removeItem(GUEST_SESSION_KEY);
    }
  } catch {
    /* ignore storage restrictions */
  }
}

function mapSupabaseUserToProfile(sbUser: SupabaseAuthUser): UserProfile {
  const meta = (sbUser.user_metadata || {}) as Record<string, unknown>;
  const email = (sbUser.email || '').trim();
  const rawName =
    (typeof meta.full_name === 'string' && meta.full_name.trim()) ||
    (typeof meta.name === 'string' && meta.name.trim()) ||
    email.split('@')[0] ||
    'Community Member';
  const rawHandle = (email.split('@')[0] || rawName)
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, '')
    .slice(0, 24);
  const avatarUrl =
    (typeof meta.avatar_url === 'string' && meta.avatar_url.trim()) ||
    (typeof meta.picture === 'string' && meta.picture.trim()) ||
    undefined;

  return {
    id: sbUser.id,
    name: rawName,
    handle: `@${rawHandle || 'member'}`,
    college: '',
    role: 'Community Member',
    email,
    avatarUrl,
    signedIn: true,
    isGuest: false,
    skills: [],
  };
}

function readStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeStorage(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* ignore storage quota or private mode errors */
  }
}

function readThemePreference(): boolean {
  try {
    return localStorage.getItem('cnx_theme_v1') === 'dark';
  } catch {
    return false;
  }
}

const ToastProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const lastToastRef = useRef<{ key: string; ts: number }>({ key: '', ts: 0 });
  const timersRef = useRef<Record<string, number>>({});

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      Object.values(timers).forEach((timerId) => window.clearTimeout(timerId));
      Object.keys(timers).forEach((k) => delete timers[k]);
    };
  }, []);

  const dismissToast = useCallback((id: string) => {
    const existing = timersRef.current[id];
    if (existing !== undefined) {
      window.clearTimeout(existing);
      delete timersRef.current[id];
    }
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushToast = useCallback((toast: Omit<ToastMessage, 'id'>) => {
    const dedupeKey = `${toast.title}::${toast.description ?? ''}`;
    const now = Date.now();
    if (lastToastRef.current.key === dedupeKey && now - lastToastRef.current.ts < 500) {
      return;
    }
    lastToastRef.current = { key: dedupeKey, ts: now };

    const id = `toast-${now}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [
      ...prev.filter((t) => `${t.title}::${t.description ?? ''}` !== dedupeKey).slice(-1),
      { ...toast, id },
    ]);

    const timerId = window.setTimeout(() => {
      delete timersRef.current[id];
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3600);
    timersRef.current[id] = timerId;
  }, []);

  const value = useMemo(
    () => ({ toasts, pushToast, dismissToast }),
    [toasts, pushToast, dismissToast],
  );

  return <ToastContext.Provider value={value}>{children}</ToastContext.Provider>;
};

const DEPRECATED_EVENT_RE = /neuraknockout|algorush/i;

function sanitizeStringIds(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((id): id is string => typeof id === 'string' && !DEPRECATED_EVENT_RE.test(id));
}

function sanitizeSquads(value: unknown): Squad[] {
  if (!Array.isArray(value)) return INITIAL_SQUADS;
  return value.filter(
    (s): s is Squad =>
      Boolean(s) &&
      typeof s === 'object' &&
      s.id !== 'sq-stackforge' &&
      s.inviteCode !== 'CNX-NK26' &&
      !DEPRECATED_EVENT_RE.test(String(s.hackathon ?? '')) &&
      !DEPRECATED_EVENT_RE.test(String(s.description ?? '')),
  );
}

function sanitizeRequests(value: unknown, fallback: JoinRequest[]): JoinRequest[] {
  if (!Array.isArray(value)) return fallback;
  return value.filter(
    (r): r is JoinRequest =>
      Boolean(r) &&
      typeof r === 'object' &&
      r.squadId !== 'sq-stackforge' &&
      !DEPRECATED_EVENT_RE.test(String(r.hackathon ?? '')),
  );
}

const AppProviderInner: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { pushToast, dismissToast } = useToasts();
  const { resetDismissedBroadcasts } = useContent();

  const [user, setUser] = useState<UserProfile | null>(null);
  const [isGuest, setIsGuest] = useState<boolean>(readGuestSession);
  const [authReady, setAuthReady] = useState<boolean>(false);
  const [bookmarkedIds, setBookmarkedIds] = useState<string[]>(() =>
    sanitizeStringIds(readStorage('cnx_bookmarks_v1', [])),
  );
  const [squads, setSquads] = useState<Squad[]>(() =>
    sanitizeSquads(readStorage('cnx_buddykid_squads_v1', INITIAL_SQUADS)),
  );
  const [incomingRequests, setIncomingRequests] = useState<JoinRequest[]>(() =>
    sanitizeRequests(readStorage('cnx_buddykid_incoming_v1', INITIAL_INCOMING_REQUESTS), INITIAL_INCOMING_REQUESTS),
  );
  const [outgoingRequests, setOutgoingRequests] = useState<JoinRequest[]>(() =>
    sanitizeRequests(readStorage('cnx_buddykid_outgoing_v1', []), []),
  );
  const [registeredEvents, setRegisteredEvents] = useState<string[]>(() =>
    sanitizeStringIds(readStorage('cnx_registered_events_v1', [])),
  );
  const [appliedRoles, setAppliedRoles] = useState<string[]>(() =>
    readStorage('cnx_applied_roles_v1', []),
  );
  const [fullDarkMode, setFullDarkMode] = useState<boolean>(readThemePreference);

  useEffect(() => {
    // Scrub any legacy demo user cache from earlier releases
    try {
      localStorage.removeItem('cnx_user_v1');
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    const sb = getSupabaseBrowserClient();
    if (!sb) {
      setAuthReady(true);
      return;
    }

    let active = true;

    void sb.auth
      .getSession()
      .then(({ data }) => {
        if (!active) return;
        const sessionUser = data.session?.user;
        if (sessionUser) {
          writeGuestSession(false);
          setIsGuest(false);
          setUser(mapSupabaseUserToProfile(sessionUser));
        } else {
          setUser(null);
        }
      })
      .catch(() => {
        if (active) setUser(null);
      })
      .finally(() => {
        if (active) setAuthReady(true);
      });

    const { data: sub } = sb.auth.onAuthStateChange((event, session) => {
      if (!active) return;
      if (session?.user) {
        writeGuestSession(false);
        setIsGuest(false);
        setUser(mapSupabaseUserToProfile(session.user));
        if (event === 'SIGNED_IN') {
          resetDismissedBroadcasts();
        }
      } else {
        setUser(null);
      }
      setAuthReady(true);
    });

    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }, [resetDismissedBroadcasts]);

  useEffect(() => writeStorage('cnx_bookmarks_v1', bookmarkedIds), [bookmarkedIds]);
  useEffect(() => writeStorage('cnx_buddykid_squads_v1', squads), [squads]);
  useEffect(() => writeStorage('cnx_buddykid_incoming_v1', incomingRequests), [incomingRequests]);
  useEffect(() => writeStorage('cnx_buddykid_outgoing_v1', outgoingRequests), [outgoingRequests]);
  useEffect(() => writeStorage('cnx_registered_events_v1', registeredEvents), [registeredEvents]);
  useEffect(() => writeStorage('cnx_applied_roles_v1', appliedRoles), [appliedRoles]);

  useEffect(() => {
    if (fullDarkMode) {
      document.documentElement.setAttribute('data-theme', 'dark');
    } else {
      document.documentElement.removeAttribute('data-theme');
    }
    try {
      localStorage.setItem('cnx_theme_v1', fullDarkMode ? 'dark' : 'default');
    } catch {
      /* ignore storage quota or private mode errors */
    }
  }, [fullDarkMode]);

  const toggleFullDarkMode = useCallback(() => {
    setFullDarkMode((prev) => !prev);
  }, []);

  const isSignedIn = Boolean(user?.signedIn);

  const signInWithGoogle = useCallback(
    async (redirectPath?: string): Promise<{ error?: string }> => {
      const sb = getSupabaseBrowserClient();
      if (!sb) {
        return {
          error:
            'Google sign-in is not configured yet (missing VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY). You can continue as Guest below.',
        };
      }

      if (
        redirectPath &&
        redirectPath.startsWith('/') &&
        !redirectPath.startsWith('//') &&
        !redirectPath.startsWith('/login')
      ) {
        try {
          sessionStorage.setItem(POST_LOGIN_REDIRECT_KEY, redirectPath);
        } catch {
          /* ignore */
        }
      }

      const { error } = await sb.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: window.location.origin,
        },
      });

      if (error) {
        return { error: error.message || 'Unable to start Google sign-in.' };
      }
      return {};
    },
    [],
  );

  const enterGuestMode = useCallback(() => {
    writeGuestSession(true);
    setIsGuest(true);
    setUser(null);
    resetDismissedBroadcasts();
  }, [resetDismissedBroadcasts]);

  const signOut = useCallback(async (): Promise<void> => {
    const sb = getSupabaseBrowserClient();
    writeGuestSession(false);
    setIsGuest(false);
    setUser(null);
    try {
      sessionStorage.removeItem(POST_LOGIN_REDIRECT_KEY);
    } catch {
      /* ignore */
    }
    if (sb) {
      await sb.auth.signOut().catch(() => {});
    }
    pushToast({
      title: 'Signed out',
      description: 'Sign in with Google or continue as Guest to browse.',
    });
  }, [pushToast]);

  const updateUserProfile = useCallback(
    (partial: Partial<UserProfile>) => {
      setUser((prev) => (prev ? { ...prev, ...partial } : prev));
    },
    [],
  );

  const toggleBookmark = useCallback(
    (id: string) => {
      const exists = bookmarkedIds.includes(id);
      setBookmarkedIds((prev) => (exists ? prev.filter((x) => x !== id) : [...prev, id]));
      pushToast({
        title: exists ? 'Removed from saved feed' : 'Saved to Opportunity Feed',
        variant: exists ? 'default' : 'success',
      });
    },
    [bookmarkedIds, pushToast],
  );

  const requestJoinSquad = useCallback(
    (squadId: string, note: string, roleRequested: string): boolean => {
      if (!isSignedIn || !user) {
        pushToast({
          title: 'Sign in required',
          description: 'Continue with Google to request squad membership.',
          variant: 'warning',
        });
        return false;
      }

      const squad = squads.find((s) => s.id === squadId);
      if (!squad) return false;

      if (squad.createdByMe || squad.leader === user.name) {
        pushToast({
          title: 'You already lead this squad',
          description: 'Open My Squads to review incoming builders.',
          variant: 'warning',
        });
        return false;
      }

      if (squad.currentSize >= squad.maxSize) {
        pushToast({
          title: 'Squad is already full',
          description: `${squad.name} has filled all ${squad.maxSize} seats.`,
          variant: 'warning',
        });
        return false;
      }

      const alreadyRequested = outgoingRequests.some(
        (r) => r.squadId === squadId && r.status !== 'Declined',
      );
      if (alreadyRequested) {
        pushToast({
          title: 'Request already sent',
          description: `Your request to ${squad.name} is pending review.`,
        });
        return false;
      }

      const newReq: JoinRequest = {
        id: `req-out-${Date.now()}`,
        squadId: squad.id,
        squadName: squad.name,
        hackathon: squad.hackathon,
        applicantName: user.name,
        applicantCollege: user.college || 'Independent Builder',
        roleRequested: roleRequested.trim() || squad.lookingFor,
        skills: user.skills,
        note: note.trim() || `Interested in joining ${squad.name} for ${squad.lookingFor}.`,
        status: 'Pending',
        timestamp: 'Just now',
      };

      setOutgoingRequests((prev) => [newReq, ...prev]);
      pushToast({
        title: `Request sent to ${squad.name}`,
        description: `${squad.leader} has been notified.`,
        variant: 'success',
      });
      return true;
    },
    [isSignedIn, user, squads, outgoingRequests, pushToast],
  );

  const joinWithCode = useCallback(
    (rawCode: string): { ok: boolean; message: string; squad?: Squad } => {
      if (!isSignedIn || !user) {
        return {
          ok: false,
          message: 'Sign in with Google before redeeming an invite code.',
        };
      }

      const normalized = rawCode.trim().toUpperCase();
      if (!normalized) {
        return { ok: false, message: 'Enter a valid invite code (for example CNX-ROACH).' };
      }

      const match = squads.find((s) => s.inviteCode.toUpperCase() === normalized);
      if (!match) {
        return {
          ok: false,
          message: `No active squad matched "${normalized}". Try CNX-ROACH or CNX-AI26.`,
        };
      }

      const alreadyJoined = outgoingRequests.some(
        (r) => r.squadId === match.id && r.status === 'Accepted',
      );
      if (alreadyJoined || match.createdByMe || match.leader === user.name) {
        return {
          ok: true,
          message: `You are already a member of ${match.name}.`,
          squad: match,
        };
      }

      if (match.currentSize >= match.maxSize) {
        return {
          ok: false,
          message: `${match.name} is already at capacity (${match.currentSize}/${match.maxSize}).`,
          squad: match,
        };
      }

      setSquads((prev) =>
        prev.map((s) =>
          s.id === match.id ? { ...s, currentSize: Math.min(s.maxSize, s.currentSize + 1) } : s,
        ),
      );
      setOutgoingRequests((prev) => [
        {
          id: `req-code-${Date.now()}`,
          squadId: match.id,
          squadName: match.name,
          hackathon: match.hackathon,
          applicantName: user.name,
          applicantCollege: user.college || 'Independent Builder',
          roleRequested: match.lookingFor,
          skills: user.skills,
          note: `Joined directly via invite code ${normalized}.`,
          status: 'Accepted',
          timestamp: 'Just now',
        },
        ...prev.filter((r) => r.squadId !== match.id),
      ]);

      pushToast({
        title: `Joined ${match.name}`,
        description: `Code ${normalized} verified.`,
        variant: 'success',
      });

      return {
        ok: true,
        message: `Joined ${match.name} (${match.hackathon}) using ${normalized}.`,
        squad: { ...match, currentSize: match.currentSize + 1 },
      };
    },
    [isSignedIn, user, squads, outgoingRequests, pushToast],
  );

  const createSquad = useCallback(
    (input: CreateSquadInput): Squad => {
      const codeSuffix = Math.random().toString(36).substring(2, 6).toUpperCase();
      const newSquad: Squad = {
        id: `sq-${Date.now()}`,
        name: input.name.trim(),
        hackathon: input.hackathon.trim(),
        leader: user?.name || 'Squad Lead',
        college: input.college.trim() || user?.college || 'Independent Builder',
        mode: input.mode,
        currentSize: 1,
        maxSize: input.maxSize,
        skills: input.skills.length > 0 ? input.skills : ['React', 'Backend'],
        lookingFor: input.lookingFor.trim(),
        inviteCode: `CNX-${codeSuffix}`,
        description:
          input.description.trim() ||
          `Building for ${input.hackathon.trim()} and recruiting ${input.lookingFor.trim()}.`,
        createdByMe: true,
      };

      setSquads((prev) => [newSquad, ...prev]);
      pushToast({
        title: `Squad "${newSquad.name}" created`,
        description: `Invite code: ${newSquad.inviteCode}`,
        variant: 'success',
      });
      return newSquad;
    },
    [user, pushToast],
  );

  const handleIncomingRequest = useCallback(
    (requestId: string, action: 'accept' | 'decline') => {
      const req = incomingRequests.find((r) => r.id === requestId);
      if (!req || req.status !== 'Pending') return;

      if (action === 'accept') {
        const targetSquad = squads.find((s) => s.id === req.squadId);
        if (targetSquad && targetSquad.currentSize >= targetSquad.maxSize) {
          pushToast({
            title: 'Squad is at max capacity',
            description: `${targetSquad.name} cannot accept additional members.`,
            variant: 'warning',
          });
          return;
        }

        setSquads((prev) =>
          prev.map((s) =>
            s.id === req.squadId ? { ...s, currentSize: Math.min(s.maxSize, s.currentSize + 1) } : s,
          ),
        );
      }

      setIncomingRequests((prev) =>
        prev.map((r) =>
          r.id === requestId ? { ...r, status: action === 'accept' ? 'Accepted' : 'Declined' } : r,
        ),
      );

      pushToast({
        title:
          action === 'accept'
            ? `Approved ${req.applicantName}`
            : `Declined ${req.applicantName}`,
        variant: action === 'accept' ? 'success' : 'default',
      });
    },
    [incomingRequests, squads, pushToast],
  );

  const withdrawOutgoingRequest = useCallback(
    (requestId: string) => {
      setOutgoingRequests((prev) => prev.filter((r) => r.id !== requestId));
      pushToast({ title: 'Join request withdrawn' });
    },
    [pushToast],
  );

  const registerForEvent = useCallback(
    (eventId: string, eventTitle: string) => {
      setRegisteredEvents((prev) => (prev.includes(eventId) ? prev : [...prev, eventId]));
      pushToast({
        title: `Registered for ${eventTitle}`,
        description: 'Event pass queued to your profile.',
        variant: 'success',
      });
    },
    [pushToast],
  );

  const applyForRole = useCallback(
    (roleId: string, roleTitle: string) => {
      setAppliedRoles((prev) => (prev.includes(roleId) ? prev : [...prev, roleId]));
      pushToast({
        title: `Applied for ${roleTitle}`,
        description: 'Core Team reviews applications weekly.',
        variant: 'success',
      });
    },
    [pushToast],
  );

  const value = useMemo<AppContextValue>(
    () => ({
      user,
      isSignedIn,
      isGuest,
      authReady,
      signInWithGoogle,
      enterGuestMode,
      signOut,
      updateUserProfile,
      bookmarkedIds,
      toggleBookmark,
      squads,
      incomingRequests,
      outgoingRequests,
      requestJoinSquad,
      joinWithCode,
      createSquad,
      handleIncomingRequest,
      withdrawOutgoingRequest,
      registeredEvents,
      registerForEvent,
      appliedRoles,
      applyForRole,
      fullDarkMode,
      toggleFullDarkMode,
      pushToast,
      dismissToast,
    }),
    [
      user,
      isSignedIn,
      isGuest,
      authReady,
      signInWithGoogle,
      enterGuestMode,
      signOut,
      updateUserProfile,
      bookmarkedIds,
      toggleBookmark,
      squads,
      incomingRequests,
      outgoingRequests,
      requestJoinSquad,
      joinWithCode,
      createSquad,
      handleIncomingRequest,
      withdrawOutgoingRequest,
      registeredEvents,
      registerForEvent,
      appliedRoles,
      applyForRole,
      fullDarkMode,
      toggleFullDarkMode,
      pushToast,
      dismissToast,
    ],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
};

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <ToastProvider>
    <ContentProvider>
      <AppProviderInner>{children}</AppProviderInner>
    </ContentProvider>
  </ToastProvider>
);

export function useToasts(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToasts must be used inside AppProvider');
  return ctx;
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
