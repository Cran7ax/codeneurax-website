import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { ensureLocalEnvLoaded } from './env.js';

export const MEDIA_BUCKET = 'cnx-media';
export const RESUMES_BUCKET = 'cnx-resumes';

let cachedClient: SupabaseClient | null = null;

function readServerEnv(): { url: string; key: string } | null {
  ensureLocalEnvLoaded();
  const url = process.env.SUPABASE_URL?.trim();
  const key =
    process.env.SUPABASE_SECRET_KEY?.trim() ||
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();

  if (!url || !key) return null;
  return { url, key };
}

export function hasSupabaseConfig(): boolean {
  return readServerEnv() !== null;
}

export function getSupabaseAdmin(): SupabaseClient {
  if (cachedClient) return cachedClient;

  const env = readServerEnv();
  if (!env) {
    throw new Error('Missing SUPABASE_URL or SUPABASE_SECRET_KEY server configuration.');
  }

  cachedClient = createClient(env.url, env.key, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });

  return cachedClient;
}
