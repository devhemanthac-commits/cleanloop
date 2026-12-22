import { Hono } from 'hono';
import { z } from 'zod';
import { profileUpdateSchema } from '@cleanloop/shared';
import { HttpError, requireAuth } from '../lib/auth';
import { randomId } from '../lib/crypto';
import { recordAuditLog } from '../lib/audit';
import type { AppVariables, Env } from '../types';

export const profileRoutes = new Hono<{ Bindings: Env; Variables: AppVariables }>();

profileRoutes.get('/', async (c) => {
  const user = requireAuth(c);
  const full = await c.env.DB.prepare(
    `SELECT id, email, email_verified, display_name, city, language, theme, role, college_id,
            onboarding_completed, notification_prefs_json, privacy_consent_at, created_at
     FROM users WHERE id = ?`
  )
    .bind(user.id)
    .first<{
      id: string;
      email: string;
      email_verified: number;
      display_name: string;
      city: string;
      language: string;
      theme: string;
      role: string;
      college_id: string | null;
      onboarding_completed: number;
      notification_prefs_json: string;
      privacy_consent_at: string | null;
      created_at: string;
    }>();

  if (!full) throw new HttpError(404, 'NOT_FOUND', 'User not found.');

  let notificationPrefs = { reportUpdates: true, teamUpdates: true, communityDigest: false };
  try {
    notificationPrefs = JSON.parse(full.notification_prefs_json);
  } catch {
    // fallback
  }

  return c.json({
    profile: {
      ...full,
      emailVerified: full.email_verified === 1,
      onboardingCompleted: full.onboarding_completed === 1,
      notificationPrefs,
    },
  });
});

profileRoutes.patch('/', async (c) => {
  const user = requireAuth(c);
  const body = profileUpdateSchema.parse(await c.req.json());

  await c.env.DB.prepare(
    `UPDATE users
     SET display_name = ?,
         city = ?,
         language = COALESCE(?, language),
         theme = COALESCE(?, theme),
         notification_prefs_json = COALESCE(?, notification_prefs_json),
         privacy_consent_at = CASE WHEN ? = 1 THEN COALESCE(privacy_consent_at, datetime('now')) ELSE privacy_consent_at END,
         onboarding_completed = 1,
         updated_at = datetime('now')
     WHERE id = ?`
  )
    .bind(
      body.displayName,
      body.city,
      body.language ?? null,
      body.theme ?? null,
      body.notificationPrefs ? JSON.stringify(body.notificationPrefs) : null,
      body.privacyConsent ? 1 : 0,
      user.id
    )
    .run();

  return c.json({ ok: true });
});

profileRoutes.get('/export', async (c) => {
  const user = requireAuth(c);

  const [userRow, reports, memberships, sponsorships, volunteerReqs] = await Promise.all([
    c.env.DB.prepare(
      `SELECT id, email, display_name, city, language, role, created_at FROM users WHERE id = ?`
    )
      .bind(user.id)
      .first(),
    c.env.DB.prepare(
      `SELECT id, tracking_code, waste_type, severity, estimated_volume, landmark, area_label, status, created_at
       FROM waste_reports WHERE reporter_user_id = ?`
    )
      .bind(user.id)
      .all(),
    c.env.DB.prepare(
      `SELECT college_id, institutional_email, department, academic_year, nss_unit, status, created_at
       FROM student_memberships WHERE user_id = ?`
    )
      .bind(user.id)
      .all(),
    c.env.DB.prepare(
      `SELECT id, support_type, project_title, pledge_amount_inr, item_type, item_quantity, fulfillment_status, created_at
       FROM sponsorships WHERE user_id = ?`
    )
      .bind(user.id)
      .all(),
    c.env.DB.prepare(
      `SELECT id, drive_title, availability, status, created_at FROM volunteer_requests WHERE user_id = ?`
    )
      .bind(user.id)
      .all(),
  ]);

  await c.env.DB.prepare(
    `INSERT INTO privacy_requests (id, user_id, request_type, reason, status, handled_at)
     VALUES (?, ?, 'export', 'Self-service data export downloaded', 'completed', datetime('now'))`
  )
    .bind(randomId('prv'), user.id)
    .run();

  return c.json({
    exportedAt: new Date().toISOString(),
    account: userRow,
    reports: reports.results,
    studentMemberships: memberships.results,
    sponsorships: sponsorships.results,
    volunteerRequests: volunteerReqs.results,
  });
});

profileRoutes.post('/deletion-request', async (c) => {
  const user = requireAuth(c);
  const body = z.object({ reason: z.string().trim().min(5).max(500) }).parse(await c.req.json());

  const id = randomId('prv');
  await c.env.DB.prepare(
    `INSERT INTO privacy_requests (id, user_id, request_type, reason, status)
     VALUES (?, ?, 'deletion', ?, 'pending')`
  )
    .bind(id, user.id, body.reason)
    .run();

  await recordAuditLog({
    env: c.env,
    actorUserId: user.id,
    actorRole: user.role,
    action: 'privacy_deletion_requested',
    targetType: 'privacy_request',
    targetId: id,
    reason: body.reason,
  });

  return c.json({ ok: true, requestId: id, status: 'pending' }, 201);
});

profileRoutes.get('/privacy-requests', async (c) => {
  const user = requireAuth(c);
  const rows = await c.env.DB.prepare(
    `SELECT id, request_type, reason, status, created_at, handled_at
     FROM privacy_requests WHERE user_id = ? ORDER BY created_at DESC LIMIT 20`
  )
    .bind(user.id)
    .all();

  return c.json({ requests: rows.results });
});
