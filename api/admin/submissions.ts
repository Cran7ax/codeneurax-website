import type { VercelRequest, VercelResponse } from '@vercel/node';
import { writeAuditLog } from '../../server/audit.js';
import { requireAdmin } from '../../server/auth.js';
import {
  csvEscape,
  readJsonBody,
  sendMethodNotAllowed,
  validateCsrfAndOrigin,
  withErrorBoundary,
} from '../../server/http.js';
import { getSupabaseAdmin, RESUMES_BUCKET } from '../../server/supabase.js';
import { submissionUpdateSchema, uuidSchema } from '../../server/validators.js';

function getQueryParam(req: VercelRequest, key: string): string {
  const val = req.query[key];
  return typeof val === 'string' ? val.trim() : '';
}

function buildInitials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'CN';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function toSlugBase(name: string): string {
  return (
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48) || 'ambassador'
  );
}

type EventSortOrder = 'oldest' | 'newest' | 'name_asc' | 'status';

const STATUS_SORT_WEIGHT: Record<string, number> = {
  pending: 0,
  reviewing: 1,
  shortlisted: 2,
  approved: 3,
  rejected: 4,
};

function compareChronologicalAsc(
  a: { created_at: string; id: string },
  b: { created_at: string; id: string },
): number {
  const diff = new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
  if (diff !== 0) return diff;
  return String(a.id).localeCompare(String(b.id));
}

function sortApplicationRows<
  T extends {
    id: string;
    applicant_name?: string | null;
    status?: string | null;
    created_at: string;
  },
>(rows: T[], sortMode: EventSortOrder): T[] {
  const copy = [...rows];
  if (sortMode === 'oldest') {
    copy.sort(compareChronologicalAsc);
    return copy;
  }
  if (sortMode === 'name_asc') {
    copy.sort((a, b) => {
      const cmp = String(a.applicant_name || '').localeCompare(
        String(b.applicant_name || ''),
        undefined,
        { sensitivity: 'base' },
      );
      return cmp !== 0 ? cmp : compareChronologicalAsc(a, b);
    });
    return copy;
  }
  if (sortMode === 'status') {
    copy.sort((a, b) => {
      const wa = STATUS_SORT_WEIGHT[String(a.status || 'pending')] ?? 99;
      const wb = STATUS_SORT_WEIGHT[String(b.status || 'pending')] ?? 99;
      return wa !== wb ? wa - wb : compareChronologicalAsc(a, b);
    });
    return copy;
  }
  copy.sort((a, b) => -compareChronologicalAsc(a, b));
  return copy;
}

async function handler(req: VercelRequest, res: VercelResponse): Promise<void> {
  const auth = await requireAdmin(req, res);
  if (!auth) return;

  if (!validateCsrfAndOrigin(req, res)) {
    return;
  }

  const supabase = getSupabaseAdmin();
  const method = (req.method || 'GET').toUpperCase();

  if (method === 'GET') {
    const kind = getQueryParam(req, 'kind') || 'applications';
    if (kind !== 'applications' && kind !== 'inquiries') {
      res.status(400).json({ error: 'Invalid kind parameter. Use applications or inquiries.' });
      return;
    }

    const format = getQueryParam(req, 'format');
    const filterStatus = getQueryParam(req, 'status');
    const filterType = getQueryParam(req, 'type');
    const eventKey = getQueryParam(req, 'eventKey');
    const eventTitle = getQueryParam(req, 'eventTitle');
    const sortParam = (getQueryParam(req, 'sort') ||
      (eventKey || eventTitle ? 'oldest' : 'newest')) as EventSortOrder;

    if (kind === 'applications') {
      const action = getQueryParam(req, 'action');
      if (action === 'resume-url') {
        const appIdCheck = uuidSchema.safeParse(getQueryParam(req, 'id'));
        if (!appIdCheck.success) {
          res.status(400).json({ error: 'Valid application ID required.' });
          return;
        }

        const { data: appRow, error: appErr } = await supabase
          .from('applications')
          .select('id, resume_path, resume_filename')
          .eq('id', appIdCheck.data)
          .maybeSingle();

        if (appErr || !appRow || !appRow.resume_path) {
          res.status(404).json({ error: 'No resume attached to this application.' });
          return;
        }

        const { data: signed, error: signErr } = await supabase.storage
          .from(RESUMES_BUCKET)
          .createSignedUrl(String(appRow.resume_path), 300);

        if (signErr || !signed?.signedUrl) {
          res.status(500).json({ error: 'Could not generate temporary resume URL.' });
          return;
        }

        await writeAuditLog({
          actorId: auth.user.id,
          actorName: auth.user.display_name,
          actorRole: auth.user.role,
          action: 'application_resume_viewed',
          entityType: 'applications',
          entityId: appIdCheck.data,
          ipHash: auth.ipHash,
        });

        res.status(200).json({
          url: signed.signedUrl,
          fileName: appRow.resume_filename || 'resume.pdf',
        });
        return;
      }

      let query = supabase
        .from('applications')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(1000);

      if (eventKey || eventTitle) {
        query = query.eq('type', 'event');
      } else {
        if (filterStatus && filterStatus !== 'all') {
          query = query.eq('status', filterStatus);
        }
        if (filterType && filterType !== 'all') {
          query = query.eq('type', filterType);
        }
      }

      const [appsRes, eventsRes] = await Promise.all([
        query,
        format === 'csv'
          ? Promise.resolve({ data: [], error: null })
          : supabase
              .from('events')
              .select('id, slug, title, status, date_label, mode, is_published, sort_order')
              .order('sort_order', { ascending: true })
              .order('created_at', { ascending: false }),
      ]);

      if (appsRes.error) {
        res.status(500).json({ error: 'Failed to load applications.' });
        return;
      }

      let rows = (appsRes.data || []) as Array<Record<string, unknown> & {
        id: string;
        type: string;
        target_id: string | null;
        target_title: string;
        applicant_name: string;
        applicant_email: string;
        phone: string | null;
        college: string | null;
        portfolio_url: string | null;
        status: string;
        message: string | null;
        metadata: Record<string, unknown> | null;
        admin_notes: string | null;
        created_at: string;
      }>;

      if (eventKey || eventTitle) {
        const keyNorm = eventKey.toLowerCase();
        const titleNorm = eventTitle.toLowerCase();
        rows = rows.filter((r) => {
          const rId = String(r.target_id || '').trim().toLowerCase();
          const rTitle = String(r.target_title || '').trim().toLowerCase();
          if (keyNorm && rId === keyNorm) return true;
          if (titleNorm && rTitle === titleNorm) return true;
          if (keyNorm && rTitle === keyNorm) return true;
          return false;
        });
      }

      // Compute true chronological rank (#1, #2, #3...) per event before status filtering
      const rankMap = new Map<string, number>();
      if (eventKey || eventTitle || filterType === 'event') {
        const sortedAsc = [...rows].sort(compareChronologicalAsc);
        const perEventCounters = new Map<string, number>();
        for (const r of sortedAsc) {
          const bucketKey = String(r.target_id || r.target_title || 'event').toLowerCase();
          const nextRank = (perEventCounters.get(bucketKey) || 0) + 1;
          perEventCounters.set(bucketKey, nextRank);
          rankMap.set(r.id, nextRank);
        }
      }

      if ((eventKey || eventTitle) && filterStatus && filterStatus !== 'all') {
        rows = rows.filter((r) => r.status === filterStatus);
      }

      if (eventKey || eventTitle || sortParam !== 'newest') {
        rows = sortApplicationRows(rows, sortParam);
      }

      if (format === 'csv') {
        const isEventExport = Boolean(eventKey || eventTitle || filterType === 'event');
        const headers = isEventExport
          ? [
              'Queue #',
              'ID',
              'Event',
              'Applicant Name',
              'Email',
              'College',
              'Track',
              'Status',
              'Phone',
              'Admin Notes',
              'Registered At',
            ]
          : [
              'ID',
              'Type',
              'Target',
              'Applicant Name',
              'Email',
              'Phone',
              'College',
              'Portfolio URL',
              'Status',
              'Message',
              'Admin Notes',
              'Created At',
            ];

        const lines = [
          headers.map(csvEscape).join(','),
          ...rows.map((r) =>
            (isEventExport
              ? [
                  rankMap.get(r.id) ?? '',
                  r.id,
                  r.target_title,
                  r.applicant_name,
                  r.applicant_email,
                  r.college,
                  r.metadata && typeof r.metadata === 'object' ? r.metadata.track : '',
                  r.status,
                  r.phone,
                  r.admin_notes,
                  r.created_at,
                ]
              : [
                  r.id,
                  r.type,
                  r.target_title,
                  r.applicant_name,
                  r.applicant_email,
                  r.phone,
                  r.college,
                  r.portfolio_url,
                  r.status,
                  r.message,
                  r.admin_notes,
                  r.created_at,
                ]
            )
              .map(csvEscape)
              .join(','),
          ),
        ];

        const safeSlug = toSlugBase(eventKey || eventTitle || 'applications');
        const filename = isEventExport
          ? `cnx-${safeSlug}-registrations.csv`
          : 'cnx-applications.csv';

        res.setHeader('Content-Type', 'text/csv; charset=utf-8');
        res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
        res.status(200).send(lines.join('\n'));
        return;
      }

      const sanitizedRows = rows.map(({ resume_path, ...rest }) => ({
        ...rest,
        has_resume: Boolean(resume_path),
      }));

      res.status(200).json({
        items: sanitizedRows,
        events: eventsRes.data || [],
      });
      return;
    }

    let inqQuery = supabase
      .from('section_inquiries')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(500);

    if (filterStatus && filterStatus !== 'all') {
      inqQuery = inqQuery.eq('status', filterStatus);
    }
    if (filterType && filterType !== 'all') {
      inqQuery = inqQuery.eq('source_section', filterType);
    }

    const { data, error } = await inqQuery;
    if (error) {
      res.status(500).json({ error: 'Failed to load section inquiries.' });
      return;
    }

    const rows = data || [];
    if (format === 'csv') {
      const headers = [
        'ID',
        'Source Section',
        'Name',
        'Email',
        'Organization',
        'Topic',
        'Status',
        'Message',
        'Admin Notes',
        'Created At',
      ];
      const lines = [
        headers.map(csvEscape).join(','),
        ...rows.map((r) =>
          [
            r.id,
            r.source_section,
            r.name,
            r.email,
            r.organization,
            r.topic,
            r.status,
            r.message,
            r.admin_notes,
            r.created_at,
          ]
            .map(csvEscape)
            .join(','),
        ),
      ];

      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="cnx-inquiries.csv"');
      res.status(200).send(lines.join('\n'));
      return;
    }

    res.status(200).json({ items: rows });
    return;
  }

  if (method === 'PATCH') {
    const parsed = submissionUpdateSchema.safeParse(readJsonBody(req));
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message || 'Invalid submission update payload.',
      });
      return;
    }

    const payload = parsed.data;

    if (payload.kind === 'promote-ambassador') {
      const { data: app, error: fetchErr } = await supabase
        .from('applications')
        .select('*')
        .eq('id', payload.applicationId)
        .maybeSingle();

      if (fetchErr || !app) {
        res.status(404).json({ error: 'Application not found.' });
        return;
      }

      const applicantName = String(app.applicant_name || '').trim();
      const collegeFull = String(app.college || 'Partner Engineering Campus').trim();
      const shortCollege =
        payload.short_college || collegeFull.split(',')[0]?.trim().slice(0, 60) || collegeFull;
      const city =
        payload.city ||
        collegeFull.split(',')[1]?.trim().slice(0, 60) ||
        'India';
      const cohort = payload.cohort || '2027 Cohort';
      const focus =
        payload.focus ||
        String(app.message || '').trim().slice(0, 120) ||
        'Campus Chapter Lead & Technical Community';
      const slug = `amb-${toSlugBase(applicantName)}-${String(app.id).slice(0, 6)}`;

      const { data: createdAmb, error: ambErr } = await supabase
        .from('campus_ambassadors')
        .upsert(
          {
            slug,
            name: applicantName,
            college: collegeFull,
            short_college: shortCollege,
            city,
            cohort,
            initials: buildInitials(applicantName),
            focus,
            linkedin_url: app.portfolio_url || null,
            is_active: true,
          },
          { onConflict: 'slug' },
        )
        .select('*')
        .single();

      if (ambErr || !createdAmb) {
        res.status(500).json({ error: 'Failed to promote applicant to Campus Ambassador.' });
        return;
      }

      const { data: updatedApp, error: appUpdateErr } = await supabase
        .from('applications')
        .update({
          status: 'approved',
          reviewed_by: auth.user.id,
        })
        .eq('id', app.id)
        .select('*')
        .single();

      if (appUpdateErr) {
        res.status(500).json({ error: 'Promoted ambassador but failed updating application status.' });
        return;
      }

      await writeAuditLog({
        actorId: auth.user.id,
        actorName: auth.user.display_name,
        actorRole: auth.user.role,
        action: 'application_promoted_ambassador',
        entityType: 'applications',
        entityId: String(app.id),
        summary: { ambassadorSlug: slug, applicantName },
        ipHash: auth.ipHash,
      });

      res.status(200).json({ application: updatedApp, ambassador: createdAmb });
      return;
    }

    if (payload.kind === 'promote-core-team') {
      const { data: app, error: fetchErr } = await supabase
        .from('applications')
        .select('*')
        .eq('id', payload.applicationId)
        .maybeSingle();

      if (fetchErr || !app) {
        res.status(404).json({ error: 'Application not found.' });
        return;
      }

      const applicantName = String(app.applicant_name || '').trim();
      const roleTitle =
        payload.role_title ||
        String(app.target_title || '').trim().slice(0, 120) ||
        'Core Team Member';
      const department = payload.department || 'Core Team';
      const college =
        payload.college || (app.college ? String(app.college).trim().slice(0, 160) : null);
      const bio =
        payload.bio ||
        (app.message ? String(app.message).trim().slice(0, 480) : null);
      const slug = `team-${toSlugBase(applicantName)}-${String(app.id).slice(0, 6)}`;

      const { data: createdMember, error: teamErr } = await supabase
        .from('team_members')
        .upsert(
          {
            slug,
            name: applicantName,
            role: roleTitle,
            department,
            college,
            bio,
            initials: buildInitials(applicantName),
            linkedin_url: app.portfolio_url || null,
            is_active: true,
          },
          { onConflict: 'slug' },
        )
        .select('*')
        .single();

      if (teamErr || !createdMember) {
        res.status(500).json({ error: 'Failed to promote applicant to Core Team.' });
        return;
      }

      const { data: updatedApp, error: appUpdateErr } = await supabase
        .from('applications')
        .update({
          status: 'approved',
          reviewed_by: auth.user.id,
        })
        .eq('id', app.id)
        .select('*')
        .single();

      if (appUpdateErr) {
        res.status(500).json({ error: 'Promoted Core Team member but failed updating application status.' });
        return;
      }

      await writeAuditLog({
        actorId: auth.user.id,
        actorName: auth.user.display_name,
        actorRole: auth.user.role,
        action: 'application_promoted_core_team',
        entityType: 'applications',
        entityId: String(app.id),
        summary: { teamSlug: slug, applicantName, roleTitle },
        ipHash: auth.ipHash,
      });

      res.status(200).json({ application: updatedApp, member: createdMember });
      return;
    }

    if (payload.kind === 'application') {
      const updates: Record<string, unknown> = { reviewed_by: auth.user.id };
      if (payload.status !== undefined) updates.status = payload.status;
      if (payload.admin_notes !== undefined) updates.admin_notes = payload.admin_notes;

      const { data: updated, error } = await supabase
        .from('applications')
        .update(updates)
        .eq('id', payload.id)
        .select('*')
        .maybeSingle();

      if (error || !updated) {
        res.status(error ? 500 : 404).json({
          error: error ? 'Failed to update application.' : 'Application not found.',
        });
        return;
      }

      await writeAuditLog({
        actorId: auth.user.id,
        actorName: auth.user.display_name,
        actorRole: auth.user.role,
        action: 'application_updated',
        entityType: 'applications',
        entityId: payload.id,
        summary: { status: updated.status },
        ipHash: auth.ipHash,
      });

      res.status(200).json({ item: updated });
      return;
    }

    // kind === 'inquiry'
    const updates: Record<string, unknown> = {};
    if (payload.status !== undefined) updates.status = payload.status;
    if (payload.admin_notes !== undefined) updates.admin_notes = payload.admin_notes;

    const { data: updated, error } = await supabase
      .from('section_inquiries')
      .update(updates)
      .eq('id', payload.id)
      .select('*')
      .maybeSingle();

    if (error || !updated) {
      res.status(error ? 500 : 404).json({
        error: error ? 'Failed to update inquiry.' : 'Inquiry not found.',
      });
      return;
    }

    await writeAuditLog({
      actorId: auth.user.id,
      actorName: auth.user.display_name,
      actorRole: auth.user.role,
      action: 'inquiry_updated',
      entityType: 'section_inquiries',
      entityId: payload.id,
      summary: { status: updated.status },
      ipHash: auth.ipHash,
    });

    res.status(200).json({ item: updated });
    return;
  }

  if (method === 'DELETE') {
    const kind = getQueryParam(req, 'kind');
    const idParam = getQueryParam(req, 'id');
    if (kind !== 'application' && kind !== 'inquiry') {
      res.status(400).json({ error: 'Specify kind=application or kind=inquiry.' });
      return;
    }

    const idCheck = uuidSchema.safeParse(idParam);
    if (!idCheck.success) {
      res.status(400).json({ error: 'Valid submission ID required.' });
      return;
    }

    const table = kind === 'application' ? 'applications' : 'section_inquiries';
    let existingResumePath: string | null = null;
    if (kind === 'application') {
      const { data: appRow } = await supabase
        .from('applications')
        .select('resume_path')
        .eq('id', idCheck.data)
        .maybeSingle();
      existingResumePath =
        appRow && typeof appRow.resume_path === 'string' ? appRow.resume_path : null;
    }

    const { error } = await supabase.from(table).delete().eq('id', idCheck.data);
    if (error) {
      res.status(500).json({ error: 'Failed to delete submission.' });
      return;
    }

    if (existingResumePath) {
      await supabase.storage.from(RESUMES_BUCKET).remove([existingResumePath]).catch(() => {});
    }

    await writeAuditLog({
      actorId: auth.user.id,
      actorName: auth.user.display_name,
      actorRole: auth.user.role,
      action: 'submission_deleted',
      entityType: table,
      entityId: idCheck.data,
      ipHash: auth.ipHash,
    });

    res.status(200).json({ ok: true });
    return;
  }

  sendMethodNotAllowed(res, ['GET', 'PATCH', 'DELETE']);
}

export default withErrorBoundary(handler, true);
