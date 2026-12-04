import { getSupabaseAdmin } from './supabase.js';

export interface RateLimitResult {
  allowed: boolean;
  retryAfterSeconds: number;
  count: number;
}

export async function checkRateLimit(
  scope: string,
  keyHash: string,
  maxAttempts: number,
  windowMinutes: number,
): Promise<RateLimitResult> {
  const supabase = getSupabaseAdmin();
  const windowStart = new Date(Date.now() - windowMinutes * 60 * 1000).toISOString();

  const { data, count, error } = await supabase
    .from('auth_attempts')
    .select('created_at', { count: 'exact' })
    .eq('scope', scope)
    .eq('key_hash', keyHash)
    .gte('created_at', windowStart)
    .order('created_at', { ascending: true })
    .limit(1);

  if (error) {
    throw new Error(`Rate limit query failed: ${error.message}`);
  }

  const hits = count ?? 0;
  if (hits >= maxAttempts) {
    const oldestIso = data?.[0]?.created_at as string | undefined;
    const oldestMs = oldestIso ? Date.parse(oldestIso) : Date.now();
    const retryMs = oldestMs + windowMinutes * 60 * 1000 - Date.now();
    const retryAfterSeconds = Math.max(1, Math.ceil(retryMs / 1000));
    return { allowed: false, retryAfterSeconds, count: hits };
  }

  return { allowed: true, retryAfterSeconds: 0, count: hits };
}

export async function recordAttempt(scope: string, keyHash: string): Promise<void> {
  const supabase = getSupabaseAdmin();
  await supabase.from('auth_attempts').insert({ scope, key_hash: keyHash });

  // Opportunistic pruning of old expired rate-limit entries (> 24h)
  if (Math.random() < 0.05) {
    const cutoff = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    await supabase.from('auth_attempts').delete().lt('created_at', cutoff);
  }
}

export async function clearAttempts(scope: string, keyHash: string): Promise<void> {
  const supabase = getSupabaseAdmin();
  await supabase
    .from('auth_attempts')
    .delete()
    .eq('scope', scope)
    .eq('key_hash', keyHash);
}
