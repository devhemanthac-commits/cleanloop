import { Hono } from 'hono';
import { z } from 'zod';
import {
  collegeDomainRequestSchema,
  createBinSchema,
  facultyStudentDecisionSchema,
  haversineDistanceKm,
  isConsumerEmailDomain,
  normalizeDomain,
} from '@cleanloop/shared';
import { HttpError, requireRole, revokeAllUserSessions } from '../lib/auth';
import { randomId } from '../lib/crypto';
import { createSignedMediaPath } from '../lib/media';
import { createNotification } from '../lib/notifications';
import { recordAuditLog } from '../lib/audit';
import type { AppVariables, Env } from '../types';

export const facultyRoutes = new Hono<{ Bindings: Env; Variables: AppVariables }>();

function requireFacultyCollege(user: { collegeId: string | null }): string {
  if (!user.collegeId) {
    throw new HttpError(403, 'NO_COLLEGE_SCOPE', 'Approved college assignment is required.');
  }
  return user.collegeId;
}

facultyRoutes.get('/dashboard', async (c) => {
  const user = requireRole(c, ['faculty']);
  const collegeId = requireFacultyCollege(user);

  const [college, pendingStudents, queuedReports, pendingVerifications, activeTeams, upcomingRechecks, recurringCells] =
    await Promise.all([
      c.env.DB.prepare(`SELECT * FROM colleges WHERE id = ?`).bind(collegeId).first(),
      c.env.DB.prepare(
        `SELECT COUNT(*) AS count FROM student_memberships WHERE college_id = ? AND status = 'pending'`
      )
        .bind(collegeId)
        .first<{ count: number }>(),
      c.env.DB.prepare(
        `SELECT COUNT(*) AS count FROM waste_reports WHERE status = 'queued' AND (college_id = ? OR college_id IS NULL)`
      )
        .bind(collegeId)
        .first<{ count: number }>(),
      c.env.DB.prepare(
        `SELECT COUNT(*) AS count FROM cleanup_assignments WHERE college_id = ? AND status = 'evidence_submitted'`
      )
        .bind(collegeId)
        .first<{ count: number }>(),
      c.env.DB.prepare(
        `SELECT COUNT(*) AS count FROM teams WHERE college_id = ? AND status = 'active'`
      )
        .bind(collegeId)
        .first<{ count: number }>(),
      c.env.DB.prepare(
        `SELECT ca.id, wr.tracking_code, wr.area_label, ca.recheck_due_at
         FROM cleanup_assignments ca
         JOIN waste_reports wr ON wr.id = ca.report_id
         WHERE ca.college_id = ? AND ca.status = 'completed' AND ca.recheck_due_at IS NOT NULL
         ORDER BY ca.recheck_due_at ASC LIMIT 5`
      )
        .bind(collegeId)
        .all(),
      c.env.DB.prepare(
        `SELECT coarse_cell_id AS cellId, MAX(area_label) AS areaLabel, COUNT(*) AS reportCount
         FROM waste_reports
         WHERE college_id = ? AND status IN ('verified','assigned','in_progress','reopened')
         GROUP BY coarse_cell_id
         HAVING COUNT(*) >= 2
         ORDER BY reportCount DESC LIMIT 5`
      )
        .bind(collegeId)
        .all(),
    ]);

  return c.json({
    college,
    counts: {
      pendingStudents: pendingStudents?.count ?? 0,
      queuedReports: queuedReports?.count ?? 0,
      pendingVerifications: pendingVerifications?.count ?? 0,
      activeTeams: activeTeams?.count ?? 0,
    },
    upcomingRechecks: upcomingRechecks.results,
    recurringHotspots: recurringCells.results,
  });
});

facultyRoutes.get('/students', async (c) => {
  const user = requireRole(c, ['faculty']);
  const collegeId = requireFacultyCollege(user);
  const status = c.req.query('status');
  const search = c.req.query('q')?.trim();

  let sql = `
    SELECT sm.*, u.display_name, u.email, t.name AS team_name
    FROM student_memberships sm
    JOIN users u ON u.id = sm.user_id
    LEFT JOIN teams t ON t.id = sm.team_id
    WHERE sm.college_id = ?
  `;
  const binds: unknown[] = [collegeId];

  if (status && status !== 'all') {
    sql += ` AND sm.status = ?`;
    binds.push(status);
  }
  if (search) {
    sql += ` AND (u.display_name LIKE ? OR sm.institutional_email LIKE ? OR sm.student_usn LIKE ?)`;
    const pat = `%${search}%`;
    binds.push(pat, pat, pat);
  }
  sql += ` ORDER BY sm.updated_at DESC LIMIT 100`;

  const rows = await c.env.DB.prepare(sql).bind(...binds).all();
  return c.json({ students: rows.results });
});

facultyRoutes.post('/students/:membershipId/decision', async (c) => {
  const user = requireRole(c, ['faculty']);
  const collegeId = requireFacultyCollege(user);
  const membershipId = c.req.param('membershipId');
  const body = facultyStudentDecisionSchema.parse(await c.req.json());

  const membership = await c.env.DB.prepare(
    `SELECT * FROM student_memberships WHERE id = ?`
  )
    .bind(membershipId)
    .first<{ id: string; user_id: string; college_id: string; status: string }>();

  if (!membership) throw new HttpError(404, 'NOT_FOUND', 'Membership request not found.');
  if (membership.college_id !== collegeId) {
    throw new HttpError(403, 'CROSS_COLLEGE_FORBIDDEN', 'Cannot manage students from another college.');
  }

  if ((body.decision === 'reject' || body.decision === 'revoke') && (!body.reason || body.reason.length < 4)) {
    throw new HttpError(400, 'REASON_REQUIRED', 'A clear reason is required when rejecting or revoking access.');
  }

  if (body.decision === 'approve') {
    if (body.teamId) {
      const team = await c.env.DB.prepare(`SELECT id, college_id FROM teams WHERE id = ?`)
        .bind(body.teamId)
        .first<{ id: string; college_id: string }>();
      if (!team || team.college_id !== collegeId) {
        throw new HttpError(403, 'CROSS_COLLEGE_FORBIDDEN', 'Team is outside your college.');
      }
      await c.env.DB.prepare(
        `INSERT OR IGNORE INTO team_members (id, team_id, user_id, college_id, role_in_team)
         VALUES (?, ?, ?, ?, 'member')`
      )
        .bind(randomId('tmem'), body.teamId, membership.user_id, collegeId)
        .run();
    }

    await c.env.DB.prepare(
      `UPDATE student_memberships
       SET status = 'approved', faculty_id = ?, team_id = COALESCE(?, team_id),
           reviewed_by_user_id = ?, decision_reason = ?, reviewed_at = datetime('now'), updated_at = datetime('now')
       WHERE id = ?`
    )
      .bind(user.id, body.teamId ?? null, user.id, body.reason ?? 'Approved by faculty coordinator', membershipId)
      .run();

    await c.env.DB.prepare(
      `UPDATE users SET role = 'student', college_id = ?, updated_at = datetime('now')
       WHERE id = ? AND role IN ('contributor', 'student')`
    )
      .bind(collegeId, membership.user_id)
      .run();

    await createNotification({
      env: c.env,
      userId: membership.user_id,
      kind: 'membership_approved',
      title: 'NSS Student Membership Approved',
      body: 'Your college NSS membership is approved. You can now access student cleanup assignments and innovations.',
      linkPath: '/app/student',
    });
  } else {
    const nextStatus = body.decision === 'reject' ? 'rejected' : 'revoked';
    await c.env.DB.prepare(
      `UPDATE student_memberships
       SET status = ?, team_id = NULL, reviewed_by_user_id = ?, decision_reason = ?,
           reviewed_at = datetime('now'), updated_at = datetime('now')
       WHERE id = ?`
    )
      .bind(nextStatus, user.id, body.reason!, membershipId)
      .run();

    if (nextStatus === 'revoked') {
      await c.env.DB.prepare(
        `DELETE FROM team_members WHERE user_id = ? AND college_id = ?`
      )
        .bind(membership.user_id, collegeId)
        .run();

      await c.env.DB.prepare(
        `UPDATE users SET role = 'contributor', college_id = NULL, updated_at = datetime('now')
         WHERE id = ? AND role = 'student'`
      )
        .bind(membership.user_id)
        .run();

      // Immediate server-side revocation
      await revokeAllUserSessions(c.env, membership.user_id);
    }

    await createNotification({
      env: c.env,
      userId: membership.user_id,
      kind: 'membership_decision',
      title: nextStatus === 'rejected' ? 'NSS Membership Request Declined' : 'NSS Membership Revoked',
      body: body.reason!,
      linkPath: '/app/account',
    });
  }

  await recordAuditLog({
    env: c.env,
    actorUserId: user.id,
    actorRole: user.role,
    action: `student_membership_${body.decision}`,
    targetType: 'student_membership',
    targetId: membershipId,
    collegeId,
    reason: body.reason ?? '',
  });

  return c.json({ ok: true });
});

facultyRoutes.get('/domains', async (c) => {
  const user = requireRole(c, ['faculty']);
  const collegeId = requireFacultyCollege(user);

  const rows = await c.env.DB.prepare(
    `SELECT * FROM college_domains WHERE college_id = ? ORDER BY created_at DESC`
  )
    .bind(collegeId)
    .all();
  return c.json({ domains: rows.results });
});

facultyRoutes.post('/domains', async (c) => {
  const user = requireRole(c, ['faculty']);
  const collegeId = requireFacultyCollege(user);
  const body = collegeDomainRequestSchema.parse(await c.req.json());
  const normalized = normalizeDomain(body.domain);

  if (isConsumerEmailDomain(normalized)) {
    throw new HttpError(
      400,
      'CONSUMER_DOMAIN_FORBIDDEN',
      'Public consumer email domains (such as gmail.com) cannot be registered as institutional domains.'
    );
  }

  const existing = await c.env.DB.prepare(`SELECT id FROM college_domains WHERE domain = ?`)
    .bind(normalized)
    .first();
  if (existing) {
    throw new HttpError(409, 'DOMAIN_EXISTS', 'This email domain is already registered.');
  }

  const id = randomId('dom');
  await c.env.DB.prepare(
    `INSERT INTO college_domains (id, college_id, domain, verified, auto_enroll_students, requested_by_user_id)
     VALUES (?, ?, ?, 0, 0, ?)`
  )
    .bind(id, collegeId, normalized, user.id)
    .run();

  await recordAuditLog({
    env: c.env,
    actorUserId: user.id,
    actorRole: user.role,
    action: 'college_domain_requested',
    targetType: 'college_domain',
    targetId: id,
    collegeId,
    reason: `Requested admin verification for ${normalized}`,
  });

  return c.json({ ok: true, id, domain: normalized, verified: false }, 201);
});

facultyRoutes.patch('/domains/:domainId/auto-enroll', async (c) => {
  const user = requireRole(c, ['faculty']);
  const collegeId = requireFacultyCollege(user);
  const domainId = c.req.param('domainId');
  const body = z.object({ enabled: z.boolean() }).parse(await c.req.json());

  const domain = await c.env.DB.prepare(
    `SELECT id, college_id, domain, verified FROM college_domains WHERE id = ?`
  )
    .bind(domainId)
    .first<{ id: string; college_id: string; domain: string; verified: number }>();

  if (!domain) throw new HttpError(404, 'NOT_FOUND', 'Domain not found.');
  if (domain.college_id !== collegeId) {
    throw new HttpError(403, 'CROSS_COLLEGE_FORBIDDEN', 'Cannot edit domain belonging to another college.');
  }
  if (domain.verified !== 1) {
    throw new HttpError(
      400,
      'DOMAIN_UNVERIFIED',
      'An administrator must verify this institutional domain before auto-enrollment can be enabled.'
    );
  }

  await c.env.DB.prepare(
    `UPDATE college_domains SET auto_enroll_students = ? WHERE id = ?`
  )
    .bind(body.enabled ? 1 : 0, domainId)
    .run();

  await recordAuditLog({
    env: c.env,
    actorUserId: user.id,
    actorRole: user.role,
    action: body.enabled ? 'auto_enroll_enabled' : 'auto_enroll_disabled',
    targetType: 'college_domain',
    targetId: domainId,
    collegeId,
    reason: `Domain ${domain.domain}`,
  });

  return c.json({ ok: true, enabled: body.enabled });
});

facultyRoutes.get('/reports', async (c) => {
  const user = requireRole(c, ['faculty']);
  const collegeId = requireFacultyCollege(user);
  const status = c.req.query('status');

  const facultyCollege =
    user.role === 'faculty' && user.collegeId
      ? await c.env.DB.prepare(
          `SELECT service_area_center_lat, service_area_center_lng, service_area_radius_km FROM colleges WHERE id = ?`
        )
          .bind(user.collegeId)
          .first<{
            service_area_center_lat: number | null;
            service_area_center_lng: number | null;
            service_area_radius_km: number;
          }>()
      : null;

  let sql = `
    SELECT wr.*, t.name AS team_name
    FROM waste_reports wr
    LEFT JOIN teams t ON t.id = wr.assigned_team_id
    WHERE (wr.college_id = ? OR (wr.college_id IS NULL AND wr.status = 'queued'))
  `;
  const binds: unknown[] = [collegeId];

  if (status && status !== 'all') {
    sql += ` AND wr.status = ?`;
    binds.push(status);
  }
  sql += ` ORDER BY wr.created_at DESC LIMIT 80`;

  const rows = await c.env.DB.prepare(sql).bind(...binds).all<Record<string, unknown>>();

  const scopedRows = rows.results.filter((r) => {
    if (r.college_id === collegeId) return true;
    if (
      facultyCollege?.service_area_center_lat !== null &&
      facultyCollege?.service_area_center_lat !== undefined &&
      facultyCollege?.service_area_center_lng !== null &&
      facultyCollege?.service_area_center_lng !== undefined &&
      typeof r.exact_lat === 'number' &&
      typeof r.exact_lng === 'number'
    ) {
      return (
        haversineDistanceKm(
          r.exact_lat,
          r.exact_lng,
          facultyCollege.service_area_center_lat,
          facultyCollege.service_area_center_lng
        ) <= facultyCollege.service_area_radius_km
      );
    }
    return true;
  });

  const reports = await Promise.all(
    scopedRows.map(async (r) => ({
      ...r,
      evidenceUrl:
        typeof r.evidence_id === 'string'
          ? await createSignedMediaPath(c.env, r.evidence_id, user.id)
          : null,
    }))
  );

  return c.json({ reports });
});

facultyRoutes.get('/verifications', async (c) => {
  const user = requireRole(c, ['faculty']);
  const collegeId = requireFacultyCollege(user);

  const rows = await c.env.DB.prepare(
    `SELECT ca.*, wr.tracking_code, wr.waste_type, wr.landmark, wr.area_label, wr.evidence_id AS report_evidence_id,
            wr.status AS report_status, t.name AS team_name
     FROM cleanup_assignments ca
     JOIN waste_reports wr ON wr.id = ca.report_id
     JOIN teams t ON t.id = ca.team_id
     WHERE ca.college_id = ?
     ORDER BY CASE WHEN ca.status = 'evidence_submitted' THEN 0 ELSE 1 END, ca.updated_at DESC
     LIMIT 60`
  )
    .bind(collegeId)
    .all<Record<string, unknown>>();

  const verifications = await Promise.all(
    rows.results.map(async (row) => ({
      ...row,
      reportEvidenceUrl:
        typeof row.report_evidence_id === 'string'
          ? await createSignedMediaPath(c.env, row.report_evidence_id, user.id)
          : null,
      beforeEvidenceUrl:
        typeof row.before_evidence_id === 'string'
          ? await createSignedMediaPath(c.env, row.before_evidence_id, user.id)
          : null,
      afterEvidenceUrl:
        typeof row.after_evidence_id === 'string'
          ? await createSignedMediaPath(c.env, row.after_evidence_id, user.id)
          : null,
    }))
  );

  return c.json({ verifications });
});

facultyRoutes.get('/zones-bins', async (c) => {
  const user = requireRole(c, ['faculty']);
  const collegeId = requireFacultyCollege(user);

  const [zones, bins, hotspots] = await Promise.all([
    c.env.DB.prepare(
      `SELECT z.*, t.name AS team_name
       FROM zones z LEFT JOIN teams t ON t.id = z.assigned_team_id
       WHERE z.college_id = ? ORDER BY z.created_at DESC`
    )
      .bind(collegeId)
      .all(),
    c.env.DB.prepare(`SELECT * FROM public_bins WHERE college_id = ? ORDER BY created_at DESC`)
      .bind(collegeId)
      .all<{
        id: string;
        bin_code: string;
        lat: number;
        lng: number;
        area_label: string;
        status: string;
      }>(),
    c.env.DB.prepare(
      `SELECT coarse_cell_id AS cellId, coarse_lat AS lat, coarse_lng AS lng, MAX(area_label) AS areaLabel, COUNT(*) AS reportCount
       FROM waste_reports
       WHERE college_id = ? AND status IN ('verified','assigned','in_progress','reopened')
       GROUP BY coarse_cell_id, coarse_lat, coarse_lng
       HAVING COUNT(*) >= 2`
    )
      .bind(collegeId)
      .all<{ cellId: string; lat: number; lng: number; areaLabel: string; reportCount: number }>(),
  ]);

  // Candidate bin-placement planning estimates ONLY (never installation authorization)
  const candidateEstimates = hotspots.results
    .filter(
      (cell) =>
        !bins.results.some(
          (b) => b.status === 'installed' && haversineDistanceKm(cell.lat, cell.lng, b.lat, b.lng) <= 0.45
        )
    )
    .map((cell) => ({
      cellId: cell.cellId,
      areaLabel: cell.areaLabel,
      approximateLat: cell.lat,
      approximateLng: cell.lng,
      unresolvedCount: cell.reportCount,
      planningEstimateOnly: true,
      note: 'Planning estimate based on recurring hotspot cluster without a registered bin within ~450m. Requires field validation & municipal/campus approval before installation.',
    }));

  const publicAppUrl = c.env.PUBLIC_APP_URL || 'http://localhost:5173';
  const binsWithQr = bins.results.map((b) => ({
    ...b,
    publicQrUrl: `${publicAppUrl}/map?bin=${encodeURIComponent(b.bin_code)}`,
  }));

  return c.json({
    zones: zones.results,
    bins: binsWithQr,
    candidateEstimates,
  });
});

facultyRoutes.post('/zones', async (c) => {
  const user = requireRole(c, ['faculty']);
  const collegeId = requireFacultyCollege(user);
  const body = z
    .object({
      name: z.string().trim().min(2).max(120),
      areaLabel: z.string().trim().min(2).max(120),
      centerLat: z.number().min(-90).max(90),
      centerLng: z.number().min(-180).max(180),
      radiusM: z.number().int().min(100).max(20000).default(1000),
      assignedTeamId: z.string().trim().optional(),
      recurrenceNotes: z.string().trim().max(500).optional(),
    })
    .parse(await c.req.json());

  if (body.assignedTeamId) {
    const team = await c.env.DB.prepare(`SELECT id, college_id FROM teams WHERE id = ?`)
      .bind(body.assignedTeamId)
      .first<{ id: string; college_id: string }>();
    if (!team || team.college_id !== collegeId) {
      throw new HttpError(403, 'CROSS_COLLEGE_FORBIDDEN', 'Team belongs to another college.');
    }
  }

  const id = randomId('zon');
  await c.env.DB.prepare(
    `INSERT INTO zones (id, college_id, name, area_label, center_lat, center_lng, radius_m, assigned_team_id, recurrence_notes)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  )
    .bind(
      id,
      collegeId,
      body.name,
      body.areaLabel,
      body.centerLat,
      body.centerLng,
      body.radiusM,
      body.assignedTeamId ?? null,
      body.recurrenceNotes ?? ''
    )
    .run();

  return c.json({ ok: true, id }, 201);
});

facultyRoutes.post('/bins', async (c) => {
  const user = requireRole(c, ['faculty']);
  const collegeId = requireFacultyCollege(user);
  const body = createBinSchema.parse(await c.req.json());

  const id = randomId('bin');
  const binCode = `BIN-${id.slice(4, 10).toUpperCase()}`;

  await c.env.DB.prepare(
    `INSERT INTO public_bins (
      id, bin_code, college_id, zone_id, name, bin_type, capacity_liters,
      lat, lng, area_label, installation_approval_ref, maintenance_party, status,
      last_inspected_at, created_by_user_id
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'), ?)`
  )
    .bind(
      id,
      binCode,
      collegeId,
      body.zoneId || null,
      body.name,
      body.binType,
      body.capacityLiters,
      body.lat,
      body.lng,
      body.areaLabel,
      body.installationApprovalRef,
      body.maintenanceParty,
      body.status,
      user.id
    )
    .run();

  await recordAuditLog({
    env: c.env,
    actorUserId: user.id,
    actorRole: user.role,
    action: 'public_bin_registered',
    targetType: 'public_bin',
    targetId: id,
    collegeId,
    reason: `Approval ref: ${body.installationApprovalRef}`,
  });

  return c.json({ ok: true, id, binCode }, 201);
});

facultyRoutes.post('/bins/:binId/inspect', async (c) => {
  const user = requireRole(c, ['faculty']);
  const collegeId = requireFacultyCollege(user);
  const binId = c.req.param('binId');
  const body = z
    .object({
      status: z.enum(['installed', 'needs_maintenance', 'decommissioned']),
      notes: z.string().trim().max(500),
    })
    .parse(await c.req.json());

  const bin = await c.env.DB.prepare(`SELECT id, college_id FROM public_bins WHERE id = ?`)
    .bind(binId)
    .first<{ id: string; college_id: string }>();
  if (!bin) throw new HttpError(404, 'NOT_FOUND', 'Bin not found.');
  if (bin.college_id !== collegeId) {
    throw new HttpError(403, 'CROSS_COLLEGE_FORBIDDEN', 'Cannot inspect bin from another college.');
  }

  await c.env.DB.prepare(
    `INSERT INTO bin_inspections (id, bin_id, inspector_user_id, status_observed, notes)
     VALUES (?, ?, ?, ?, ?)`
  )
    .bind(randomId('insp'), binId, user.id, body.status, body.notes)
    .run();

  await c.env.DB.prepare(
    `UPDATE public_bins SET status = ?, last_inspected_at = datetime('now'), updated_at = datetime('now') WHERE id = ?`
  )
    .bind(body.status, binId)
    .run();

  return c.json({ ok: true });
});

facultyRoutes.get('/analytics', async (c) => {
  const user = requireRole(c, ['faculty']);
  const collegeId = requireFacultyCollege(user);
  const days = Number(c.req.query('days') ?? '90');
  const dateClause = Number.isFinite(days) && days > 0 ? `AND created_at >= datetime('now', '-${Math.floor(days)} days')` : '';

  const [summary, byCategory, byTeam, responseHours] = await Promise.all([
    c.env.DB.prepare(
      `SELECT
         COUNT(*) AS totalScopedReports,
         SUM(CASE WHEN status NOT IN ('queued','rejected','duplicate') THEN 1 ELSE 0 END) AS verifiedReports,
         SUM(CASE WHEN status IN ('completed','rechecked','closed') THEN 1 ELSE 0 END) AS verifiedCompletions,
         SUM(CASE WHEN status = 'reopened' THEN 1 ELSE 0 END) AS recurringHotspots
       FROM waste_reports WHERE college_id = ? ${dateClause}`
    )
      .bind(collegeId)
      .first(),
    c.env.DB.prepare(
      `SELECT waste_type AS wasteType, COUNT(*) AS rawCount,
              SUM(CASE WHEN status IN ('completed','rechecked','closed') THEN 1 ELSE 0 END) AS verifiedCompleted
       FROM waste_reports WHERE college_id = ? ${dateClause}
       GROUP BY waste_type ORDER BY rawCount DESC`
    )
      .bind(collegeId)
      .all(),
    c.env.DB.prepare(
      `SELECT t.name AS teamName,
              COUNT(ca.id) AS assignedCount,
              SUM(CASE WHEN ca.status IN ('completed','rechecked','closed') THEN 1 ELSE 0 END) AS completedCount
       FROM teams t
       LEFT JOIN cleanup_assignments ca ON ca.team_id = t.id
       WHERE t.college_id = ?
       GROUP BY t.id`
    )
      .bind(collegeId)
      .all(),
    c.env.DB.prepare(
      `SELECT AVG((julianday(completed_at) - julianday(created_at)) * 24.0) AS avgHoursToVerifyComplete
       FROM waste_reports
       WHERE college_id = ? AND completed_at IS NOT NULL ${dateClause}`
    )
      .bind(collegeId)
      .first<{ avgHoursToVerifyComplete: number | null }>(),
  ]);

  return c.json({
    summary: {
      ...(summary ?? {}),
      avgHoursToVerifyComplete:
        typeof responseHours?.avgHoursToVerifyComplete === 'number'
          ? Number(responseHours.avgHoursToVerifyComplete.toFixed(1))
          : null,
    },
    byCategory: byCategory.results,
    byTeam: byTeam.results,
    distinctionNote:
      'Analytics distinguish raw scoped submissions from faculty-verified cleanups. No reporter PII or private photos are included.',
  });
});

facultyRoutes.get('/analytics/csv', async (c) => {
  const user = requireRole(c, ['faculty']);
  const collegeId = requireFacultyCollege(user);

  const rows = await c.env.DB.prepare(
    `SELECT tracking_code, waste_type, severity, area_label, status, created_at, completed_at
     FROM waste_reports WHERE college_id = ? ORDER BY created_at DESC LIMIT 1000`
  )
    .bind(collegeId)
    .all<{
      tracking_code: string;
      waste_type: string;
      severity: string;
      area_label: string;
      status: string;
      created_at: string;
      completed_at: string | null;
    }>();

  const esc = (v: string | null) => {
    const raw = String(v ?? '');
    const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
    return `"${safe.replace(/"/g, '""')}"`;
  };
  const lines = [
    'tracking_code,waste_type,severity,area_label,status,created_at,completed_at',
    ...rows.results.map((r) =>
      [r.tracking_code, r.waste_type, r.severity, r.area_label, r.status, r.created_at, r.completed_at]
        .map(esc)
        .join(',')
    ),
  ];

  return new Response(lines.join('\n'), {
    status: 200,
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': 'attachment; filename="cleanloop-college-impact.csv"',
      'Cache-Control': 'private, no-store',
    },
  });
});
