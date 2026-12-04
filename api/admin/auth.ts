import type { VercelRequest, VercelResponse } from '@vercel/node';
import { writeAuditLog } from '../../server/audit.js';
import {
  createAdminSession,
  requireAdmin,
  revokeAllUserSessions,
  revokeSessionById,
  SESSION_COOKIE_NAME,
} from '../../server/auth.js';
import {
  DUMMY_PASSWORD_HASH,
  hashIpKey,
  hashPassword,
  normalizeAdminName,
  verifyPassword,
} from '../../server/crypto.js';
import {
  buildClearSessionCookie,
  getClientIp,
  parseCookies,
  readJsonBody,
  sendMethodNotAllowed,
  setSecurityHeaders,
  validateCsrfAndOrigin,
  withErrorBoundary,
} from '../../server/http.js';
import { checkRateLimit, clearAttempts, recordAttempt } from '../../server/rateLimit.js';
import { getSupabaseAdmin, hasSupabaseConfig } from '../../server/supabase.js';
import { authPostSchema } from '../../server/validators.js';

interface AdminAuthRow {
  id: string;
  display_name: string;
  name_normalized: string;
  role: 'super_admin' | 'editor';
  password_hash: string;
  must_change_password: boolean;
  password_reset_reason: string | null;
  is_active: boolean;
  last_login_at: string | null;
}

async function handler(req: VercelRequest, res: VercelResponse): Promise<void> {
  setSecurityHeaders(res, true);

  if (!hasSupabaseConfig()) {
    res.status(503).json({ error: 'Server authentication is not configured.' });
    return;
  }

  const method = (req.method || 'GET').toUpperCase();

  if (method === 'GET') {
    const cookies = parseCookies(req);
    if (!cookies[SESSION_COOKIE_NAME]) {
      res.status(200).json({ authenticated: false, user: null });
      return;
    }

    const auth = await requireAdmin(req, res, { allowDuringPasswordReset: true });
    if (!auth) return;

    res.status(200).json({
      authenticated: true,
      user: {
        id: auth.user.id,
        name: auth.user.display_name,
        role: auth.user.role,
        mustChangePassword: auth.user.must_change_password,
        passwordResetReason: auth.user.password_reset_reason,
        lastLoginAt: auth.user.last_login_at,
        createdAt: auth.user.created_at,
      },
    });
    return;
  }

  if (method !== 'POST') {
    sendMethodNotAllowed(res, ['GET', 'POST']);
    return;
  }

  if (!validateCsrfAndOrigin(req, res)) {
    return;
  }

  const parsed = authPostSchema.safeParse(readJsonBody(req));
  if (!parsed.success) {
    res.status(400).json({
      error: parsed.error.issues[0]?.message || 'Invalid request payload.',
    });
    return;
  }

  const payload = parsed.data;
  const supabase = getSupabaseAdmin();
  const ipHash = hashIpKey(getClientIp(req));

  if (payload.action === 'login') {
    const normalizedName = normalizeAdminName(payload.name);
    const nameKeyHash = hashIpKey(`name:${normalizedName}`);

    const [ipLimit, nameLimit] = await Promise.all([
      checkRateLimit('admin_login_ip', ipHash, 5, 15),
      checkRateLimit('admin_login_name', nameKeyHash, 5, 15),
    ]);

    if (!ipLimit.allowed || !nameLimit.allowed) {
      const retryAfter = Math.max(ipLimit.retryAfterSeconds, nameLimit.retryAfterSeconds);
      res.setHeader('Retry-After', String(retryAfter));
      await writeAuditLog({
        actorId: null,
        actorName: payload.name,
        actorRole: 'anonymous',
        action: 'login_rate_limited',
        entityType: 'admin_users',
        summary: { normalizedName, retryAfter },
        ipHash,
      });
      res.status(429).json({
        error: `Too many failed attempts. Try again in ${retryAfter} seconds.`,
        retryAfter,
      });
      return;
    }

    const { data: userRow, error } = await supabase
      .from('admin_users')
      .select(
        'id, display_name, name_normalized, role, password_hash, must_change_password, password_reset_reason, is_active, last_login_at',
      )
      .eq('name_normalized', normalizedName)
      .maybeSingle();

    const user = (error ? null : userRow) as AdminAuthRow | null;
    const hashToCheck = user && user.is_active ? user.password_hash : DUMMY_PASSWORD_HASH;
    const valid = await verifyPassword(payload.password, hashToCheck);

    if (!user || !user.is_active || !valid) {
      await Promise.all([
        recordAttempt('admin_login_ip', ipHash),
        recordAttempt('admin_login_name', nameKeyHash),
        writeAuditLog({
          actorId: user?.id ?? null,
          actorName: payload.name,
          actorRole: user?.role ?? 'unknown',
          action: 'login_failed',
          entityType: 'admin_users',
          entityId: user?.id ?? null,
          summary: { reason: user && !user.is_active ? 'inactive' : 'invalid_credentials' },
          ipHash,
        }),
      ]);

      res.status(401).json({ error: 'Invalid name or password' });
      return;
    }

    await Promise.all([
      clearAttempts('admin_login_ip', ipHash),
      clearAttempts('admin_login_name', nameKeyHash),
    ]);

    const loginTimestamp = new Date().toISOString();
    await supabase
      .from('admin_users')
      .update({ last_login_at: loginTimestamp })
      .eq('id', user.id);

    await createAdminSession(user.id, req, res);

    await writeAuditLog({
      actorId: user.id,
      actorName: user.display_name,
      actorRole: user.role,
      action: 'login_success',
      entityType: 'admin_users',
      entityId: user.id,
      summary: { mustChangePassword: user.must_change_password },
      ipHash,
    });

    res.status(200).json({
      authenticated: true,
      user: {
        id: user.id,
        name: user.display_name,
        role: user.role,
        mustChangePassword: user.must_change_password,
        passwordResetReason: user.password_reset_reason,
        lastLoginAt: loginTimestamp,
      },
    });
    return;
  }

  if (payload.action === 'logout') {
    const auth = await requireAdmin(req, res, { allowDuringPasswordReset: true });
    if (auth) {
      await revokeSessionById(auth.sessionId);
      await writeAuditLog({
        actorId: auth.user.id,
        actorName: auth.user.display_name,
        actorRole: auth.user.role,
        action: 'logout',
        entityType: 'admin_sessions',
        entityId: auth.sessionId,
        ipHash: auth.ipHash,
      });
    }
    res.setHeader('Set-Cookie', buildClearSessionCookie(SESSION_COOKIE_NAME, req));
    res.status(200).json({ ok: true });
    return;
  }

  if (payload.action === 'revoke-others') {
    const auth = await requireAdmin(req, res);
    if (!auth) return;

    await revokeAllUserSessions(auth.user.id, auth.sessionId);
    await writeAuditLog({
      actorId: auth.user.id,
      actorName: auth.user.display_name,
      actorRole: auth.user.role,
      action: 'sessions_revoked_others',
      entityType: 'admin_sessions',
      entityId: auth.user.id,
      ipHash: auth.ipHash,
    });

    res.status(200).json({ ok: true });
    return;
  }

  // action === 'change-password'
  const auth = await requireAdmin(req, res, { allowDuringPasswordReset: true });
  if (!auth) return;

  if (payload.newPassword !== payload.confirmPassword) {
    res.status(400).json({ error: 'New password and confirmation do not match.' });
    return;
  }

  if (payload.newPassword === payload.currentPassword) {
    res.status(400).json({ error: 'New password must differ from your current password.' });
    return;
  }

  const { data: secretRow, error: fetchErr } = await supabase
    .from('admin_users')
    .select('password_hash')
    .eq('id', auth.user.id)
    .single();

  if (fetchErr || !secretRow) {
    res.status(404).json({ error: 'Account not found.' });
    return;
  }

  const currentValid = await verifyPassword(
    payload.currentPassword,
    secretRow.password_hash as string,
  );
  if (!currentValid) {
    res.status(401).json({ error: 'Current password is incorrect.' });
    return;
  }

  const nextHash = await hashPassword(payload.newPassword);
  const { error: updateErr } = await supabase
    .from('admin_users')
    .update({
      password_hash: nextHash,
      must_change_password: false,
      password_reset_reason: null,
    })
    .eq('id', auth.user.id);

  if (updateErr) {
    res.status(500).json({ error: 'Failed to update password.' });
    return;
  }

  await revokeAllUserSessions(auth.user.id);
  await createAdminSession(auth.user.id, req, res);

  await writeAuditLog({
    actorId: auth.user.id,
    actorName: auth.user.display_name,
    actorRole: auth.user.role,
    action: 'password_changed',
    entityType: 'admin_users',
    entityId: auth.user.id,
    summary: { forcedResetCleared: auth.user.must_change_password },
    ipHash: auth.ipHash,
  });

  res.status(200).json({
    ok: true,
    user: {
      id: auth.user.id,
      name: auth.user.display_name,
      role: auth.user.role,
      mustChangePassword: false,
      passwordResetReason: null,
      lastLoginAt: auth.user.last_login_at,
    },
  });
}

export default withErrorBoundary(handler, true);
