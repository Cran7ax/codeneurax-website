import { randomUUID } from 'node:crypto';
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { writeAuditLog } from '../../server/audit.js';
import { requireAdmin } from '../../server/auth.js';
import {
  readJsonBody,
  sendMethodNotAllowed,
  validateCsrfAndOrigin,
  withErrorBoundary,
} from '../../server/http.js';
import { MAX_IMAGE_BYTES, validateImageBuffer } from '../../server/imageValidation.js';
import { getSupabaseAdmin, MEDIA_BUCKET } from '../../server/supabase.js';
import { uploadSchema } from '../../server/validators.js';

export const config = {
  api: {
    bodyParser: {
      sizeLimit: '4mb',
    },
  },
};

async function handler(req: VercelRequest, res: VercelResponse): Promise<void> {
  const auth = await requireAdmin(req, res);
  if (!auth) return;

  if ((req.method || 'GET').toUpperCase() !== 'POST') {
    sendMethodNotAllowed(res, ['POST']);
    return;
  }

  if (!validateCsrfAndOrigin(req, res)) {
    return;
  }

  const parsed = uploadSchema.safeParse(readJsonBody(req));
  if (!parsed.success) {
    res.status(400).json({
      error: parsed.error.issues[0]?.message || 'Invalid upload payload.',
    });
    return;
  }

  const { folder, dataBase64 } = parsed.data;
  const cleanB64 = dataBase64.replace(/^data:[^;]+;base64,/i, '').trim();
  const buffer = Buffer.from(cleanB64, 'base64');

  if (buffer.length > MAX_IMAGE_BYTES) {
    res.status(413).json({
      error: 'Image exceeds the 2.5 MB size limit.',
    });
    return;
  }

  const validated = validateImageBuffer(buffer);
  if (!validated) {
    res.status(400).json({
      error: 'Unsupported or unsafe file format. Only binary JPEG, PNG, WebP, or AVIF images are allowed.',
    });
    return;
  }

  const objectPath = `${folder}/${randomUUID()}.${validated.extension}`;
  const supabase = getSupabaseAdmin();

  const { error: uploadErr } = await supabase.storage
    .from(MEDIA_BUCKET)
    .upload(objectPath, validated.buffer, {
      contentType: validated.mimeType,
      cacheControl: '31536000',
      upsert: false,
    });

  if (uploadErr) {
    res.status(500).json({ error: 'Storage upload failed.' });
    return;
  }

  const { data: urlData } = supabase.storage.from(MEDIA_BUCKET).getPublicUrl(objectPath);

  await writeAuditLog({
    actorId: auth.user.id,
    actorName: auth.user.display_name,
    actorRole: auth.user.role,
    action: 'media_uploaded',
    entityType: 'storage.objects',
    entityId: objectPath,
    summary: { folder, mimeType: validated.mimeType, bytes: validated.buffer.length },
    ipHash: auth.ipHash,
  });

  res.status(201).json({
    url: urlData.publicUrl,
    path: objectPath,
    mimeType: validated.mimeType,
    bytes: validated.buffer.length,
  });
}

export default withErrorBoundary(handler, true);
