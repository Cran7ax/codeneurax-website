import type { VercelRequest, VercelResponse } from '@vercel/node';
import { generateSessionToken, hashIpKey, hashSessionToken } from './crypto.js';
import {
  buildClearSessionCookie,
  buildSessionCookie,
  getClientIp,
  getUserAgentSummary,
  parseCookies,
  setSecurityHeaders,
} from './http.js';
import { getSupabaseAdmin } from './supabase.js';

export const SESSION_COOKIE_NAME = 'cnx_admin_session';
export const SESSION_TTL_SECONDS = 8 * 60 * 60; // 8 hours

export type AdminRole = 'super_admin' | 'editor';

export interface AdminUserRecord {
  id: string;
  display_name: string;
  name_normalized: string;
  role: AdminRole;
  must_change_password: boolean;
  password_reset_reason: string | null;
  is_active: boolean;
  last_login_at: string | null;
  created_at: string;
}

export interface AuthContext {
  user: AdminUserRecord;
  sessionId: string;
  ipHash: string;
}

export interface RequireAdminOptions {
  allowDuringPasswordReset?: boolean;
  requireSuperAdmin?: boolean;
}

export async function createAdminSession(
  userId: string,
  req: VercelRequest,
  res: VercelResponse,
): Promise<{ sessionId: string }> {
  const supabase = getSupabaseAdmin();
  const rawToken = generateSessionToken();
  const tokenHash = hashSessionToken(rawToken);
  const ipHash = hashIpKey(getClientIp(req));
  const userAgent = getUserAgentSummary(req);
  const expiresAt = new Date(Date.now() + SESSION_TTL_SECONDS * 1000).toISOString();

  const { data, error } = await supabase
    .from('admin_sessions')
    .insert({
      user_id: userId,
      token_hash: tokenHash,
      ip_hash: ipHash,
      user_agent: userAgent,
      expires_at: expiresAt,
    })
    .select('id')
    .single();

  if (error || !data) {
    throw new Error(`Failed to create session: ${error?.message ?? 'unknown error'}`);
  }

  // Opportunistic cleanup of expired sessions (>24h past expiry)
  if (Math.random() < 0.1) {
    const expiredBefore = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    await supabase
      .from('admin_sessions')
      .delete()
      .lt('expires_at', expiredBefore)
      .then(undefined, () => {});
  }

  res.setHeader('Set-Cookie', buildSessionCookie(SESSION_COOKIE_NAME, rawToken, req, SESSION_TTL_SECONDS));
  return { sessionId: data.id as string };
}

export async function revokeSessionById(sessionId: string): Promise<void> {
  const supabase = getSupabaseAdmin();
  await supabase
    .from('admin_sessions')
    .update({ revoked_at: new Date().toISOString() })
    .eq('id', sessionId)
    .is('revoked_at', null);
}

export async function revokeAllUserSessions(
  userId: string,
  exceptSessionId?: string,
): Promise<void> {
  const supabase = getSupabaseAdmin();
  let query = supabase
    .from('admin_sessions')
    .update({ revoked_at: new Date().toISOString() })
    .eq('user_id', userId)
    .is('revoked_at', null);

  if (exceptSessionId) {
    query = query.neq('id', exceptSessionId);
  }
  await query;
}

export async function requireAdmin(
  req: VercelRequest,
  res: VercelResponse,
  options: RequireAdminOptions = {},
): Promise<AuthContext | null> {
  setSecurityHeaders(res, true);

  const cookies = parseCookies(req);
  const rawToken = cookies[SESSION_COOKIE_NAME];
  if (!rawToken || rawToken.length !== 64) {
    res.status(401).json({ error: 'Authentication required.' });
    return null;
  }

  const supabase = getSupabaseAdmin();
  const tokenHash = hashSessionToken(rawToken);
  const ipHash = hashIpKey(getClientIp(req));

  const { data: session, error: sessError } = await supabase
    .from('admin_sessions')
    .select('id, user_id, expires_at, revoked_at')
    .eq('token_hash', tokenHash)
    .is('revoked_at', null)
    .gt('expires_at', new Date().toISOString())
    .maybeSingle();

  if (sessError || !session) {
    res.setHeader('Set-Cookie', buildClearSessionCookie(SESSION_COOKIE_NAME, req));
    res.status(401).json({ error: 'Session expired or invalid.' });
    return null;
  }

  const { data: user, error: userError } = await supabase
    .from('admin_users')
    .select(
      'id, display_name, name_normalized, role, must_change_password, password_reset_reason, is_active, last_login_at, created_at',
    )
    .eq('id', session.user_id)
    .maybeSingle();

  if (userError || !user || !user.is_active) {
    await revokeSessionById(session.id as string);
    res.setHeader('Set-Cookie', buildClearSessionCookie(SESSION_COOKIE_NAME, req));
    res.status(401).json({ error: 'Account inactive or not found.' });
    return null;
  }

  const typedUser = user as AdminUserRecord;

  if (typedUser.must_change_password && !options.allowDuringPasswordReset) {
    res.status(403).json({
      code: 'PASSWORD_RESET_REQUIRED',
      error: 'PASSWORD_RESET_REQUIRED',
      reason:
        typedUser.password_reset_reason ||
        'Password reset is required before accessing admin resources.',
    });
    return null;
  }

  if (options.requireSuperAdmin && typedUser.role !== 'super_admin') {
    res.status(403).json({ error: 'Forbidden: Super Admin privileges required.' });
    return null;
  }

  return {
    user: typedUser,
    sessionId: session.id as string,
    ipHash,
  };
}
