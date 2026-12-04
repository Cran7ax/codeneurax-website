import { randomUUID } from 'node:crypto';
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
import {
  MAX_RESUME_BYTES,
  sanitizePdfFilename,
  validatePdfBuffer,
} from '../../server/pdfValidation.js';
import { checkRateLimit, recordAttempt } from '../../server/rateLimit.js';
import { getSupabaseAdmin, hasSupabaseConfig, RESUMES_BUCKET } from '../../server/supabase.js';
import {
  ambassadorStatusQuerySchema,
  publicSubmitSchema,
} from '../../server/validators.js';

export const config = {
  api: {
    bodyParser: {
      sizeLimit: '4.5mb',
    },
  },
};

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
      track: getSingleQueryParam(req, 'track'),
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

      const { email, id, token, track } = parsedQuery.data;
      const emailNormalized = email.trim().toLowerCase();
      if (id && token && !verifyAmbassadorReceiptToken(id, emailNormalized, token)) {
        res.status(400).json({ error: 'Invalid status receipt token.' });
        return;
      }

      const supabase = getSupabaseAdmin();
      const dbType = track === 'core-team' ? 'role' : 'ambassador';

      // Prefer latest submission on that track for the normalized email
      const { data: candidates, error: lookupErr } = await supabase
        .from('applications')
        .select('id, target_title, applicant_email, status, created_at, updated_at')
        .eq('type', dbType)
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
        if (track === 'core-team') {
          const { data: promotedTeam } = await supabase
            .from('team_members')
            .select('id')
            .like('slug', `team-%-${shortAppId}`)
            .eq('is_active', true)
            .limit(1)
            .maybeSingle();
          if (promotedTeam) {
            publicStatus = 'accepted';
          }
        } else {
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
      let resumePath: string | null = null;
      let resumeFilename: string | null = null;

      if (payload.resume) {
        if (payload.type === 'event') {
          res.status(400).json({ error: 'PDF resumes are only accepted for Campus Ambassador and Core Team applications.' });
          return;
        }

        if (!payload.resume.fileName.trim().toLowerCase().endsWith('.pdf')) {
          res.status(400).json({ error: 'Only PDF resume files (.pdf) are allowed.' });
          return;
        }

        const cleanB64 = payload.resume.dataBase64
          .replace(/^data:application\/pdf[^,]*;base64,/i, '')
          .replace(/^data:[^;]+;base64,/i, '')
          .trim();
        const pdfBuffer = Buffer.from(cleanB64, 'base64');

        if (pdfBuffer.length > MAX_RESUME_BYTES) {
          res.status(413).json({ error: 'Resume PDF exceeds the 2.5 MB size limit.' });
          return;
        }

        const validatedPdf = validatePdfBuffer(pdfBuffer);
        if (!validatedPdf) {
          res.status(400).json({
            error: 'Invalid or corrupted PDF file. Please upload a genuine .pdf resume.',
          });
          return;
        }

        const safeName = sanitizePdfFilename(payload.resume.fileName);
        const objectPath = `resumes/${payload.type}/${randomUUID()}.pdf`;

        const { error: uploadErr } = await supabase.storage
          .from(RESUMES_BUCKET)
          .upload(objectPath, validatedPdf.buffer, {
            contentType: 'application/pdf',
            cacheControl: 'private, max-age=0',
            upsert: false,
          });

        if (uploadErr) {
          res.status(500).json({ error: 'Failed storing resume PDF. Please try again.' });
          return;
        }

        resumePath = objectPath;
        resumeFilename = safeName;
      }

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
          resume_path: resumePath,
          resume_filename: resumeFilename,
          status: 'pending',
        })
        .select('id, created_at')
        .single();

      if (error || !data) {
        if (resumePath) {
          await supabase.storage.from(RESUMES_BUCKET).remove([resumePath]).catch(() => {});
        }
        res.status(500).json({ error: 'Could not save your application.' });
        return;
      }

      if (payload.type === 'ambassador' || payload.type === 'role') {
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
