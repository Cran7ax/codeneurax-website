import { getSupabaseAdmin } from './supabase.js';

export interface AuditEntry {
  actorId: string | null;
  actorName: string;
  actorRole: string;
  action: string;
  entityType: string;
  entityId?: string | null;
  summary?: Record<string, unknown>;
  ipHash?: string | null;
}

export async function writeAuditLog(entry: AuditEntry): Promise<void> {
  const supabase = getSupabaseAdmin();
  const { error } = await supabase.from('admin_audit_logs').insert({
    actor_id: entry.actorId,
    actor_name: entry.actorName,
    actor_role: entry.actorRole,
    action: entry.action,
    entity_type: entry.entityType,
    entity_id: entry.entityId ?? null,
    summary: entry.summary ?? {},
    ip_hash: entry.ipHash ?? null,
  });

  if (error) {
    console.error('Failed to persist audit log:', error.message);
  }
}
