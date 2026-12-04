import type { VercelRequest, VercelResponse } from '@vercel/node';
import { sendMethodNotAllowed, setSecurityHeaders } from '../../server/http.js';
import { getSupabaseAdmin, hasSupabaseConfig } from '../../server/supabase.js';

export default async function handler(req: VercelRequest, res: VercelResponse): Promise<void> {
  setSecurityHeaders(res, false);

  if ((req.method || 'GET').toUpperCase() !== 'GET') {
    sendMethodNotAllowed(res, ['GET']);
    return;
  }

  res.setHeader('Cache-Control', 'public, s-maxage=30, stale-while-revalidate=60');

  if (!hasSupabaseConfig()) {
    res.status(200).json({ configured: false, data: null });
    return;
  }

  try {
    const supabase = getSupabaseAdmin();
    const nowIso = new Date().toISOString();

    const [
      ambassadorsRes,
      broadcastsRes,
      eventsRes,
      opportunitiesRes,
      teamRes,
      libraryRes,
    ] = await Promise.all([
      supabase
        .from('campus_ambassadors')
        .select('id, slug, name, college, short_college, city, cohort, initials, focus, avatar_url, linkedin_url, sort_order')
        .eq('is_active', true)
        .order('sort_order', { ascending: true })
        .order('created_at', { ascending: true }),
      supabase
        .from('broadcasts')
        .select('id, title, message, severity, cta_label, cta_url, starts_at, ends_at, updated_at')
        .eq('is_active', true)
        .order('updated_at', { ascending: false })
        .limit(10),
      supabase
        .from('events')
        .select('id, slug, status, title, tagline, date_label, time_label, location, mode, attendees_label, category, cover_image, highlights, speakers, prize_pool, deadline_label, external_url, internal_route, registration_open, sort_order')
        .eq('is_published', true)
        .order('sort_order', { ascending: true })
        .order('created_at', { ascending: true }),
      supabase
        .from('opportunities')
        .select('id, slug, title, organization, category, deadline_label, location, stipend_or_prize, apply_url, cta_label, tags, details, summary, is_featured, sort_order')
        .eq('is_published', true)
        .order('sort_order', { ascending: true })
        .order('created_at', { ascending: true }),
      supabase
        .from('team_members')
        .select('id, slug, name, role, department, college, bio, avatar_url, initials, linkedin_url, github_url, sort_order')
        .eq('is_active', true)
        .order('sort_order', { ascending: true })
        .order('created_at', { ascending: true }),
      supabase
        .from('library_resources')
        .select('id, slug, title, category, company, difficulty, count_label, format_label, updated_label, description, resource_url, cover_image, tags, preview_items, preview_snippet, sort_order')
        .eq('is_published', true)
        .order('sort_order', { ascending: true })
        .order('created_at', { ascending: true }),
    ]);

    const firstError =
      ambassadorsRes.error ||
      broadcastsRes.error ||
      eventsRes.error ||
      opportunitiesRes.error ||
      teamRes.error ||
      libraryRes.error;

    if (firstError) {
      res.status(500).json({ error: 'Unable to load public content.' });
      return;
    }

    const activeBroadcast =
      (broadcastsRes.data || []).find((b) => {
        const startOk = !b.starts_at || b.starts_at <= nowIso;
        const endOk = !b.ends_at || b.ends_at >= nowIso;
        return startOk && endOk;
      }) ?? null;

    res.status(200).json({
      configured: true,
      data: {
        ambassadors: ambassadorsRes.data || [],
        broadcast: activeBroadcast,
        events: eventsRes.data || [],
        opportunities: opportunitiesRes.data || [],
        team: teamRes.data || [],
        library: libraryRes.data || [],
      },
    });
  } catch {
    res.status(500).json({ error: 'Failed to load site content.' });
  }
}
