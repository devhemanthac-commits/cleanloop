import { Hono } from 'hono';
import { z } from 'zod';
import {
  clearSessionCookie,
  createSessionForUser,
  HttpError,
  isLocalDevAuthEnabled,
  requireAuth,
  revokeAllUserSessions,
  verifyFirebaseIdToken,
} from '../lib/auth';
import { randomId } from '../lib/crypto';
import { checkRateLimit } from '../lib/rate-limit';
import { recordAuditLog } from '../lib/audit';
import type { AppVariables, Env } from '../types';

export const sessionRoutes = new Hono<{ Bindings: Env; Variables: AppVariables }>();

const firebaseLoginSchema = z.object({
  idToken: z.string().min(20),
});

const devLoginSchema = z.object({
  email: z.string().email(),
  displayName: z.string().min(2).max(80).optional(),
  mfaVerified: z.boolean().optional(),
});

sessionRoutes.get('/', async (c) => {
  const user = c.get('user');
  const maintenance = await c.env.DB.prepare(
    `SELECT value_json FROM app_settings WHERE key = 'maintenance_notice'`
  ).first<{ value_json: string }>();

  let maintenanceNotice = { enabled: false, message: '' };
  try {
    if (maintenance?.value_json) {
      maintenanceNotice = JSON.parse(maintenance.value_json);
    }
  } catch {
    // ignore malformed setting
  }

  let membershipSummary: Record<string, unknown> | null = null;
  if (user) {
    const studentReq = await c.env.DB.prepare(
      `SELECT sm.status, sm.college_id, c.name AS college_name, sm.team_id, t.name AS team_name, sm.decision_reason
       FROM student_memberships sm
       JOIN colleges c ON c.id = sm.college_id
       LEFT JOIN teams t ON t.id = sm.team_id
       WHERE sm.user_id = ?
       ORDER BY sm.updated_at DESC LIMIT 1`
    )
      .bind(user.id)
      .first();

    const facultyApp = await c.env.DB.prepare(
      `SELECT id, status, college_id, college_name, department, position, decision_reason, updated_at
       FROM faculty_applications
       WHERE user_id = ?
       ORDER BY updated_at DESC LIMIT 1`
    )
      .bind(user.id)
      .first();

    membershipSummary = {
      studentMembership: studentReq ?? null,
      facultyApplication: facultyApp ?? null,
    };
  }

  return c.json({
    authenticated: Boolean(user),
    user,
    membershipSummary,
    localDevAuthEnabled: isLocalDevAuthEnabled(c.env),
    maintenanceNotice,
  });
});

sessionRoutes.post('/firebase', async (c) => {
  const ip = c.req.header('cf-connecting-ip') ?? 'local';
  const rl = checkRateLimit(`auth:${ip}`, 30, 60_000);
  if (!rl.allowed) {
    throw new HttpError(429, 'RATE_LIMITED', 'Too many sign-in attempts. Please wait a minute.');
  }

  const projectId = c.env.FIREBASE_PROJECT_ID;
  if (!projectId || projectId.includes('placeholder')) {
    throw new HttpError(
      503,
      'AUTH_NOT_CONFIGURED',
      'Firebase authentication is not configured on this server yet.'
    );
  }

  const body = firebaseLoginSchema.parse(await c.req.json());
  const verified = await verifyFirebaseIdToken(body.idToken, projectId);
  if (!verified.emailVerified) {
    throw new HttpError(
      403,
      'EMAIL_NOT_VERIFIED',
      'Please verify your email address before signing in to CleanLoop.'
    );
  }

  let existing = await c.env.DB.prepare(
    `SELECT id, status, role, mfa_enrolled FROM users WHERE firebase_uid = ? OR email = ?`
  )
    .bind(verified.uid, verified.email)
    .first<{ id: string; status: string; role: string; mfa_enrolled: number }>();

  if (existing && existing.status === 'suspended') {
    throw new HttpError(403, 'ACCOUNT_SUSPENDED', 'This account has been suspended.');
  }

  let userId: string;
  if (!existing) {
    userId = randomId('usr');
    await c.env.DB.prepare(
      `INSERT INTO users (id, firebase_uid, email, email_verified, display_name, role, status)
       VALUES (?, ?, ?, 1, ?, 'contributor', 'active')`
    )
      .bind(userId, verified.uid, verified.email, verified.name)
      .run();
  } else {
    userId = existing.id;
    await c.env.DB.prepare(
      `UPDATE users SET firebase_uid = COALESCE(firebase_uid, ?), email_verified = 1, updated_at = datetime('now') WHERE id = ?`
    )
      .bind(verified.uid, userId)
      .run();
  }

  const sessionId = await createSessionForUser({
    c,
    userId,
    authProvider: 'firebase',
    mfaVerified: verified.mfaVerified,
  });

  return c.json({ ok: true, sessionId });
});

/**
 * Local-only development login endpoint for local testing & Playwright verification.
 * Strictly unreachable in staging or production (`isLocalDevAuthEnabled` requires ENVIRONMENT=local).
 */
sessionRoutes.post('/dev-login', async (c) => {
  if (!isLocalDevAuthEnabled(c.env)) {
    throw new HttpError(404, 'NOT_FOUND', 'Endpoint not available.');
  }

  const body = devLoginSchema.parse(await c.req.json());
  const normalizedEmail = body.email.trim().toLowerCase();

  let user = await c.env.DB.prepare(
    `SELECT id, status, role FROM users WHERE email = ?`
  )
    .bind(normalizedEmail)
    .first<{ id: string; status: string; role: string }>();

  if (user && user.status === 'suspended') {
    throw new HttpError(403, 'ACCOUNT_SUSPENDED', 'Account is suspended.');
  }

  let userId: string;
  if (!user) {
    userId = randomId('usr');
    const fallbackName = body.displayName?.trim() || normalizedEmail.split('@')[0] || 'Local User';
    await c.env.DB.prepare(
      `INSERT INTO users (id, email, email_verified, display_name, role, status, onboarding_completed)
       VALUES (?, ?, 1, ?, 'contributor', 'active', 0)`
    )
      .bind(userId, normalizedEmail, fallbackName)
      .run();
  } else {
    userId = user.id;
  }

  const sessionId = await createSessionForUser({
    c,
    userId,
    authProvider: 'local_dev',
    mfaVerified: Boolean(body.mfaVerified),
  });

  return c.json({ ok: true, sessionId });
});

sessionRoutes.post('/logout', async (c) => {
  const user = c.get('user');
  if (user) {
    await c.env.DB.prepare(`UPDATE sessions SET revoked_at = datetime('now') WHERE id = ?`)
      .bind(user.sessionId)
      .run();
  }
  await clearSessionCookie(c);
  return c.json({ ok: true });
});

sessionRoutes.post('/revoke-all', async (c) => {
  const user = requireAuth(c);
  await revokeAllUserSessions(c.env, user.id);
  await clearSessionCookie(c);
  await recordAuditLog({
    env: c.env,
    actorUserId: user.id,
    actorRole: user.role,
    action: 'sessions_revoked_self',
    targetType: 'user',
    targetId: user.id,
  });
  return c.json({ ok: true });
});
