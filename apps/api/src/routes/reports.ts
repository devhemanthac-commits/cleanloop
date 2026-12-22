import { Hono } from 'hono';
import {
  createReportSchema,
  haversineDistanceKm,
  reviewReportSchema,
  snapToCoarseGrid,
  validateReportTransition,
  type ReportStatus,
} from '@cleanloop/shared';
import { HttpError, requireAuth, requireRole } from '../lib/auth';
import { randomId, randomTrackingCode } from '../lib/crypto';
import { runAdvisoryWasteScreening } from '../lib/ai';
import { createSignedMediaPath } from '../lib/media';
import { createNotification } from '../lib/notifications';
import { recordAuditLog } from '../lib/audit';
import { checkRateLimit } from '../lib/rate-limit';
import type { AppVariables, Env } from '../types';

export const reportRoutes = new Hono<{ Bindings: Env; Variables: AppVariables }>();

reportRoutes.post('/', async (c) => {
  const user = requireAuth(c);
  const rl = checkRateLimit(`report:${user.id}`, 15, 60_000);
  if (!rl.allowed) {
    throw new HttpError(429, 'RATE_LIMITED', 'Too many reports submitted in a short window.');
  }

  const body = createReportSchema.parse(await c.req.json());

  // Idempotent retry check for flaky mobile networks
  const existing = await c.env.DB.prepare(
    `SELECT id, tracking_code, status FROM waste_reports WHERE reporter_user_id = ? AND idempotency_key = ?`
  )
    .bind(user.id, body.idempotencyKey)
    .first<{ id: string; tracking_code: string; status: string }>();

  if (existing) {
    return c.json({
      id: existing.id,
      trackingCode: existing.tracking_code,
      status: existing.status,
      idempotentReplay: true,
    });
  }

  const evidence = await c.env.DB.prepare(
    `SELECT id, owner_user_id, r2_key FROM evidence_files WHERE id = ? AND deleted_at IS NULL`
  )
    .bind(body.evidenceId)
    .first<{ id: string; owner_user_id: string; r2_key: string }>();

  if (!evidence || evidence.owner_user_id !== user.id) {
    throw new HttpError(400, 'INVALID_EVIDENCE', 'Valid uploaded photo evidence owned by your account is required.');
  }

  let aiResult = {
    ran: false,
    label: null as string | null,
    confidence: null as number | null,
    note: 'AI screening not requested.',
  };

  if (body.aiOptIn) {
    const obj = await c.env.MEDIA_BUCKET.get(evidence.r2_key);
    if (obj) {
      const bytes = new Uint8Array(await obj.arrayBuffer());
      aiResult = await runAdvisoryWasteScreening(c.env, bytes, true);
    }
  }

  const coarse = snapToCoarseGrid(body.lat, body.lng);
  const reportId = randomId('rep');
  const trackingCode = randomTrackingCode();
  const areaLabel = body.areaLabel?.trim() || body.landmark.slice(0, 60);

  await c.env.DB.prepare(
    `INSERT INTO waste_reports (
      id, tracking_code, reporter_user_id, idempotency_key, evidence_id,
      waste_type, severity, estimated_volume, landmark, area_label, description,
      exact_lat, exact_lng, gps_accuracy_m, location_source,
      coarse_cell_id, coarse_lat, coarse_lng,
      photo_consent, ai_opt_in, ai_advisory_label, ai_advisory_confidence, ai_advisory_note,
      status, hazards_flagged, hazard_note
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?, 'queued', ?, ?)`
  )
    .bind(
      reportId,
      trackingCode,
      user.id,
      body.idempotencyKey,
      evidence.id,
      body.wasteType,
      body.severity,
      body.estimatedVolume,
      body.landmark,
      areaLabel,
      body.description,
      body.lat,
      body.lng,
      body.gpsAccuracyM ?? null,
      body.locationSource,
      coarse.cellId,
      coarse.lat,
      coarse.lng,
      body.aiOptIn ? 1 : 0,
      aiResult.label,
      aiResult.confidence,
      aiResult.note,
      body.hazardsFlagged ? 1 : 0,
      body.hazardNote ?? ''
    )
    .run();

  await c.env.DB.prepare(
    `INSERT INTO report_status_events (id, report_id, from_status, to_status, actor_user_id, actor_role, reason, public_summary)
     VALUES (?, ?, NULL, 'queued', ?, ?, 'Initial report submitted by contributor', 'Report received and awaiting NSS verification.')`
  )
    .bind(randomId('rse'), reportId, user.id, user.role)
    .run();

  return c.json(
    {
      id: reportId,
      trackingCode,
      status: 'queued',
      aiAdvisory: aiResult,
    },
    201
  );
});

reportRoutes.get('/mine', async (c) => {
  const user = requireAuth(c);
  const statusFilter = c.req.query('status');
  const search = c.req.query('q')?.trim();

  let sql = `
    SELECT id, tracking_code, waste_type, severity, estimated_volume, landmark, area_label,
           status, hazards_flagged, public_completion_summary, created_at, updated_at, completed_at
    FROM waste_reports
    WHERE reporter_user_id = ?
  `;
  const binds: unknown[] = [user.id];

  if (statusFilter && statusFilter !== 'all') {
    sql += ` AND status = ?`;
    binds.push(statusFilter);
  }
  if (search) {
    sql += ` AND (tracking_code LIKE ? OR landmark LIKE ? OR description LIKE ?)`;
    const pat = `%${search}%`;
    binds.push(pat, pat, pat);
  }
  sql += ` ORDER BY created_at DESC LIMIT 100`;

  const rows = await c.env.DB.prepare(sql).bind(...binds).all();
  return c.json({ reports: rows.results });
});

reportRoutes.get('/:id', async (c) => {
  const user = requireAuth(c);
  const id = c.req.param('id');

  const report = await c.env.DB.prepare(
    `SELECT wr.*, c.name AS college_name, t.name AS team_name
     FROM waste_reports wr
     LEFT JOIN colleges c ON c.id = wr.college_id
     LEFT JOIN teams t ON t.id = wr.assigned_team_id
     WHERE wr.id = ?`
  )
    .bind(id)
    .first<Record<string, unknown>>();

  if (!report) {
    throw new HttpError(404, 'NOT_FOUND', 'Waste report not found.');
  }

  const isOwner = report.reporter_user_id === user.id;
  const isAdmin = user.role === 'admin';
  const isAuthorizedFaculty =
    user.role === 'faculty' &&
    user.collegeId &&
    (report.college_id === user.collegeId || report.college_id === null);

  let isAssignedStudent = false;
  if (user.role === 'student' && user.collegeId && report.college_id === user.collegeId && report.assigned_team_id) {
    const member = await c.env.DB.prepare(
      `SELECT id FROM team_members WHERE team_id = ? AND user_id = ?`
    )
      .bind(report.assigned_team_id, user.id)
      .first();
    isAssignedStudent = Boolean(member);
  }

  if (!isOwner && !isAdmin && !isAuthorizedFaculty && !isAssignedStudent) {
    throw new HttpError(403, 'FORBIDDEN', 'You do not have permission to view this report.');
  }

  const events = await c.env.DB.prepare(
    `SELECT id, from_status, to_status, actor_role, reason, public_summary, created_at
     FROM report_status_events WHERE report_id = ? ORDER BY created_at ASC`
  )
    .bind(id)
    .all();

  let evidenceUrl: string | null = null;
  if (typeof report.evidence_id === 'string') {
    evidenceUrl = await createSignedMediaPath(c.env, report.evidence_id, user.id);
  }

  // Reporter sees their own report's safe completion summary, never unrestricted third-party/student raw evidence
  return c.json({
    report: {
      id: report.id,
      trackingCode: report.tracking_code,
      wasteType: report.waste_type,
      severity: report.severity,
      estimatedVolume: report.estimated_volume,
      landmark: report.landmark,
      areaLabel: report.area_label,
      description: report.description,
      status: report.status,
      collegeId: report.college_id,
      collegeName: report.college_name,
      teamName: report.team_name,
      hazardsFlagged: report.hazards_flagged === 1,
      hazardNote: report.hazard_note,
      publicCompletionSummary: report.public_completion_summary,
      aiAdvisory: report.ai_opt_in === 1
        ? {
            label: report.ai_advisory_label,
            confidence: report.ai_advisory_confidence,
            note: report.ai_advisory_note,
          }
        : null,
      exactLocation:
        isOwner || isAdmin || isAuthorizedFaculty || isAssignedStudent
          ? {
              lat: report.exact_lat,
              lng: report.exact_lng,
              gpsAccuracyM: report.gps_accuracy_m,
              source: report.location_source,
            }
          : null,
      coarseLocation: {
        cellId: report.coarse_cell_id,
        lat: report.coarse_lat,
        lng: report.coarse_lng,
      },
      evidenceUrl,
      createdAt: report.created_at,
      updatedAt: report.updated_at,
      completedAt: report.completed_at,
    },
    timeline: events.results,
  });
});

reportRoutes.post('/:id/review', async (c) => {
  const user = requireRole(c, ['faculty', 'admin']);
  const id = c.req.param('id');
  const body = reviewReportSchema.parse(await c.req.json());

  const report = await c.env.DB.prepare(
    `SELECT * FROM waste_reports WHERE id = ?`
  )
    .bind(id)
    .first<{
      id: string;
      tracking_code: string;
      reporter_user_id: string;
      college_id: string | null;
      status: ReportStatus;
    }>();

  if (!report) {
    throw new HttpError(404, 'NOT_FOUND', 'Report not found.');
  }

  if (user.role === 'faculty') {
    if (!user.collegeId) {
      throw new HttpError(403, 'NO_COLLEGE_SCOPE', 'Faculty college assignment missing.');
    }
    if (report.college_id && report.college_id !== user.collegeId) {
      throw new HttpError(403, 'CROSS_COLLEGE_FORBIDDEN', 'Cannot review reports belonging to another college.');
    }
    if (!report.college_id) {
      const col = await c.env.DB.prepare(
        `SELECT service_area_center_lat, service_area_center_lng, service_area_radius_km FROM colleges WHERE id = ?`
      )
        .bind(user.collegeId)
        .first<{
          service_area_center_lat: number | null;
          service_area_center_lng: number | null;
          service_area_radius_km: number;
        }>();
      const coords = await c.env.DB.prepare(
        `SELECT exact_lat, exact_lng FROM waste_reports WHERE id = ?`
      )
        .bind(report.id)
        .first<{ exact_lat: number; exact_lng: number }>();
      if (
        col?.service_area_center_lat !== null &&
        col?.service_area_center_lat !== undefined &&
        col?.service_area_center_lng !== null &&
        col?.service_area_center_lng !== undefined &&
        coords
      ) {
        const dist = haversineDistanceKm(
          coords.exact_lat,
          coords.exact_lng,
          col.service_area_center_lat,
          col.service_area_center_lng
        );
        if (dist > col.service_area_radius_km) {
          throw new HttpError(
            403,
            'OUTSIDE_SERVICE_AREA',
            'This report falls outside your college NSS service radius.'
          );
        }
      }
    }
  }

  const targetCollegeId = user.role === 'faculty' ? user.collegeId! : (body.collegeId || report.college_id);

  let nextStatus: ReportStatus;
  switch (body.action) {
    case 'verify':
      nextStatus = 'verified';
      break;
    case 'reject':
      nextStatus = 'rejected';
      break;
    case 'duplicate':
      nextStatus = 'duplicate';
      break;
    case 'assign':
      nextStatus = 'assigned';
      break;
    case 'request_correction':
      nextStatus = 'reopened';
      break;
    case 'reopen':
      nextStatus = 'reopened';
      break;
    case 'close':
      nextStatus = 'closed';
      break;
  }

  // Allow faculty to directly assign from queued by implicitly verifying, OR require verified->assigned
  const effectiveFromStatus = report.status;
  const check = validateReportTransition({
    from: effectiveFromStatus,
    to: nextStatus,
    actorRole: user.role,
    reason: body.reason,
    teamId: body.teamId,
    duplicateOfReportId: body.duplicateOfReportId,
  });

  if (!check.ok) {
    throw new HttpError(check.code === 'FORBIDDEN_ROLE' ? 403 : 400, check.code, check.message);
  }

  if (nextStatus === 'assigned') {
    if (!targetCollegeId) {
      throw new HttpError(400, 'COLLEGE_REQUIRED', 'College scope is required to assign a team.');
    }
    const team = await c.env.DB.prepare(
      `SELECT id, college_id, status FROM teams WHERE id = ?`
    )
      .bind(body.teamId!)
      .first<{ id: string; college_id: string; status: string }>();

    if (!team || team.status !== 'active') {
      throw new HttpError(404, 'TEAM_NOT_FOUND', 'Active NSS team not found.');
    }
    if (team.college_id !== targetCollegeId) {
      throw new HttpError(403, 'CROSS_COLLEGE_FORBIDDEN', 'Cannot assign a report to a team from another college.');
    }
  }

  await c.env.DB.prepare(
    `UPDATE waste_reports
     SET status = ?,
         college_id = COALESCE(?, college_id),
         assigned_team_id = COALESCE(?, assigned_team_id),
         duplicate_of_report_id = COALESCE(?, duplicate_of_report_id),
         closed_at = CASE WHEN ? = 'closed' THEN datetime('now') ELSE closed_at END,
         updated_at = datetime('now')
     WHERE id = ?`
  )
    .bind(
      nextStatus,
      targetCollegeId ?? null,
      body.teamId ?? null,
      body.duplicateOfReportId ?? null,
      nextStatus,
      report.id
    )
    .run();

  if (nextStatus === 'assigned' && body.teamId && targetCollegeId) {
    await c.env.DB.prepare(
      `INSERT INTO cleanup_assignments
        (id, report_id, college_id, team_id, assigned_by_user_id, instructions, due_date, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'assigned')`
    )
      .bind(
        randomId('asn'),
        report.id,
        targetCollegeId,
        body.teamId,
        user.id,
        body.instructions ?? 'Inspect site safely with protective gear, capture before/after photos, and escalate any hazards.',
        body.dueDate ?? null
      )
      .run();

    // Notify team members
    const members = await c.env.DB.prepare(
      `SELECT user_id FROM team_members WHERE team_id = ?`
    )
      .bind(body.teamId)
      .all<{ user_id: string }>();

    for (const m of members.results) {
      await createNotification({
        env: c.env,
        userId: m.user_id,
        kind: 'assignment',
        title: `New cleanup assignment (${report.tracking_code})`,
        body: 'Your NSS team has been assigned a verified cleanup location.',
        linkPath: '/app/student/work',
      });
    }
  }

  const summary =
    body.publicSummary ||
    (nextStatus === 'verified'
      ? 'Report verified by NSS coordinator.'
      : nextStatus === 'assigned'
        ? 'Assigned to an NSS student cleanup team.'
        : nextStatus === 'rejected'
          ? 'Report declined after coordinator review.'
          : nextStatus === 'duplicate'
            ? 'Merged as a duplicate of an existing tracked report.'
            : `Status updated to ${nextStatus}.`);

  await c.env.DB.prepare(
    `INSERT INTO report_status_events (id, report_id, from_status, to_status, actor_user_id, actor_role, reason, public_summary)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  )
    .bind(
      randomId('rse'),
      report.id,
      report.status,
      nextStatus,
      user.id,
      user.role,
      body.reason ?? '',
      summary
    )
    .run();

  await createNotification({
    env: c.env,
    userId: report.reporter_user_id,
    kind: 'report_status',
    title: `Report ${report.tracking_code} updated`,
    body: summary,
    linkPath: `/app/reports/${report.id}`,
  });

  await recordAuditLog({
    env: c.env,
    actorUserId: user.id,
    actorRole: user.role,
    action: `report_${body.action}`,
    targetType: 'waste_report',
    targetId: report.id,
    collegeId: targetCollegeId,
    reason: body.reason ?? '',
  });

  return c.json({ ok: true, status: nextStatus });
});
