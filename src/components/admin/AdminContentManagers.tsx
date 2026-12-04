import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Calendar,
  ExternalLink,
  Loader2,
  Pencil,
  Plus,
  Radio,
  Search,
  Trash2,
} from 'lucide-react';
import { adminFetch } from '../../lib/api';
import {
  AdminField,
  AdminModalDialog,
  AdminModalForm,
  AdminNoticeBanner,
  AdminToggleSwitch,
  adminInputClass,
  formatAdminTimestamp,
  isPasswordResetRequiredError,
  isoToLocalDatetimeInput,
  localDatetimeInputToIso,
  parseCommaTags,
  parseCsvLines,
  slugifyText,
} from './AdminFormControls';
import { ImageUploader } from './ImageUploader';

export type ContentSectionKey =
  | 'ambassadors'
  | 'broadcasts'
  | 'events'
  | 'opportunities'
  | 'team'
  | 'library';

interface AmbassadorRow {
  id: string;
  slug: string;
  name: string;
  college: string;
  short_college: string;
  city: string;
  cohort: string;
  initials: string;
  focus: string;
  avatar_url: string | null;
  storage_path: string | null;
  linkedin_url: string | null;
  is_active: boolean;
  sort_order: number;
}

interface BroadcastRow {
  id: string;
  title: string;
  message: string;
  severity: 'info' | 'event' | 'urgent';
  cta_label: string | null;
  cta_url: string | null;
  is_active: boolean;
  starts_at: string | null;
  ends_at: string | null;
  updated_at?: string;
}

interface EventSpeaker {
  name: string;
  title: string;
}

interface EventRow {
  id: string;
  slug: string;
  status: 'upcoming' | 'completed';
  title: string;
  tagline: string;
  date_label: string;
  time_label: string | null;
  location: string;
  mode: 'Online' | 'Offline' | 'Hybrid';
  attendees_label: string;
  category: string;
  cover_image: string | null;
  storage_path: string | null;
  highlights: string[];
  speakers: EventSpeaker[];
  prize_pool: string | null;
  deadline_label: string | null;
  external_url: string | null;
  internal_route: string | null;
  registration_open: boolean;
  sort_order: number;
  is_published: boolean;
}

interface OpportunityRow {
  id: string;
  slug: string;
  title: string;
  organization: string;
  category: 'Hackathons' | 'Internships' | 'Workshops' | 'Tech Updates';
  deadline_label: string;
  location: string;
  stipend_or_prize: string | null;
  apply_url: string;
  cta_label: string;
  tags: string[];
  details: string[];
  summary: string;
  is_featured: boolean;
  is_published: boolean;
  sort_order: number;
}

interface TeamRow {
  id: string;
  slug: string;
  name: string;
  role: string;
  department: string | null;
  college: string | null;
  bio: string | null;
  avatar_url: string | null;
  storage_path: string | null;
  initials: string;
  linkedin_url: string | null;
  github_url: string | null;
  sort_order: number;
  is_active: boolean;
}

interface LibraryRow {
  id: string;
  slug: string;
  title: string;
  category: 'Previous Year Questions' | 'Notes' | 'Problem Statements';
  company: string | null;
  difficulty: string | null;
  count_label: string;
  format_label: string;
  updated_label: string;
  description: string;
  resource_url: string | null;
  cover_image: string | null;
  storage_path: string | null;
  tags: string[];
  preview_items: string[];
  preview_snippet: string | null;
  is_published: boolean;
  sort_order: number;
}

type AnyContentRow =
  | AmbassadorRow
  | BroadcastRow
  | EventRow
  | OpportunityRow
  | TeamRow
  | LibraryRow;

const SECTION_META: Record<
  ContentSectionKey,
  { title: string; subtitle: string; createLabel: string }
> = {
  ambassadors: {
    title: 'Campus Ambassadors',
    subtitle: 'Manage verified campus chapter leads shown on /campus-ambassadors.',
    createLabel: 'Add Ambassador',
  },
  broadcasts: {
    title: 'Site Broadcasts & Toasts',
    subtitle: 'Publish or schedule floating announcement banners visible across all public pages.',
    createLabel: 'New Broadcast',
  },
  events: {
    title: 'Events & Workshops',
    subtitle: 'Control upcoming hackathons, AI Sparks sessions, and completed recaps on /events.',
    createLabel: 'Add Event',
  },
  opportunities: {
    title: 'Opportunity Feed',
    subtitle: 'Curate hackathons, internships, workshops, and tech updates on /feed.',
    createLabel: 'Add Opportunity',
  },
  team: {
    title: 'Core Team',
    subtitle: 'Manage student leads & core organizers displayed across the homepage.',
    createLabel: 'Add Team Member',
  },
  library: {
    title: 'Prep Library',
    subtitle: 'Manage PYQs, system design notes, and problem statement packs on /library.',
    createLabel: 'Add Resource',
  },
};

function computeInitials(name: string): string {
  const parts = (name || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'CN';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  const first = parts[0]?.[0] || '';
  const last = parts[parts.length - 1]?.[0] || '';
  return `${first}${last}`.toUpperCase() || 'CN';
}

export const AdminContentManager: React.FC<{
  section: ContentSectionKey;
  onPasswordResetRequired: () => void;
  onDataChanged: () => void;
}> = ({ section, onPasswordResetRequired, onDataChanged }) => {
  const [items, setItems] = useState<AnyContentRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [banner, setBanner] = useState<{ kind: 'error' | 'success'; message: string } | null>(
    null,
  );
  const [editingItem, setEditingItem] = useState<AnyContentRow | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<AnyContentRow | null>(null);
  const [deleting, setDeleting] = useState(false);

  const requestSeqRef = useRef(0);
  const activeSectionRef = useRef(section);
  activeSectionRef.current = section;
  const abortRef = useRef<AbortController | null>(null);

  const loadItems = useCallback(async () => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    const reqSeq = ++requestSeqRef.current;
    const requestedSection = section;

    setLoading(true);
    setBanner(null);
    try {
      const res = await adminFetch<{ items: AnyContentRow[] }>(
        `/api/admin/content?resource=${requestedSection}`,
        { signal: controller.signal },
      );
      if (
        controller.signal.aborted ||
        reqSeq !== requestSeqRef.current ||
        activeSectionRef.current !== requestedSection
      ) {
        return;
      }
      setItems(Array.isArray(res?.items) ? res.items : []);
    } catch (err) {
      if (
        controller.signal.aborted ||
        (err instanceof DOMException && err.name === 'AbortError') ||
        reqSeq !== requestSeqRef.current ||
        activeSectionRef.current !== requestedSection
      ) {
        return;
      }
      if (isPasswordResetRequiredError(err)) {
        onPasswordResetRequired();
        return;
      }
      setBanner({
        kind: 'error',
        message: err instanceof Error ? err.message : 'Unable to load records.',
      });
    } finally {
      if (
        !controller.signal.aborted &&
        reqSeq === requestSeqRef.current &&
        activeSectionRef.current === requestedSection
      ) {
        setLoading(false);
      }
    }
  }, [section, onPasswordResetRequired]);

  useEffect(() => {
    setItems([]);
    setSearch('');
    setModalOpen(false);
    setEditingItem(null);
    setDeleteTarget(null);
    void loadItems();

    return () => {
      abortRef.current?.abort();
    };
  }, [loadItems]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return items;
    return items.filter((item) => JSON.stringify(item).toLowerCase().includes(q));
  }, [items, search]);

  const handleToggleBroadcastLive = async (row: BroadcastRow) => {
    setBanner(null);
    try {
      await adminFetch('/api/admin/content?resource=broadcasts', {
        method: 'PATCH',
        body: JSON.stringify({
          id: row.id,
          title: row.title,
          message: row.message,
          severity: row.severity,
          cta_label: row.cta_label || '',
          cta_url: row.cta_url || '',
          is_active: !row.is_active,
          starts_at: row.starts_at,
          ends_at: row.ends_at,
        }),
      });
      await loadItems();
      onDataChanged();
      setBanner({
        kind: 'success',
        message: !row.is_active
          ? `Broadcast "${row.title}" is now live.`
          : `Broadcast "${row.title}" paused.`,
      });
    } catch (err) {
      if (isPasswordResetRequiredError(err)) {
        onPasswordResetRequired();
        return;
      }
      setBanner({
        kind: 'error',
        message: err instanceof Error ? err.message : 'Unable to update broadcast state.',
      });
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setBanner(null);
    try {
      await adminFetch(`/api/admin/content?resource=${section}&id=${deleteTarget.id}`, {
        method: 'DELETE',
      });
      setDeleteTarget(null);
      await loadItems();
      onDataChanged();
      setBanner({ kind: 'success', message: 'Record permanently deleted.' });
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
      setDeleting(false);
    }
  };

  const meta = SECTION_META[section];

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-white">{meta.title}</h2>
          <p className="mt-0.5 text-xs text-[#8C8F9F]">{meta.subtitle}</p>
        </div>

        <button
          type="button"
          onClick={() => {
            setEditingItem(null);
            setModalOpen(true);
          }}
          className="cnx-clay-btn-primary inline-flex shrink-0 items-center justify-center gap-2 rounded-2xl px-4 py-2.5 text-xs font-semibold"
        >
          <Plus size={15} />
          {meta.createLabel}
        </button>
      </div>

      {banner ? (
        <AdminNoticeBanner
          kind={banner.kind}
          message={banner.message}
          onDismiss={() => setBanner(null)}
        />
      ) : null}

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 max-w-md">
          <Search
            size={15}
            className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#6D7080]"
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={`Search ${meta.title.toLowerCase()}...`}
            className="w-full rounded-2xl border border-white/[0.08] bg-[#16171F] py-2.5 pl-10 pr-4 text-xs text-white placeholder-[#5F6270] outline-none transition focus:border-[#4353FF]/70"
          />
        </div>
        <span className="text-xs font-medium text-[#8C8F9F]">
          Showing {filteredItems.length} of {items.length} record(s)
        </span>
      </div>

      {loading ? (
        <div className="flex h-48 items-center justify-center rounded-[24px] border border-white/[0.07] bg-[#14151B]">
          <Loader2 size={22} className="animate-spin text-[#4353FF]" />
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="rounded-[24px] border border-dashed border-white/[0.1] bg-[#14151B]/60 px-6 py-14 text-center">
          <p className="text-sm font-medium text-[#B4B4C2]">No records matched.</p>
          <p className="mt-1 text-xs text-[#707384]">
            Use &ldquo;{meta.createLabel}&rdquo; to publish your first entry.
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {filteredItems.map((row) => (
            <ContentRowCard
              key={row.id}
              section={section}
              row={row}
              onEdit={() => {
                setEditingItem(row);
                setModalOpen(true);
              }}
              onDelete={() => setDeleteTarget(row)}
              onToggleBroadcast={() =>
                section === 'broadcasts'
                  ? void handleToggleBroadcastLive(row as BroadcastRow)
                  : undefined
              }
            />
          ))}
        </div>
      )}

      <AdminModalDialog
        open={modalOpen}
        bodyLayout="flex"
        onClose={() => setModalOpen(false)}
        title={editingItem ? `Edit ${meta.title.slice(0, -1)}` : meta.createLabel}
        subtitle="Changes publish to Supabase and synchronize with live public routes."
      >
        <ContentEditorForm
          section={section}
          initialRow={editingItem}
          onCancel={() => setModalOpen(false)}
          onPasswordResetRequired={onPasswordResetRequired}
          onSaved={async (msg) => {
            setModalOpen(false);
            setEditingItem(null);
            await loadItems();
            onDataChanged();
            setBanner({ kind: 'success', message: msg });
          }}
        />
      </AdminModalDialog>

      <AdminModalDialog
        open={Boolean(deleteTarget)}
        onClose={() => (deleting ? undefined : setDeleteTarget(null))}
        title="Confirm Deletion"
        maxWidthClass="max-w-md"
      >
        <div className="space-y-5">
          <p className="text-sm leading-relaxed text-[#C2C4D1]">
            Are you sure you want to permanently remove this record? Any linked file in
            the <code className="text-white">cnx-media</code> bucket will also be deleted.
          </p>
          <div className="flex items-center justify-end gap-3">
            <button
              type="button"
              disabled={deleting}
              onClick={() => setDeleteTarget(null)}
              className="rounded-xl border border-white/[0.1] bg-white/[0.04] px-4 py-2 text-xs font-semibold text-[#C2C4D1] hover:text-white"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={deleting}
              onClick={() => void handleConfirmDelete()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-rose-500 disabled:opacity-50"
            >
              {deleting ? <Loader2 size={13} className="animate-spin" /> : <Trash2 size={13} />}
              Delete Permanently
            </button>
          </div>
        </div>
      </AdminModalDialog>
    </div>
  );
};

const ContentRowCard: React.FC<{
  section: ContentSectionKey;
  row: AnyContentRow;
  onEdit: () => void;
  onDelete: () => void;
  onToggleBroadcast?: () => void;
}> = ({ section, row, onEdit, onDelete, onToggleBroadcast }) => {
  let title = '';
  let subtitle = '';
  let metaLine = '';
  let thumb = '';
  let initials = '';
  let badge: { label: string; tone: 'green' | 'amber' | 'blue' | 'muted' } = {
    label: 'Active',
    tone: 'green',
  };

  if (section === 'ambassadors') {
    const r = row as AmbassadorRow;
    title = r.name || 'Ambassador';
    subtitle = `${r.college || 'Campus'}${r.city ? ` · ${r.city}` : ''}`;
    metaLine = `${r.cohort || '2027 Cohort'}${r.focus ? ` · Focus: ${r.focus}` : ''}`;
    thumb = r.avatar_url || '';
    initials = r.initials || computeInitials(title);
    badge = r.is_active
      ? { label: 'Active', tone: 'green' }
      : { label: 'Hidden', tone: 'muted' };
  } else if (section === 'broadcasts') {
    const r = row as BroadcastRow;
    title = r.title || 'Broadcast';
    subtitle = r.message || '';
    metaLine = `${(r.severity || 'info').toUpperCase()}${r.updated_at ? ` · Updated ${formatAdminTimestamp(r.updated_at)}` : ''}`;
    badge = r.is_active
      ? { label: 'Live Toast', tone: 'green' }
      : { label: 'Paused', tone: 'muted' };
  } else if (section === 'events') {
    const r = row as EventRow;
    title = r.title || 'Event';
    subtitle = `${r.date_label || ''}${r.location ? ` · ${r.location}` : ''}${r.mode ? ` (${r.mode})` : ''}`;
    metaLine = `${r.category || 'Session'}${r.attendees_label ? ` · ${r.attendees_label}` : ''}`;
    thumb = r.cover_image || '';
    badge = !r.is_published
      ? { label: 'Draft', tone: 'muted' }
      : r.status === 'upcoming'
        ? { label: 'Upcoming', tone: 'blue' }
        : { label: 'Completed', tone: 'amber' };
  } else if (section === 'opportunities') {
    const r = row as OpportunityRow;
    title = r.title || 'Opportunity';
    subtitle = `${r.organization || ''}${r.location ? ` · ${r.location}` : ''}`;
    metaLine = `${r.category || 'Tech Updates'}${r.deadline_label ? ` · Deadline: ${r.deadline_label}` : ''}`;
    badge = !r.is_published
      ? { label: 'Draft', tone: 'muted' }
      : r.is_featured
        ? { label: 'Featured', tone: 'blue' }
        : { label: 'Published', tone: 'green' };
  } else if (section === 'team') {
    const r = row as TeamRow;
    title = r.name || 'Team Member';
    subtitle = `${r.role || ''}${r.department ? ` · ${r.department}` : ''}`;
    metaLine = r.college || 'CodeNeuraX Core';
    thumb = r.avatar_url || '';
    initials = r.initials || computeInitials(title);
    badge = r.is_active
      ? { label: 'Visible', tone: 'green' }
      : { label: 'Hidden', tone: 'muted' };
  } else {
    const r = row as LibraryRow;
    title = r.title || 'Library Pack';
    subtitle = `${r.category || ''}${r.company ? ` · ${r.company}` : ''}${r.count_label ? ` · ${r.count_label}` : ''}`;
    metaLine = `${r.format_label || 'Study Pack'}${r.updated_label ? ` · ${r.updated_label}` : ''}`;
    thumb = r.cover_image || '';
    badge = r.is_published
      ? { label: 'Published', tone: 'green' }
      : { label: 'Hidden', tone: 'muted' };
  }

  const [thumbBroken, setThumbBroken] = useState(false);

  useEffect(() => {
    setThumbBroken(false);
  }, [thumb]);

  const toneClass =
    badge.tone === 'green'
      ? 'border-emerald-400/25 bg-emerald-500/12 text-emerald-300'
      : badge.tone === 'blue'
        ? 'border-[#4353FF]/40 bg-[#4353FF]/18 text-[#9BA6FF]'
        : badge.tone === 'amber'
          ? 'border-amber-400/30 bg-amber-500/12 text-amber-300'
          : 'border-white/10 bg-white/[0.04] text-[#9093A4]';

  return (
    <div className="cnx-clay-dark-soft flex flex-col justify-between gap-4 rounded-[22px] border border-white/[0.08] p-4 sm:flex-row sm:items-center">
      <div className="flex min-w-0 items-start gap-3.5">
        {section === 'ambassadors' ||
        section === 'team' ||
        section === 'events' ||
        section === 'library' ? (
          <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-white/[0.08] bg-[#0E0E10] text-xs font-bold text-[#B4B4C2]">
            {thumb && !thumbBroken ? (
              <img
                src={thumb}
                alt={title}
                onError={() => setThumbBroken(true)}
                className="h-full w-full object-cover"
              />
            ) : (
              initials || title.slice(0, 2).toUpperCase()
            )}
          </div>
        ) : null}

        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="truncate text-sm font-semibold text-white">{title}</h3>
            <span
              className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${toneClass}`}
            >
              {badge.label}
            </span>
          </div>
          <p className="mt-0.5 line-clamp-1 text-xs text-[#C2C4D1]">{subtitle}</p>
          <p className="mt-0.5 text-[11px] text-[#7D8091]">{metaLine}</p>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-2 self-end sm:self-center">
        {section === 'broadcasts' && onToggleBroadcast ? (
          <button
            type="button"
            onClick={onToggleBroadcast}
            className="rounded-xl border border-white/[0.1] bg-white/[0.04] px-3 py-1.5 text-xs font-semibold text-[#D6D8E4] transition hover:border-white/25 hover:text-white"
          >
            {(row as BroadcastRow).is_active ? 'Pause' : 'Go Live'}
          </button>
        ) : null}

        <button
          type="button"
          onClick={onEdit}
          className="inline-flex items-center gap-1.5 rounded-xl border border-white/[0.1] bg-[#191B24] px-3 py-1.5 text-xs font-semibold text-[#D6D8E4] transition hover:border-[#4353FF]/50 hover:text-white"
        >
          <Pencil size={12} />
          Edit
        </button>

        <button
          type="button"
          onClick={onDelete}
          aria-label={`Delete ${title}`}
          className="rounded-xl border border-white/[0.08] bg-white/[0.03] p-2 text-[#9093A4] transition hover:border-rose-500/40 hover:bg-rose-500/10 hover:text-rose-300"
        >
          <Trash2 size={14} />
        </button>
      </div>
    </div>
  );
};

interface ContentEditorFormProps {
  section: ContentSectionKey;
  initialRow: AnyContentRow | null;
  onCancel: () => void;
  onPasswordResetRequired: () => void;
  onSaved: (message: string) => Promise<void>;
}

const ContentEditorForm: React.FC<ContentEditorFormProps> = ({
  section,
  initialRow,
  onCancel,
  onPasswordResetRequired,
  onSaved,
}) => {
  if (section === 'ambassadors') {
    return (
      <AmbassadorForm
        initial={initialRow as AmbassadorRow | null}
        onCancel={onCancel}
        onPasswordResetRequired={onPasswordResetRequired}
        onSaved={onSaved}
      />
    );
  }
  if (section === 'broadcasts') {
    return (
      <BroadcastForm
        initial={initialRow as BroadcastRow | null}
        onCancel={onCancel}
        onPasswordResetRequired={onPasswordResetRequired}
        onSaved={onSaved}
      />
    );
  }
  if (section === 'events') {
    return (
      <EventForm
        initial={initialRow as EventRow | null}
        onCancel={onCancel}
        onPasswordResetRequired={onPasswordResetRequired}
        onSaved={onSaved}
      />
    );
  }
  if (section === 'opportunities') {
    return (
      <OpportunityForm
        initial={initialRow as OpportunityRow | null}
        onCancel={onCancel}
        onPasswordResetRequired={onPasswordResetRequired}
        onSaved={onSaved}
      />
    );
  }
  if (section === 'team') {
    return (
      <TeamForm
        initial={initialRow as TeamRow | null}
        onCancel={onCancel}
        onPasswordResetRequired={onPasswordResetRequired}
        onSaved={onSaved}
      />
    );
  }
  return (
    <LibraryForm
      initial={initialRow as LibraryRow | null}
      onCancel={onCancel}
      onPasswordResetRequired={onPasswordResetRequired}
      onSaved={onSaved}
    />
  );
};

async function submitContentMutation(
  resource: ContentSectionKey,
  id: string | undefined,
  payload: Record<string, unknown>,
) {
  const method = id ? 'PATCH' : 'POST';
  const body = id ? { id, ...payload } : payload;
  await adminFetch(`/api/admin/content?resource=${resource}`, {
    method,
    body: JSON.stringify(body),
  });
}

const FormActionsBar: React.FC<{
  saving: boolean;
  isEdit: boolean;
  onCancel: () => void;
}> = ({ saving, isEdit, onCancel }) => (
  <div className="flex items-center justify-end gap-3">
    <button
      type="button"
      disabled={saving}
      onClick={onCancel}
      className="rounded-xl border border-white/[0.1] bg-white/[0.04] px-4 py-2 text-xs font-semibold text-[#C2C4D1] hover:text-white"
    >
      Cancel
    </button>
    <button
      type="submit"
      disabled={saving}
      className="cnx-clay-btn-primary inline-flex items-center gap-2 rounded-xl px-5 py-2 text-xs font-semibold disabled:opacity-50"
    >
      {saving ? <Loader2 size={14} className="animate-spin" /> : null}
      {saving ? 'Saving...' : isEdit ? 'Save Changes' : 'Create Entry'}
    </button>
  </div>
);

const AmbassadorForm: React.FC<{
  initial: AmbassadorRow | null;
  onCancel: () => void;
  onPasswordResetRequired: () => void;
  onSaved: (message: string) => Promise<void>;
}> = ({ initial, onCancel, onPasswordResetRequired, onSaved }) => {
  const [name, setName] = useState(initial?.name || '');
  const [slug, setSlug] = useState(initial?.slug || '');
  const [slugTouched, setSlugTouched] = useState(Boolean(initial));
  const [initials, setInitials] = useState(initial?.initials || '');
  const [initialsTouched, setInitialsTouched] = useState(Boolean(initial));
  const [college, setCollege] = useState(initial?.college || '');
  const [shortCollege, setShortCollege] = useState(initial?.short_college || '');
  const [city, setCity] = useState(initial?.city || '');
  const [cohort, setCohort] = useState(initial?.cohort || '2026 Cohort');
  const [focus, setFocus] = useState(initial?.focus || '');
  const [avatarUrl, setAvatarUrl] = useState(initial?.avatar_url || '');
  const [storagePath, setStoragePath] = useState(initial?.storage_path || '');
  const [linkedinUrl, setLinkedinUrl] = useState(initial?.linkedin_url || '');
  const [sortOrder, setSortOrder] = useState(String(initial?.sort_order ?? 0));
  const [isActive, setIsActive] = useState(initial?.is_active ?? true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await submitContentMutation('ambassadors', initial?.id, {
        slug: slug.trim() || slugifyText(name),
        name: name.trim(),
        college: college.trim(),
        short_college: shortCollege.trim(),
        city: city.trim(),
        cohort: cohort.trim() || '2026 Cohort',
        initials: (initials.trim() || computeInitials(name)).slice(0, 4),
        focus: focus.trim(),
        avatar_url: avatarUrl.trim(),
        storage_path: storagePath.trim(),
        linkedin_url: linkedinUrl.trim(),
        is_active: isActive,
        sort_order: Number(sortOrder) || 0,
      });
      await onSaved(initial ? 'Ambassador updated.' : 'Ambassador created.');
    } catch (err) {
      if (isPasswordResetRequiredError(err)) {
        onPasswordResetRequired();
        return;
      }
      setError(err instanceof Error ? err.message : 'Unable to save ambassador.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <AdminModalForm
      onSubmit={handleSubmit}
      footer={
        <FormActionsBar saving={saving} isEdit={Boolean(initial)} onCancel={onCancel} />
      }
    >
      {error ? <AdminNoticeBanner kind="error" message={error} /> : null}

      <ImageUploader
        folder="ambassadors"
        label="Ambassador Portrait"
        value={avatarUrl}
        storagePath={storagePath}
        onChange={({ url, storagePath: nextPath }) => {
          setAvatarUrl(url);
          setStoragePath(nextPath);
        }}
        onPasswordResetRequired={onPasswordResetRequired}
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <AdminField label="Full Name" required>
          <input
            type="text"
            required
            value={name}
            onChange={(e) => {
              const v = e.target.value;
              setName(v);
              if (!slugTouched) setSlug(slugifyText(v));
              if (!initialsTouched) setInitials(computeInitials(v));
            }}
            className={adminInputClass}
          />
        </AdminField>

        <AdminField label="URL Slug" required hint="lowercase-hyphens">
          <input
            type="text"
            required
            value={slug}
            onChange={(e) => {
              setSlugTouched(true);
              setSlug(slugifyText(e.target.value));
            }}
            className={adminInputClass}
          />
        </AdminField>

        <AdminField label="Full College Name" required>
          <input
            type="text"
            required
            value={college}
            onChange={(e) => setCollege(e.target.value)}
            className={adminInputClass}
          />
        </AdminField>

        <AdminField label="Short College Badge" required>
          <input
            type="text"
            required
            value={shortCollege}
            onChange={(e) => setShortCollege(e.target.value)}
            placeholder="e.g. MAIT Delhi"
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

        <AdminField label="Cohort" required>
          <input
            type="text"
            required
            value={cohort}
            onChange={(e) => setCohort(e.target.value)}
            className={adminInputClass}
          />
        </AdminField>

        <AdminField label="Initials Fallback" required>
          <input
            type="text"
            required
            maxLength={4}
            value={initials}
            onChange={(e) => {
              setInitialsTouched(true);
              setInitials(e.target.value.toUpperCase());
            }}
            className={adminInputClass}
          />
        </AdminField>

        <AdminField label="Sort Order">
          <input
            type="number"
            value={sortOrder}
            onChange={(e) => setSortOrder(e.target.value)}
            className={adminInputClass}
          />
        </AdminField>
      </div>

      <AdminField label="Campus Focus / Specialization" required>
        <input
          type="text"
          required
          value={focus}
          onChange={(e) => setFocus(e.target.value)}
          placeholder="e.g. DSA Study Circles & Hackathon Leads"
          className={adminInputClass}
        />
      </AdminField>

      <AdminField label="LinkedIn URL">
        <input
          type="url"
          value={linkedinUrl}
          onChange={(e) => setLinkedinUrl(e.target.value)}
          placeholder="https://linkedin.com/in/..."
          className={adminInputClass}
        />
      </AdminField>

      <AdminToggleSwitch
        label="Active Ambassador"
        description="Display on the public Campus Ambassadors directory."
        checked={isActive}
        onChange={setIsActive}
      />

    </AdminModalForm>
  );
};

const BroadcastForm: React.FC<{
  initial: BroadcastRow | null;
  onCancel: () => void;
  onPasswordResetRequired: () => void;
  onSaved: (message: string) => Promise<void>;
}> = ({ initial, onCancel, onPasswordResetRequired, onSaved }) => {
  const [title, setTitle] = useState(initial?.title || '');
  const [message, setMessage] = useState(initial?.message || '');
  const [severity, setSeverity] = useState<'info' | 'event' | 'urgent'>(
    initial?.severity || 'info',
  );
  const [ctaLabel, setCtaLabel] = useState(initial?.cta_label || '');
  const [ctaUrl, setCtaUrl] = useState(initial?.cta_url || '');
  const [startsAt, setStartsAt] = useState(isoToLocalDatetimeInput(initial?.starts_at));
  const [endsAt, setEndsAt] = useState(isoToLocalDatetimeInput(initial?.ends_at));
  const [isActive, setIsActive] = useState(initial?.is_active ?? true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const PreviewIcon =
    severity === 'urgent' ? AlertCircle : severity === 'event' ? Calendar : Radio;
  const previewOrbBg =
    severity === 'urgent'
      ? 'linear-gradient(145deg, #FB7185 0%, #E11D48 100%)'
      : severity === 'event'
        ? 'linear-gradient(145deg, #60A5FA 0%, #5855FF 100%)'
        : 'linear-gradient(135deg, #2F7CF6 0%, #4353FF 58%, #5855FF 100%)';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await submitContentMutation('broadcasts', initial?.id, {
        title: title.trim(),
        message: message.trim(),
        severity,
        cta_label: ctaLabel.trim(),
        cta_url: ctaUrl.trim(),
        is_active: isActive,
        starts_at: localDatetimeInputToIso(startsAt),
        ends_at: localDatetimeInputToIso(endsAt),
      });
      await onSaved(initial ? 'Broadcast updated.' : 'Broadcast created.');
    } catch (err) {
      if (isPasswordResetRequiredError(err)) {
        onPasswordResetRequired();
        return;
      }
      setError(err instanceof Error ? err.message : 'Unable to save broadcast.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <AdminModalForm
      onSubmit={handleSubmit}
      footer={
        <FormActionsBar saving={saving} isEdit={Boolean(initial)} onCancel={onCancel} />
      }
    >
      {error ? <AdminNoticeBanner kind="error" message={error} /> : null}

      <div className="rounded-2xl border border-white/[0.08] bg-[#0B0C10] p-4">
        <p className="mb-2.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#858899]">
          Live Public Toast Preview
        </p>
        <div
          className="relative max-w-sm overflow-hidden rounded-[20px] border border-white/[0.14] p-4 text-white"
          style={{
            background:
              'linear-gradient(155deg, rgba(22,24,34,0.92) 0%, rgba(12,13,19,0.95) 100%)',
          }}
        >
          <div className="flex items-start gap-3">
            <span
              style={{ background: previewOrbBg }}
              className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-white"
            >
              <PreviewIcon size={15} />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-white">
                {title.trim() || 'Broadcast Title'}
              </p>
              <p className="mt-0.5 text-xs leading-relaxed text-[#B4B4C2]">
                {message.trim() || 'Your announcement copy appears here for visitors.'}
              </p>
              {ctaLabel.trim() ? (
                <span className="mt-2 inline-flex items-center gap-1 rounded-full border border-white/15 bg-white/[0.08] px-3 py-1 text-[11px] font-semibold text-white">
                  {ctaLabel.trim()}
                  <ExternalLink size={11} />
                </span>
              ) : null}
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <AdminField label="Headline" required hint="Max 90 chars">
          <input
            type="text"
            required
            maxLength={90}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. BuildSprint 2.0 Registrations Live"
            className={adminInputClass}
          />
        </AdminField>

        <AdminField label="Severity / Theme" required>
          <select
            value={severity}
            onChange={(e) =>
              setSeverity(e.target.value as 'info' | 'event' | 'urgent')
            }
            className={adminInputClass}
          >
            <option value="info">Info (Prism Gradient)</option>
            <option value="event">Event (Indigo Blue)</option>
            <option value="urgent">Urgent (Rose Alert)</option>
          </select>
        </AdminField>
      </div>

      <AdminField label="Message Body" required hint="Max 220 chars">
        <textarea
          required
          rows={3}
          maxLength={220}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder="Concise update shown in the bottom-right toast..."
          className={adminInputClass}
        />
      </AdminField>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <AdminField label="CTA Button Label" hint="Optional">
          <input
            type="text"
            maxLength={40}
            value={ctaLabel}
            onChange={(e) => setCtaLabel(e.target.value)}
            placeholder="e.g. View Event"
            className={adminInputClass}
          />
        </AdminField>

        <AdminField label="CTA Target URL" hint="/route or https://">
          <input
            type="text"
            value={ctaUrl}
            onChange={(e) => setCtaUrl(e.target.value)}
            placeholder="/events or https://..."
            className={adminInputClass}
          />
        </AdminField>

        <AdminField label="Start Schedule" hint="Optional">
          <input
            type="datetime-local"
            value={startsAt}
            onChange={(e) => setStartsAt(e.target.value)}
            className={adminInputClass}
          />
        </AdminField>

        <AdminField label="End Schedule" hint="Optional">
          <input
            type="datetime-local"
            value={endsAt}
            onChange={(e) => setEndsAt(e.target.value)}
            className={adminInputClass}
          />
        </AdminField>
      </div>

      <AdminToggleSwitch
        label="Publish Live Now"
        description="The newest active broadcast within its schedule window appears across public pages."
        checked={isActive}
        onChange={setIsActive}
      />

    </AdminModalForm>
  );
};

const EventForm: React.FC<{
  initial: EventRow | null;
  onCancel: () => void;
  onPasswordResetRequired: () => void;
  onSaved: (message: string) => Promise<void>;
}> = ({ initial, onCancel, onPasswordResetRequired, onSaved }) => {
  const [title, setTitle] = useState(initial?.title || '');
  const [slug, setSlug] = useState(initial?.slug || '');
  const [slugTouched, setSlugTouched] = useState(Boolean(initial));
  const [status, setStatus] = useState<'upcoming' | 'completed'>(
    initial?.status || 'upcoming',
  );
  const [tagline, setTagline] = useState(initial?.tagline || '');
  const [dateLabel, setDateLabel] = useState(initial?.date_label || '');
  const [timeLabel, setTimeLabel] = useState(initial?.time_label || '');
  const [location, setLocation] = useState(initial?.location || '');
  const [mode, setMode] = useState<'Online' | 'Offline' | 'Hybrid'>(
    initial?.mode || 'Hybrid',
  );
  const [category, setCategory] = useState(initial?.category || 'Engineering Session');
  const [attendeesLabel, setAttendeesLabel] = useState(
    initial?.attendees_label || 'Community Event',
  );
  const [prizePool, setPrizePool] = useState(initial?.prize_pool || '');
  const [deadlineLabel, setDeadlineLabel] = useState(initial?.deadline_label || '');
  const [externalUrl, setExternalUrl] = useState(initial?.external_url || '');
  const [internalRoute, setInternalRoute] = useState(initial?.internal_route || '');
  const [coverImage, setCoverImage] = useState(initial?.cover_image || '');
  const [storagePath, setStoragePath] = useState(initial?.storage_path || '');
  const [highlightsText, setHighlightsText] = useState(
    Array.isArray(initial?.highlights) ? initial.highlights.join('\n') : '',
  );
  const [speakers, setSpeakers] = useState<EventSpeaker[]>(
    Array.isArray(initial?.speakers) ? initial.speakers : [],
  );
  const [sortOrder, setSortOrder] = useState(String(initial?.sort_order ?? 0));
  const [registrationOpen, setRegistrationOpen] = useState(
    initial?.registration_open ?? true,
  );
  const [isPublished, setIsPublished] = useState(initial?.is_published ?? true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const cleanedSpeakers = speakers
        .map((s) => ({ name: s.name.trim(), title: s.title.trim() }))
        .filter((s) => s.name.length > 0);

      await submitContentMutation('events', initial?.id, {
        slug: slug.trim() || slugifyText(title),
        status,
        title: title.trim(),
        tagline: tagline.trim(),
        date_label: dateLabel.trim(),
        time_label: timeLabel.trim(),
        location: location.trim(),
        mode,
        attendees_label: attendeesLabel.trim() || 'Community Event',
        category: category.trim() || 'Engineering Session',
        cover_image: coverImage.trim(),
        storage_path: storagePath.trim(),
        highlights: parseCsvLines(highlightsText),
        speakers: cleanedSpeakers,
        prize_pool: prizePool.trim(),
        deadline_label: deadlineLabel.trim(),
        external_url: externalUrl.trim(),
        internal_route: internalRoute.trim(),
        registration_open: registrationOpen,
        sort_order: Number(sortOrder) || 0,
        is_published: isPublished,
      });
      await onSaved(initial ? 'Event updated.' : 'Event created.');
    } catch (err) {
      if (isPasswordResetRequiredError(err)) {
        onPasswordResetRequired();
        return;
      }
      setError(err instanceof Error ? err.message : 'Unable to save event.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <AdminModalForm
      onSubmit={handleSubmit}
      footer={
        <FormActionsBar saving={saving} isEdit={Boolean(initial)} onCancel={onCancel} />
      }
    >
      {error ? <AdminNoticeBanner kind="error" message={error} /> : null}

      <ImageUploader
        folder="events"
        label="Event Cover Banner"
        value={coverImage}
        storagePath={storagePath}
        onChange={({ url, storagePath: nextPath }) => {
          setCoverImage(url);
          setStoragePath(nextPath);
        }}
        onPasswordResetRequired={onPasswordResetRequired}
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <AdminField label="Event Title" required>
          <input
            type="text"
            required
            value={title}
            onChange={(e) => {
              const v = e.target.value;
              setTitle(v);
              if (!slugTouched) setSlug(slugifyText(v));
            }}
            className={adminInputClass}
          />
        </AdminField>

        <AdminField label="URL Slug" required>
          <input
            type="text"
            required
            value={slug}
            onChange={(e) => {
              setSlugTouched(true);
              setSlug(slugifyText(e.target.value));
            }}
            className={adminInputClass}
          />
        </AdminField>

        <AdminField label="Lifecycle Status" required>
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value as 'upcoming' | 'completed')}
            className={adminInputClass}
          >
            <option value="upcoming">Upcoming</option>
            <option value="completed">Completed</option>
          </select>
        </AdminField>

        <AdminField label="Delivery Mode" required>
          <select
            value={mode}
            onChange={(e) => setMode(e.target.value as 'Online' | 'Offline' | 'Hybrid')}
            className={adminInputClass}
          >
            <option value="Hybrid">Hybrid</option>
            <option value="Offline">Offline</option>
            <option value="Online">Online</option>
          </select>
        </AdminField>

        <AdminField label="Date Label" required>
          <input
            type="text"
            required
            value={dateLabel}
            onChange={(e) => setDateLabel(e.target.value)}
            placeholder="e.g. October 18, 2026"
            className={adminInputClass}
          />
        </AdminField>

        <AdminField label="Time Label">
          <input
            type="text"
            value={timeLabel}
            onChange={(e) => setTimeLabel(e.target.value)}
            placeholder="e.g. 10:00 AM - 6:00 PM IST"
            className={adminInputClass}
          />
        </AdminField>

        <AdminField label="Location" required>
          <input
            type="text"
            required
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            className={adminInputClass}
          />
        </AdminField>

        <AdminField label="Category" required>
          <input
            type="text"
            required
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className={adminInputClass}
          />
        </AdminField>

        <AdminField label="Attendees / Reach Label" required>
          <input
            type="text"
            required
            value={attendeesLabel}
            onChange={(e) => setAttendeesLabel(e.target.value)}
            className={adminInputClass}
          />
        </AdminField>

        <AdminField label="Sort Order">
          <input
            type="number"
            value={sortOrder}
            onChange={(e) => setSortOrder(e.target.value)}
            className={adminInputClass}
          />
        </AdminField>

        <AdminField label="Recognition / Tracks Label">
          <input
            type="text"
            value={prizePool}
            onChange={(e) => setPrizePool(e.target.value)}
            placeholder="e.g. Swag Kits & Mentor Reviews"
            className={adminInputClass}
          />
        </AdminField>

        <AdminField label="Deadline Label">
          <input
            type="text"
            value={deadlineLabel}
            onChange={(e) => setDeadlineLabel(e.target.value)}
            className={adminInputClass}
          />
        </AdminField>

        <AdminField label="External URL" hint="https://">
          <input
            type="url"
            value={externalUrl}
            onChange={(e) => setExternalUrl(e.target.value)}
            className={adminInputClass}
          />
        </AdminField>

        <AdminField label="Internal Route" hint="/ai-sparks etc.">
          <input
            type="text"
            value={internalRoute}
            onChange={(e) => setInternalRoute(e.target.value)}
            placeholder="/ai-sparks"
            className={adminInputClass}
          />
        </AdminField>
      </div>

      <AdminField label="Tagline / Summary" required>
        <textarea
          required
          rows={2}
          value={tagline}
          onChange={(e) => setTagline(e.target.value)}
          className={adminInputClass}
        />
      </AdminField>

      <AdminField label="Highlights" hint="One highlight per line">
        <textarea
          rows={3}
          value={highlightsText}
          onChange={(e) => setHighlightsText(e.target.value)}
          placeholder={'Hands-on workshops\nLive system architecture reviews'}
          className={adminInputClass}
        />
      </AdminField>

      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold uppercase tracking-[0.08em] text-[#B4B4C2]">
            Speakers
          </span>
          <button
            type="button"
            onClick={() => setSpeakers((prev) => [...prev, { name: '', title: '' }])}
            className="inline-flex items-center gap-1 rounded-xl border border-white/[0.1] bg-white/[0.04] px-2.5 py-1 text-xs font-semibold text-white hover:bg-white/[0.08]"
          >
            <Plus size={12} />
            Add Speaker
          </button>
        </div>
        {speakers.map((spk, idx) => (
          <div key={idx} className="grid grid-cols-1 gap-2 sm:grid-cols-12">
            <input
              type="text"
              placeholder="Speaker Name"
              value={spk.name}
              onChange={(e) =>
                setSpeakers((prev) =>
                  prev.map((item, i) =>
                    i === idx ? { ...item, name: e.target.value } : item,
                  ),
                )
              }
              className={`${adminInputClass} sm:col-span-5`}
            />
            <input
              type="text"
              placeholder="Title / Company"
              value={spk.title}
              onChange={(e) =>
                setSpeakers((prev) =>
                  prev.map((item, i) =>
                    i === idx ? { ...item, title: e.target.value } : item,
                  ),
                )
              }
              className={`${adminInputClass} sm:col-span-6`}
            />
            <button
              type="button"
              onClick={() =>
                setSpeakers((prev) => prev.filter((_, i) => i !== idx))
              }
              className="flex items-center justify-center rounded-xl border border-white/[0.08] bg-white/[0.03] px-3 py-2 text-[#9093A4] hover:text-rose-300 sm:col-span-1"
            >
              <Trash2 size={14} />
            </button>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <AdminToggleSwitch
          label="Registration Open"
          checked={registrationOpen}
          onChange={setRegistrationOpen}
        />
        <AdminToggleSwitch
          label="Published on /events"
          checked={isPublished}
          onChange={setIsPublished}
        />
      </div>

    </AdminModalForm>
  );
};

const OpportunityForm: React.FC<{
  initial: OpportunityRow | null;
  onCancel: () => void;
  onPasswordResetRequired: () => void;
  onSaved: (message: string) => Promise<void>;
}> = ({ initial, onCancel, onPasswordResetRequired, onSaved }) => {
  const [title, setTitle] = useState(initial?.title || '');
  const [slug, setSlug] = useState(initial?.slug || '');
  const [slugTouched, setSlugTouched] = useState(Boolean(initial));
  const [organization, setOrganization] = useState(initial?.organization || '');
  const [category, setCategory] = useState<OpportunityRow['category']>(
    initial?.category || 'Hackathons',
  );
  const [deadlineLabel, setDeadlineLabel] = useState(initial?.deadline_label || '');
  const [location, setLocation] = useState(initial?.location || 'India / Remote');
  const [stipendOrPrize, setStipendOrPrize] = useState(
    initial?.stipend_or_prize || '',
  );
  const [applyUrl, setApplyUrl] = useState(initial?.apply_url || '');
  const [ctaLabel, setCtaLabel] = useState(initial?.cta_label || 'View Details');
  const [tagsText, setTagsText] = useState(
    Array.isArray(initial?.tags) ? initial.tags.join(', ') : '',
  );
  const [detailsText, setDetailsText] = useState(
    Array.isArray(initial?.details) ? initial.details.join('\n') : '',
  );
  const [summary, setSummary] = useState(initial?.summary || '');
  const [sortOrder, setSortOrder] = useState(String(initial?.sort_order ?? 0));
  const [isFeatured, setIsFeatured] = useState(initial?.is_featured ?? false);
  const [isPublished, setIsPublished] = useState(initial?.is_published ?? true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    const resolvedSlug = slug.trim() || slugifyText(title);
    if (!resolvedSlug) {
      setError('Enter a valid URL slug.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await submitContentMutation('opportunities', initial?.id, {
        slug: resolvedSlug,
        title: title.trim(),
        organization: organization.trim(),
        category,
        deadline_label: deadlineLabel.trim(),
        location: location.trim(),
        stipend_or_prize: stipendOrPrize.trim(),
        apply_url: applyUrl.trim(),
        cta_label: ctaLabel.trim() || 'View Details',
        tags: parseCommaTags(tagsText),
        details: parseCsvLines(detailsText),
        summary: summary.trim(),
        is_featured: isFeatured,
        is_published: isPublished,
        sort_order: Number(sortOrder) || 0,
      });
      await onSaved(initial ? 'Opportunity updated.' : 'Opportunity created.');
    } catch (err) {
      if (isPasswordResetRequiredError(err)) {
        onPasswordResetRequired();
        return;
      }
      setError(err instanceof Error ? err.message : 'Unable to save opportunity.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <AdminModalForm
      onSubmit={handleSubmit}
      footer={
        <FormActionsBar saving={saving} isEdit={Boolean(initial)} onCancel={onCancel} />
      }
    >
      {error ? <AdminNoticeBanner kind="error" message={error} /> : null}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <AdminField label="Title" required>
          <input
            type="text"
            required
            value={title}
            onChange={(e) => {
              const v = e.target.value;
              setTitle(v);
              if (!slugTouched) setSlug(slugifyText(v));
            }}
            className={adminInputClass}
          />
        </AdminField>

        <AdminField label="URL Slug" required>
          <input
            type="text"
            required
            value={slug}
            onChange={(e) => {
              setSlugTouched(true);
              setSlug(slugifyText(e.target.value));
            }}
            className={adminInputClass}
          />
        </AdminField>

        <AdminField label="Organization" required>
          <input
            type="text"
            required
            value={organization}
            onChange={(e) => setOrganization(e.target.value)}
            className={adminInputClass}
          />
        </AdminField>

        <AdminField label="Category" required>
          <select
            value={category}
            onChange={(e) =>
              setCategory(e.target.value as OpportunityRow['category'])
            }
            className={adminInputClass}
          >
            <option value="Hackathons">Hackathons</option>
            <option value="Internships">Internships</option>
            <option value="Workshops">Workshops</option>
            <option value="Tech Updates">Tech Updates</option>
          </select>
        </AdminField>

        <AdminField label="Deadline Label" required>
          <input
            type="text"
            required
            value={deadlineLabel}
            onChange={(e) => setDeadlineLabel(e.target.value)}
            placeholder="e.g. Rolling · Q2 2026"
            className={adminInputClass}
          />
        </AdminField>

        <AdminField label="Location" required>
          <input
            type="text"
            required
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            className={adminInputClass}
          />
        </AdminField>

        <AdminField label="Program Track / Stipend Label">
          <input
            type="text"
            value={stipendOrPrize}
            onChange={(e) => setStipendOrPrize(e.target.value)}
            className={adminInputClass}
          />
        </AdminField>

        <AdminField label="CTA Button Text" required>
          <input
            type="text"
            required
            value={ctaLabel}
            onChange={(e) => setCtaLabel(e.target.value)}
            className={adminInputClass}
          />
        </AdminField>

        <AdminField label="Apply / Details URL" required hint="/route or https://">
          <input
            type="text"
            required
            value={applyUrl}
            onChange={(e) => setApplyUrl(e.target.value)}
            className={adminInputClass}
          />
        </AdminField>

        <AdminField label="Sort Order">
          <input
            type="number"
            value={sortOrder}
            onChange={(e) => setSortOrder(e.target.value)}
            className={adminInputClass}
          />
        </AdminField>
      </div>

      <AdminField label="Summary" required>
        <textarea
          required
          rows={3}
          value={summary}
          onChange={(e) => setSummary(e.target.value)}
          className={adminInputClass}
        />
      </AdminField>

      <AdminField label="Tags" hint="Comma-separated">
        <input
          type="text"
          value={tagsText}
          onChange={(e) => setTagsText(e.target.value)}
          placeholder="AI, Open Source, Remote"
          className={adminInputClass}
        />
      </AdminField>

      <AdminField label="Eligibility / Key Points" hint="One item per line">
        <textarea
          rows={3}
          value={detailsText}
          onChange={(e) => setDetailsText(e.target.value)}
          className={adminInputClass}
        />
      </AdminField>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <AdminToggleSwitch
          label="Featured Card"
          description="Highlight near top of feed."
          checked={isFeatured}
          onChange={setIsFeatured}
        />
        <AdminToggleSwitch
          label="Published"
          checked={isPublished}
          onChange={setIsPublished}
        />
      </div>

    </AdminModalForm>
  );
};

const TeamForm: React.FC<{
  initial: TeamRow | null;
  onCancel: () => void;
  onPasswordResetRequired: () => void;
  onSaved: (message: string) => Promise<void>;
}> = ({ initial, onCancel, onPasswordResetRequired, onSaved }) => {
  const [name, setName] = useState(initial?.name || '');
  const [slug, setSlug] = useState(initial?.slug || '');
  const [slugTouched, setSlugTouched] = useState(Boolean(initial));
  const [initials, setInitials] = useState(initial?.initials || '');
  const [initialsTouched, setInitialsTouched] = useState(Boolean(initial));
  const [role, setRole] = useState(initial?.role || '');
  const [department, setDepartment] = useState(initial?.department || '');
  const [college, setCollege] = useState(initial?.college || '');
  const [bio, setBio] = useState(initial?.bio || '');
  const [avatarUrl, setAvatarUrl] = useState(initial?.avatar_url || '');
  const [storagePath, setStoragePath] = useState(initial?.storage_path || '');
  const [linkedinUrl, setLinkedinUrl] = useState(initial?.linkedin_url || '');
  const [githubUrl, setGithubUrl] = useState(initial?.github_url || '');
  const [sortOrder, setSortOrder] = useState(String(initial?.sort_order ?? 0));
  const [isActive, setIsActive] = useState(initial?.is_active ?? true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    const resolvedSlug = slug.trim() || slugifyText(name);
    const resolvedInitials = (initials.trim() || computeInitials(name)).slice(0, 4);
    if (!resolvedSlug) {
      setError('Enter a valid URL slug.');
      return;
    }
    if (resolvedInitials.length < 1) {
      setError('Enter valid initials fallback.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await submitContentMutation('team', initial?.id, {
        slug: resolvedSlug,
        name: name.trim(),
        role: role.trim(),
        department: department.trim(),
        college: college.trim(),
        bio: bio.trim(),
        avatar_url: avatarUrl.trim(),
        storage_path: storagePath.trim(),
        initials: resolvedInitials,
        linkedin_url: linkedinUrl.trim(),
        github_url: githubUrl.trim(),
        sort_order: Number(sortOrder) || 0,
        is_active: isActive,
      });
      await onSaved(initial ? 'Team member updated.' : 'Team member added.');
    } catch (err) {
      if (isPasswordResetRequiredError(err)) {
        onPasswordResetRequired();
        return;
      }
      setError(err instanceof Error ? err.message : 'Unable to save team member.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <AdminModalForm
      onSubmit={handleSubmit}
      footer={
        <FormActionsBar saving={saving} isEdit={Boolean(initial)} onCancel={onCancel} />
      }
    >
      {error ? <AdminNoticeBanner kind="error" message={error} /> : null}

      <ImageUploader
        folder="team"
        label="Profile Photo"
        value={avatarUrl}
        storagePath={storagePath}
        onChange={({ url, storagePath: nextPath }) => {
          setAvatarUrl(url);
          setStoragePath(nextPath);
        }}
        onPasswordResetRequired={onPasswordResetRequired}
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <AdminField label="Full Name" required>
          <input
            type="text"
            required
            value={name}
            onChange={(e) => {
              const v = e.target.value;
              setName(v);
              if (!slugTouched) setSlug(slugifyText(v));
              if (!initialsTouched) setInitials(computeInitials(v));
            }}
            className={adminInputClass}
          />
        </AdminField>

        <AdminField label="URL Slug" required>
          <input
            type="text"
            required
            value={slug}
            onChange={(e) => {
              setSlugTouched(true);
              setSlug(slugifyText(e.target.value));
            }}
            className={adminInputClass}
          />
        </AdminField>

        <AdminField label="Role / Title" required>
          <input
            type="text"
            required
            value={role}
            onChange={(e) => setRole(e.target.value)}
            className={adminInputClass}
          />
        </AdminField>

        <AdminField label="Department / Track">
          <input
            type="text"
            value={department}
            onChange={(e) => setDepartment(e.target.value)}
            placeholder="e.g. Operations, Engineering"
            className={adminInputClass}
          />
        </AdminField>

        <AdminField label="College / Organization">
          <input
            type="text"
            value={college}
            onChange={(e) => setCollege(e.target.value)}
            className={adminInputClass}
          />
        </AdminField>

        <AdminField label="Initials Fallback" required>
          <input
            type="text"
            required
            maxLength={4}
            value={initials}
            onChange={(e) => {
              setInitialsTouched(true);
              setInitials(e.target.value.toUpperCase());
            }}
            className={adminInputClass}
          />
        </AdminField>

        <AdminField label="LinkedIn URL">
          <input
            type="url"
            value={linkedinUrl}
            onChange={(e) => setLinkedinUrl(e.target.value)}
            className={adminInputClass}
          />
        </AdminField>

        <AdminField label="GitHub URL">
          <input
            type="url"
            value={githubUrl}
            onChange={(e) => setGithubUrl(e.target.value)}
            className={adminInputClass}
          />
        </AdminField>

        <AdminField label="Sort Order">
          <input
            type="number"
            value={sortOrder}
            onChange={(e) => setSortOrder(e.target.value)}
            className={adminInputClass}
          />
        </AdminField>
      </div>

      <AdminField label="Short Bio">
        <textarea
          rows={2}
          value={bio}
          onChange={(e) => setBio(e.target.value)}
          className={adminInputClass}
        />
      </AdminField>

      <AdminToggleSwitch
        label="Active on Public Site"
        checked={isActive}
        onChange={setIsActive}
      />

    </AdminModalForm>
  );
};

const LibraryForm: React.FC<{
  initial: LibraryRow | null;
  onCancel: () => void;
  onPasswordResetRequired: () => void;
  onSaved: (message: string) => Promise<void>;
}> = ({ initial, onCancel, onPasswordResetRequired, onSaved }) => {
  const [title, setTitle] = useState(initial?.title || '');
  const [slug, setSlug] = useState(initial?.slug || '');
  const [slugTouched, setSlugTouched] = useState(Boolean(initial));
  const [category, setCategory] = useState<LibraryRow['category']>(
    initial?.category || 'Notes',
  );
  const [company, setCompany] = useState(initial?.company || '');
  const [difficulty, setDifficulty] = useState(initial?.difficulty || '');
  const [countLabel, setCountLabel] = useState(initial?.count_label || 'Study Pack');
  const [formatLabel, setFormatLabel] = useState(
    initial?.format_label || 'Structured Sheet',
  );
  const [updatedLabel, setUpdatedLabel] = useState(initial?.updated_label || '2026');
  const [description, setDescription] = useState(initial?.description || '');
  const [resourceUrl, setResourceUrl] = useState(initial?.resource_url || '');
  const [coverImage, setCoverImage] = useState(initial?.cover_image || '');
  const [storagePath, setStoragePath] = useState(initial?.storage_path || '');
  const [tagsText, setTagsText] = useState(
    Array.isArray(initial?.tags) ? initial.tags.join(', ') : '',
  );
  const [previewItemsText, setPreviewItemsText] = useState(
    Array.isArray(initial?.preview_items) ? initial.preview_items.join('\n') : '',
  );
  const [previewSnippet, setPreviewSnippet] = useState(
    initial?.preview_snippet || '',
  );
  const [sortOrder, setSortOrder] = useState(String(initial?.sort_order ?? 0));
  const [isPublished, setIsPublished] = useState(initial?.is_published ?? true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    const resolvedSlug = slug.trim() || slugifyText(title);
    if (!resolvedSlug) {
      setError('Enter a valid URL slug.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await submitContentMutation('library', initial?.id, {
        slug: resolvedSlug,
        title: title.trim(),
        category,
        company: company.trim(),
        difficulty: difficulty.trim(),
        count_label: countLabel.trim() || 'Study Pack',
        format_label: formatLabel.trim() || 'Structured Sheet',
        updated_label: updatedLabel.trim() || '2026',
        description: description.trim(),
        resource_url: resourceUrl.trim(),
        cover_image: coverImage.trim(),
        storage_path: storagePath.trim(),
        tags: parseCommaTags(tagsText),
        preview_items: parseCsvLines(previewItemsText),
        preview_snippet: previewSnippet.trim(),
        is_published: isPublished,
        sort_order: Number(sortOrder) || 0,
      });
      await onSaved(initial ? 'Library resource updated.' : 'Library resource created.');
    } catch (err) {
      if (isPasswordResetRequiredError(err)) {
        onPasswordResetRequired();
        return;
      }
      setError(err instanceof Error ? err.message : 'Unable to save resource.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <AdminModalForm
      onSubmit={handleSubmit}
      footer={
        <FormActionsBar saving={saving} isEdit={Boolean(initial)} onCancel={onCancel} />
      }
    >
      {error ? <AdminNoticeBanner kind="error" message={error} /> : null}

      <ImageUploader
        folder="library"
        label="Cover Thumbnail (Optional)"
        value={coverImage}
        storagePath={storagePath}
        onChange={({ url, storagePath: nextPath }) => {
          setCoverImage(url);
          setStoragePath(nextPath);
        }}
        onPasswordResetRequired={onPasswordResetRequired}
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <AdminField label="Resource Title" required>
          <input
            type="text"
            required
            value={title}
            onChange={(e) => {
              const v = e.target.value;
              setTitle(v);
              if (!slugTouched) setSlug(slugifyText(v));
            }}
            className={adminInputClass}
          />
        </AdminField>

        <AdminField label="URL Slug" required>
          <input
            type="text"
            required
            value={slug}
            onChange={(e) => {
              setSlugTouched(true);
              setSlug(slugifyText(e.target.value));
            }}
            className={adminInputClass}
          />
        </AdminField>

        <AdminField label="Category" required>
          <select
            value={category}
            onChange={(e) =>
              setCategory(e.target.value as LibraryRow['category'])
            }
            className={adminInputClass}
          >
            <option value="Previous Year Questions">Previous Year Questions</option>
            <option value="Notes">Notes</option>
            <option value="Problem Statements">Problem Statements</option>
          </select>
        </AdminField>

        <AdminField label="Company / Track Tag">
          <input
            type="text"
            value={company}
            onChange={(e) => setCompany(e.target.value)}
            placeholder="e.g. Microsoft, Systems"
            className={adminInputClass}
          />
        </AdminField>

        <AdminField label="Difficulty">
          <input
            type="text"
            value={difficulty}
            onChange={(e) => setDifficulty(e.target.value)}
            placeholder="e.g. Medium-Hard"
            className={adminInputClass}
          />
        </AdminField>

        <AdminField label="Count / Volume Label" required>
          <input
            type="text"
            required
            value={countLabel}
            onChange={(e) => setCountLabel(e.target.value)}
            placeholder="e.g. 42 Problems"
            className={adminInputClass}
          />
        </AdminField>

        <AdminField label="Format Label" required>
          <input
            type="text"
            required
            value={formatLabel}
            onChange={(e) => setFormatLabel(e.target.value)}
            className={adminInputClass}
          />
        </AdminField>

        <AdminField label="Updated Label" required>
          <input
            type="text"
            required
            value={updatedLabel}
            onChange={(e) => setUpdatedLabel(e.target.value)}
            className={adminInputClass}
          />
        </AdminField>

        <AdminField label="Resource Link" hint="https:// or /route">
          <input
            type="text"
            value={resourceUrl}
            onChange={(e) => setResourceUrl(e.target.value)}
            className={adminInputClass}
          />
        </AdminField>

        <AdminField label="Sort Order">
          <input
            type="number"
            value={sortOrder}
            onChange={(e) => setSortOrder(e.target.value)}
            className={adminInputClass}
          />
        </AdminField>
      </div>

      <AdminField label="Description" required>
        <textarea
          required
          rows={3}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          className={adminInputClass}
        />
      </AdminField>

      <AdminField label="Tags" hint="Comma-separated">
        <input
          type="text"
          value={tagsText}
          onChange={(e) => setTagsText(e.target.value)}
          className={adminInputClass}
        />
      </AdminField>

      <AdminField label="Preview Bullet Items" hint="One item per line">
        <textarea
          rows={3}
          value={previewItemsText}
          onChange={(e) => setPreviewItemsText(e.target.value)}
          className={adminInputClass}
        />
      </AdminField>

      <AdminField label="Preview Snippet / Walkthrough" hint="Optional">
        <textarea
          rows={2}
          value={previewSnippet}
          onChange={(e) => setPreviewSnippet(e.target.value)}
          className={adminInputClass}
        />
      </AdminField>

      <AdminToggleSwitch
        label="Published on /library"
        checked={isPublished}
        onChange={setIsPublished}
      />

    </AdminModalForm>
  );
};


