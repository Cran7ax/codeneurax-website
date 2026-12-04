import type { VercelRequest, VercelResponse } from '@vercel/node';
import { writeAuditLog } from '../../server/audit.js';
import { requireAdmin, revokeAllUserSessions } from '../../server/auth.js';
import { hashPassword, normalizeAdminName } from '../../server/crypto.js';
import {
  readJsonBody,
  sendMethodNotAllowed,
  validateCsrfAndOrigin,
  withErrorBoundary,
} from '../../server/http.js';
import { getSupabaseAdmin } from '../../server/supabase.js';
import {
  roleCreateSchema,
  rolePatchSchema,
  uuidSchema,
} from '../../server/validators.js';

const FIRST_LOGIN_RESET_REASON =
  'First-time sign-in: your temporary password issued by Super Admin must be replaced with a private password before accessing the dashboard.';
const ADMIN_RESET_REASON =
  'Your password was reset by Super Admin. Set a new private password to continue.';

async function handler(req: VercelRequest, res: VercelResponse): Promise<void> {
  const auth = await requireAdmin(req, res, { requireSuperAdmin: true });
  if (!auth) return;

  if (!validateCsrfAndOrigin(req, res)) {
    return;
  }

  const supabase = getSupabaseAdmin();
  const method = (req.method || 'GET').toUpperCase();

  if (method === 'GET') {
    const [usersRes, logsRes] = await Promise.all([
      supabase
        .from('admin_users')
        .select(
          'id, display_name, role, must_change_password, password_reset_reason, is_active, last_login_at, created_at',
        )
        .order('role', { ascending: false })
        .order('created_at', { ascending: true }),
      supabase
        .from('admin_audit_logs')
        .select('id, actor_name, actor_role, action, entity_type, entity_id, summary, created_at')
        .order('created_at', { ascending: false })
        .limit(60),
    ]);

    if (usersRes.error || logsRes.error) {
      res.status(500).json({ error: 'Unable to load roles directory.' });
      return;
    }

    res.status(200).json({
      users: usersRes.data || [],
      auditLogs: logsRes.data || [],
    });
    return;
  }

  if (method === 'POST') {
    const parsed = roleCreateSchema.safeParse(readJsonBody(req));
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message || 'Invalid editor details.',
      });
      return;
    }

    const displayName = parsed.data.displayName.replace(/\s+/g, ' ').trim();
    const normalized = normalizeAdminName(displayName);
    if (normalized === 'super admin') {
      res.status(400).json({ error: 'This name is reserved.' });
      return;
    }

    const passwordHash = await hashPassword(parsed.data.temporaryPassword);
    const { data: created, error } = await supabase
      .from('admin_users')
      .insert({
        display_name: displayName,
        name_normalized: normalized,
        role: 'editor',
        password_hash: passwordHash,
        must_change_password: true,
        password_reset_reason: FIRST_LOGIN_RESET_REASON,
        is_active: true,
        created_by: auth.user.id,
      })
      .select(
        'id, display_name, role, must_change_password, password_reset_reason, is_active, last_login_at, created_at',
      )
      .single();

    if (error || !created) {
      const duplicate = error?.code === '23505';
      res.status(duplicate ? 409 : 500).json({
        error: duplicate ? 'An account with that name already exists.' : 'Could not create editor.',
      });
      return;
    }

    await writeAuditLog({
      actorId: auth.user.id,
      actorName: auth.user.display_name,
      actorRole: auth.user.role,
      action: 'editor_created',
      entityType: 'admin_users',
      entityId: created.id as string,
      summary: { editorName: displayName },
      ipHash: auth.ipHash,
    });

    res.status(201).json({ user: created });
    return;
  }

  if (method === 'PATCH') {
    const parsed = rolePatchSchema.safeParse(readJsonBody(req));
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message || 'Invalid update payload.',
      });
      return;
    }

    const payload = parsed.data;
    const { data: target, error: lookupErr } = await supabase
      .from('admin_users')
      .select('id, display_name, role, is_active')
      .eq('id', payload.id)
      .maybeSingle();

    if (lookupErr || !target) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }

    if (target.role === 'super_admin') {
      res.status(400).json({ error: 'Use Profile & Security to manage Super Admin credentials.' });
      return;
    }

    if (payload.action === 'update') {
      const updates: Record<string, unknown> = {};
      if (payload.displayName !== undefined) {
        const cleanName = payload.displayName.replace(/\s+/g, ' ').trim();
        const norm = normalizeAdminName(cleanName);
        if (norm === 'super admin') {
          res.status(400).json({ error: 'This name is reserved.' });
          return;
        }
        updates.display_name = cleanName;
        updates.name_normalized = norm;
      }
      if (payload.isActive !== undefined) {
        updates.is_active = payload.isActive;
      }

      if (Object.keys(updates).length === 0) {
        res.status(400).json({ error: 'No changes provided.' });
        return;
      }

      const { data: updated, error: updateErr } = await supabase
        .from('admin_users')
        .update(updates)
        .eq('id', payload.id)
        .select(
          'id, display_name, role, must_change_password, password_reset_reason, is_active, last_login_at, created_at',
        )
        .single();

      if (updateErr || !updated) {
        res.status(updateErr?.code === '23505' ? 409 : 500).json({
          error:
            updateErr?.code === '23505'
              ? 'Another account uses that name.'
              : 'Failed to update editor.',
        });
        return;
      }

      if (payload.isActive === false) {
        await revokeAllUserSessions(payload.id);
      }

      await writeAuditLog({
        actorId: auth.user.id,
        actorName: auth.user.display_name,
        actorRole: auth.user.role,
        action: 'editor_updated',
        entityType: 'admin_users',
        entityId: payload.id,
        summary: { updates },
        ipHash: auth.ipHash,
      });

      res.status(200).json({ user: updated });
      return;
    }

    // action === 'reset-password'
    const tempHash = await hashPassword(payload.temporaryPassword);
    const { data: updated, error: resetErr } = await supabase
      .from('admin_users')
      .update({
        password_hash: tempHash,
        must_change_password: true,
        password_reset_reason: ADMIN_RESET_REASON,
      })
      .eq('id', payload.id)
      .select(
        'id, display_name, role, must_change_password, password_reset_reason, is_active, last_login_at, created_at',
      )
      .single();

    if (resetErr || !updated) {
      res.status(500).json({ error: 'Failed to reset editor password.' });
      return;
    }

    await revokeAllUserSessions(payload.id);

    await writeAuditLog({
      actorId: auth.user.id,
      actorName: auth.user.display_name,
      actorRole: auth.user.role,
      action: 'editor_password_reset',
      entityType: 'admin_users',
      entityId: payload.id,
      summary: { editorName: target.display_name },
      ipHash: auth.ipHash,
    });

    res.status(200).json({ user: updated });
    return;
  }

  if (method === 'DELETE') {
    const queryId = typeof req.query.id === 'string' ? req.query.id : '';
    const body = readJsonBody(req) as { id?: unknown };
    const rawId = queryId || (typeof body.id === 'string' ? body.id : '');

    const idCheck = uuidSchema.safeParse(rawId);
    if (!idCheck.success) {
      res.status(400).json({ error: 'Valid editor ID required.' });
      return;
    }

    const { data: target, error: lookupErr } = await supabase
      .from('admin_users')
      .select('id, display_name, role')
      .eq('id', idCheck.data)
      .maybeSingle();

    if (lookupErr || !target) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }

    if (target.role === 'super_admin' || target.id === auth.user.id) {
      res.status(400).json({ error: 'Cannot delete Super Admin account.' });
      return;
    }

    await revokeAllUserSessions(target.id as string);
    const { error: delErr } = await supabase
      .from('admin_users')
      .delete()
      .eq('id', target.id);

    if (delErr) {
      res.status(500).json({ error: 'Failed to delete editor.' });
      return;
    }

    await writeAuditLog({
      actorId: auth.user.id,
      actorName: auth.user.display_name,
      actorRole: auth.user.role,
      action: 'editor_deleted',
      entityType: 'admin_users',
      entityId: target.id as string,
      summary: { deletedName: target.display_name },
      ipHash: auth.ipHash,
    });

    res.status(200).json({ ok: true });
    return;
  }

  sendMethodNotAllowed(res, ['GET', 'POST', 'PATCH', 'DELETE']);
}

export default withErrorBoundary(handler, true);
