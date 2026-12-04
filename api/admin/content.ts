import type { VercelRequest, VercelResponse } from '@vercel/node';
import { z } from 'zod';
import { writeAuditLog } from '../../server/audit.js';
import { requireAdmin } from '../../server/auth.js';
import {
  readJsonBody,
  sendMethodNotAllowed,
  validateCsrfAndOrigin,
  withErrorBoundary,
} from '../../server/http.js';
import { getSupabaseAdmin, MEDIA_BUCKET } from '../../server/supabase.js';
import {
  ambassadorPayloadSchema,
  broadcastPayloadSchema,
  contentResourceSchema,
  type ContentResourceName,
  eventPayloadSchema,
  libraryPayloadSchema,
  opportunityPayloadSchema,
  teamPayloadSchema,
  uuidSchema,
} from '../../server/validators.js';

interface ResourceConfig {
  table: string;
  schema: z.ZodType<Record<string, unknown>>;
  orderColumn: string;
  ascending: boolean;
  hasStoragePath: boolean;
  labelKey: 'name' | 'title';
}

const RESOURCE_TABLE: Record<ContentResourceName, ResourceConfig> = {
  ambassadors: {
    table: 'campus_ambassadors',
    schema: ambassadorPayloadSchema as unknown as z.ZodType<Record<string, unknown>>,
    orderColumn: 'sort_order',
    ascending: true,
    hasStoragePath: true,
    labelKey: 'name',
  },
  broadcasts: {
    table: 'broadcasts',
    schema: broadcastPayloadSchema as unknown as z.ZodType<Record<string, unknown>>,
    orderColumn: 'updated_at',
    ascending: false,
    hasStoragePath: false,
    labelKey: 'title',
  },
  events: {
    table: 'events',
    schema: eventPayloadSchema as unknown as z.ZodType<Record<string, unknown>>,
    orderColumn: 'sort_order',
    ascending: true,
    hasStoragePath: true,
    labelKey: 'title',
  },
  opportunities: {
    table: 'opportunities',
    schema: opportunityPayloadSchema as unknown as z.ZodType<Record<string, unknown>>,
    orderColumn: 'sort_order',
    ascending: true,
    hasStoragePath: false,
    labelKey: 'title',
  },
  team: {
    table: 'team_members',
    schema: teamPayloadSchema as unknown as z.ZodType<Record<string, unknown>>,
    orderColumn: 'sort_order',
    ascending: true,
    hasStoragePath: true,
    labelKey: 'name',
  },
  library: {
    table: 'library_resources',
    schema: libraryPayloadSchema as unknown as z.ZodType<Record<string, unknown>>,
    orderColumn: 'sort_order',
    ascending: true,
    hasStoragePath: true,
    labelKey: 'title',
  },
};

function readQueryString(req: VercelRequest, key: string): string {
  const val = req.query[key];
  return typeof val === 'string' ? val.trim() : '';
}

async function handler(req: VercelRequest, res: VercelResponse): Promise<void> {
  const auth = await requireAdmin(req, res);
  if (!auth) return;

  if (!validateCsrfAndOrigin(req, res)) {
    return;
  }

  const supabase = getSupabaseAdmin();
  const method = (req.method || 'GET').toUpperCase();
  const resourceParam = readQueryString(req, 'resource');

  if (method === 'GET' && resourceParam === 'overview') {
    const [
      ambCount,
      bcastActiveCount,
      evtCount,
      oppCount,
      teamCount,
      libCount,
      appsTotal,
      appsPending,
      inqTotal,
      inqNew,
      recentAudit,
    ] = await Promise.all([
      supabase.from('campus_ambassadors').select('id', { count: 'exact', head: true }),
      supabase
        .from('broadcasts')
        .select('id', { count: 'exact', head: true })
        .eq('is_active', true),
      supabase.from('events').select('id', { count: 'exact', head: true }),
      supabase.from('opportunities').select('id', { count: 'exact', head: true }),
      supabase.from('team_members').select('id', { count: 'exact', head: true }),
      supabase.from('library_resources').select('id', { count: 'exact', head: true }),
      supabase.from('applications').select('id', { count: 'exact', head: true }),
      supabase
        .from('applications')
        .select('id', { count: 'exact', head: true })
        .eq('status', 'pending'),
      supabase.from('section_inquiries').select('id', { count: 'exact', head: true }),
      supabase
        .from('section_inquiries')
        .select('id', { count: 'exact', head: true })
        .eq('status', 'new'),
      supabase
        .from('admin_audit_logs')
        .select('id, actor_name, actor_role, action, entity_type, entity_id, created_at')
        .order('created_at', { ascending: false })
        .limit(12),
    ]);

    res.status(200).json({
      counts: {
        ambassadors: ambCount.count ?? 0,
        activeBroadcasts: bcastActiveCount.count ?? 0,
        events: evtCount.count ?? 0,
        opportunities: oppCount.count ?? 0,
        team: teamCount.count ?? 0,
        library: libCount.count ?? 0,
        applicationsTotal: appsTotal.count ?? 0,
        applicationsPending: appsPending.count ?? 0,
        inquiriesTotal: inqTotal.count ?? 0,
        inquiriesNew: inqNew.count ?? 0,
      },
      recentActivity: recentAudit.data || [],
    });
    return;
  }

  const parsedResource = contentResourceSchema.safeParse(resourceParam);
  if (!parsedResource.success) {
    res.status(400).json({ error: 'Invalid or missing content resource parameter.' });
    return;
  }

  const resource = parsedResource.data;
  const config = RESOURCE_TABLE[resource];

  if (method === 'GET') {
    const { data, error } = await supabase
      .from(config.table)
      .select('*')
      .order(config.orderColumn, { ascending: config.ascending })
      .order('created_at', { ascending: true });

    if (error) {
      res.status(500).json({ error: `Failed to fetch ${resource}.` });
      return;
    }

    res.status(200).json({ items: data || [] });
    return;
  }

  if (method === 'POST') {
    const parsedBody = config.schema.safeParse(readJsonBody(req));
    if (!parsedBody.success) {
      res.status(400).json({
        error: parsedBody.error.issues[0]?.message || 'Validation failed.',
      });
      return;
    }

    const rowPayload: Record<string, unknown> = { ...parsedBody.data };
    if (resource === 'broadcasts') {
      rowPayload.created_by = auth.user.id;
    }

    const { data: created, error } = await supabase
      .from(config.table)
      .insert(rowPayload)
      .select('*')
      .single();

    if (error || !created) {
      const duplicate = error?.code === '23505';
      res.status(duplicate ? 409 : 500).json({
        error: duplicate ? 'An entry with that slug already exists.' : `Failed to create ${resource} record.`,
      });
      return;
    }

    await writeAuditLog({
      actorId: auth.user.id,
      actorName: auth.user.display_name,
      actorRole: auth.user.role,
      action: 'content_created',
      entityType: config.table,
      entityId: String(created.id ?? ''),
      summary: { resource, label: created[config.labelKey] },
      ipHash: auth.ipHash,
    });

    res.status(201).json({ item: created });
    return;
  }

  if (method === 'PATCH') {
    const rawBody = readJsonBody(req) as { id?: unknown; [k: string]: unknown };
    const idCheck = uuidSchema.safeParse(rawBody?.id);
    if (!idCheck.success) {
      res.status(400).json({ error: 'Valid item ID is required for update.' });
      return;
    }

    const { id: _ignoredId, ...fieldsWithoutId } = rawBody;
    const parsedBody = config.schema.safeParse(fieldsWithoutId);
    if (!parsedBody.success) {
      res.status(400).json({
        error: parsedBody.error.issues[0]?.message || 'Validation failed.',
      });
      return;
    }

    let previousStoragePath: string | null = null;
    if (config.hasStoragePath) {
      const { data: existing } = await supabase
        .from(config.table)
        .select('storage_path')
        .eq('id', idCheck.data)
        .maybeSingle();
      previousStoragePath = (existing?.storage_path as string | null) ?? null;
    }

    const { data: updated, error } = await supabase
      .from(config.table)
      .update(parsedBody.data)
      .eq('id', idCheck.data)
      .select('*')
      .maybeSingle();

    if (error) {
      const duplicate = error.code === '23505';
      res.status(duplicate ? 409 : 500).json({
        error: duplicate ? 'Slug is already in use.' : `Failed to update ${resource} record.`,
      });
      return;
    }

    if (!updated) {
      res.status(404).json({ error: 'Item not found.' });
      return;
    }

    const nextStoragePath = (parsedBody.data.storage_path as string | null | undefined) ?? null;
    if (previousStoragePath && previousStoragePath !== nextStoragePath) {
      await supabase.storage.from(MEDIA_BUCKET).remove([previousStoragePath]).catch(() => {});
    }

    await writeAuditLog({
      actorId: auth.user.id,
      actorName: auth.user.display_name,
      actorRole: auth.user.role,
      action: 'content_updated',
      entityType: config.table,
      entityId: idCheck.data,
      summary: { resource, label: updated[config.labelKey] },
      ipHash: auth.ipHash,
    });

    res.status(200).json({ item: updated });
    return;
  }

  if (method === 'DELETE') {
    const queryId = readQueryString(req, 'id');
    const rawBody = readJsonBody(req) as { id?: unknown };
    const idCandidate = queryId || (typeof rawBody?.id === 'string' ? rawBody.id : '');

    const idCheck = uuidSchema.safeParse(idCandidate);
    if (!idCheck.success) {
      res.status(400).json({ error: 'Valid item ID required for deletion.' });
      return;
    }

    const selectCols = config.hasStoragePath ? `id, storage_path, ${config.labelKey}` : `id, ${config.labelKey}`;
    const { data: existing } = await supabase
      .from(config.table)
      .select(selectCols)
      .eq('id', idCheck.data)
      .maybeSingle();

    if (!existing) {
      res.status(404).json({ error: 'Item not found.' });
      return;
    }

    const existingRecord = existing as unknown as Record<string, unknown>;
    const { error: delErr } = await supabase.from(config.table).delete().eq('id', idCheck.data);
    if (delErr) {
      res.status(500).json({ error: `Failed to delete ${resource} record.` });
      return;
    }

    const oldPath = typeof existingRecord.storage_path === 'string' ? existingRecord.storage_path : null;
    if (config.hasStoragePath && oldPath) {
      await supabase.storage.from(MEDIA_BUCKET).remove([oldPath]).catch(() => {});
    }

    await writeAuditLog({
      actorId: auth.user.id,
      actorName: auth.user.display_name,
      actorRole: auth.user.role,
      action: 'content_deleted',
      entityType: config.table,
      entityId: idCheck.data,
      summary: { resource, label: existingRecord[config.labelKey] },
      ipHash: auth.ipHash,
    });

    res.status(200).json({ ok: true });
    return;
  }

  sendMethodNotAllowed(res, ['GET', 'POST', 'PATCH', 'DELETE']);
}

export default withErrorBoundary(handler, true);
