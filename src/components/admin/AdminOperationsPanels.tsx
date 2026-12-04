import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowUpDown,
  Award,
  BookOpen,
  CalendarDays,
  Check,
  Copy,
  Download,
  ExternalLink,
  FileText,
  Folder,
  FolderOpen,
  Inbox,
  KeyRound,
  Loader2,
  Mail,
  MessageSquare,
  Radio,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import {
  AdminRequestError,
  AdminUserSession,
  adminFetch,
  extractErrorCode,
  extractErrorMessage,
  getAdminResumeSignedUrl,
  notifyAdminUnauthorized,
} from '../../lib/api';
import {
  AdminField,
  AdminModalDialog,
  AdminModalForm,
  AdminNoticeBanner,
  adminInputClass,
  formatAdminTimestamp,
  isPasswordResetRequiredError,
} from './AdminFormControls';

export type AdminTabKey =
  | 'overview'
  | 'applications'
  | 'inquiries'
  | 'ambassadors'
  | 'broadcasts'
  | 'events'
  | 'opportunities'
  | 'team'
  | 'library'
  | 'roles'
  | 'security';

interface OverviewResponse {
  counts: {
    ambassadors: number;
    activeBroadcasts: number;
    events: number;
    opportunities: number;
    team: number;
    library: number;
    applicationsTotal: number;
    applicationsPending: number;
    inquiriesTotal: number;
    inquiriesNew: number;
  };
  recentActivity: {
    id: string;
    actor_name: string;
    actor_role: string;
    action: string;
    entity_type: string;
    entity_id: string;
    created_at: string;
  }[];
}

interface ApplicationRow {
  id: string;
  type: 'role' | 'ambassador' | 'event';
  target_id: string | null;
  target_title: string;
  applicant_name: string;
  applicant_email: string;
  phone: string | null;
  college: string | null;
  portfolio_url: string | null;
  has_resume?: boolean;
  resume_filename?: string | null;
  message: string | null;
  metadata: Record<string, unknown> | null;
  status: 'pending' | 'reviewing' | 'shortlisted' | 'approved' | 'rejected';
  admin_notes: string | null;
  created_at: string;
}

interface EventSummaryRow {
  id: string;
  slug: string;
  title: string;
  status: 'upcoming' | 'completed';
  date_label: string;
  mode: 'Online' | 'Offline' | 'Hybrid';
  is_published: boolean;
}

type EventSortOrder = 'oldest' | 'newest' | 'name_asc' | 'status';

interface EventFolderItem {
  key: string;
  eventKey: string;
  title: string;
  status: 'upcoming' | 'completed' | 'archived';
  dateLabel: string;
  mode: string;
  rows: ApplicationRow[];
}

const EVENT_STATUS_SORT_WEIGHT: Record<ApplicationRow['status'], number> = {
  pending: 0,
  reviewing: 1,
  shortlisted: 2,
  approved: 3,
  rejected: 4,
};

function compareChronologicalAsc(a: ApplicationRow, b: ApplicationRow): number {
  const tDiff = new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
  if (tDiff !== 0) return tDiff;
  return a.id.localeCompare(b.id);
}

function getStatusBadgeClass(status: ApplicationRow['status']): string {
  if (status === 'approved') {
    return 'border-emerald-400/30 bg-emerald-500/15 text-emerald-300';
  }
  if (status === 'rejected') {
    return 'border-rose-400/30 bg-rose-500/15 text-rose-300';
  }
  if (status === 'reviewing' || status === 'shortlisted') {
    return 'border-[#4353FF]/40 bg-[#4353FF]/18 text-[#A0AAFF]';
  }
  return 'border-amber-400/30 bg-amber-500/15 text-amber-300';
}

function formatAppStatusLabel(status: ApplicationRow['status']): string {
  if (status === 'approved') return 'Accepted / Approved';
  if (status === 'reviewing') return 'Under Review';
  if (status === 'shortlisted') return 'Shortlisted';
  if (status === 'rejected') return 'Rejected';
  return 'Pending';
}

interface InquiryRow {
  id: string;
  source_section: 'contact' | 'services_consultation' | 'partner' | 'other';
  name: string;
  email: string;
  organization: string | null;
  topic: string | null;
  message: string;
  metadata: Record<string, unknown> | null;
  status: 'new' | 'contacted' | 'scheduled' | 'closed';
  admin_notes: string | null;
  created_at: string;
}

interface RoleDirectoryUser {
  id: string;
  display_name: string;
  role: 'super_admin' | 'editor';
  must_change_password: boolean;
  password_reset_reason: string | null;
  is_active: boolean;
  last_login_at: string | null;
  created_at: string;
}

interface RoleAuditRow {
  id: string;
  actor_name: string;
  actor_role: string;
  action: string;
  entity_type: string;
  entity_id: string;
  summary: Record<string, unknown> | null;
  created_at: string;
}

function generateTempPassword(): string {
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const lower = 'abcdefghijkmnopqrstuvwxyz';
  const digits = '23456789';
  const symbols = '!@#$%';
  const all = upper + lower + digits + symbols;
  const pick = (pool: string) => {
    const buf = new Uint32Array(1);
    crypto.getRandomValues(buf);
    return pool[buf[0] % pool.length];
  };
  const chars = [
    pick(upper),
    pick(upper),
    pick(lower),
    pick(lower),
    pick(digits),
    pick(digits),
    pick(symbols),
  ];
  while (chars.length < 14) {
    chars.push(pick(all));
  }
  for (let i = chars.length - 1; i > 0; i -= 1) {
    const buf = new Uint32Array(1);
    crypto.getRandomValues(buf);
    const j = buf[0] % (i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join('');
}

async function downloadCsvWithCredentials(url: string, filename: string) {
  const res = await fetch(url, {
    method: 'GET',
    credentials: 'include',
  });
  if (!res.ok) {
    if (res.status === 401) {
      notifyAdminUnauthorized();
    }
    const rawText = await res.text().catch(() => '');
    let parsedBody: unknown = null;
    if (rawText.trim()) {
      try {
        parsedBody = JSON.parse(rawText);
      } catch {
        parsedBody = rawText;
      }
    }
    const obj =
      parsedBody && typeof parsedBody === 'object'
        ? (parsedBody as Record<string, unknown>)
        : {};
    throw new AdminRequestError(
      extractErrorMessage(parsedBody, `Export failed (${res.status})`),
      res.status,
      {
        code: extractErrorCode(parsedBody),
        reason: typeof obj.reason === 'string' ? obj.reason : undefined,
        retryAfter: typeof obj.retryAfter === 'number' ? obj.retryAfter : undefined,
      },
    );
  }
  const blob = await res.blob();
  const objectUrl = URL.createObjectURL(blob);
  try {
    const link = document.createElement('a');
    link.href = objectUrl;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export const AdminOverviewPanel: React.FC<{
  user: AdminUserSession;
  refreshSignal: number;
  onNavigate: (tab: AdminTabKey) => void;
  onPasswordResetRequired: () => void;
}> = ({ user, refreshSignal, onNavigate, onPasswordResetRequired }) => {
  const [data, setData] = useState<OverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const reqSeqRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);

  const loadOverview = useCallback(async () => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    const reqSeq = ++reqSeqRef.current;

    setLoading(true);
    setError(null);
    try {
      const res = await adminFetch<OverviewResponse>(
        '/api/admin/content?resource=overview',
        { signal: controller.signal },
      );
      if (controller.signal.aborted || reqSeq !== reqSeqRef.current) return;
      setData(res);
    } catch (err) {
      if (
        controller.signal.aborted ||
        (err instanceof DOMException && err.name === 'AbortError') ||
        reqSeq !== reqSeqRef.current
      ) {
        return;
      }
      if (isPasswordResetRequiredError(err)) {
        onPasswordResetRequired();
        return;
      }
      setError(err instanceof Error ? err.message : 'Unable to load console overview.');
    } finally {
      if (!controller.signal.aborted && reqSeq === reqSeqRef.current) {
        setLoading(false);
      }
    }
  }, [onPasswordResetRequired]);

  useEffect(() => {
    void loadOverview();
    return () => {
      abortRef.current?.abort();
    };
  }, [loadOverview, refreshSignal]);

  const cards: {
    key: AdminTabKey;
    label: string;
    value: number;
    sublabel: string;
    icon: React.ReactNode;
    accent?: boolean;
  }[] = data
    ? [
        {
          key: 'applications',
          label: 'Pending Applications',
          value: data.counts.applicationsPending,
          sublabel: `${data.counts.applicationsTotal} total submissions`,
          icon: <Inbox size={18} />,
          accent: data.counts.applicationsPending > 0,
        },
        {
          key: 'inquiries',
          label: 'New Inquiries',
          value: data.counts.inquiriesNew,
          sublabel: `${data.counts.inquiriesTotal} total messages`,
          icon: <Mail size={18} />,
          accent: data.counts.inquiriesNew > 0,
        },
        {
          key: 'ambassadors',
          label: 'Campus Ambassadors',
          value: data.counts.ambassadors,
          sublabel: 'Manage chapter leads',
          icon: <Award size={18} />,
        },
        {
          key: 'broadcasts',
          label: 'Active Broadcasts',
          value: data.counts.activeBroadcasts,
          sublabel: 'Floating site toasts',
          icon: <Radio size={18} />,
        },
        {
          key: 'events',
          label: 'Events & Workshops',
          value: data.counts.events,
          sublabel: 'Upcoming & completed',
          icon: <CalendarDays size={18} />,
        },
        {
          key: 'opportunities',
          label: 'Opportunity Feed',
          value: data.counts.opportunities,
          sublabel: 'Hackathons & internships',
          icon: <Sparkles size={18} />,
        },
        {
          key: 'team',
          label: 'Core Team Members',
          value: data.counts.team,
          sublabel: 'Public directory profiles',
          icon: <Users size={18} />,
        },
        {
          key: 'library',
          label: 'Prep Library Packs',
          value: data.counts.library,
          sublabel: 'PYQs, notes & problem sets',
          icon: <BookOpen size={18} />,
        },
      ]
    : [];

  return (
    <div className="space-y-6">
      <div className="cnx-clay-dark-static flex flex-col justify-between gap-4 rounded-[26px] border border-white/[0.08] p-6 sm:flex-row sm:items-center">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.09em] text-[#8B92FF]">
            {user.role === 'super_admin' ? 'Primary Admin Workspace' : 'Editor Workspace'}
          </p>
          <h2 className="mt-1 text-2xl font-bold tracking-tight text-white">
            Hello {user.name}
          </h2>
          <p className="mt-1 text-xs text-[#9194A5]">
            Last sign-in: {formatAdminTimestamp(user.lastLoginAt)}
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadOverview()}
          disabled={loading}
          className="inline-flex items-center gap-2 self-start rounded-2xl border border-white/[0.1] bg-[#191B24] px-4 py-2 text-xs font-semibold text-white transition hover:border-white/25 sm:self-center"
        >
          <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
          Refresh Metrics
        </button>
      </div>

      {error ? <AdminNoticeBanner kind="error" message={error} /> : null}

      {loading && !data ? (
        <div className="flex h-48 items-center justify-center rounded-[24px] border border-white/[0.07] bg-[#14151B]">
          <Loader2 size={22} className="animate-spin text-[#4353FF]" />
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {cards.map((card) => (
              <button
                key={card.key}
                type="button"
                onClick={() => onNavigate(card.key)}
                className="cnx-clay-dark group rounded-[22px] border border-white/[0.08] p-5 text-left transition hover:border-[#4353FF]/45"
              >
                <div className="flex items-center justify-between">
                  <span
                    className={`flex h-9 w-9 items-center justify-center rounded-xl border ${
                      card.accent
                        ? 'border-[#4353FF]/40 bg-[#4353FF]/20 text-[#9CA6FF]'
                        : 'border-white/[0.08] bg-[#181A22] text-[#B4B4C2]'
                    }`}
                  >
                    {card.icon}
                  </span>
                  <span className="text-[11px] font-semibold text-[#7A7D8E] transition group-hover:text-white">
                    Open &rarr;
                  </span>
                </div>
                <p className="mt-4 text-3xl font-bold tracking-tight text-white">
                  {card.value}
                </p>
                <p className="mt-1 text-sm font-semibold text-[#D9DBE6]">
                  {card.label}
                </p>
                <p className="mt-0.5 text-xs text-[#7E8193]">{card.sublabel}</p>
              </button>
            ))}
          </div>

          <div className="cnx-clay-dark-static rounded-[24px] border border-white/[0.08] p-6">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-white">Recent Audit Activity</h3>
                <p className="text-xs text-[#8C8F9F]">
                  Immutable trail of recent dashboard changes
                </p>
              </div>
              {user.role === 'super_admin' ? (
                <button
                  type="button"
                  onClick={() => onNavigate('roles')}
                  className="text-xs font-semibold text-[#8B92FF] hover:text-white"
                >
                  Full Audit & Roles &rarr;
                </button>
              ) : null}
            </div>

            {data && data.recentActivity.length > 0 ? (
              <div className="divide-y divide-white/[0.06]">
                {data.recentActivity.map((act) => (
                  <div
                    key={act.id}
                    className="flex flex-col justify-between gap-1 py-3 sm:flex-row sm:items-center"
                  >
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-semibold text-white">{act.actor_name}</span>
                      <span className="rounded-md bg-white/[0.06] px-2 py-0.5 text-[10px] font-semibold uppercase text-[#A8AAB8]">
                        {act.actor_role}
                      </span>
                      <span className="text-[#C2C4D1]">
                        {(act.action || 'event').replace(/_/g, ' ')}
                      </span>
                      <span className="text-[#7D8091]">({act.entity_type})</span>
                    </div>
                    <span className="text-[11px] text-[#787B8C]">
                      {formatAdminTimestamp(act.created_at)}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="py-6 text-center text-xs text-[#7D8091]">
                No recent audit events logged yet.
              </p>
            )}
          </div>
        </>
      )}
    </div>
  );
};

export const ApplicationsPanel: React.FC<{
  onPasswordResetRequired: () => void;
  onDataChanged: () => void;
}> = ({ onPasswordResetRequired, onDataChanged }) => {
  const [items, setItems] = useState<ApplicationRow[]>([]);
  const [eventsCatalog, setEventsCatalog] = useState<EventSummaryRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [viewTab, setViewTab] = useState<'roles' | 'events'>('roles');
  const [typeFilter, setTypeFilter] = useState<'all' | 'role' | 'ambassador'>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [search, setSearch] = useState('');

  // Event subfolders state
  const [selectedFolderKey, setSelectedFolderKey] = useState<string | null>(null);
  const [folderSearch, setFolderSearch] = useState('');
  const [eventRegSearch, setEventRegSearch] = useState('');
  const [eventRegStatusFilter, setEventRegStatusFilter] = useState<string>('all');
  const [eventSortOrder, setEventSortOrder] = useState<EventSortOrder>('oldest');

  const [notesDraft, setNotesDraft] = useState<Record<string, string>>({});
  const [statusDraft, setStatusDraft] = useState<
    Record<string, ApplicationRow['status']>
  >({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [openingResumeId, setOpeningResumeId] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ kind: 'error' | 'success'; message: string } | null>(
    null,
  );
  const [promoteTarget, setPromoteTarget] = useState<ApplicationRow | null>(null);
  const [promoteTeamTarget, setPromoteTeamTarget] = useState<ApplicationRow | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);

  const appsReqSeqRef = useRef(0);
  const appsAbortRef = useRef<AbortController | null>(null);

  const loadApps = useCallback(async () => {
    appsAbortRef.current?.abort();
    const controller = new AbortController();
    appsAbortRef.current = controller;
    const reqSeq = ++appsReqSeqRef.current;

    setLoading(true);
    setBanner(null);
    try {
      const res = await adminFetch<{
        items: ApplicationRow[];
        events?: EventSummaryRow[];
      }>('/api/admin/submissions?kind=applications&type=all&status=all', {
        signal: controller.signal,
      });
      if (controller.signal.aborted || reqSeq !== appsReqSeqRef.current) return;
      const list = Array.isArray(res?.items) ? res.items : [];
      setItems(list);
      setEventsCatalog(Array.isArray(res?.events) ? res.events : []);
      const nextNotes: Record<string, string> = {};
      const nextStatus: Record<string, ApplicationRow['status']> = {};
      for (const row of list) {
        nextNotes[row.id] = row.admin_notes || '';
        nextStatus[row.id] = row.status;
      }
      setNotesDraft(nextNotes);
      setStatusDraft(nextStatus);
    } catch (err) {
      if (
        controller.signal.aborted ||
        (err instanceof DOMException && err.name === 'AbortError') ||
        reqSeq !== appsReqSeqRef.current
      ) {
        return;
      }
      if (isPasswordResetRequiredError(err)) {
        onPasswordResetRequired();
        return;
      }
      setBanner({
        kind: 'error',
        message: err instanceof Error ? err.message : 'Unable to fetch applications.',
      });
    } finally {
      if (!controller.signal.aborted && reqSeq === appsReqSeqRef.current) {
        setLoading(false);
      }
    }
  }, [onPasswordResetRequired]);

  useEffect(() => {
    void loadApps();
    return () => {
      appsAbortRef.current?.abort();
    };
  }, [loadApps]);

  const roleAmbassadorItems = useMemo(
    () => items.filter((r) => r.type !== 'event'),
    [items],
  );
  const eventRegistrationItems = useMemo(
    () => items.filter((r) => r.type === 'event'),
    [items],
  );

  const filteredRoles = useMemo(() => {
    const q = search.trim().toLowerCase();
    return roleAmbassadorItems.filter((r) => {
      if (typeFilter !== 'all' && r.type !== typeFilter) return false;
      if (statusFilter !== 'all' && r.status !== statusFilter) return false;
      if (!q) return true;
      return JSON.stringify(r).toLowerCase().includes(q);
    });
  }, [roleAmbassadorItems, typeFilter, statusFilter, search]);

  const eventFolders = useMemo<EventFolderItem[]>(() => {
    const folders: EventFolderItem[] = [];
    const matchedIds = new Set<string>();

    const bySlug = new Map<string, EventFolderItem>();
    const byTitle = new Map<string, EventFolderItem>();

    for (const evt of eventsCatalog) {
      const folder: EventFolderItem = {
        key: `evt:${evt.slug || evt.id}`,
        eventKey: evt.slug || evt.id,
        title: evt.title,
        status: evt.status,
        dateLabel: evt.date_label,
        mode: evt.mode,
        rows: [],
      };
      folders.push(folder);
      if (evt.slug) bySlug.set(evt.slug.toLowerCase(), folder);
      if (evt.id) bySlug.set(evt.id.toLowerCase(), folder);
      byTitle.set(evt.title.trim().toLowerCase(), folder);
    }

    for (const reg of eventRegistrationItems) {
      const tId = (reg.target_id || '').trim().toLowerCase();
      const tTitle = (reg.target_title || '').trim().toLowerCase();
      const match = (tId && bySlug.get(tId)) || (tTitle && byTitle.get(tTitle));
      if (match) {
        match.rows.push(reg);
        matchedIds.add(reg.id);
      }
    }

    const legacyMap = new Map<string, EventFolderItem>();
    for (const reg of eventRegistrationItems) {
      if (matchedIds.has(reg.id)) continue;
      const rawKey = (reg.target_id || reg.target_title || 'archived-event').trim();
      const normKey = `legacy:${rawKey.toLowerCase()}`;
      let folder = legacyMap.get(normKey);
      if (!folder) {
        const metaDate =
          reg.metadata && typeof reg.metadata.eventDate === 'string'
            ? reg.metadata.eventDate
            : 'Historical Event';
        const metaMode =
          reg.metadata && typeof reg.metadata.eventMode === 'string'
            ? reg.metadata.eventMode
            : 'Archive';
        folder = {
          key: normKey,
          eventKey: (reg.target_id || '').trim() || reg.target_title,
          title: reg.target_title || rawKey,
          status: 'archived',
          dateLabel: metaDate,
          mode: metaMode,
          rows: [],
        };
        legacyMap.set(normKey, folder);
        folders.push(folder);
      }
      folder.rows.push(reg);
    }

    return folders;
  }, [eventsCatalog, eventRegistrationItems]);

  const filteredEventFolders = useMemo(() => {
    const q = folderSearch.trim().toLowerCase();
    if (!q) return eventFolders;
    return eventFolders.filter(
      (f) =>
        f.title.toLowerCase().includes(q) ||
        f.dateLabel.toLowerCase().includes(q) ||
        f.mode.toLowerCase().includes(q),
    );
  }, [eventFolders, folderSearch]);

  const selectedFolder = useMemo(
    () => eventFolders.find((f) => f.key === selectedFolderKey) || null,
    [eventFolders, selectedFolderKey],
  );

  // Immutable 1-based arrival rank (#1 = oldest created_at) within selected event folder
  const selectedQueueRankMap = useMemo(() => {
    const map = new Map<string, number>();
    if (!selectedFolder) return map;
    const chronological = [...selectedFolder.rows].sort(compareChronologicalAsc);
    chronological.forEach((row, index) => {
      map.set(row.id, index + 1);
    });
    return map;
  }, [selectedFolder]);

  const displayedFolderRows = useMemo(() => {
    if (!selectedFolder) return [];
    const q = eventRegSearch.trim().toLowerCase();
    const filtered = selectedFolder.rows.filter((r) => {
      if (eventRegStatusFilter !== 'all' && r.status !== eventRegStatusFilter) {
        return false;
      }
      if (!q) return true;
      const track =
        r.metadata && typeof r.metadata.track === 'string' ? r.metadata.track : '';
      return (
        r.applicant_name.toLowerCase().includes(q) ||
        r.applicant_email.toLowerCase().includes(q) ||
        (r.college || '').toLowerCase().includes(q) ||
        track.toLowerCase().includes(q)
      );
    });

    const sorted = [...filtered];
    if (eventSortOrder === 'oldest') {
      sorted.sort(compareChronologicalAsc);
    } else if (eventSortOrder === 'newest') {
      sorted.sort((a, b) => -compareChronologicalAsc(a, b));
    } else if (eventSortOrder === 'name_asc') {
      sorted.sort((a, b) => {
        const cmp = a.applicant_name.localeCompare(b.applicant_name, undefined, {
          sensitivity: 'base',
        });
        return cmp !== 0 ? cmp : compareChronologicalAsc(a, b);
      });
    } else if (eventSortOrder === 'status') {
      sorted.sort((a, b) => {
        const w = EVENT_STATUS_SORT_WEIGHT[a.status] - EVENT_STATUS_SORT_WEIGHT[b.status];
        return w !== 0 ? w : compareChronologicalAsc(a, b);
      });
    }
    return sorted;
  }, [selectedFolder, eventRegSearch, eventRegStatusFilter, eventSortOrder]);

  const handleSaveRow = async (
    id: string,
    overrideStatus?: ApplicationRow['status'],
  ) => {
    setBusyId(id);
    setBanner(null);
    const nextStatus = overrideStatus ?? statusDraft[id];
    try {
      await adminFetch('/api/admin/submissions', {
        method: 'PATCH',
        body: JSON.stringify({
          kind: 'application',
          id,
          status: nextStatus,
          admin_notes: notesDraft[id] ?? '',
        }),
      });
      await loadApps();
      onDataChanged();
      setBanner({
        kind: 'success',
        message: overrideStatus
          ? `Status updated to ${formatAppStatusLabel(overrideStatus)}.`
          : 'Application updated.',
      });
    } catch (err) {
      if (isPasswordResetRequiredError(err)) {
        onPasswordResetRequired();
        return;
      }
      setBanner({
        kind: 'error',
        message: err instanceof Error ? err.message : 'Update failed.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteRow = async () => {
    if (!deleteId) return;
    setBusyId(deleteId);
    try {
      await adminFetch(`/api/admin/submissions?kind=application&id=${deleteId}`, {
        method: 'DELETE',
      });
      setDeleteId(null);
      await loadApps();
      onDataChanged();
      setBanner({ kind: 'success', message: 'Record removed.' });
    } catch (err) {
      if (isPasswordResetRequiredError(err)) {
        onPasswordResetRequired();
        return;
      }
      setBanner({
        kind: 'error',
        message: err instanceof Error ? err.message : 'Delete failed.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleExportRolesCsv = async () => {
    try {
      const qs = new URLSearchParams({
        kind: 'applications',
        format: 'csv',
        type: typeFilter,
        status: statusFilter,
      });
      await downloadCsvWithCredentials(
        `/api/admin/submissions?${qs.toString()}`,
        'cnx-applications.csv',
      );
    } catch (err) {
      if (isPasswordResetRequiredError(err)) {
        onPasswordResetRequired();
        return;
      }
      setBanner({
        kind: 'error',
        message: err instanceof Error ? err.message : 'CSV export failed.',
      });
    }
  };

  const handleOpenResume = async (appId: string) => {
    setOpeningResumeId(appId);
    setBanner(null);
    try {
      const res = await getAdminResumeSignedUrl(appId);
      window.open(res.url, '_blank', 'noopener,noreferrer');
    } catch (err) {
      if (isPasswordResetRequiredError(err)) {
        onPasswordResetRequired();
        return;
      }
      setBanner({
        kind: 'error',
        message: err instanceof Error ? err.message : 'Could not open resume PDF.',
      });
    } finally {
      setOpeningResumeId(null);
    }
  };

  const handleExportEventCsv = async (folder: EventFolderItem) => {
    try {
      const qs = new URLSearchParams({
        kind: 'applications',
        format: 'csv',
        type: 'event',
        eventKey: folder.eventKey,
        eventTitle: folder.title,
        status: eventRegStatusFilter,
        sort: eventSortOrder,
      });
      const slugName =
        folder.eventKey
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-+|-+$/g, '') || 'event';
      await downloadCsvWithCredentials(
        `/api/admin/submissions?${qs.toString()}`,
        `cnx-${slugName}-registrations.csv`,
      );
    } catch (err) {
      if (isPasswordResetRequiredError(err)) {
        onPasswordResetRequired();
        return;
      }
      setBanner({
        kind: 'error',
        message: err instanceof Error ? err.message : 'Event CSV export failed.',
      });
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-white">Applications</h2>
          <p className="mt-0.5 text-xs text-[#8C8F9F]">
            Review Campus Ambassador &amp; Core Role nominations separately from per-event attendance folders.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadApps()}
          className="inline-flex shrink-0 items-center gap-2 rounded-2xl border border-white/[0.1] bg-[#191B24] px-4 py-2.5 text-xs font-semibold text-white transition hover:border-white/25"
        >
          <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
          Refresh
        </button>
      </div>

      {/* Primary Separation Tabs */}
      <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-white/[0.08] bg-[#121319] p-1.5">
        <button
          type="button"
          onClick={() => {
            setViewTab('roles');
            setSelectedFolderKey(null);
          }}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition ${
            viewTab === 'roles'
              ? 'cnx-clay-btn-primary text-white'
              : 'text-[#9A9EB0] hover:bg-white/[0.04] hover:text-white'
          }`}
        >
          <Award size={14} />
          <span>Role &amp; Ambassador Applications</span>
          <span className="rounded-full bg-black/25 px-2 py-0.5 text-[11px] tabular-nums">
            {roleAmbassadorItems.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setViewTab('events')}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition ${
            viewTab === 'events'
              ? 'cnx-clay-btn-primary text-white'
              : 'text-[#9A9EB0] hover:bg-white/[0.04] hover:text-white'
          }`}
        >
          <FolderOpen size={14} />
          <span>Event Registrations (Subfolders)</span>
          <span className="rounded-full bg-black/25 px-2 py-0.5 text-[11px] tabular-nums">
            {eventRegistrationItems.length}
          </span>
        </button>
      </div>

      {banner ? (
        <AdminNoticeBanner
          kind={banner.kind}
          message={banner.message}
          onDismiss={() => setBanner(null)}
        />
      ) : null}

      {loading ? (
        <div className="flex h-48 items-center justify-center rounded-[24px] border border-white/[0.07] bg-[#14151B]">
          <Loader2 size={22} className="animate-spin text-[#4353FF]" />
        </div>
      ) : viewTab === 'roles' ? (
        /* =====================================================================
           TAB 1: ROLE & AMBASSADOR APPLICATIONS
           ===================================================================== */
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { id: 'all', label: 'All', count: roleAmbassadorItems.length },
                {
                  id: 'ambassador',
                  label: 'Campus Ambassador',
                  count: roleAmbassadorItems.filter((r) => r.type === 'ambassador').length,
                },
                {
                  id: 'role',
                  label: 'Core Team',
                  count: roleAmbassadorItems.filter((r) => r.type === 'role').length,
                },
              ] as const
            ).map((pill) => {
              const active = typeFilter === pill.id;
              return (
                <button
                  key={pill.id}
                  type="button"
                  onClick={() => setTypeFilter(pill.id)}
                  className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition ${
                    active
                      ? 'cnx-clay-btn-primary border-transparent text-white'
                      : 'border-white/[0.08] bg-[#16171F] text-[#9A9EB0] hover:border-white/20 hover:text-white'
                  }`}
                >
                  <span>{pill.label}</span>
                  <span className="rounded-full bg-black/25 px-1.5 py-0.5 text-[10px] tabular-nums">
                    {pill.count}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
            <div className="relative md:col-span-7">
              <Search
                size={15}
                className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#6D7080]"
              />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search name, email, college, role..."
                className="w-full rounded-2xl border border-white/[0.08] bg-[#16171F] py-2.5 pl-10 pr-4 text-xs text-white placeholder-[#5F6270] outline-none focus:border-[#4353FF]/70"
              />
            </div>

            <div className="md:col-span-3">
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className={adminInputClass}
              >
                <option value="all">All Statuses</option>
                <option value="pending">Pending</option>
                <option value="reviewing">Under Review</option>
                <option value="shortlisted">Shortlisted</option>
                <option value="approved">Approved / Accepted</option>
                <option value="rejected">Rejected</option>
              </select>
            </div>

            <div className="md:col-span-2 flex justify-end">
              <button
                type="button"
                onClick={() => void handleExportRolesCsv()}
                className="inline-flex w-full items-center justify-center gap-2 rounded-2xl border border-white/[0.1] bg-[#191B24] px-3 py-2.5 text-xs font-semibold text-white transition hover:border-white/25"
              >
                <Download size={14} />
                Export CSV
              </button>
            </div>
          </div>

          {filteredRoles.length === 0 ? (
            <div className="rounded-[24px] border border-dashed border-white/[0.1] bg-[#14151B]/60 px-6 py-12 text-center text-xs text-[#8C8F9F]">
              No role or ambassador applications matched your filters.
            </div>
          ) : (
            <div className="space-y-3">
              {filteredRoles.map((app) => (
                <div
                  key={app.id}
                  className="cnx-clay-dark-soft rounded-[22px] border border-white/[0.08] p-5 space-y-4"
                >
                  <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-base font-bold text-white">
                          {app.applicant_name}
                        </h3>
                        <span className="rounded-full border border-[#4353FF]/35 bg-[#4353FF]/15 px-2.5 py-0.5 text-[11px] font-semibold uppercase text-[#A0AAFF]">
                          {app.type === 'role' ? 'Core Team' : app.type}
                        </span>
                        <span
                          className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${getStatusBadgeClass(
                            app.status,
                          )}`}
                        >
                          {formatAppStatusLabel(app.status)}
                        </span>
                        <span className="rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-0.5 text-[11px] font-medium text-[#C2C4D1]">
                          {app.target_title}
                        </span>
                      </div>
                      <p className="text-xs text-[#9C9FAD]">
                        {app.applicant_email}
                        {app.phone ? ` · ${app.phone}` : ''}
                        {app.college ? ` · ${app.college}` : ''}
                      </p>
                      <p className="text-[11px] text-[#707384]">
                        Submitted {formatAdminTimestamp(app.created_at)}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {app.has_resume ? (
                        <button
                          type="button"
                          disabled={openingResumeId === app.id}
                          onClick={() => void handleOpenResume(app.id)}
                          title={app.resume_filename || 'View uploaded resume PDF'}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-[#4353FF]/35 bg-[#4353FF]/15 px-3 py-1.5 text-xs font-semibold text-[#A5B4FC] transition hover:bg-[#4353FF]/25 hover:text-white disabled:opacity-50"
                        >
                          {openingResumeId === app.id ? (
                            <Loader2 size={13} className="animate-spin" />
                          ) : (
                            <FileText size={13} />
                          )}
                          <span>View Resume (PDF)</span>
                        </button>
                      ) : null}

                      {app.portfolio_url ? (
                        <a
                          href={app.portfolio_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded-xl border border-white/[0.1] bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-[#C8CAD6] hover:text-white"
                        >
                          Profile / Link
                          <ExternalLink size={12} />
                        </a>
                      ) : null}

                      {app.type === 'ambassador' && app.status !== 'approved' ? (
                        <button
                          type="button"
                          onClick={() => setPromoteTarget(app)}
                          className="cnx-clay-btn-primary inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold"
                        >
                          <Award size={13} />
                          Promote to Active Ambassador
                        </button>
                      ) : null}

                      {app.type === 'role' && app.status !== 'approved' ? (
                        <button
                          type="button"
                          onClick={() => setPromoteTeamTarget(app)}
                          className="cnx-clay-btn-primary inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold"
                        >
                          <Users size={13} />
                          Promote to Core Team
                        </button>
                      ) : null}
                    </div>
                  </div>

                  {app.message ? (
                    <p className="rounded-2xl border border-white/[0.06] bg-[#111218] px-4 py-3 text-xs leading-relaxed text-[#D0D2DE]">
                      {app.message}
                    </p>
                  ) : null}

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-12 sm:items-end">
                    <div className="sm:col-span-3">
                      <label className="mb-1 block text-[11px] font-semibold uppercase tracking-[0.08em] text-[#8E91A2]">
                        Review Status
                      </label>
                      <select
                        value={statusDraft[app.id] ?? app.status}
                        onChange={(e) =>
                          setStatusDraft((prev) => ({
                            ...prev,
                            [app.id]: e.target.value as ApplicationRow['status'],
                          }))
                        }
                        className={adminInputClass}
                      >
                        <option value="pending">Pending</option>
                        <option value="reviewing">Under Review</option>
                        <option value="shortlisted">Shortlisted</option>
                        <option value="approved">Approved / Accepted</option>
                        <option value="rejected">Rejected</option>
                      </select>
                    </div>

                    <div className="sm:col-span-6">
                      <label className="mb-1 block text-[11px] font-semibold uppercase tracking-[0.08em] text-[#8E91A2]">
                        Internal Admin Notes
                      </label>
                      <input
                        type="text"
                        value={notesDraft[app.id] ?? ''}
                        onChange={(e) =>
                          setNotesDraft((prev) => ({ ...prev, [app.id]: e.target.value }))
                        }
                        placeholder="Private reviewer notes..."
                        className={adminInputClass}
                      />
                    </div>

                    <div className="flex items-center justify-end gap-2 sm:col-span-3">
                      <button
                        type="button"
                        disabled={busyId === app.id}
                        onClick={() => void handleSaveRow(app.id)}
                        className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-[#4353FF]/45 bg-[#4353FF]/20 px-3 py-2.5 text-xs font-semibold text-white transition hover:bg-[#4353FF]/35 disabled:opacity-50"
                      >
                        {busyId === app.id ? (
                          <Loader2 size={13} className="animate-spin" />
                        ) : null}
                        Save
                      </button>
                      <button
                        type="button"
                        aria-label="Delete application"
                        onClick={() => setDeleteId(app.id)}
                        className="rounded-xl border border-white/[0.08] bg-white/[0.03] p-2.5 text-[#9093A4] hover:border-rose-500/40 hover:text-rose-300"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : !selectedFolder ? (
        /* =====================================================================
           TAB 2A: EVENT REGISTRATION SUBFOLDERS DIRECTORY
           ===================================================================== */
        <div className="space-y-4">
          <div className="relative max-w-md">
            <Search
              size={15}
              className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#6D7080]"
            />
            <input
              type="search"
              value={folderSearch}
              onChange={(e) => setFolderSearch(e.target.value)}
              placeholder="Search event folders..."
              className="w-full rounded-2xl border border-white/[0.08] bg-[#16171F] py-2.5 pl-10 pr-4 text-xs text-white placeholder-[#5F6270] outline-none focus:border-[#4353FF]/70"
            />
          </div>

          {filteredEventFolders.length === 0 ? (
            <div className="rounded-[24px] border border-dashed border-white/[0.1] bg-[#14151B]/60 px-6 py-12 text-center text-xs text-[#8C8F9F]">
              No event folders found. Create an event in Events Manager or wait for registrations.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
              {filteredEventFolders.map((folder) => {
                const pendingCount = folder.rows.filter((r) => r.status === 'pending').length;
                const approvedCount = folder.rows.filter((r) => r.status === 'approved').length;
                const rejectedCount = folder.rows.filter((r) => r.status === 'rejected').length;

                return (
                  <button
                    key={folder.key}
                    type="button"
                    onClick={() => {
                      setSelectedFolderKey(folder.key);
                      setEventRegSearch('');
                      setEventRegStatusFilter('all');
                      setEventSortOrder('oldest');
                    }}
                    className="cnx-clay-dark-soft group flex flex-col justify-between gap-4 rounded-[22px] border border-white/[0.08] p-5 text-left transition hover:border-[#4353FF]/45"
                  >
                    <div className="flex w-full items-start justify-between gap-3">
                      <div className="flex items-start gap-3 min-w-0">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/[0.1] bg-[#191C28] text-[#7D8EFF] group-hover:border-[#4353FF]/40 group-hover:text-white transition-colors">
                          <Folder size={18} />
                        </div>
                        <div className="min-w-0">
                          <h3 className="truncate text-sm font-bold text-white group-hover:text-[#9EA8FF] transition-colors">
                            {folder.title}
                          </h3>
                          <p className="mt-0.5 text-[11px] text-[#8E92A4]">
                            {folder.dateLabel} · {folder.mode}
                          </p>
                        </div>
                      </div>

                      <span
                        className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.06em] ${
                          folder.status === 'upcoming'
                            ? 'border-[#4353FF]/40 bg-[#4353FF]/18 text-[#A0AAFF]'
                            : folder.status === 'completed'
                              ? 'border-amber-400/30 bg-amber-500/12 text-amber-300'
                              : 'border-white/10 bg-white/[0.05] text-[#9A9EB0]'
                        }`}
                      >
                        {folder.status}
                      </span>
                    </div>

                    <div className="flex w-full flex-wrap items-center justify-between gap-2 border-t border-white/[0.07] pt-3 text-[11px]">
                      <div className="flex flex-wrap items-center gap-2 text-[#B4B6C4]">
                        <span className="font-bold text-white tabular-nums">
                          {folder.rows.length} Registered
                        </span>
                        {folder.rows.length > 0 ? (
                          <>
                            <span className="text-white/25">·</span>
                            <span className="text-amber-300">{pendingCount} Pending</span>
                            <span className="text-emerald-300">{approvedCount} Approved</span>
                            {rejectedCount > 0 ? (
                              <span className="text-rose-300">{rejectedCount} Rejected</span>
                            ) : null}
                          </>
                        ) : null}
                      </div>

                      <span className="font-semibold text-[#7D8EFF] group-hover:translate-x-0.5 transition-transform">
                        Open Subfolder →
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        /* =====================================================================
           TAB 2B: INSIDE EVENT SUBFOLDER (CHRONOLOGICAL #1 QUEUE + SORTING)
           ===================================================================== */
        <div className="space-y-4">
          <div className="cnx-clay-dark-soft flex flex-col gap-4 rounded-[22px] border border-white/[0.08] p-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1.5 min-w-0">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => setSelectedFolderKey(null)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-white/[0.1] bg-white/[0.04] px-3 py-1.5 font-semibold text-[#D6D8E4] hover:border-white/25 hover:text-white transition"
                >
                  <ArrowLeft size={13} />
                  All Event Folders
                </button>
                <span className="text-[#6E7284]">/</span>
                <span className="text-[#9CA0B2]">Event Registrations</span>
                <span className="text-[#6E7284]">/</span>
                <span className="font-semibold text-white truncate">
                  {selectedFolder.title}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <span className="text-xs text-[#9CA0B2]">
                  {selectedFolder.dateLabel} · {selectedFolder.mode}
                </span>
                <span className="rounded-full border border-[#4353FF]/35 bg-[#4353FF]/15 px-2.5 py-0.5 text-[11px] font-semibold text-[#A0AAFF] tabular-nums">
                  {selectedFolder.rows.length} Total Registrants
                </span>
              </div>
            </div>

            <button
              type="button"
              disabled={selectedFolder.rows.length === 0}
              onClick={() => void handleExportEventCsv(selectedFolder)}
              className="cnx-clay-btn-primary inline-flex shrink-0 items-center gap-2 rounded-2xl px-4 py-2.5 text-xs font-semibold disabled:opacity-45"
            >
              <Download size={14} />
              Export Event CSV
            </button>
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
            <div className="relative md:col-span-5">
              <Search
                size={15}
                className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#6D7080]"
              />
              <input
                type="search"
                value={eventRegSearch}
                onChange={(e) => setEventRegSearch(e.target.value)}
                placeholder="Search attendee name, email, college, track..."
                className="w-full rounded-2xl border border-white/[0.08] bg-[#16171F] py-2.5 pl-10 pr-4 text-xs text-white placeholder-[#5F6270] outline-none focus:border-[#4353FF]/70"
              />
            </div>

            <div className="md:col-span-3">
              <select
                value={eventRegStatusFilter}
                onChange={(e) => setEventRegStatusFilter(e.target.value)}
                className={adminInputClass}
              >
                <option value="all">All Statuses</option>
                <option value="pending">Pending</option>
                <option value="reviewing">Under Review</option>
                <option value="shortlisted">Shortlisted</option>
                <option value="approved">Approved / Accepted</option>
                <option value="rejected">Rejected</option>
              </select>
            </div>

            <div className="md:col-span-4">
              <div className="flex items-center gap-2">
                <ArrowUpDown size={14} className="shrink-0 text-[#7D8EFF]" />
                <select
                  aria-label="Sort registrations"
                  value={eventSortOrder}
                  onChange={(e) => setEventSortOrder(e.target.value as EventSortOrder)}
                  className={adminInputClass}
                >
                  <option value="oldest">First Come (Oldest #1 first)</option>
                  <option value="newest">Latest First (Newest first)</option>
                  <option value="name_asc">Name (A–Z)</option>
                  <option value="status">Status (Pending → Approved → Rejected)</option>
                </select>
              </div>
            </div>
          </div>

          {selectedFolder.rows.length === 0 ? (
            <div className="rounded-[24px] border border-dashed border-white/[0.1] bg-[#14151B]/60 px-6 py-14 text-center space-y-1.5">
              <p className="text-sm font-semibold text-white">
                No registrations yet for {selectedFolder.title}
              </p>
              <p className="text-xs text-[#8C8F9F]">
                New seat sign-ups will automatically appear here in chronological order (#1, #2, #3...).
              </p>
            </div>
          ) : displayedFolderRows.length === 0 ? (
            <div className="rounded-[24px] border border-dashed border-white/[0.1] bg-[#14151B]/60 px-6 py-12 text-center text-xs text-[#8C8F9F]">
              No registrants matched your filter in this event folder.
            </div>
          ) : (
            <div className="space-y-3">
              {displayedFolderRows.map((reg) => {
                const queueRank = selectedQueueRankMap.get(reg.id) ?? 0;
                const trackLabel =
                  reg.metadata && typeof reg.metadata.track === 'string'
                    ? reg.metadata.track
                    : '';

                return (
                  <div
                    key={reg.id}
                    className="cnx-clay-dark-soft rounded-[22px] border border-white/[0.08] p-5 space-y-4"
                  >
                    <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                      <div className="flex items-start gap-3.5 min-w-0">
                        <div
                          title={`Chronological queue position #${queueRank}`}
                          className={`flex h-9 min-w-[2.4rem] px-2 shrink-0 items-center justify-center rounded-xl border text-xs font-extrabold tabular-nums ${
                            queueRank === 1
                              ? 'border-[#4353FF]/60 bg-[#4353FF]/25 text-white shadow-[0_0_16px_-4px_rgba(67,83,255,0.65)]'
                              : 'border-white/[0.12] bg-[#191C26] text-[#C8CBE0]'
                          }`}
                        >
                          #{queueRank}
                        </div>

                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="text-base font-bold text-white">
                              {reg.applicant_name}
                            </h3>
                            <span
                              className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${getStatusBadgeClass(
                                reg.status,
                              )}`}
                            >
                              {formatAppStatusLabel(reg.status)}
                            </span>
                            {trackLabel ? (
                              <span className="rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-0.5 text-[11px] font-medium text-[#C2C4D1]">
                                {trackLabel}
                              </span>
                            ) : null}
                          </div>
                          <p className="text-xs text-[#9C9FAD]">
                            {reg.applicant_email}
                            {reg.phone ? ` · ${reg.phone}` : ''}
                            {reg.college ? ` · ${reg.college}` : ''}
                          </p>
                          <p className="text-[11px] text-[#707384]">
                            Registered {formatAdminTimestamp(reg.created_at)}
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          disabled={busyId === reg.id || reg.status === 'approved'}
                          onClick={() => void handleSaveRow(reg.id, 'approved')}
                          className="inline-flex items-center gap-1 rounded-xl border border-emerald-400/30 bg-emerald-500/15 px-3 py-1.5 text-xs font-semibold text-emerald-200 transition hover:bg-emerald-500/25 disabled:opacity-40"
                        >
                          <Check size={12} />
                          Approve
                        </button>
                        <button
                          type="button"
                          disabled={busyId === reg.id || reg.status === 'pending'}
                          onClick={() => void handleSaveRow(reg.id, 'pending')}
                          className="rounded-xl border border-amber-400/25 bg-amber-500/10 px-3 py-1.5 text-xs font-semibold text-amber-200 transition hover:bg-amber-500/20 disabled:opacity-40"
                        >
                          Pending
                        </button>
                        <button
                          type="button"
                          disabled={busyId === reg.id || reg.status === 'rejected'}
                          onClick={() => void handleSaveRow(reg.id, 'rejected')}
                          className="rounded-xl border border-rose-400/25 bg-rose-500/10 px-3 py-1.5 text-xs font-semibold text-rose-200 transition hover:bg-rose-500/20 disabled:opacity-40"
                        >
                          Reject
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-12 sm:items-end">
                      <div className="sm:col-span-3">
                        <label className="mb-1 block text-[11px] font-semibold uppercase tracking-[0.08em] text-[#8E91A2]">
                          Status
                        </label>
                        <select
                          value={statusDraft[reg.id] ?? reg.status}
                          onChange={(e) =>
                            setStatusDraft((prev) => ({
                              ...prev,
                              [reg.id]: e.target.value as ApplicationRow['status'],
                            }))
                          }
                          className={adminInputClass}
                        >
                          <option value="pending">Pending</option>
                          <option value="reviewing">Under Review</option>
                          <option value="shortlisted">Shortlisted</option>
                          <option value="approved">Approved / Accepted</option>
                          <option value="rejected">Rejected</option>
                        </select>
                      </div>

                      <div className="sm:col-span-6">
                        <label className="mb-1 block text-[11px] font-semibold uppercase tracking-[0.08em] text-[#8E91A2]">
                          Internal Notes
                        </label>
                        <input
                          type="text"
                          value={notesDraft[reg.id] ?? ''}
                          onChange={(e) =>
                            setNotesDraft((prev) => ({ ...prev, [reg.id]: e.target.value }))
                          }
                          placeholder="Check-in, waitlist, or reviewer notes..."
                          className={adminInputClass}
                        />
                      </div>

                      <div className="flex items-center justify-end gap-2 sm:col-span-3">
                        <button
                          type="button"
                          disabled={busyId === reg.id}
                          onClick={() => void handleSaveRow(reg.id)}
                          className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-[#4353FF]/45 bg-[#4353FF]/20 px-3 py-2.5 text-xs font-semibold text-white transition hover:bg-[#4353FF]/35 disabled:opacity-50"
                        >
                          {busyId === reg.id ? (
                            <Loader2 size={13} className="animate-spin" />
                          ) : null}
                          Save
                        </button>
                        <button
                          type="button"
                          aria-label="Delete registration"
                          onClick={() => setDeleteId(reg.id)}
                          className="rounded-xl border border-white/[0.08] bg-white/[0.03] p-2.5 text-[#9093A4] hover:border-rose-500/40 hover:text-rose-300"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      <AdminModalDialog
        open={Boolean(promoteTarget)}
        bodyLayout="flex"
        onClose={() => setPromoteTarget(null)}
        title="Promote to Active Ambassador"
        subtitle="Creates a published profile on /campus-ambassadors and approves this application."
        maxWidthClass="max-w-lg"
      >
        {promoteTarget ? (
          <PromoteAmbassadorModalBody
            application={promoteTarget}
            onCancel={() => setPromoteTarget(null)}
            onPasswordResetRequired={onPasswordResetRequired}
            onPromoted={async () => {
              setPromoteTarget(null);
              await loadApps();
              onDataChanged();
              setBanner({
                kind: 'success',
                message: `${promoteTarget.applicant_name} promoted to Active Ambassador.`,
              });
            }}
          />
        ) : null}
      </AdminModalDialog>

      <AdminModalDialog
        open={Boolean(promoteTeamTarget)}
        bodyLayout="flex"
        onClose={() => setPromoteTeamTarget(null)}
        title="Promote to Core Team"
        subtitle="Creates a published member in the Our Team carousel and approves this application."
        maxWidthClass="max-w-lg"
      >
        {promoteTeamTarget ? (
          <PromoteCoreTeamModalBody
            application={promoteTeamTarget}
            onCancel={() => setPromoteTeamTarget(null)}
            onPasswordResetRequired={onPasswordResetRequired}
            onPromoted={async () => {
              setPromoteTeamTarget(null);
              await loadApps();
              onDataChanged();
              setBanner({
                kind: 'success',
                message: `${promoteTeamTarget.applicant_name} promoted to Core Team.`,
              });
            }}
          />
        ) : null}
      </AdminModalDialog>

      <AdminModalDialog
        open={Boolean(deleteId)}
        onClose={() => setDeleteId(null)}
        title="Delete Application"
        maxWidthClass="max-w-md"
      >
        <div className="space-y-4">
          <p className="text-sm text-[#C2C4D1]">
            Permanently remove this application record from the database?
          </p>
          <div className="flex justify-end gap-3">
            <button
              type="button"
              onClick={() => setDeleteId(null)}
              className="rounded-xl border border-white/[0.1] px-4 py-2 text-xs font-semibold text-[#C2C4D1]"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => void handleDeleteRow()}
              className="rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-500"
            >
              Delete
            </button>
          </div>
        </div>
      </AdminModalDialog>
    </div>
  );
};

const PromoteAmbassadorModalBody: React.FC<{
  application: ApplicationRow;
  onCancel: () => void;
  onPasswordResetRequired: () => void;
  onPromoted: () => Promise<void>;
}> = ({ application, onCancel, onPasswordResetRequired, onPromoted }) => {
  const collegeParts = (application.college || '').split(',').map((s) => s.trim());
  const [shortCollege, setShortCollege] = useState(collegeParts[0] || '');
  const [city, setCity] = useState(collegeParts[1] || 'India');
  const [cohort, setCohort] = useState('2027 Cohort');
  const [focus, setFocus] = useState(
    (application.message || '').trim().slice(0, 120) ||
      'Campus Chapter Lead & Technical Community',
  );
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      await adminFetch('/api/admin/submissions', {
        method: 'PATCH',
        body: JSON.stringify({
          kind: 'promote-ambassador',
          applicationId: application.id,
          short_college: shortCollege.trim() || undefined,
          city: city.trim() || undefined,
          cohort: cohort.trim() || undefined,
          focus: focus.trim() || undefined,
        }),
      });
      await onPromoted();
    } catch (err) {
      if (isPasswordResetRequiredError(err)) {
        onPasswordResetRequired();
        return;
      }
      setError(err instanceof Error ? err.message : 'Promotion failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AdminModalForm
      onSubmit={handleSubmit}
      footer={
        <div className="flex justify-end gap-3">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-xl border border-white/[0.1] px-4 py-2 text-xs font-semibold text-[#C2C4D1]"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="cnx-clay-btn-primary inline-flex items-center gap-2 rounded-xl px-5 py-2 text-xs font-semibold"
          >
            {submitting ? <Loader2 size={14} className="animate-spin" /> : null}
            Confirm Promotion
          </button>
        </div>
      }
    >
      {error ? <AdminNoticeBanner kind="error" message={error} /> : null}
      <div className="rounded-2xl border border-white/[0.08] bg-[#14151C] p-3.5 text-xs">
        <p className="font-semibold text-white">{application.applicant_name}</p>
        <p className="mt-0.5 text-[#8C8F9F]">{application.college || 'Campus Lead'}</p>
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <AdminField label="Short College Badge" required>
          <input
            type="text"
            required
            value={shortCollege}
            onChange={(e) => setShortCollege(e.target.value)}
            className={adminInputClass}
          />
        </AdminField>
        <AdminField label="City" required>
          <input
            type="text"
            required
            value={city}
            onChange={(e) => setCity(e.target.value)}
            className={adminInputClass}
          />
        </AdminField>
      </div>
      <AdminField label="Cohort" required>
        <input
          type="text"
          required
          value={cohort}
          onChange={(e) => setCohort(e.target.value)}
          className={adminInputClass}
        />
      </AdminField>
      <AdminField label="Focus Summary" required>
        <input
          type="text"
          required
          value={focus}
          onChange={(e) => setFocus(e.target.value)}
          className={adminInputClass}
        />
      </AdminField>
    </AdminModalForm>
  );
};

const PromoteCoreTeamModalBody: React.FC<{
  application: ApplicationRow;
  onCancel: () => void;
  onPasswordResetRequired: () => void;
  onPromoted: () => Promise<void>;
}> = ({ application, onCancel, onPasswordResetRequired, onPromoted }) => {
  const [roleTitle, setRoleTitle] = useState(
    application.target_title || 'Core Team Member',
  );
  const [department, setDepartment] = useState('Core Team');
  const [college, setCollege] = useState(application.college || '');
  const [bio, setBio] = useState(
    (application.message || '').trim().slice(0, 320),
  );
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      await adminFetch('/api/admin/submissions', {
        method: 'PATCH',
        body: JSON.stringify({
          kind: 'promote-core-team',
          applicationId: application.id,
          role_title: roleTitle.trim() || undefined,
          department: department.trim() || undefined,
          college: college.trim() || undefined,
          bio: bio.trim() || undefined,
        }),
      });
      await onPromoted();
    } catch (err) {
      if (isPasswordResetRequiredError(err)) {
        onPasswordResetRequired();
        return;
      }
      setError(err instanceof Error ? err.message : 'Core Team promotion failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AdminModalForm
      onSubmit={handleSubmit}
      footer={
        <div className="flex justify-end gap-3">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-xl border border-white/[0.1] px-4 py-2 text-xs font-semibold text-[#C2C4D1]"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="cnx-clay-btn-primary inline-flex items-center gap-2 rounded-xl px-5 py-2 text-xs font-semibold"
          >
            {submitting ? <Loader2 size={14} className="animate-spin" /> : null}
            Confirm Core Team Promotion
          </button>
        </div>
      }
    >
      {error ? <AdminNoticeBanner kind="error" message={error} /> : null}
      <div className="rounded-2xl border border-white/[0.08] bg-[#14151C] p-3.5 text-xs">
        <p className="font-semibold text-white">{application.applicant_name}</p>
        <p className="mt-0.5 text-[#8C8F9F]">{application.applicant_email}</p>
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <AdminField label="Role Title" required>
          <input
            type="text"
            required
            value={roleTitle}
            onChange={(e) => setRoleTitle(e.target.value)}
            className={adminInputClass}
          />
        </AdminField>
        <AdminField label="Department" required>
          <input
            type="text"
            required
            value={department}
            onChange={(e) => setDepartment(e.target.value)}
            className={adminInputClass}
          />
        </AdminField>
      </div>
      <AdminField label="College / Hub">
        <input
          type="text"
          value={college}
          onChange={(e) => setCollege(e.target.value)}
          placeholder="College or university"
          className={adminInputClass}
        />
      </AdminField>
      <AdminField label="Short Bio">
        <textarea
          rows={3}
          value={bio}
          onChange={(e) => setBio(e.target.value)}
          placeholder="Core engineering or community focus..."
          className={adminInputClass}
        />
      </AdminField>
    </AdminModalForm>
  );
};

export const InquiriesPanel: React.FC<{
  onPasswordResetRequired: () => void;
  onDataChanged: () => void;
}> = ({ onPasswordResetRequired, onDataChanged }) => {
  const [items, setItems] = useState<InquiryRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [sectionFilter, setSectionFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [statusDraft, setStatusDraft] = useState<Record<string, InquiryRow['status']>>(
    {},
  );
  const [notesDraft, setNotesDraft] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ kind: 'error' | 'success'; message: string } | null>(
    null,
  );

  const inqReqSeqRef = useRef(0);
  const inqAbortRef = useRef<AbortController | null>(null);

  const loadInquiries = useCallback(async () => {
    inqAbortRef.current?.abort();
    const controller = new AbortController();
    inqAbortRef.current = controller;
    const reqSeq = ++inqReqSeqRef.current;

    setLoading(true);
    setBanner(null);
    try {
      const qs = new URLSearchParams({
        kind: 'inquiries',
        status: statusFilter,
        type: sectionFilter,
      });
      const res = await adminFetch<{ items: InquiryRow[] }>(
        `/api/admin/submissions?${qs.toString()}`,
        { signal: controller.signal },
      );
      if (controller.signal.aborted || reqSeq !== inqReqSeqRef.current) return;
      const list = Array.isArray(res?.items) ? res.items : [];
      setItems(list);
      const nextS: Record<string, InquiryRow['status']> = {};
      const nextN: Record<string, string> = {};
      for (const row of list) {
        nextS[row.id] = row.status;
        nextN[row.id] = row.admin_notes || '';
      }
      setStatusDraft(nextS);
      setNotesDraft(nextN);
    } catch (err) {
      if (
        controller.signal.aborted ||
        (err instanceof DOMException && err.name === 'AbortError') ||
        reqSeq !== inqReqSeqRef.current
      ) {
        return;
      }
      if (isPasswordResetRequiredError(err)) {
        onPasswordResetRequired();
        return;
      }
      setBanner({
        kind: 'error',
        message: err instanceof Error ? err.message : 'Unable to load inquiries.',
      });
    } finally {
      if (!controller.signal.aborted && reqSeq === inqReqSeqRef.current) {
        setLoading(false);
      }
    }
  }, [sectionFilter, statusFilter, onPasswordResetRequired]);

  useEffect(() => {
    void loadInquiries();
    return () => {
      inqAbortRef.current?.abort();
    };
  }, [loadInquiries]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return items;
    return items.filter((r) => JSON.stringify(r).toLowerCase().includes(q));
  }, [items, search]);

  const handleSave = async (id: string) => {
    setBusyId(id);
    setBanner(null);
    try {
      await adminFetch('/api/admin/submissions', {
        method: 'PATCH',
        body: JSON.stringify({
          kind: 'inquiry',
          id,
          status: statusDraft[id],
          admin_notes: notesDraft[id] ?? '',
        }),
      });
      await loadInquiries();
      onDataChanged();
      setBanner({ kind: 'success', message: 'Inquiry updated.' });
    } catch (err) {
      if (isPasswordResetRequiredError(err)) {
        onPasswordResetRequired();
        return;
      }
      setBanner({
        kind: 'error',
        message: err instanceof Error ? err.message : 'Unable to save inquiry.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async () => {
    if (!deleteId) return;
    setBusyId(deleteId);
    try {
      await adminFetch(`/api/admin/submissions?kind=inquiry&id=${deleteId}`, {
        method: 'DELETE',
      });
      setDeleteId(null);
      await loadInquiries();
      onDataChanged();
      setBanner({ kind: 'success', message: 'Inquiry deleted.' });
    } catch (err) {
      if (isPasswordResetRequiredError(err)) {
        onPasswordResetRequired();
        return;
      }
      setBanner({
        kind: 'error',
        message: err instanceof Error ? err.message : 'Delete failed.',
      });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-white">
            Section Inquiries & Consultations
          </h2>
          <p className="mt-0.5 text-xs text-[#8C8F9F]">
            Track partnership leads, homepage contact messages, and engineering consultations.
          </p>
        </div>

        <button
          type="button"
          onClick={() =>
            void downloadCsvWithCredentials(
              `/api/admin/submissions?kind=inquiries&format=csv&status=${statusFilter}&type=${sectionFilter}`,
              'cnx-inquiries.csv',
            ).catch((err) => {
              if (isPasswordResetRequiredError(err)) {
                onPasswordResetRequired();
                return;
              }
              setBanner({
                kind: 'error',
                message: err instanceof Error ? err.message : 'CSV export failed.',
              });
            })
          }
          className="inline-flex shrink-0 items-center gap-2 rounded-2xl border border-white/[0.1] bg-[#191B24] px-4 py-2.5 text-xs font-semibold text-white transition hover:border-white/25"
        >
          <Download size={14} />
          Export CSV
        </button>
      </div>

      {banner ? (
        <AdminNoticeBanner
          kind={banner.kind}
          message={banner.message}
          onDismiss={() => setBanner(null)}
        />
      ) : null}

      <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
        <div className="relative md:col-span-2">
          <Search
            size={15}
            className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#6D7080]"
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, organization, topic, email..."
            className="w-full rounded-2xl border border-white/[0.08] bg-[#16171F] py-2.5 pl-10 pr-4 text-xs text-white placeholder-[#5F6270] outline-none focus:border-[#4353FF]/70"
          />
        </div>

        <select
          value={sectionFilter}
          onChange={(e) => setSectionFilter(e.target.value)}
          className={adminInputClass}
        >
          <option value="all">All Sources</option>
          <option value="contact">Homepage Contact</option>
          <option value="services_consultation">Services Consultation</option>
          <option value="partner">Partner</option>
          <option value="other">Other</option>
        </select>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className={adminInputClass}
        >
          <option value="all">All Statuses</option>
          <option value="new">New</option>
          <option value="contacted">Contacted</option>
          <option value="scheduled">Scheduled</option>
          <option value="closed">Closed</option>
        </select>
      </div>

      {loading ? (
        <div className="flex h-48 items-center justify-center rounded-[24px] border border-white/[0.07] bg-[#14151B]">
          <Loader2 size={22} className="animate-spin text-[#4353FF]" />
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-[24px] border border-dashed border-white/[0.1] bg-[#14151B]/60 px-6 py-12 text-center text-xs text-[#8C8F9F]">
          No inquiries matched your filters.
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((inq) => (
            <div
              key={inq.id}
              className="cnx-clay-dark-soft rounded-[22px] border border-white/[0.08] p-5 space-y-3.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-base font-bold text-white">{inq.name}</h3>
                    <span className="rounded-full border border-[#4353FF]/35 bg-[#4353FF]/15 px-2.5 py-0.5 text-[11px] font-semibold text-[#A0AAFF]">
                      {inq.source_section.replace(/_/g, ' ')}
                    </span>
                    {inq.topic ? (
                      <span className="rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-0.5 text-[11px] text-[#D0D2DE]">
                        {inq.topic}
                      </span>
                    ) : null}
                  </div>
                  <p className="mt-0.5 text-xs text-[#9C9FAD]">
                    {inq.email}
                    {inq.organization ? ` · ${inq.organization}` : ''}
                  </p>
                </div>
                <span className="text-[11px] text-[#707384]">
                  {formatAdminTimestamp(inq.created_at)}
                </span>
              </div>

              <p className="rounded-2xl border border-white/[0.06] bg-[#111218] px-4 py-3 text-xs leading-relaxed text-[#D0D2DE]">
                <MessageSquare
                  size={13}
                  className="mr-2 inline-block text-[#7D8091]"
                />
                {inq.message}
              </p>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-12 sm:items-end">
                <div className="sm:col-span-3">
                  <label className="mb-1 block text-[11px] font-semibold uppercase tracking-[0.08em] text-[#8E91A2]">
                    Lead Status
                  </label>
                  <select
                    value={statusDraft[inq.id] ?? inq.status}
                    onChange={(e) =>
                      setStatusDraft((prev) => ({
                        ...prev,
                        [inq.id]: e.target.value as InquiryRow['status'],
                      }))
                    }
                    className={adminInputClass}
                  >
                    <option value="new">New</option>
                    <option value="contacted">Contacted</option>
                    <option value="scheduled">Scheduled</option>
                    <option value="closed">Closed</option>
                  </select>
                </div>

                <div className="sm:col-span-6">
                  <label className="mb-1 block text-[11px] font-semibold uppercase tracking-[0.08em] text-[#8E91A2]">
                    Internal Follow-up Notes
                  </label>
                  <input
                    type="text"
                    value={notesDraft[inq.id] ?? ''}
                    onChange={(e) =>
                      setNotesDraft((prev) => ({ ...prev, [inq.id]: e.target.value }))
                    }
                    placeholder="Call outcome or follow-up plan..."
                    className={adminInputClass}
                  />
                </div>

                <div className="flex items-center gap-2 sm:col-span-3">
                  <button
                    type="button"
                    disabled={busyId === inq.id}
                    onClick={() => void handleSave(inq.id)}
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-[#4353FF]/45 bg-[#4353FF]/20 px-3 py-2.5 text-xs font-semibold text-white transition hover:bg-[#4353FF]/35 disabled:opacity-50"
                  >
                    {busyId === inq.id ? (
                      <Loader2 size={13} className="animate-spin" />
                    ) : null}
                    Save
                  </button>
                  <button
                    type="button"
                    aria-label="Delete inquiry"
                    onClick={() => setDeleteId(inq.id)}
                    className="rounded-xl border border-white/[0.08] bg-white/[0.03] p-2.5 text-[#9093A4] hover:border-rose-500/40 hover:text-rose-300"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <AdminModalDialog
        open={Boolean(deleteId)}
        onClose={() => setDeleteId(null)}
        title="Delete Inquiry"
        maxWidthClass="max-w-md"
      >
        <div className="space-y-4">
          <p className="text-sm text-[#C2C4D1]">
            Permanently remove this inquiry record?
          </p>
          <div className="flex justify-end gap-3">
            <button
              type="button"
              onClick={() => setDeleteId(null)}
              className="rounded-xl border border-white/[0.1] px-4 py-2 text-xs font-semibold text-[#C2C4D1]"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => void handleDelete()}
              className="rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-500"
            >
              Delete
            </button>
          </div>
        </div>
      </AdminModalDialog>
    </div>
  );
};

export const RolesAccessPanel: React.FC<{
  onPasswordResetRequired: () => void;
}> = ({ onPasswordResetRequired }) => {
  const [users, setUsers] = useState<RoleDirectoryUser[]>([]);
  const [auditLogs, setAuditLogs] = useState<RoleAuditRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState<{ kind: 'error' | 'success'; message: string } | null>(
    null,
  );

  const [createOpen, setCreateOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newTempPass, setNewTempPass] = useState('');
  const [creating, setCreating] = useState(false);

  const [resetTarget, setResetTarget] = useState<RoleDirectoryUser | null>(null);
  const [resetTempPass, setResetTempPass] = useState('');
  const [resetting, setResetting] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<RoleDirectoryUser | null>(null);

  const [issuedCredentials, setIssuedCredentials] = useState<{
    name: string;
    password: string;
    note: string;
  } | null>(null);
  const [copiedCred, setCopiedCred] = useState(false);

  const rolesReqSeqRef = useRef(0);
  const rolesAbortRef = useRef<AbortController | null>(null);

  const loadDirectory = useCallback(async () => {
    rolesAbortRef.current?.abort();
    const controller = new AbortController();
    rolesAbortRef.current = controller;
    const reqSeq = ++rolesReqSeqRef.current;

    setLoading(true);
    try {
      const res = await adminFetch<{
        users: RoleDirectoryUser[];
        auditLogs: RoleAuditRow[];
      }>('/api/admin/roles', { signal: controller.signal });
      if (controller.signal.aborted || reqSeq !== rolesReqSeqRef.current) return;
      setUsers(Array.isArray(res?.users) ? res.users : []);
      setAuditLogs(Array.isArray(res?.auditLogs) ? res.auditLogs : []);
    } catch (err) {
      if (
        controller.signal.aborted ||
        (err instanceof DOMException && err.name === 'AbortError') ||
        reqSeq !== rolesReqSeqRef.current
      ) {
        return;
      }
      if (isPasswordResetRequiredError(err)) {
        onPasswordResetRequired();
        return;
      }
      setBanner({
        kind: 'error',
        message: err instanceof Error ? err.message : 'Unable to load role directory.',
      });
    } finally {
      if (!controller.signal.aborted && reqSeq === rolesReqSeqRef.current) {
        setLoading(false);
      }
    }
  }, [onPasswordResetRequired]);

  useEffect(() => {
    void loadDirectory();
    return () => {
      rolesAbortRef.current?.abort();
    };
  }, [loadDirectory]);

  const handleCreateEditor = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    setBanner(null);
    try {
      const created = await adminFetch<{ user: RoleDirectoryUser }>('/api/admin/roles', {
        method: 'POST',
        body: JSON.stringify({
          displayName: newName.trim(),
          temporaryPassword: newTempPass,
        }),
      });
      setIssuedCredentials({
        name: created.user.display_name,
        password: newTempPass,
        note: 'Share once securely. First sign-in forces personal password creation.',
      });
      setCreateOpen(false);
      setNewName('');
      setNewTempPass('');
      await loadDirectory();
    } catch (err) {
      if (isPasswordResetRequiredError(err)) {
        onPasswordResetRequired();
        return;
      }
      setBanner({
        kind: 'error',
        message: err instanceof Error ? err.message : 'Unable to create editor.',
      });
    } finally {
      setCreating(false);
    }
  };

  const handleToggleActive = async (target: RoleDirectoryUser) => {
    setBanner(null);
    try {
      await adminFetch('/api/admin/roles', {
        method: 'PATCH',
        body: JSON.stringify({
          action: 'update',
          id: target.id,
          isActive: !target.is_active,
        }),
      });
      await loadDirectory();
      setBanner({
        kind: 'success',
        message: target.is_active
          ? `${target.display_name} deactivated and sessions revoked.`
          : `${target.display_name} reactivated.`,
      });
    } catch (err) {
      if (isPasswordResetRequiredError(err)) {
        onPasswordResetRequired();
        return;
      }
      setBanner({
        kind: 'error',
        message: err instanceof Error ? err.message : 'Action failed.',
      });
    }
  };

  const handleResetEditorPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetTarget) return;
    setResetting(true);
    setBanner(null);
    try {
      await adminFetch('/api/admin/roles', {
        method: 'PATCH',
        body: JSON.stringify({
          action: 'reset-password',
          id: resetTarget.id,
          temporaryPassword: resetTempPass,
        }),
      });
      setIssuedCredentials({
        name: resetTarget.display_name,
        password: resetTempPass,
        note: 'All prior sessions revoked. Editor must change this password at next sign-in.',
      });
      setResetTarget(null);
      setResetTempPass('');
      await loadDirectory();
    } catch (err) {
      if (isPasswordResetRequiredError(err)) {
        onPasswordResetRequired();
        return;
      }
      setBanner({
        kind: 'error',
        message: err instanceof Error ? err.message : 'Reset failed.',
      });
    } finally {
      setResetting(false);
    }
  };

  const handleDeleteEditor = async () => {
    if (!deleteTarget) return;
    try {
      await adminFetch(`/api/admin/roles?id=${deleteTarget.id}`, {
        method: 'DELETE',
      });
      setDeleteTarget(null);
      await loadDirectory();
      setBanner({ kind: 'success', message: 'Editor account permanently deleted.' });
    } catch (err) {
      if (isPasswordResetRequiredError(err)) {
        onPasswordResetRequired();
        return;
      }
      setBanner({
        kind: 'error',
        message: err instanceof Error ? err.message : 'Delete failed.',
      });
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-white">
            Roles & Access Control
          </h2>
          <p className="mt-0.5 text-xs text-[#8C8F9F]">
            Only the Primary Admin creates editors, issues temporary onboarding credentials,
            and revokes access.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setNewTempPass(generateTempPassword());
            setCreateOpen(true);
          }}
          className="cnx-clay-btn-primary inline-flex shrink-0 items-center gap-2 rounded-2xl px-4 py-2.5 text-xs font-semibold"
        >
          <UserPlus size={15} />
          Create Editor Account
        </button>
      </div>

      {banner ? (
        <AdminNoticeBanner
          kind={banner.kind}
          message={banner.message}
          onDismiss={() => setBanner(null)}
        />
      ) : null}

      {issuedCredentials ? (
        <div className="rounded-[22px] border border-emerald-400/35 bg-emerald-500/10 p-5 text-xs">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div>
              <p className="font-bold text-emerald-300">
                One-Time Onboarding Credentials Ready
              </p>
              <p className="mt-0.5 text-emerald-100/85">{issuedCredentials.note}</p>
            </div>
            <button
              type="button"
              onClick={() => {
                void navigator.clipboard.writeText(
                  `Name: ${issuedCredentials.name}\nTemporary Password: ${issuedCredentials.password}`,
                );
                setCopiedCred(true);
                setTimeout(() => setCopiedCred(false), 2000);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-400/40 bg-emerald-500/20 px-3 py-2 font-semibold text-white"
            >
              {copiedCred ? <Check size={13} /> : <Copy size={13} />}
              {copiedCred ? 'Copied' : 'Copy Credentials'}
            </button>
          </div>
          <div className="mt-3 grid grid-cols-1 gap-2 rounded-xl border border-white/10 bg-[#0D1014] p-3 font-mono text-white sm:grid-cols-2">
            <div>
              <span className="text-[#8C8F9F]">Name: </span>
              {issuedCredentials.name}
            </div>
            <div>
              <span className="text-[#8C8F9F]">Temp Password: </span>
              {issuedCredentials.password}
            </div>
          </div>
        </div>
      ) : null}

      {loading ? (
        <div className="flex h-44 items-center justify-center rounded-[24px] border border-white/[0.07] bg-[#14151B]">
          <Loader2 size={22} className="animate-spin text-[#4353FF]" />
        </div>
      ) : (
        <div className="space-y-3">
          {users.map((acct) => (
            <div
              key={acct.id}
              className="cnx-clay-dark-soft flex flex-col justify-between gap-4 rounded-[22px] border border-white/[0.08] p-4 sm:flex-row sm:items-center"
            >
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-bold text-white">
                    {acct.display_name}
                  </span>
                  <span
                    className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                      acct.role === 'super_admin'
                        ? 'border-[#4353FF]/45 bg-[#4353FF]/20 text-[#9EA8FF]'
                        : 'border-white/10 bg-white/[0.05] text-[#C6C8D4]'
                    }`}
                  >
                    {acct.role === 'super_admin' ? 'Primary Admin' : 'Editor'}
                  </span>
                  <span
                    className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                      acct.is_active
                        ? 'border-emerald-400/25 bg-emerald-500/12 text-emerald-300'
                        : 'border-rose-400/30 bg-rose-500/12 text-rose-300'
                    }`}
                  >
                    {acct.is_active ? 'Active' : 'Deactivated'}
                  </span>
                  {acct.must_change_password ? (
                    <span className="rounded-full border border-amber-400/30 bg-amber-500/12 px-2.5 py-0.5 text-[11px] font-semibold text-amber-300">
                      Password Reset Pending
                    </span>
                  ) : null}
                </div>
                <p className="text-[11px] text-[#7D8091]">
                  Created {formatAdminTimestamp(acct.created_at)} · Last login:{' '}
                  {formatAdminTimestamp(acct.last_login_at)}
                </p>
              </div>

              {acct.role === 'editor' ? (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setResetTarget(acct);
                      setResetTempPass(generateTempPassword());
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-white/[0.1] bg-[#191B24] px-3 py-1.5 text-xs font-semibold text-[#D6D8E4] hover:border-[#4353FF]/50 hover:text-white"
                  >
                    <KeyRound size={12} />
                    Reset Password
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleToggleActive(acct)}
                    className="rounded-xl border border-white/[0.1] bg-white/[0.04] px-3 py-1.5 text-xs font-semibold text-[#D6D8E4] hover:text-white"
                  >
                    {acct.is_active ? 'Deactivate' : 'Reactivate'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(acct)}
                    aria-label={`Delete ${acct.display_name}`}
                    className="rounded-xl border border-white/[0.08] bg-white/[0.03] p-2 text-[#9093A4] hover:border-rose-500/40 hover:text-rose-300"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              ) : (
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#8B92FF]">
                  <ShieldCheck size={14} />
                  Primary Root Owner
                </span>
              )}
            </div>
          ))}
        </div>
      )}

      <div className="cnx-clay-dark-static rounded-[24px] border border-white/[0.08] p-6">
        <h3 className="text-base font-bold text-white">Security & Content Audit Log</h3>
        <p className="mt-0.5 text-xs text-[#8C8F9F]">
          Latest 60 recorded actions across admins and editors
        </p>

        <div className="mt-4 divide-y divide-white/[0.06] max-h-80 overflow-y-auto pr-1">
          {auditLogs.map((log) => (
            <div
              key={log.id}
              className="flex flex-col justify-between gap-1 py-2.5 sm:flex-row sm:items-center"
            >
              <div className="text-xs">
                <span className="font-semibold text-white">{log.actor_name}</span>{' '}
                <span className="text-[#9CA0B0]">{log.action.replace(/_/g, ' ')}</span>{' '}
                <span className="text-[#6F7385]">({log.entity_type})</span>
              </div>
              <span className="text-[11px] text-[#7D8091]">
                {formatAdminTimestamp(log.created_at)}
              </span>
            </div>
          ))}
        </div>
      </div>

      <AdminModalDialog
        open={createOpen}
        bodyLayout="flex"
        onClose={() => setCreateOpen(false)}
        title="Create Editor Account"
        subtitle="New editors are prompted to set a private password upon first sign-in."
        maxWidthClass="max-w-md"
      >
        <AdminModalForm
          onSubmit={handleCreateEditor}
          footer={
            <div className="flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="rounded-xl border border-white/[0.1] px-4 py-2 text-xs font-semibold text-[#C2C4D1]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={creating}
                className="cnx-clay-btn-primary inline-flex items-center gap-2 rounded-xl px-5 py-2 text-xs font-semibold"
              >
                {creating ? <Loader2 size={14} className="animate-spin" /> : null}
                Create Editor
              </button>
            </div>
          }
        >
          <AdminField label="Editor Display Name" required>
            <input
              type="text"
              required
              minLength={2}
              maxLength={60}
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="e.g. Rohan Sharma"
              className={adminInputClass}
            />
          </AdminField>

          <AdminField label="Temporary Password" required hint="Min 8 chars">
            <div className="flex gap-2">
              <input
                type="text"
                required
                minLength={8}
                maxLength={128}
                value={newTempPass}
                onChange={(e) => setNewTempPass(e.target.value)}
                className={`${adminInputClass} font-mono`}
              />
              <button
                type="button"
                onClick={() => setNewTempPass(generateTempPassword())}
                className="shrink-0 rounded-xl border border-white/[0.1] bg-white/[0.05] px-3 text-xs font-semibold text-white hover:bg-white/[0.1]"
              >
                Regenerate
              </button>
            </div>
          </AdminField>
        </AdminModalForm>
      </AdminModalDialog>

      <AdminModalDialog
        open={Boolean(resetTarget)}
        bodyLayout="flex"
        onClose={() => setResetTarget(null)}
        title={`Reset Password: ${resetTarget?.display_name ?? ''}`}
        subtitle="Forces immediate password reset on next login and ends active sessions."
        maxWidthClass="max-w-md"
      >
        <AdminModalForm
          onSubmit={handleResetEditorPassword}
          footer={
            <div className="flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setResetTarget(null)}
                className="rounded-xl border border-white/[0.1] px-4 py-2 text-xs font-semibold text-[#C2C4D1]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={resetting}
                className="cnx-clay-btn-primary inline-flex items-center gap-2 rounded-xl px-5 py-2 text-xs font-semibold"
              >
                {resetting ? <Loader2 size={14} className="animate-spin" /> : null}
                Confirm Reset
              </button>
            </div>
          }
        >
          <AdminField label="New Temporary Password" required hint="Min 8 chars">
            <div className="flex gap-2">
              <input
                type="text"
                required
                minLength={8}
                maxLength={128}
                value={resetTempPass}
                onChange={(e) => setResetTempPass(e.target.value)}
                className={`${adminInputClass} font-mono`}
              />
              <button
                type="button"
                onClick={() => setResetTempPass(generateTempPassword())}
                className="shrink-0 rounded-xl border border-white/[0.1] bg-white/[0.05] px-3 text-xs font-semibold text-white"
              >
                Regenerate
              </button>
            </div>
          </AdminField>
        </AdminModalForm>
      </AdminModalDialog>

      <AdminModalDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Delete Editor Account"
        maxWidthClass="max-w-md"
      >
        <div className="space-y-4">
          <p className="text-sm text-[#C2C4D1]">
            Permanently remove{' '}
            <span className="font-semibold text-white">
              {deleteTarget?.display_name}
            </span>
            ? Historical audit logs remain preserved.
          </p>
          <div className="flex justify-end gap-3">
            <button
              type="button"
              onClick={() => setDeleteTarget(null)}
              className="rounded-xl border border-white/[0.1] px-4 py-2 text-xs font-semibold text-[#C2C4D1]"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => void handleDeleteEditor()}
              className="rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-500"
            >
              Delete Editor
            </button>
          </div>
        </div>
      </AdminModalDialog>
    </div>
  );
};

export const ProfileSecurityPanel: React.FC<{
  user: AdminUserSession;
  onUserUpdated: (user: AdminUserSession) => void;
}> = ({ user, onUserUpdated }) => {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);
  const [revoking, setRevoking] = useState(false);
  const [banner, setBanner] = useState<{ kind: 'error' | 'success'; message: string } | null>(
    null,
  );

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingPassword) return;
    if (newPassword !== confirmPassword) {
      setBanner({
        kind: 'error',
        message: 'New password and confirmation do not match.',
      });
      return;
    }
    if (newPassword.length < 10 || !/[A-Z]/.test(newPassword) || !/[a-z]/.test(newPassword) || !/\d/.test(newPassword)) {
      setBanner({
        kind: 'error',
        message: 'New password must be at least 10 characters with uppercase, lowercase, and a digit.',
      });
      return;
    }
    setSavingPassword(true);
    setBanner(null);
    try {
      const res = await adminFetch<{ ok: boolean; user: AdminUserSession }>(
        '/api/admin/auth',
        {
          method: 'POST',
          body: JSON.stringify({
            action: 'change-password',
            currentPassword,
            newPassword,
            confirmPassword,
          }),
        },
      );
      if (res.user) onUserUpdated(res.user);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setBanner({
        kind: 'success',
        message: 'Password updated and other sessions revoked.',
      });
    } catch (err) {
      setBanner({
        kind: 'error',
        message: err instanceof Error ? err.message : 'Unable to change password.',
      });
    } finally {
      setSavingPassword(false);
    }
  };

  const handleRevokeOthers = async () => {
    if (revoking) return;
    setRevoking(true);
    setBanner(null);
    try {
      await adminFetch('/api/admin/auth', {
        method: 'POST',
        body: JSON.stringify({ action: 'revoke-others' }),
      });
      setBanner({
        kind: 'success',
        message: 'All other browser sessions for your account have been signed out.',
      });
    } catch (err) {
      setBanner({
        kind: 'error',
        message: err instanceof Error ? err.message : 'Unable to revoke sessions.',
      });
    } finally {
      setRevoking(false);
    }
  };

  return (
    <div className="space-y-6 max-w-2xl">
      <div>
        <h2 className="text-xl font-bold tracking-tight text-white">
          Profile & Security
        </h2>
        <p className="mt-0.5 text-xs text-[#8C8F9F]">
          Manage your personal console password and active session cookies.
        </p>
      </div>

      {banner ? (
        <AdminNoticeBanner
          kind={banner.kind}
          message={banner.message}
          onDismiss={() => setBanner(null)}
        />
      ) : null}

      <div className="cnx-clay-dark-soft rounded-[22px] border border-white/[0.08] p-5 space-y-2 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-base font-bold text-white">{user.name}</span>
          <span className="rounded-full border border-[#4353FF]/40 bg-[#4353FF]/15 px-2.5 py-0.5 text-[11px] font-semibold text-[#9CA6FF]">
            {user.role === 'super_admin' ? 'Primary Admin' : 'Editor'}
          </span>
        </div>
        <p className="text-[#9093A4]">
          Last login: {formatAdminTimestamp(user.lastLoginAt)}
          {user.createdAt ? ` · Account created: ${formatAdminTimestamp(user.createdAt)}` : ''}
        </p>
      </div>

      <form
        onSubmit={handleChangePassword}
        className="cnx-clay-dark-static rounded-[24px] border border-white/[0.08] p-6 space-y-4"
      >
        <h3 className="text-base font-bold text-white">Change Password</h3>

        <AdminField label="Current Password" required>
          <input
            type="password"
            required
            autoComplete="current-password"
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            className={adminInputClass}
          />
        </AdminField>

        <AdminField label="New Password" required hint="Min 10 chars, upper+lower+digit">
          <input
            type="password"
            required
            minLength={10}
            autoComplete="new-password"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            className={adminInputClass}
          />
        </AdminField>

        <AdminField label="Confirm New Password" required>
          <input
            type="password"
            required
            minLength={10}
            autoComplete="new-password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            className={adminInputClass}
          />
        </AdminField>

        <button
          type="submit"
          disabled={savingPassword}
          className="cnx-clay-btn-primary inline-flex items-center gap-2 rounded-2xl px-5 py-2.5 text-xs font-semibold disabled:opacity-50"
        >
          {savingPassword ? <Loader2 size={14} className="animate-spin" /> : null}
          Update Password
        </button>
      </form>

      <div className="cnx-clay-dark-soft flex flex-col justify-between gap-4 rounded-[22px] border border-white/[0.08] p-5 sm:flex-row sm:items-center">
        <div className="flex items-start gap-3">
          <ShieldAlert size={18} className="mt-0.5 shrink-0 text-amber-300" />
          <div>
            <p className="text-sm font-semibold text-white">Active Session Hygiene</p>
            <p className="text-xs text-[#8C8F9F]">
              Invalidate all other browsers/devices signed into your account while keeping
              this session active.
            </p>
          </div>
        </div>
        <button
          type="button"
          disabled={revoking}
          onClick={() => void handleRevokeOthers()}
          className="inline-flex shrink-0 items-center gap-2 rounded-xl border border-white/[0.12] bg-[#191B24] px-4 py-2 text-xs font-semibold text-white hover:border-white/25 disabled:opacity-50"
        >
          {revoking ? <Loader2 size={13} className="animate-spin" /> : null}
          Revoke Other Sessions
        </button>
      </div>
    </div>
  );
};
