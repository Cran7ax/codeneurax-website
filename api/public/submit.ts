import type { VercelRequest, VercelResponse } from '@vercel/node';
import {
  hashIpKey,
  signAmbassadorReceiptToken,
  verifyAmbassadorReceiptToken,
} from '../../server/crypto.js';
import {
  getClientIp,
  readJsonBody,
  sendMethodNotAllowed,
  setSecurityHeaders,
  validateCsrfAndOrigin,
} from '../../server/http.js';
import { checkRateLimit, recordAttempt } from '../../server/rateLimit.js';
import { getSupabaseAdmin, hasSupabaseConfig } from '../../server/supabase.js';
import {
  ambassadorStatusQuerySchema,
  publicSubmitSchema,
} from '../../server/validators.js';

type PublicAmbassadorStatus = 'pending' | 'under_review' | 'accepted' | 'rejected';

function getSingleQueryParam(req: VercelRequest, key: string): string | undefined {
  const val = req.query[key];
  if (typeof val === 'string') {
    const trimmed = val.trim();
    return trimmed.length > 0 ? trimmed : undefined;
  }
  return undefined;
}

function escapeIlikeLiteral(value: string): string {
  return value.replace(/[\\%_]/g, (ch) => `\\${ch}`);
}

function normalizeAmbassadorStatus(rawStatus: string | null | undefined): PublicAmbassadorStatus {
  if (rawStatus === 'approved') return 'accepted';
  if (rawStatus === 'rejected') return 'rejected';
  if (rawStatus === 'reviewing' || rawStatus === 'shortlisted') return 'under_review';
  return 'pending';
}

export default async function handler(req: VercelRequest, res: VercelResponse): Promise<void> {
  setSecurityHeaders(res, false);
  res.setHeader('Cache-Control', 'no-store');

  const method = (req.method || 'GET').toUpperCase();

  if (method === 'GET') {
    const parsedQuery = ambassadorStatusQuerySchema.safeParse({
      action: getSingleQueryParam(req, 'action'),
      email: getSingleQueryParam(req, 'email'),
      id: getSingleQueryParam(req, 'id'),
      token: getSingleQueryParam(req, 'token'),
    });

    if (!parsedQuery.success) {
      res.status(400).json({
        error: parsedQuery.error.issues[0]?.message || 'Invalid status lookup parameters.',
      });
      return;
    }

    if (!hasSupabaseConfig()) {
      res.status(503).json({ error: 'SUBMISSIONS_UNAVAILABLE' });
      return;
    }

    try {
      const ipHash = hashIpKey(getClientIp(req));
      const limit = await checkRateLimit('ambassador_status_lookup', ipHash, 20, 15);
      if (!limit.allowed) {
        res.setHeader('Retry-After', String(limit.retryAfterSeconds));
        res.status(429).json({
          error: 'Too many status checks. Please wait a few minutes before retrying.',
          retryAfter: limit.retryAfterSeconds,
        });
        return;
      }

      await recordAttempt('ambassador_status_lookup', ipHash);

      const { email, id, token } = parsedQuery.data;
      const emailNormalized = email.trim().toLowerCase();
      if (id && token && !verifyAmbassadorReceiptToken(id, emailNormalized, token)) {
        res.status(400).json({ error: 'Invalid status receipt token.' });
        return;
      }

      const supabase = getSupabaseAdmin();

      // Always prefer the latest ambassador submission for that normalized email
      const { data: candidates, error: lookupErr } = await supabase
        .from('applications')
        .select('id, target_title, applicant_email, status, created_at, updated_at')
        .eq('type', 'ambassador')
        .ilike('applicant_email', escapeIlikeLiteral(emailNormalized))
        .order('created_at', { ascending: false })
        .limit(10);

      if (lookupErr) {
        res.status(500).json({ error: 'Unable to check application status.' });
        return;
      }

      const exactMatches = (candidates || []).filter(
        (row) =>
          String(row.applicant_email || '')
            .trim()
            .toLowerCase() === emailNormalized,
      );

      let matchedRow =
        exactMatches.find((row) => (id && token ? row.id === id : false)) || exactMatches[0];

      // If caller had an older receipt token and later reapplied with same email, newest row wins
      if (id && token && exactMatches.length > 1 && exactMatches[0]) {
        matchedRow = exactMatches[0];
      }

      if (!matchedRow) {
        res.status(200).json({ found: false, status: null });
        return;
      }

      let publicStatus = normalizeAmbassadorStatus(matchedRow.status as string | null);

      if (publicStatus !== 'accepted' && publicStatus !== 'rejected') {
        const shortAppId = String(matchedRow.id).slice(0, 6);
        const { data: promoted } = await supabase
          .from('campus_ambassadors')
          .select('id')
          .like('slug', `amb-%-${shortAppId}`)
          .eq('is_active', true)
          .limit(1)
          .maybeSingle();
        if (promoted) {
          publicStatus = 'accepted';
        }
      }

      res.status(200).json({
        found: true,
        status: publicStatus,
        roleTitle: matchedRow.target_title,
        submittedAt: matchedRow.created_at,
        updatedAt: matchedRow.updated_at || matchedRow.created_at,
      });
      return;
    } catch {
      res.status(500).json({ error: 'Status service unavailable.' });
      return;
    }
  }

  if (method !== 'POST') {
    sendMethodNotAllowed(res, ['GET', 'POST']);
    return;
  }

  if (!validateCsrfAndOrigin(req, res)) {
    return;
  }

  const parsed = publicSubmitSchema.safeParse(readJsonBody(req));
  if (!parsed.success) {
    res.status(400).json({
      error: parsed.error.issues[0]?.message || 'Invalid submission fields.',
    });
    return;
  }

  const payload = parsed.data;

  // Honeypot silent drop for automated spam bots
  if (payload.company_website && payload.company_website.trim().length > 0) {
    res.status(200).json({ ok: true, id: 'accepted' });
    return;
  }

  if (!hasSupabaseConfig()) {
    res.status(503).json({ error: 'SUBMISSIONS_UNAVAILABLE' });
    return;
  }

  try {
    const ipHash = hashIpKey(getClientIp(req));
    const limit = await checkRateLimit('public_submit', ipHash, 10, 15);
    if (!limit.allowed) {
      res.setHeader('Retry-After', String(limit.retryAfterSeconds));
      res.status(429).json({ error: 'Too many submissions. Please wait before trying again.' });
      return;
    }

    await recordAttempt('public_submit', ipHash);

    const supabase = getSupabaseAdmin();

    if (payload.submissionType === 'application') {
      const { data, error } = await supabase
        .from('applications')
        .insert({
          type: payload.type,
          target_id: payload.target_id || null,
          target_title: payload.target_title,
          applicant_name: payload.applicant_name,
          applicant_email: payload.applicant_email,
          phone: payload.phone || null,
          college: payload.college || null,
          portfolio_url: payload.portfolio_url || null,
          message: payload.message || null,
          metadata: payload.metadata,
          status: 'pending',
        })
        .select('id, created_at')
        .single();

      if (error || !data) {
        res.status(500).json({ error: 'Could not save your application.' });
        return;
      }

      if (payload.type === 'ambassador') {
        const statusToken = signAmbassadorReceiptToken(
          String(data.id),
          payload.applicant_email.trim().toLowerCase(),
        );
        res.status(201).json({
          ok: true,
          id: data.id,
          status: 'pending',
          statusToken,
          submittedAt: data.created_at,
        });
        return;
      }

      res.status(201).json({ ok: true, id: data.id });
      return;
    }

    const { data, error } = await supabase
      .from('section_inquiries')
      .insert({
        source_section: payload.source_section,
        name: payload.name,
        email: payload.email,
        organization: payload.organization || null,
        topic: payload.topic || null,
        message: payload.message,
        metadata: payload.metadata,
        status: 'new',
      })
      .select('id')
      .single();

    if (error || !data) {
      res.status(500).json({ error: 'Could not save your inquiry.' });
      return;
    }

    res.status(201).json({ ok: true, id: data.id });
  } catch {
    res.status(500).json({ error: 'Submission service unavailable.' });
  }
}
