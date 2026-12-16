import type {
  Ambassador,
  BroadcastItem,
  CnxEvent,
  LibraryResource,
  OpportunityItem,
  TeamMember,
} from '../types';

export interface PublicContentPayload {
  ambassadors: Ambassador[];
  broadcast: BroadcastItem | null;
  events: CnxEvent[];
  opportunities: OpportunityItem[];
  team: TeamMember[];
  library: LibraryResource[];
}

export interface PublicContentResult {
  configured: boolean;
  data: PublicContentPayload | null;
}

interface RawAmbassador {
  id: string;
  slug: string;
  name: string;
  college: string;
  short_college: string;
  city: string;
  cohort: string;
  initials: string;
  focus: string;
  avatar_url?: string | null;
  linkedin_url?: string | null;
}

interface RawBroadcast {
  id: string;
  title: string;
  message: string;
  severity: 'info' | 'event' | 'urgent';
  cta_label?: string | null;
  cta_url?: string | null;
}

interface RawEvent {
  id: string;
  slug: string;
  status: 'upcoming' | 'completed';
  title: string;
  tagline: string;
  date_label: string;
  time_label?: string | null;
  location: string;
  mode: 'Online' | 'Offline' | 'Hybrid';
  attendees_label: string;
  category: string;
  cover_image?: string | null;
  highlights?: string[];
  speakers?: { name: string; title?: string }[];
  prize_pool?: string | null;
  deadline_label?: string | null;
  external_url?: string | null;
  internal_route?: string | null;
}

interface RawOpportunity {
  id: string;
  slug: string;
  title: string;
  organization: string;
  category: OpportunityItem['category'];
  deadline_label: string;
  location: string;
  stipend_or_prize?: string | null;
  apply_url: string;
  cta_label: string;
  tags?: string[];
  details?: string[];
  summary: string;
  is_featured?: boolean;
}

interface RawTeamMember {
  id: string;
  slug: string;
  name: string;
  role: string;
  department?: string | null;
  college?: string | null;
  avatar_url?: string | null;
  initials: string;
  linkedin_url?: string | null;
}

interface RawLibraryResource {
  id: string;
  slug: string;
  title: string;
  category: LibraryResource['category'];
  company?: string | null;
  difficulty?: string | null;
  count_label: string;
  format_label: string;
  updated_label: string;
  description: string;
  resource_url?: string | null;
  cover_image?: string | null;
  tags?: string[];
  preview_items?: string[];
  preview_snippet?: string | null;
}

export function isAbortError(err: unknown): boolean {
  return (
    (err instanceof DOMException && err.name === 'AbortError') ||
    (err instanceof Error && err.name === 'AbortError')
  );
}

export async function fetchPublicContent(signal?: AbortSignal): Promise<PublicContentResult> {
  try {
    if (signal?.aborted) {
      return { configured: false, data: null };
    }
    const res = await fetch('/api/public/content', {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal,
    });
    if (!res.ok) return { configured: false, data: null };

    const json = (await res.json()) as {
      configured?: boolean;
      data?: {
        ambassadors?: RawAmbassador[];
        broadcast?: RawBroadcast | null;
        events?: RawEvent[];
        opportunities?: RawOpportunity[];
        team?: RawTeamMember[];
        library?: RawLibraryResource[];
      } | null;
    };

    if (!json.configured || !json.data) {
      return { configured: Boolean(json.configured), data: null };
    }

    const ambassadors: Ambassador[] = (json.data.ambassadors ?? []).map((a) => ({
      id: a.slug || a.id,
      name: a.name,
      college: a.college,
      shortCollege: a.short_college,
      city: a.city,
      cohort: a.cohort,
      initials: a.initials,
      focus: a.focus,
      avatarUrl: a.avatar_url ?? undefined,
      linkedinUrl: a.linkedin_url || 'https://www.linkedin.com/company/codeneurax',
    }));

    const broadcast: BroadcastItem | null = json.data.broadcast
      ? {
          id: json.data.broadcast.id,
          title: json.data.broadcast.title,
          message: json.data.broadcast.message,
          severity: json.data.broadcast.severity,
          ctaLabel: json.data.broadcast.cta_label ?? null,
          ctaUrl: json.data.broadcast.cta_url ?? null,
        }
      : null;

    const events: CnxEvent[] = (json.data.events ?? []).map((e) => {
      const leadSpeaker = Array.isArray(e.speakers) && e.speakers.length > 0 ? e.speakers[0] : null;
      return {
        id: e.slug || e.id,
        title: e.title,
        subtitle: e.tagline,
        status: e.status === 'upcoming' ? 'Upcoming' : 'Completed',
        date: e.date_label,
        time: e.time_label ?? undefined,
        mode: e.mode,
        venueOrPlatform: e.location,
        attendeesOrTarget: e.attendees_label,
        speaker: leadSpeaker?.name || undefined,
        speakerTitle: leadSpeaker?.title || undefined,
        category: e.category,
        highlights: Array.isArray(e.highlights) ? e.highlights : [],
        prizePool: e.prize_pool ?? undefined,
        deadline: e.deadline_label ?? undefined,
        externalUrl: e.external_url ?? undefined,
        internalRoute: e.internal_route ?? undefined,
        image: e.cover_image ?? undefined,
      };
    });

    const opportunities: OpportunityItem[] = (json.data.opportunities ?? []).map((o) => ({
      id: o.slug || o.id,
      title: o.title,
      organization: o.organization,
      category: o.category,
      deadline: o.deadline_label,
      locationOrMode: o.location,
      summary: o.summary,
      details: Array.isArray(o.details) ? o.details : [],
      tags: Array.isArray(o.tags) ? o.tags : [],
      featured: Boolean(o.is_featured),
      externalUrl: o.apply_url,
      ctaLabel: o.cta_label,
      stipendOrPrize: o.stipend_or_prize ?? undefined,
    }));

    const team: TeamMember[] = (json.data.team ?? []).map((t) => ({
      id: t.slug || t.id,
      name: t.name,
      role: t.role,
      affiliation: t.department || t.college || 'CodeNeuraX Core Team',
      avatar: t.avatar_url ?? undefined,
      initials: t.initials,
      linkedinUrl: t.linkedin_url || 'https://www.linkedin.com/company/codeneurax',
    }));

    const library: LibraryResource[] = (json.data.library ?? []).map((l) => ({
      id: l.slug || l.id,
      title: l.title,
      category: l.category,
      countLabel: l.count_label,
      format: l.format_label,
      updatedAt: l.updated_label,
      tags: Array.isArray(l.tags) ? l.tags : [],
      summary: l.description,
      sampleTopics: Array.isArray(l.preview_items) ? l.preview_items : [],
      previewSnippet: l.preview_snippet || '',
      company: l.company ?? null,
      difficulty: l.difficulty ?? null,
      resourceUrl: l.resource_url ?? null,
      coverImage: l.cover_image ?? null,
    }));

    return {
      configured: true,
      data: { ambassadors, broadcast, events, opportunities, team, library },
    };
  } catch {
    return { configured: false, data: null };
  }
}

export type ApplicationTrack = 'ambassador' | 'core-team';

export type PublicAmbassadorStatusValue =
  | 'pending'
  | 'under_review'
  | 'accepted'
  | 'rejected';

export interface AmbassadorReceipt {
  id: string;
  email: string;
  statusToken?: string;
  submittedAt?: string;
}

export interface AmbassadorStatusResult {
  ok: boolean;
  status: number;
  found: boolean;
  applicationStatus: PublicAmbassadorStatusValue | null;
  roleTitle?: string;
  submittedAt?: string;
  updatedAt?: string;
  retryAfter?: number;
  error?: string;
  aborted?: boolean;
}

const RECEIPT_STORAGE_KEYS: Record<ApplicationTrack, string> = {
  ambassador: 'cnx_ambassador_receipt_v1',
  'core-team': 'cnx_coreteam_receipt_v1',
};

export function readApplicationReceipt(track: ApplicationTrack): AmbassadorReceipt | null {
  try {
    const raw = localStorage.getItem(RECEIPT_STORAGE_KEYS[track]);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<AmbassadorReceipt>;
    if (
      parsed &&
      typeof parsed.id === 'string' &&
      typeof parsed.email === 'string' &&
      parsed.email.includes('@')
    ) {
      return {
        id: parsed.id,
        email: parsed.email,
        statusToken:
          typeof parsed.statusToken === 'string' ? parsed.statusToken : undefined,
        submittedAt:
          typeof parsed.submittedAt === 'string' ? parsed.submittedAt : undefined,
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function saveApplicationReceipt(
  track: ApplicationTrack,
  receipt: AmbassadorReceipt,
): void {
  try {
    localStorage.setItem(RECEIPT_STORAGE_KEYS[track], JSON.stringify(receipt));
  } catch {
    /* ignore storage quota or private mode errors */
  }
}

export function readAmbassadorReceipt(): AmbassadorReceipt | null {
  return readApplicationReceipt('ambassador');
}

export function saveAmbassadorReceipt(receipt: AmbassadorReceipt): void {
  saveApplicationReceipt('ambassador', receipt);
}

export async function submitPublicForm(payload: Record<string, unknown>): Promise<{
  ok: boolean;
  status: number;
  id?: string;
  applicationStatus?: string;
  statusToken?: string;
  submittedAt?: string;
  error?: string;
}> {
  try {
    const res = await fetch('/api/public/submit', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-CNX-Requested-With': 'fetch',
      },
      body: JSON.stringify(payload),
    });
    const rawText = await res.text().catch(() => '');
    let parsed: unknown = null;
    if (rawText.trim()) {
      try {
        parsed = JSON.parse(rawText);
      } catch {
        parsed = rawText;
      }
    }
    const data = (
      parsed && typeof parsed === 'object' ? parsed : {}
    ) as {
      id?: string;
      status?: string;
      statusToken?: string;
      submittedAt?: string;
      error?: unknown;
      message?: unknown;
    };
    return {
      ok: res.ok,
      status: res.status,
      id: data.id,
      applicationStatus: data.status,
      statusToken: data.statusToken,
      submittedAt: data.submittedAt,
      error: res.ok
        ? undefined
        : extractErrorMessage(parsed ?? data, `Request failed (${res.status})`),
    };
  } catch {
    return { ok: false, status: 0, error: 'Network error' };
  }
}

export async function fetchApplicationStatus(params: {
  track: ApplicationTrack;
  email: string;
  id?: string;
  statusToken?: string;
  signal?: AbortSignal;
}): Promise<AmbassadorStatusResult> {
  const { signal } = params;
  if (signal?.aborted) {
    return {
      ok: false,
      status: 0,
      found: false,
      applicationStatus: null,
      aborted: true,
    };
  }
  try {
    const qs = new URLSearchParams({
      action: 'application-status',
      track: params.track,
      email: params.email.trim(),
    });
    if (params.id && params.statusToken) {
      qs.set('id', params.id);
      qs.set('token', params.statusToken);
    }
    const res = await fetch(`/api/public/submit?${qs.toString()}`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal,
    });
    if (signal?.aborted) {
      return {
        ok: false,
        status: 0,
        found: false,
        applicationStatus: null,
        aborted: true,
      };
    }
    let rawText = '';
    try {
      rawText = await res.text();
    } catch (err) {
      if (signal?.aborted || isAbortError(err)) {
        return {
          ok: false,
          status: 0,
          found: false,
          applicationStatus: null,
          aborted: true,
        };
      }
      rawText = '';
    }
    let parsed: unknown = null;
    if (rawText.trim()) {
      try {
        parsed = JSON.parse(rawText);
      } catch {
        parsed = rawText;
      }
    }
    const data = (
      parsed && typeof parsed === 'object' ? parsed : {}
    ) as {
      found?: boolean;
      status?: PublicAmbassadorStatusValue | null;
      roleTitle?: string;
      submittedAt?: string;
      updatedAt?: string;
      retryAfter?: number;
      error?: unknown;
      message?: unknown;
    };
    return {
      ok: res.ok,
      status: res.status,
      found: Boolean(data.found),
      applicationStatus: data.status ?? null,
      roleTitle: data.roleTitle,
      submittedAt: data.submittedAt,
      updatedAt: data.updatedAt,
      retryAfter: data.retryAfter,
      error: res.ok
        ? undefined
        : extractErrorMessage(parsed ?? data, `Request failed (${res.status})`),
    };
  } catch (err) {
    if (signal?.aborted || isAbortError(err)) {
      return {
        ok: false,
        status: 0,
        found: false,
        applicationStatus: null,
        aborted: true,
      };
    }
    return {
      ok: false,
      status: 0,
      found: false,
      applicationStatus: null,
      error: 'Network error',
    };
  }
}

export async function fetchAmbassadorApplicationStatus(params: {
  email: string;
  id?: string;
  statusToken?: string;
  signal?: AbortSignal;
}): Promise<AmbassadorStatusResult> {
  return fetchApplicationStatus({ track: 'ambassador', ...params });
}

export async function getAdminResumeSignedUrl(
  applicationId: string,
): Promise<{ url: string; fileName: string }> {
  return adminFetch<{ url: string; fileName: string }>(
    `/api/admin/submissions?kind=applications&action=resume-url&id=${encodeURIComponent(applicationId)}`,
  );
}

// ----------------------------------------------------------------------------
// Hardened Admin API Client (Cookie Sessions + CSRF Header)
// ----------------------------------------------------------------------------

export function extractErrorMessage(body: unknown, fallback: string): string {
  if (typeof body === 'string') {
    const trimmed = body.trim();
    if (trimmed && !trimmed.startsWith('<')) return trimmed.slice(0, 240);
    return fallback;
  }
  if (body && typeof body === 'object') {
    const obj = body as Record<string, unknown>;
    if (typeof obj.error === 'string' && obj.error.trim()) {
      return obj.error.trim();
    }
    if (obj.error && typeof obj.error === 'object') {
      const nested = extractErrorMessage(obj.error, '');
      if (nested) return nested;
    }
    if (typeof obj.message === 'string' && obj.message.trim()) {
      return obj.message.trim();
    }
    if (typeof obj.reason === 'string' && obj.reason.trim()) {
      return obj.reason.trim();
    }
    if (typeof obj.code === 'string' && obj.code.trim()) {
      return `${fallback} (${obj.code.trim()})`;
    }
  }
  return fallback;
}

export function extractErrorCode(body: unknown): string | undefined {
  if (!body || typeof body !== 'object') return undefined;
  const obj = body as Record<string, unknown>;
  if (typeof obj.code === 'string' && obj.code.trim()) return obj.code.trim();
  if (obj.error && typeof obj.error === 'object') {
    const nestedCode = (obj.error as Record<string, unknown>).code;
    if (typeof nestedCode === 'string' && nestedCode.trim()) return nestedCode.trim();
  }
  if (typeof obj.error === 'string' && obj.error.trim()) return obj.error.trim();
  return undefined;
}

const unauthorizedListeners = new Set<() => void>();

export function onAdminUnauthorized(listener: () => void): () => void {
  unauthorizedListeners.add(listener);
  return () => {
    unauthorizedListeners.delete(listener);
  };
}

export function notifyAdminUnauthorized(): void {
  for (const listener of unauthorizedListeners) {
    listener();
  }
}

export class AdminRequestError extends Error {
  status: number;
  code?: string;
  reason?: string;
  retryAfter?: number;

  constructor(
    message: string,
    status: number,
    options?: { code?: string; reason?: string; retryAfter?: number },
  ) {
    super(message);
    this.status = status;
    this.code = options?.code;
    this.reason = options?.reason;
    this.retryAfter = options?.retryAfter;
  }
}

export interface AdminUserSession {
  id: string;
  name: string;
  role: 'super_admin' | 'editor';
  mustChangePassword: boolean;
  passwordResetReason: string | null;
  lastLoginAt: string | null;
  createdAt?: string;
}

export async function adminFetch<T>(url: string, init: RequestInit = {}): Promise<T> {
  const { signal } = init;
  if (signal?.aborted) {
    throw new DOMException('The operation was aborted.', 'AbortError');
  }

  const method = (init.method || 'GET').toUpperCase();
  const headers = new Headers(init.headers);
  if (!headers.has('Accept')) headers.set('Accept', 'application/json');

  if (method !== 'GET' && method !== 'HEAD') {
    headers.set('X-CNX-Requested-With', 'fetch');
    if (init.body && !headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json');
    }
  }

  const res = await fetch(url, {
    ...init,
    method,
    credentials: 'include',
    headers,
  });

  if (signal?.aborted) {
    throw new DOMException('The operation was aborted.', 'AbortError');
  }

  const contentType = res.headers.get('content-type') || '';
  let rawText = '';
  try {
    rawText = await res.text();
  } catch (err) {
    if (signal?.aborted || isAbortError(err)) {
      throw new DOMException('The operation was aborted.', 'AbortError');
    }
    rawText = '';
  }

  if (signal?.aborted) {
    throw new DOMException('The operation was aborted.', 'AbortError');
  }

  let parsedBody: unknown = null;
  if (rawText.trim()) {
    try {
      parsedBody = JSON.parse(rawText);
    } catch {
      parsedBody = rawText;
    }
  }

  if (!res.ok) {
    const isLoginAttempt =
      url === '/api/admin/auth' &&
      method === 'POST' &&
      typeof init.body === 'string' &&
      init.body.includes('"login"');
    if (res.status === 401 && !isLoginAttempt) {
      notifyAdminUnauthorized();
    }

    const fallback = `Request failed (${res.status})`;
    const bodyObj =
      parsedBody && typeof parsedBody === 'object'
        ? (parsedBody as Record<string, unknown>)
        : {};
    throw new AdminRequestError(extractErrorMessage(parsedBody, fallback), res.status, {
      code: extractErrorCode(parsedBody),
      reason: typeof bodyObj.reason === 'string' ? bodyObj.reason : undefined,
      retryAfter: typeof bodyObj.retryAfter === 'number' ? bodyObj.retryAfter : undefined,
    });
  }

  if (
    !contentType.includes('application/json') &&
    (parsedBody === null || typeof parsedBody === 'string')
  ) {
    return undefined as T;
  }

  return (parsedBody ?? {}) as T;
}

export async function uploadAdminImage(
  folder: 'ambassadors' | 'team' | 'events' | 'library',
  file: File,
): Promise<{ url: string; path: string; mimeType: string; bytes: number }> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('Failed reading image file.'));
    };
    reader.onerror = () => reject(new Error('Failed reading image file.'));
    reader.readAsDataURL(file);
  });

  return adminFetch('/api/admin/upload', {
    method: 'POST',
    body: JSON.stringify({
      folder,
      dataBase64: dataUrl,
    }),
  });
}
