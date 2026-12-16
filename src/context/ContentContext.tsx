import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { CAMPUS_AMBASSADORS } from '../data/ambassadors';
import { COMPLETED_EVENTS, UPCOMING_EVENTS } from '../data/events';
import { LIBRARY_RESOURCES } from '../data/library';
import { OPPORTUNITIES } from '../data/opportunities';
import { CORE_TEAM } from '../data/team';
import { fetchPublicContent } from '../lib/api';
import type {
  Ambassador,
  BroadcastItem,
  CnxEvent,
  LibraryResource,
  OpportunityItem,
  TeamMember,
} from '../types';

interface ContentContextValue {
  ambassadors: Ambassador[];
  activeBroadcast: BroadcastItem | null;
  dismissedBroadcastIds: string[];
  dismissBroadcast: (id: string) => void;
  resetDismissedBroadcasts: () => void;
  events: CnxEvent[];
  upcomingEvents: CnxEvent[];
  completedEvents: CnxEvent[];
  opportunities: OpportunityItem[];
  teamMembers: TeamMember[];
  libraryResources: LibraryResource[];
  isLiveHydrated: boolean;
  refreshContent: () => Promise<void>;
}

const STATIC_EVENTS: CnxEvent[] = [...UPCOMING_EVENTS, ...COMPLETED_EVENTS];

const ContentContext = createContext<ContentContextValue | null>(null);

export const ContentProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [ambassadors, setAmbassadors] = useState<Ambassador[]>(CAMPUS_AMBASSADORS);
  const [activeBroadcast, setActiveBroadcast] = useState<BroadcastItem | null>(null);
  const [dismissedBroadcastIds, setDismissedBroadcastIds] = useState<string[]>([]);
  const [events, setEvents] = useState<CnxEvent[]>(STATIC_EVENTS);
  const [opportunities, setOpportunities] = useState<OpportunityItem[]>(OPPORTUNITIES);
  const [teamMembers, setTeamMembers] = useState<TeamMember[]>(CORE_TEAM);
  const [libraryResources, setLibraryResources] = useState<LibraryResource[]>(LIBRARY_RESOURCES);
  const [isLiveHydrated, setIsLiveHydrated] = useState(false);

  const refreshContent = useCallback(async (signal?: AbortSignal) => {
    const res = await fetchPublicContent(signal);
    if (signal?.aborted || !res.configured || !res.data) return;

    const { data } = res;
    setActiveBroadcast(data.broadcast);

    const hasSeededCatalog =
      data.ambassadors.length > 0 ||
      data.events.length > 0 ||
      data.opportunities.length > 0 ||
      data.team.length > 0 ||
      data.library.length > 0;

    if (hasSeededCatalog) {
      setAmbassadors(data.ambassadors);
      setEvents(data.events);
      setOpportunities(data.opportunities);
      setTeamMembers(data.team);
      setLibraryResources(data.library);
      setIsLiveHydrated(true);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void refreshContent(controller.signal);
    return () => controller.abort();
  }, [refreshContent]);

  const dismissBroadcast = useCallback((id: string) => {
    setDismissedBroadcastIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
  }, []);

  const resetDismissedBroadcasts = useCallback(() => {
    setDismissedBroadcastIds([]);
  }, []);

  const upcomingEvents = useMemo(
    () => events.filter((e) => e.status === 'Upcoming'),
    [events],
  );
  const completedEvents = useMemo(
    () => events.filter((e) => e.status === 'Completed'),
    [events],
  );

  const value = useMemo<ContentContextValue>(
    () => ({
      ambassadors,
      activeBroadcast,
      dismissedBroadcastIds,
      dismissBroadcast,
      resetDismissedBroadcasts,
      events,
      upcomingEvents,
      completedEvents,
      opportunities,
      teamMembers,
      libraryResources,
      isLiveHydrated,
      refreshContent,
    }),
    [
      ambassadors,
      activeBroadcast,
      dismissedBroadcastIds,
      dismissBroadcast,
      resetDismissedBroadcasts,
      events,
      upcomingEvents,
      completedEvents,
      opportunities,
      teamMembers,
      libraryResources,
      isLiveHydrated,
      refreshContent,
    ],
  );

  return <ContentContext.Provider value={value}>{children}</ContentContext.Provider>;
};

export function useContent(): ContentContextValue {
  const ctx = useContext(ContentContext);
  if (!ctx) throw new Error('useContent must be used inside ContentProvider');
  return ctx;
}
