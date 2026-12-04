import { z } from 'zod';

export function isValidImageUrl(raw: string): boolean {
  const val = raw.trim();
  if (!val) return false;
  if (val.startsWith('/images/')) {
    return !val.includes('..') && !val.includes('\\') && !val.includes('//') && val.length <= 300;
  }
  try {
    const parsed = new URL(val);
    return parsed.protocol === 'https:' && val.length <= 500;
  } catch {
    return false;
  }
}

export function isValidActionUrl(raw: string): boolean {
  const val = raw.trim();
  if (!val) return false;
  if (val.startsWith('/')) {
    return (
      !val.startsWith('//') &&
      !val.includes('..') &&
      !val.includes('\\') &&
      !val.includes(':') &&
      /^\/[a-zA-Z0-9\-/_#?=&.]*$/.test(val) &&
      val.length <= 300
    );
  }
  try {
    const parsed = new URL(val);
    return parsed.protocol === 'https:' && val.length <= 500;
  } catch {
    return false;
  }
}

export const imageUrlSchema = z
  .string()
  .trim()
  .max(500)
  .refine(isValidImageUrl, 'Must be an https:// URL or relative /images/ path.');

export const optionalImageUrlSchema = z
  .union([z.literal(''), z.null(), imageUrlSchema])
  .optional()
  .transform((v) => (v === '' || v === undefined ? null : v));

export const actionUrlSchema = z
  .string()
  .trim()
  .max(500)
  .refine(isValidActionUrl, 'Must be an https:// URL or relative internal route.');

export const optionalActionUrlSchema = z
  .union([z.literal(''), z.null(), actionUrlSchema])
  .optional()
  .transform((v) => (v === '' || v === undefined ? null : v));

export const optionalStoragePathSchema = z
  .union([
    z.literal(''),
    z.null(),
    z
      .string()
      .trim()
      .max(200)
      .regex(/^(ambassadors|team|events|library)\/[a-f0-9-]+\.(jpg|png|webp|avif)$/i),
  ])
  .optional()
  .transform((v) => (v === '' || v === undefined ? null : v));

export const strongPasswordSchema = z
  .string()
  .min(10, 'Password must be at least 10 characters.')
  .max(128, 'Password cannot exceed 128 characters.')
  .regex(/[A-Z]/, 'Password must include at least one uppercase letter.')
  .regex(/[a-z]/, 'Password must include at least one lowercase letter.')
  .regex(/[0-9]/, 'Password must include at least one digit.');

export const uuidSchema = z.string().uuid();

export const loginSchema = z.strictObject({
  action: z.literal('login'),
  name: z.string().trim().min(1).max(80),
  password: z.string().min(1).max(128),
});

export const logoutSchema = z.strictObject({
  action: z.literal('logout'),
});

export const revokeOtherSessionsSchema = z.strictObject({
  action: z.literal('revoke-others'),
});

export const changePasswordSchema = z.strictObject({
  action: z.literal('change-password'),
  currentPassword: z.string().min(1).max(128),
  newPassword: strongPasswordSchema,
  confirmPassword: z.string().min(1).max(128),
});

export const authPostSchema = z.discriminatedUnion('action', [
  loginSchema,
  logoutSchema,
  revokeOtherSessionsSchema,
  changePasswordSchema,
]);

export const roleCreateSchema = z.strictObject({
  displayName: z.string().trim().min(2).max(60),
  temporaryPassword: z.string().min(8).max(128),
});

export const rolePatchSchema = z.discriminatedUnion('action', [
  z.strictObject({
    action: z.literal('update'),
    id: uuidSchema,
    displayName: z.string().trim().min(2).max(60).optional(),
    isActive: z.boolean().optional(),
  }),
  z.strictObject({
    action: z.literal('reset-password'),
    id: uuidSchema,
    temporaryPassword: z.string().min(8).max(128),
  }),
]);

export const contentResourceSchema = z.enum([
  'ambassadors',
  'broadcasts',
  'events',
  'opportunities',
  'team',
  'library',
]);

export type ContentResourceName = z.infer<typeof contentResourceSchema>;

const slugSchema = z
  .string()
  .trim()
  .min(2)
  .max(100)
  .regex(/^[a-z0-9-]+$/, 'Slug may contain only lowercase letters, numbers, and hyphens.');

const stringListSchema = z.array(z.string().trim().min(1).max(220)).max(24);

export const ambassadorPayloadSchema = z.strictObject({
  slug: slugSchema,
  name: z.string().trim().min(2).max(100),
  college: z.string().trim().min(2).max(160),
  short_college: z.string().trim().min(2).max(80),
  city: z.string().trim().min(2).max(80),
  cohort: z.string().trim().min(2).max(60).default('2026 Cohort'),
  initials: z.string().trim().min(1).max(4),
  focus: z.string().trim().min(2).max(160),
  avatar_url: optionalImageUrlSchema,
  storage_path: optionalStoragePathSchema,
  linkedin_url: optionalActionUrlSchema,
  is_active: z.boolean().default(true),
  sort_order: z.number().int().min(-1000).max(10000).default(0),
});

export const broadcastPayloadSchema = z.strictObject({
  title: z.string().trim().min(2).max(90),
  message: z.string().trim().min(4).max(220),
  severity: z.enum(['info', 'event', 'urgent']).default('info'),
  cta_label: z
    .union([z.literal(''), z.null(), z.string().trim().max(40)])
    .optional()
    .transform((v) => (v === '' || v === undefined ? null : v)),
  cta_url: optionalActionUrlSchema,
  is_active: z.boolean().default(false),
  starts_at: z
    .union([z.literal(''), z.null(), z.string().datetime()])
    .optional()
    .transform((v) => (v === '' || v === undefined ? null : v)),
  ends_at: z
    .union([z.literal(''), z.null(), z.string().datetime()])
    .optional()
    .transform((v) => (v === '' || v === undefined ? null : v)),
});

export const eventPayloadSchema = z.strictObject({
  slug: slugSchema,
  status: z.enum(['upcoming', 'completed']),
  title: z.string().trim().min(2).max(140),
  tagline: z.string().trim().min(2).max(240),
  date_label: z.string().trim().min(2).max(80),
  time_label: z
    .union([z.literal(''), z.null(), z.string().trim().max(80)])
    .optional()
    .transform((v) => (v === '' || v === undefined ? null : v)),
  location: z.string().trim().min(2).max(140),
  mode: z.enum(['Online', 'Offline', 'Hybrid']),
  attendees_label: z.string().trim().min(1).max(80).default('Community Event'),
  category: z.string().trim().min(2).max(60).default('Engineering Session'),
  cover_image: optionalImageUrlSchema,
  storage_path: optionalStoragePathSchema,
  highlights: stringListSchema.default([]),
  speakers: z
    .array(
      z.strictObject({
        name: z.string().trim().min(1).max(100),
        title: z.string().trim().max(160).default(''),
      }),
    )
    .max(12)
    .default([]),
  prize_pool: z
    .union([z.literal(''), z.null(), z.string().trim().max(120)])
    .optional()
    .transform((v) => (v === '' || v === undefined ? null : v)),
  deadline_label: z
    .union([z.literal(''), z.null(), z.string().trim().max(80)])
    .optional()
    .transform((v) => (v === '' || v === undefined ? null : v)),
  external_url: optionalActionUrlSchema,
  internal_route: optionalActionUrlSchema,
  registration_open: z.boolean().default(true),
  sort_order: z.number().int().min(-1000).max(10000).default(0),
  is_published: z.boolean().default(true),
});

export const opportunityPayloadSchema = z.strictObject({
  slug: slugSchema,
  title: z.string().trim().min(2).max(140),
  organization: z.string().trim().min(2).max(120),
  category: z.enum(['Hackathons', 'Internships', 'Workshops', 'Tech Updates']),
  deadline_label: z.string().trim().min(2).max(80),
  location: z.string().trim().min(2).max(100),
  stipend_or_prize: z
    .union([z.literal(''), z.null(), z.string().trim().max(100)])
    .optional()
    .transform((v) => (v === '' || v === undefined ? null : v)),
  apply_url: actionUrlSchema,
  cta_label: z.string().trim().min(2).max(40).default('View Details'),
  tags: stringListSchema.default([]),
  details: stringListSchema.default([]),
  summary: z.string().trim().min(5).max(600),
  is_featured: z.boolean().default(false),
  is_published: z.boolean().default(true),
  sort_order: z.number().int().min(-1000).max(10000).default(0),
});

export const teamPayloadSchema = z.strictObject({
  slug: slugSchema,
  name: z.string().trim().min(2).max(100),
  role: z.string().trim().min(2).max(120),
  department: z
    .union([z.literal(''), z.null(), z.string().trim().max(80)])
    .optional()
    .transform((v) => (v === '' || v === undefined ? null : v)),
  college: z
    .union([z.literal(''), z.null(), z.string().trim().max(160)])
    .optional()
    .transform((v) => (v === '' || v === undefined ? null : v)),
  bio: z
    .union([z.literal(''), z.null(), z.string().trim().max(500)])
    .optional()
    .transform((v) => (v === '' || v === undefined ? null : v)),
  avatar_url: optionalImageUrlSchema,
  storage_path: optionalStoragePathSchema,
  initials: z.string().trim().min(1).max(4),
  linkedin_url: optionalActionUrlSchema,
  github_url: optionalActionUrlSchema,
  sort_order: z.number().int().min(-1000).max(10000).default(0),
  is_active: z.boolean().default(true),
});

export const libraryPayloadSchema = z.strictObject({
  slug: slugSchema,
  title: z.string().trim().min(2).max(140),
  category: z.enum(['Previous Year Questions', 'Notes', 'Problem Statements']),
  company: z
    .union([z.literal(''), z.null(), z.string().trim().max(80)])
    .optional()
    .transform((v) => (v === '' || v === undefined ? null : v)),
  difficulty: z
    .union([z.literal(''), z.null(), z.string().trim().max(40)])
    .optional()
    .transform((v) => (v === '' || v === undefined ? null : v)),
  count_label: z.string().trim().min(2).max(60).default('Study Pack'),
  format_label: z.string().trim().min(2).max(80).default('Structured Sheet'),
  updated_label: z.string().trim().min(2).max(40).default('2026'),
  description: z.string().trim().min(5).max(800),
  resource_url: optionalActionUrlSchema,
  cover_image: optionalImageUrlSchema,
  storage_path: optionalStoragePathSchema,
  tags: stringListSchema.default([]),
  preview_items: stringListSchema.default([]),
  preview_snippet: z
    .union([z.literal(''), z.null(), z.string().trim().max(1000)])
    .optional()
    .transform((v) => (v === '' || v === undefined ? null : v)),
  is_published: z.boolean().default(true),
  sort_order: z.number().int().min(-1000).max(10000).default(0),
});

export const uploadSchema = z.strictObject({
  folder: z.enum(['ambassadors', 'team', 'events', 'library']),
  dataBase64: z.string().min(16).max(3_700_000),
});

export const resumeUploadSchema = z.strictObject({
  fileName: z.string().trim().min(5).max(160),
  dataBase64: z.string().min(16).max(3_900_000),
});

export const publicSubmitSchema = z.discriminatedUnion('submissionType', [
  z.strictObject({
    submissionType: z.literal('application'),
    type: z.enum(['role', 'ambassador', 'event']),
    target_id: z.string().trim().max(120).optional().default(''),
    target_title: z.string().trim().min(2).max(160),
    applicant_name: z.string().trim().min(2).max(100),
    applicant_email: z.string().trim().email().max(160),
    phone: z.string().trim().max(30).optional().default(''),
    college: z.string().trim().max(160).optional().default(''),
    portfolio_url: optionalActionUrlSchema,
    message: z.string().trim().max(2000).optional().default(''),
    metadata: z.record(z.string(), z.unknown()).optional().default({}),
    resume: resumeUploadSchema.optional().nullable(),
    company_website: z.string().max(200).optional().default(''),
  }),
  z.strictObject({
    submissionType: z.literal('inquiry'),
    source_section: z.enum(['contact', 'services_consultation', 'partner', 'other']),
    name: z.string().trim().min(2).max(100),
    email: z.string().trim().email().max(160),
    organization: z.string().trim().max(140).optional().default(''),
    topic: z.string().trim().max(140).optional().default(''),
    message: z.string().trim().min(5).max(2000),
    metadata: z.record(z.string(), z.unknown()).optional().default({}),
    company_website: z.string().max(200).optional().default(''),
  }),
]);

export const ambassadorStatusQuerySchema = z.strictObject({
  action: z.enum(['ambassador-status', 'application-status']),
  track: z.enum(['ambassador', 'core-team']).optional().default('ambassador'),
  email: z.string().trim().email('Enter a valid email address.').max(160),
  id: uuidSchema.optional(),
  token: z.string().trim().regex(/^[a-f0-9]{64}$/i).optional(),
});

export const submissionUpdateSchema = z.discriminatedUnion('kind', [
  z.strictObject({
    kind: z.literal('application'),
    id: uuidSchema,
    status: z.enum(['pending', 'reviewing', 'shortlisted', 'approved', 'rejected']).optional(),
    admin_notes: z.string().trim().max(1000).optional(),
  }),
  z.strictObject({
    kind: z.literal('inquiry'),
    id: uuidSchema,
    status: z.enum(['new', 'contacted', 'scheduled', 'closed']).optional(),
    admin_notes: z.string().trim().max(1000).optional(),
  }),
  z.strictObject({
    kind: z.literal('promote-ambassador'),
    applicationId: uuidSchema,
    short_college: z.string().trim().min(2).max(80).optional(),
    city: z.string().trim().min(2).max(80).optional(),
    cohort: z.string().trim().min(2).max(60).optional(),
    focus: z.string().trim().min(2).max(160).optional(),
  }),
  z.strictObject({
    kind: z.literal('promote-core-team'),
    applicationId: uuidSchema,
    role_title: z.string().trim().min(2).max(120).optional(),
    department: z.string().trim().min(2).max(80).optional(),
    college: z.string().trim().min(2).max(160).optional(),
    bio: z.string().trim().max(500).optional(),
  }),
]);
