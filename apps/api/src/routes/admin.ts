import { Hono } from 'hono';
import { z } from 'zod';
import { isConsumerEmailDomain, normalizeDomain } from '@cleanloop/shared';
import { HttpError, requireRole, revokeAllUserSessions } from '../lib/auth';
import { randomId } from '../lib/crypto';
import { createSignedMediaPath } from '../lib/media';
import { createNotification } from '../lib/notifications';
import { recordAuditLog } from '../lib/audit';
import type { AppVariables, Env } from '../types';

export const adminRoutes = new Hono<{ Bindings: Env; Variables: AppVariables }>();

adminRoutes.get('/overview', async (c) => {
  requireRole(c, ['admin']);

  const [pendingFacultyApps, unverifiedDomains, escalatedReports, pendingSponsors, pendingPrivacy, totalAuditEvents] =
    await Promise.all([
      c.env.DB.prepare(
        `SELECT COUNT(*) AS count FROM faculty_applications WHERE status IN ('pending', 'clarification_needed')`
      ).first<{ count: number }>(),
      c.env.DB.prepare(`SELECT COUNT(*) AS count FROM college_domains WHERE verified = 0`).first<{
        count: number;
      }>(),
      c.env.DB.prepare(
        `SELECT COUNT(*) AS count FROM waste_reports WHERE status = 'queued' AND college_id IS NULL`
      ).first<{ count: number }>(),
      c.env.DB.prepare(
        `SELECT COUNT(*) AS count FROM sponsorships WHERE fulfillment_status = 'pending_review'`
      ).first<{ count: number }>(),
      c.env.DB.prepare(
        `SELECT COUNT(*) AS count FROM privacy_requests WHERE status = 'pending'`
      ).first<{ count: number }>(),
      c.env.DB.prepare(`SELECT COUNT(*) AS count FROM audit_logs`).first<{ count: number }>(),
    ]);

  return c.json({
    counts: {
      pendingFacultyApps: pendingFacultyApps?.count ?? 0,
      unverifiedDomains: unverifiedDomains?.count ?? 0,
      unassignedQueuedReports: escalatedReports?.count ?? 0,
      pendingSponsorships: pendingSponsors?.count ?? 0,
      pendingPrivacyRequests: pendingPrivacy?.count ?? 0,
      totalAuditEvents: totalAuditEvents?.count ?? 0,
    },
    environment: c.env.ENVIRONMENT,
    mfaRequiredForAdmin: c.env.REQUIRE_ADMIN_MFA === 'true',
  });
});

adminRoutes.get('/faculty-applications', async (c) => {
  const admin = requireRole(c, ['admin']);
  const rows = await c.env.DB.prepare(
    `SELECT fa.*, u.display_name, u.email AS account_email, c.name AS linked_college_name
     FROM faculty_applications fa
     JOIN users u ON u.id = fa.user_id
     LEFT JOIN colleges c ON c.id = fa.college_id
     ORDER BY CASE WHEN fa.status = 'pending' THEN 0 ELSE 1 END, fa.updated_at DESC`
  ).all<Record<string, unknown>>();

  const apps = await Promise.all(
    rows.results.map(async (app) => ({
      ...app,
      proofUrl:
        typeof app.verification_proof_evidence_id === 'string'
          ? await createSignedMediaPath(c.env, app.verification_proof_evidence_id, admin.id)
          : null,
    }))
  );

  return c.json({ applications: apps });
});

adminRoutes.post('/faculty-applications/:id/decision', async (c) => {
  const admin = requireRole(c, ['admin']);
  const id = c.req.param('id');
  const body = z
    .object({
      decision: z.enum(['approve', 'reject', 'clarification_needed', 'revoke']),
      reason: z.string().trim().min(4).max(600),
      collegeId: z.string().trim().optional(),
      createCollege: z
        .object({
          name: z.string().trim().min(3).max(160),
          code: z.string().trim().min(2).max(30),
          nssUnitCode: z.string().trim().min(2).max(40),
          city: z.string().trim().min(2).max(80),
          state: z.string().trim().min(2).max(80),
        })
        .optional(),
    })
    .parse(await c.req.json());

  const app = await c.env.DB.prepare(`SELECT * FROM faculty_applications WHERE id = ?`)
    .bind(id)
    .first<{
      id: string;
      user_id: string;
      college_id: string | null;
      college_name: string;
      official_domain: string;
    }>();

  if (!app) throw new HttpError(404, 'NOT_FOUND', 'Faculty application not found.');

  let resolvedCollegeId = body.collegeId || app.college_id;

  if (body.decision === 'approve') {
    if (!resolvedCollegeId && body.createCollege) {
      resolvedCollegeId = randomId('col');
      await c.env.DB.prepare(
        `INSERT INTO colleges (id, name, code, nss_unit_code, city, state, status)
         VALUES (?, ?, ?, ?, ?, ?, 'active')`
      )
        .bind(
          resolvedCollegeId,
          body.createCollege.name,
          body.createCollege.code.toUpperCase(),
          body.createCollege.nssUnitCode,
          body.createCollege.city,
          body.createCollege.state
        )
        .run();
    }

    if (!resolvedCollegeId) {
      throw new HttpError(400, 'COLLEGE_REQUIRED', 'Assign an existing college or create a college unit before approving faculty.');
    }

    await c.env.DB.prepare(
      `UPDATE faculty_applications
       SET status = 'approved', college_id = ?, reviewed_by_admin_id = ?, decision_reason = ?,
           reviewed_at = datetime('now'), updated_at = datetime('now')
       WHERE id = ?`
    )
      .bind(resolvedCollegeId, admin.id, body.reason, id)
      .run();

    await c.env.DB.prepare(
      `UPDATE users SET role = 'faculty', college_id = ?, updated_at = datetime('now')
       WHERE id = ? AND role != 'admin'`
    )
      .bind(resolvedCollegeId, app.user_id)
      .run();

    await createNotification({
      env: c.env,
      userId: app.user_id,
      kind: 'faculty_approved',
      title: 'NSS Faculty Coordinator Access Approved',
      body: `You are verified for ${app.college_name}. You can now manage teams, students, and waste verifications.`,
      linkPath: '/app/faculty',
    });
  } else {
    const statusMap = {
      reject: 'rejected',
      clarification_needed: 'clarification_needed',
      revoke: 'revoked',
    } as const;
    const nextStatus = statusMap[body.decision];

    await c.env.DB.prepare(
      `UPDATE faculty_applications
       SET status = ?, reviewed_by_admin_id = ?, decision_reason = ?,
           reviewed_at = datetime('now'), updated_at = datetime('now')
       WHERE id = ?`
    )
      .bind(nextStatus, admin.id, body.reason, id)
      .run();

    if (nextStatus === 'revoked') {
      await c.env.DB.prepare(
        `UPDATE users SET role = 'contributor', college_id = NULL, updated_at = datetime('now')
         WHERE id = ? AND role = 'faculty'`
      )
        .bind(app.user_id)
        .run();
      await revokeAllUserSessions(c.env, app.user_id);
    }

    await createNotification({
      env: c.env,
      userId: app.user_id,
      kind: 'faculty_decision',
      title: `Faculty Application: ${nextStatus.replace('_', ' ')}`,
      body: body.reason,
      linkPath: '/onboarding/faculty',
    });
  }

  await recordAuditLog({
    env: c.env,
    actorUserId: admin.id,
    actorRole: admin.role,
    action: `faculty_app_${body.decision}`,
    targetType: 'faculty_application',
    targetId: id,
    collegeId: resolvedCollegeId,
    reason: body.reason,
  });

  return c.json({ ok: true });
});

adminRoutes.get('/colleges', async (c) => {
  requireRole(c, ['admin']);
  const [colleges, domains] = await Promise.all([
    c.env.DB.prepare(`SELECT * FROM colleges ORDER BY created_at DESC`).all(),
    c.env.DB.prepare(
      `SELECT cd.*, c.name AS college_name
       FROM college_domains cd JOIN colleges c ON c.id = cd.college_id
       ORDER BY cd.verified ASC, cd.created_at DESC`
    ).all(),
  ]);

  return c.json({ colleges: colleges.results, domains: domains.results });
});

adminRoutes.post('/colleges', async (c) => {
  const admin = requireRole(c, ['admin']);
  const body = z
    .object({
      name: z.string().trim().min(3).max(160),
      code: z.string().trim().min(2).max(30),
      nssUnitCode: z.string().trim().min(2).max(40),
      city: z.string().trim().min(2).max(80),
      state: z.string().trim().min(2).max(80),
      serviceAreaCenterLat: z.number().min(-90).max(90).optional(),
      serviceAreaCenterLng: z.number().min(-180).max(180).optional(),
      serviceAreaRadiusKm: z.number().min(1).max(100).default(15),
      initialDomain: z.string().trim().optional(),
      verifyInitialDomain: z.boolean().default(false),
    })
    .parse(await c.req.json());

  const id = randomId('col');
  await c.env.DB.prepare(
    `INSERT INTO colleges (id, name, code, nss_unit_code, city, state, service_area_center_lat, service_area_center_lng, service_area_radius_km, status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'active')`
  )
    .bind(
      id,
      body.name,
      body.code.toUpperCase(),
      body.nssUnitCode,
      body.city,
      body.state,
      body.serviceAreaCenterLat ?? null,
      body.serviceAreaCenterLng ?? null,
      body.serviceAreaRadiusKm
    )
    .run();

  if (body.initialDomain) {
    const dom = normalizeDomain(body.initialDomain);
    if (isConsumerEmailDomain(dom)) {
      throw new HttpError(400, 'CONSUMER_DOMAIN_FORBIDDEN', 'Consumer email domains cannot be verified for colleges.');
    }
    await c.env.DB.prepare(
      `INSERT INTO college_domains (id, college_id, domain, verified, auto_enroll_students, requested_by_user_id, verified_by_admin_id, verified_at)
       VALUES (?, ?, ?, ?, 0, ?, ?, CASE WHEN ? = 1 THEN datetime('now') ELSE NULL END)`
    )
      .bind(
        randomId('dom'),
        id,
        dom,
        body.verifyInitialDomain ? 1 : 0,
        admin.id,
        body.verifyInitialDomain ? admin.id : null,
        body.verifyInitialDomain ? 1 : 0
      )
      .run();
  }

  await recordAuditLog({
    env: c.env,
    actorUserId: admin.id,
    actorRole: admin.role,
    action: 'college_created',
    targetType: 'college',
    targetId: id,
    collegeId: id,
  });

  return c.json({ ok: true, id }, 201);
});

adminRoutes.post('/domains/:id/verify', async (c) => {
  const admin = requireRole(c, ['admin']);
  const id = c.req.param('id');
  const body = z
    .object({
      verified: z.boolean(),
      reason: z.string().trim().min(3).max(400),
    })
    .parse(await c.req.json());

  const dom = await c.env.DB.prepare(`SELECT * FROM college_domains WHERE id = ?`)
    .bind(id)
    .first<{ id: string; college_id: string; domain: string }>();

  if (!dom) throw new HttpError(404, 'NOT_FOUND', 'Domain request not found.');
  if (isConsumerEmailDomain(dom.domain)) {
    throw new HttpError(400, 'CONSUMER_DOMAIN_FORBIDDEN', 'Consumer email domains cannot be verified.');
  }

  await c.env.DB.prepare(
    `UPDATE college_domains
     SET verified = ?, auto_enroll_students = CASE WHEN ? = 0 THEN 0 ELSE auto_enroll_students END,
         verified_by_admin_id = ?, verified_at = CASE WHEN ? = 1 THEN datetime('now') ELSE NULL END
     WHERE id = ?`
  )
    .bind(body.verified ? 1 : 0, body.verified ? 1 : 0, admin.id, body.verified ? 1 : 0, id)
    .run();

  await recordAuditLog({
    env: c.env,
    actorUserId: admin.id,
    actorRole: admin.role,
    action: body.verified ? 'domain_verified' : 'domain_unverified',
    targetType: 'college_domain',
    targetId: id,
    collegeId: dom.college_id,
    reason: body.reason,
  });

  return c.json({ ok: true });
});

adminRoutes.get('/users', async (c) => {
  requireRole(c, ['admin']);
  const search = c.req.query('q')?.trim();
  let sql = `
    SELECT u.id, u.email, u.display_name, u.role, u.status, u.college_id, u.mfa_enrolled, u.created_at,
           c.name AS college_name
    FROM users u LEFT JOIN colleges c ON c.id = u.college_id
  `;
  const binds: unknown[] = [];
  if (search) {
    sql += ` WHERE u.email LIKE ? OR u.display_name LIKE ?`;
    binds.push(`%${search}%`, `%${search}%`);
  }
  sql += ` ORDER BY u.created_at DESC LIMIT 100`;
  const rows = await c.env.DB.prepare(sql).bind(...binds).all();
  return c.json({ users: rows.results });
});

adminRoutes.post('/users/:id/moderate', async (c) => {
  const admin = requireRole(c, ['admin']);
  const id = c.req.param('id');
  const body = z
    .object({
      action: z.enum(['suspend', 'activate', 'revoke_role']),
      reason: z.string().trim().min(4).max(500),
    })
    .parse(await c.req.json());

  if (id === admin.id) {
    throw new HttpError(400, 'SELF_ACTION_FORBIDDEN', 'Cannot suspend or demote your own active admin account.');
  }

  const target = await c.env.DB.prepare(`SELECT id, role, college_id FROM users WHERE id = ?`)
    .bind(id)
    .first<{ id: string; role: string; college_id: string | null }>();
  if (!target) throw new HttpError(404, 'NOT_FOUND', 'User not found.');

  if (body.action === 'suspend') {
    await c.env.DB.prepare(`UPDATE users SET status = 'suspended', updated_at = datetime('now') WHERE id = ?`)
      .bind(id)
      .run();
    await revokeAllUserSessions(c.env, id);
  } else if (body.action === 'activate') {
    await c.env.DB.prepare(`UPDATE users SET status = 'active', updated_at = datetime('now') WHERE id = ?`)
      .bind(id)
      .run();
  } else if (body.action === 'revoke_role') {
    await c.env.DB.prepare(
      `UPDATE users SET role = 'contributor', college_id = NULL, updated_at = datetime('now') WHERE id = ?`
    )
      .bind(id)
      .run();
    await c.env.DB.prepare(
      `UPDATE student_memberships SET status = 'revoked', team_id = NULL, updated_at = datetime('now') WHERE user_id = ? AND status = 'approved'`
    )
      .bind(id)
      .run();
    await revokeAllUserSessions(c.env, id);
  }

  await recordAuditLog({
    env: c.env,
    actorUserId: admin.id,
    actorRole: admin.role,
    action: `user_${body.action}`,
    targetType: 'user',
    targetId: id,
    collegeId: target.college_id,
    reason: body.reason,
  });

  return c.json({ ok: true });
});

adminRoutes.get('/reports', async (c) => {
  requireRole(c, ['admin']);
  const rows = await c.env.DB.prepare(
    `SELECT wr.id, wr.tracking_code, wr.waste_type, wr.severity, wr.area_label, wr.status,
            wr.college_id, wr.created_at, c.name AS college_name, u.display_name AS reporter_name
     FROM waste_reports wr
     LEFT JOIN colleges c ON c.id = wr.college_id
     JOIN users u ON u.id = wr.reporter_user_id
     ORDER BY CASE WHEN wr.status = 'queued' AND wr.college_id IS NULL THEN 0 ELSE 1 END, wr.created_at DESC
     LIMIT 100`
  ).all();

  return c.json({ reports: rows.results });
});

adminRoutes.post('/reports/:id/route', async (c) => {
  const admin = requireRole(c, ['admin']);
  const id = c.req.param('id');
  const body = z
    .object({
      collegeId: z.string().trim().min(2),
      reason: z.string().trim().min(3).max(400),
    })
    .parse(await c.req.json());

  const college = await c.env.DB.prepare(`SELECT id FROM colleges WHERE id = ? AND status = 'active'`)
    .bind(body.collegeId)
    .first();
  if (!college) throw new HttpError(404, 'COLLEGE_NOT_FOUND', 'Target college unit not found.');

  await c.env.DB.prepare(
    `UPDATE waste_reports SET college_id = ?, updated_at = datetime('now') WHERE id = ?`
  )
    .bind(body.collegeId, id)
    .run();

  await recordAuditLog({
    env: c.env,
    actorUserId: admin.id,
    actorRole: admin.role,
    action: 'report_routed_to_college',
    targetType: 'waste_report',
    targetId: id,
    collegeId: body.collegeId,
    reason: body.reason,
  });

  return c.json({ ok: true });
});

adminRoutes.get('/sponsorships', async (c) => {
  requireRole(c, ['admin']);
  const [sponsorships, volunteers] = await Promise.all([
    c.env.DB.prepare(
      `SELECT s.*, u.display_name, u.email, c.name AS college_name
       FROM sponsorships s
       JOIN users u ON u.id = s.user_id
       LEFT JOIN colleges c ON c.id = s.college_id
       ORDER BY s.created_at DESC LIMIT 100`
    ).all(),
    c.env.DB.prepare(
      `SELECT vr.*, u.display_name, u.email, c.name AS college_name
       FROM volunteer_requests vr
       JOIN users u ON u.id = vr.user_id
       LEFT JOIN colleges c ON c.id = vr.college_id
       ORDER BY vr.created_at DESC LIMIT 100`
    ).all(),
  ]);
  return c.json({ sponsorships: sponsorships.results, volunteerRequests: volunteers.results });
});

adminRoutes.post('/sponsorships/:id/fulfillment', async (c) => {
  const admin = requireRole(c, ['admin']);
  const id = c.req.param('id');
  const body = z
    .object({
      fulfillmentStatus: z.enum(['pending_review', 'accepted', 'scheduled', 'fulfilled', 'declined', 'cancelled']),
      adminNotes: z.string().trim().max(500),
    })
    .parse(await c.req.json());

  await c.env.DB.prepare(
    `UPDATE sponsorships SET fulfillment_status = ?, admin_notes = ?, updated_at = datetime('now') WHERE id = ?`
  )
    .bind(body.fulfillmentStatus, body.adminNotes, id)
    .run();

  await recordAuditLog({
    env: c.env,
    actorUserId: admin.id,
    actorRole: admin.role,
    action: 'sponsorship_fulfillment_updated',
    targetType: 'sponsorship',
    targetId: id,
    reason: body.adminNotes,
  });

  return c.json({ ok: true });
});

adminRoutes.post('/volunteer/:id/decision', async (c) => {
  const admin = requireRole(c, ['admin']);
  const id = c.req.param('id');
  const body = z
    .object({
      status: z.enum(['accepted', 'declined', 'cancelled']),
      decisionNote: z.string().trim().max(400),
    })
    .parse(await c.req.json());

  const reqRow = await c.env.DB.prepare(`SELECT user_id, drive_title FROM volunteer_requests WHERE id = ?`)
    .bind(id)
    .first<{ user_id: string; drive_title: string }>();
  if (!reqRow) throw new HttpError(404, 'NOT_FOUND', 'Volunteer request not found.');

  await c.env.DB.prepare(
    `UPDATE volunteer_requests SET status = ?, reviewed_by_user_id = ?, decision_note = ?, updated_at = datetime('now') WHERE id = ?`
  )
    .bind(body.status, admin.id, body.decisionNote, id)
    .run();

  await createNotification({
    env: c.env,
    userId: reqRow.user_id,
    kind: 'volunteer_update',
    title: `Volunteer application (${reqRow.drive_title})`,
    body: `Status: ${body.status}. ${body.decisionNote}`,
    linkPath: '/app/sponsor',
  });

  return c.json({ ok: true });
});

adminRoutes.get('/innovations', async (c) => {
  requireRole(c, ['admin']);
  const rows = await c.env.DB.prepare(
    `SELECT i.*, c.name AS college_name, u.display_name AS creator_name
     FROM innovations i
     JOIN colleges c ON c.id = i.college_id
     JOIN users u ON u.id = i.creator_user_id
     ORDER BY i.updated_at DESC LIMIT 80`
  ).all();
  return c.json({ innovations: rows.results });
});

adminRoutes.post('/innovations/:id/moderate', async (c) => {
  const admin = requireRole(c, ['admin']);
  const id = c.req.param('id');
  const body = z
    .object({
      adminModerated: z.enum(['pending', 'approved', 'hidden']),
      reason: z.string().trim().min(3).max(400),
    })
    .parse(await c.req.json());

  await c.env.DB.prepare(
    `UPDATE innovations SET admin_moderated = ?, updated_at = datetime('now') WHERE id = ?`
  )
    .bind(body.adminModerated, id)
    .run();

  await recordAuditLog({
    env: c.env,
    actorUserId: admin.id,
    actorRole: admin.role,
    action: `innovation_moderated_${body.adminModerated}`,
    targetType: 'innovation',
    targetId: id,
    reason: body.reason,
  });

  return c.json({ ok: true });
});

adminRoutes.get('/audit', async (c) => {
  requireRole(c, ['admin']);
  const rows = await c.env.DB.prepare(
    `SELECT al.*, u.display_name AS actor_name, u.email AS actor_email
     FROM audit_logs al
     LEFT JOIN users u ON u.id = al.actor_user_id
     ORDER BY al.created_at DESC LIMIT 150`
  ).all();
  return c.json({ logs: rows.results });
});

adminRoutes.get('/privacy', async (c) => {
  requireRole(c, ['admin']);
  const [requests, settings, contactMessages] = await Promise.all([
    c.env.DB.prepare(
      `SELECT pr.*, u.display_name, u.email
       FROM privacy_requests pr JOIN users u ON u.id = pr.user_id
       ORDER BY pr.created_at DESC LIMIT 100`
    ).all(),
    c.env.DB.prepare(`SELECT key, value_json, updated_at FROM app_settings`).all(),
    c.env.DB.prepare(`SELECT * FROM contact_messages ORDER BY created_at DESC LIMIT 50`).all(),
  ]);

  return c.json({
    privacyRequests: requests.results,
    settings: settings.results,
    contactMessages: contactMessages.results,
  });
});

adminRoutes.post('/privacy/:id/decision', async (c) => {
  const admin = requireRole(c, ['admin']);
  const id = c.req.param('id');
  const body = z
    .object({
      status: z.enum(['completed', 'rejected']),
      reason: z.string().trim().min(3).max(400),
    })
    .parse(await c.req.json());

  await c.env.DB.prepare(
    `UPDATE privacy_requests SET status = ?, handled_by_admin_id = ?, handled_at = datetime('now') WHERE id = ?`
  )
    .bind(body.status, admin.id, id)
    .run();

  await recordAuditLog({
    env: c.env,
    actorUserId: admin.id,
    actorRole: admin.role,
    action: `privacy_request_${body.status}`,
    targetType: 'privacy_request',
    targetId: id,
    reason: body.reason,
  });

  return c.json({ ok: true });
});

adminRoutes.patch('/settings', async (c) => {
  const admin = requireRole(c, ['admin']);
  const body = z
    .object({
      paymentsEnabled: z.boolean().optional(),
      aiScreeningEnabled: z.boolean().optional(),
      evidenceRetentionDays: z.number().int().min(30).max(730).optional(),
      maintenanceNotice: z
        .object({
          enabled: z.boolean(),
          message: z.string().trim().max(300),
        })
        .optional(),
    })
    .parse(await c.req.json());

  const upsert = async (key: string, valueJson: string) => {
    await c.env.DB.prepare(
      `INSERT INTO app_settings (key, value_json, updated_by_user_id, updated_at)
       VALUES (?, ?, ?, datetime('now'))
       ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_by_user_id = excluded.updated_by_user_id, updated_at = datetime('now')`
    )
      .bind(key, valueJson, admin.id)
      .run();
  };

  if (typeof body.paymentsEnabled === 'boolean') {
    await upsert('payments_enabled', JSON.stringify(body.paymentsEnabled));
  }
  if (typeof body.aiScreeningEnabled === 'boolean') {
    await upsert('ai_screening_enabled', JSON.stringify(body.aiScreeningEnabled));
  }
  if (typeof body.evidenceRetentionDays === 'number') {
    await upsert('evidence_retention_days', JSON.stringify(body.evidenceRetentionDays));
  }
  if (body.maintenanceNotice) {
    await upsert('maintenance_notice', JSON.stringify(body.maintenanceNotice));
  }

  await recordAuditLog({
    env: c.env,
    actorUserId: admin.id,
    actorRole: admin.role,
    action: 'app_settings_updated',
    targetType: 'app_settings',
    targetId: 'global',
    metadata: body,
  });

  return c.json({ ok: true });
});
