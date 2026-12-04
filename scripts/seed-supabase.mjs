#!/usr/bin/env node
import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createClient } from '@supabase/supabase-js';
import { build } from 'esbuild';

const __dirname = dirname(fileURLToPath(import.meta.url));
const rootDir = resolve(__dirname, '..');

function loadEnvFile(filePath) {
  if (!existsSync(filePath)) return;
  const content = readFileSync(filePath, 'utf8');
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eqIdx = line.indexOf('=');
    if (eqIdx <= 0) continue;
    const key = line.slice(0, eqIdx).trim();
    let val = line.slice(eqIdx + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    if (!process.env[key]) {
      process.env[key] = val;
    }
  }
}

loadEnvFile(resolve(rootDir, '.env.local'));
loadEnvFile(resolve(rootDir, '.env'));

const supabaseUrl = process.env.SUPABASE_URL?.trim();
const secretKey =
  process.env.SUPABASE_SECRET_KEY?.trim() ||
  process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
const superAdminHash = process.env.SUPER_ADMIN_PASSWORD_HASH?.trim();

if (!supabaseUrl || !secretKey) {
  console.error('Error: Missing SUPABASE_URL or SUPABASE_SECRET_KEY in environment/.env.local.');
  process.exit(1);
}

if (!superAdminHash || !superAdminHash.startsWith('scrypt$16384$')) {
  console.error(
    'Error: Missing or invalid SUPER_ADMIN_PASSWORD_HASH. Run `node scripts/hash-password.mjs` first.',
  );
  process.exit(1);
}

async function importTsData(relPath) {
  const result = await build({
    entryPoints: [resolve(rootDir, relPath)],
    bundle: true,
    write: false,
    format: 'esm',
    platform: 'neutral',
  });
  const code = result.outputFiles[0].text;
  const url = `data:text/javascript;base64,${Buffer.from(code, 'utf8').toString('base64')}`;
  return import(url);
}

const supabase = createClient(supabaseUrl, secretKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const [ambMod, evtMod, oppMod, teamMod, libMod] = await Promise.all([
  importTsData('src/data/ambassadors.ts'),
  importTsData('src/data/events.ts'),
  importTsData('src/data/opportunities.ts'),
  importTsData('src/data/team.ts'),
  importTsData('src/data/library.ts'),
]);

// 1. Seed Super Admin idempotently (does NOT reset password on re-run unless created new)
const { data: existingAdmin, error: adminCheckErr } = await supabase
  .from('admin_users')
  .select('id')
  .eq('name_normalized', 'super admin')
  .maybeSingle();

if (adminCheckErr) {
  console.error('Failed checking admin_users:', adminCheckErr.message);
  process.exit(1);
}

if (!existingAdmin) {
  const { error: insertAdminErr } = await supabase.from('admin_users').insert({
    display_name: 'Super Admin',
    name_normalized: 'super admin',
    role: 'super_admin',
    password_hash: superAdminHash,
    must_change_password: false,
    is_active: true,
  });
  if (insertAdminErr) {
    console.error('Failed creating Super Admin:', insertAdminErr.message);
    process.exit(1);
  }
  console.log('✓ Seeded "Super Admin" account');
} else {
  console.log('• "Super Admin" already exists (password preserved)');
}

// 2. Seed Campus Ambassadors
const ambassadorRows = ambMod.CAMPUS_AMBASSADORS.map((a, idx) => ({
  slug: a.id,
  name: a.name,
  college: a.college,
  short_college: a.shortCollege,
  city: a.city,
  cohort: a.cohort,
  initials: a.initials,
  focus: a.focus,
  linkedin_url: a.linkedinUrl,
  is_active: true,
  sort_order: idx + 1,
}));
const { error: ambErr } = await supabase
  .from('campus_ambassadors')
  .upsert(ambassadorRows, { onConflict: 'slug' });
if (ambErr) throw new Error(`Ambassadors seed failed: ${ambErr.message}`);
console.log(`✓ Seeded ${ambassadorRows.length} campus ambassadors`);

// 3. Seed Events
const allEvents = [...evtMod.UPCOMING_EVENTS, ...evtMod.COMPLETED_EVENTS];
const eventRows = allEvents.map((e, idx) => ({
  slug: e.id,
  status: e.status === 'Upcoming' ? 'upcoming' : 'completed',
  title: e.title,
  tagline: e.subtitle,
  date_label: e.date,
  time_label: e.time ?? null,
  location: e.venueOrPlatform,
  mode: e.mode,
  attendees_label: e.attendeesOrTarget,
  category: e.category,
  cover_image: e.image ?? null,
  highlights: e.highlights ?? [],
  speakers: e.speaker ? [{ name: e.speaker, title: e.speakerTitle ?? '' }] : [],
  prize_pool: e.prizePool ?? null,
  deadline_label: e.deadline ?? null,
  external_url: e.externalUrl ?? null,
  internal_route: e.internalRoute ?? null,
  registration_open: e.status === 'Upcoming',
  sort_order: idx + 1,
  is_published: true,
}));
const { error: evtErr } = await supabase
  .from('events')
  .upsert(eventRows, { onConflict: 'slug' });
if (evtErr) throw new Error(`Events seed failed: ${evtErr.message}`);
console.log(`✓ Seeded ${eventRows.length} events`);

// 4. Seed Opportunities
const oppRows = oppMod.OPPORTUNITIES.map((o, idx) => ({
  slug: o.id,
  title: o.title,
  organization: o.organization,
  category: o.category,
  deadline_label: o.deadline,
  location: o.locationOrMode,
  stipend_or_prize: o.stipendOrPrize ?? null,
  apply_url: o.externalUrl,
  cta_label: o.ctaLabel,
  tags: o.tags ?? [],
  details: o.details ?? [],
  summary: o.summary,
  is_featured: Boolean(o.featured),
  is_published: true,
  sort_order: idx + 1,
}));
const { error: oppErr } = await supabase
  .from('opportunities')
  .upsert(oppRows, { onConflict: 'slug' });
if (oppErr) throw new Error(`Opportunities seed failed: ${oppErr.message}`);
console.log(`✓ Seeded ${oppRows.length} opportunities`);

// 5. Seed Core Team Members
const teamRows = teamMod.CORE_TEAM.map((m, idx) => ({
  slug: m.id,
  name: m.name,
  role: m.role,
  department: m.affiliation,
  avatar_url: m.avatar ?? null,
  initials: m.initials,
  linkedin_url: m.linkedinUrl ?? null,
  sort_order: idx + 1,
  is_active: true,
}));
const { error: teamErr } = await supabase
  .from('team_members')
  .upsert(teamRows, { onConflict: 'slug' });
if (teamErr) throw new Error(`Team members seed failed: ${teamErr.message}`);
console.log(`✓ Seeded ${teamRows.length} team members`);

// 6. Seed Library Resources
const libRows = libMod.LIBRARY_RESOURCES.map((r, idx) => ({
  slug: r.id,
  title: r.title,
  category: r.category,
  count_label: r.countLabel,
  format_label: r.format,
  updated_label: r.updatedAt,
  description: r.summary,
  tags: r.tags ?? [],
  preview_items: r.sampleTopics ?? [],
  preview_snippet: r.previewSnippet ?? null,
  is_published: true,
  sort_order: idx + 1,
}));
const { error: libErr } = await supabase
  .from('library_resources')
  .upsert(libRows, { onConflict: 'slug' });
if (libErr) throw new Error(`Library resources seed failed: ${libErr.message}`);
console.log(`✓ Seeded ${libRows.length} library resources`);

console.log('\nSeed complete.');
