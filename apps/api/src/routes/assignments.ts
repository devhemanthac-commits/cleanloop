import { Hono } from 'hono';
import {
  submitEvidenceSchema,
  validateReportTransition,
  verifyCleanupSchema,
  type ReportStatus,
} from '@cleanloop/shared';
import { HttpError, requireRole } from '../lib/auth';
import { randomId } from '../lib/crypto';
import { createSignedMediaPath } from '../lib/media';
import { createNotification } from '../lib/notifications';
import { recordAuditLog } from '../lib/audit';
import type { AppVariables, Env } from '../types';

export const assignmentRoutes = new Hono<{ Bindings: Env; Variables: AppVariables }>();

assignmentRoutes.get('/mine', async (c) => {
  const user = requireRole(c, ['student', 'faculty']);
  if (!user.collegeId) throw new HttpError(403, 'NO_COLLEGE_SCOPE', 'College scope required.');

  const rows = await c.env.DB.prepare(
    `SELECT ca.*, wr.tracking_code, wr.waste_type, wr.severity, wr.landmark, wr.area_label,
            wr.exact_lat, wr.exact_lng, wr.hazards_flagged, wr.hazard_note, t.name AS team_name
     FROM cleanup_assignments ca
     JOIN waste_reports wr ON wr.id = ca.report_id
     JOIN teams t ON t.id = ca.team_id
     JOIN team_members tm ON tm.team_id = ca.team_id AND tm.user_id = ?
     WHERE ca.college_id = ?
     ORDER BY ca.created_at DESC`
  )
    .bind(user.id, user.collegeId)
    .all();

  return c.json({ assignments: rows.results });
});

assignmentRoutes.get('/:id', async (c) => {
  const user = requireRole(c, ['student', 'faculty', 'admin']);
  const id = c.req.param('id');

  const assignment = await c.env.DB.prepare(
    `SELECT ca.*, wr.tracking_code, wr.waste_type, wr.severity, wr.estimated_volume,
            wr.landmark, wr.area_label, wr.description, wr.exact_lat, wr.exact_lng,
            wr.evidence_id AS report_evidence_id, wr.hazards_flagged, wr.hazard_note,
            wr.status AS report_status, t.name AS team_name
     FROM cleanup_assignments ca
     JOIN waste_reports wr ON wr.id = ca.report_id
     JOIN teams t ON t.id = ca.team_id
     WHERE ca.id = ?`
  )
    .bind(id)
    .first<Record<string, unknown>>();

  if (!assignment) throw new HttpError(404, 'NOT_FOUND', 'Assignment not found.');

  if (user.role !== 'admin') {
    if (!user.collegeId || assignment.college_id !== user.collegeId) {
      throw new HttpError(403, 'CROSS_COLLEGE_FORBIDDEN', 'Assignment belongs to another college.');
    }
    if (user.role === 'student') {
      const member = await c.env.DB.prepare(
        `SELECT id FROM team_members WHERE team_id = ? AND user_id = ?`
      )
        .bind(assignment.team_id, user.id)
        .first();
      if (!member) {
        throw new HttpError(403, 'FORBIDDEN', 'Assignment belongs to another NSS team.');
      }
    }
  }

  const [reportEvidenceUrl, beforeEvidenceUrl, afterEvidenceUrl] = await Promise.all([
    typeof assignment.report_evidence_id === 'string'
      ? createSignedMediaPath(c.env, assignment.report_evidence_id, user.id)
      : null,
    typeof assignment.before_evidence_id === 'string'
      ? createSignedMediaPath(c.env, assignment.before_evidence_id, user.id)
      : null,
    typeof assignment.after_evidence_id === 'string'
      ? createSignedMediaPath(c.env, assignment.after_evidence_id, user.id)
      : null,
  ]);

  return c.json({
    assignment: {
      ...assignment,
      reportEvidenceUrl,
      beforeEvidenceUrl,
      afterEvidenceUrl,
    },
  });
});

assignmentRoutes.post('/:id/start', async (c) => {
  const user = requireRole(c, ['student', 'faculty']);
  if (!user.collegeId) throw new HttpError(403, 'NO_COLLEGE_SCOPE', 'College required.');
  const id = c.req.param('id');

  const assignment = await c.env.DB.prepare(
    `SELECT ca.id, ca.report_id, ca.college_id, ca.team_id, wr.status AS report_status
     FROM cleanup_assignments ca
     JOIN waste_reports wr ON wr.id = ca.report_id
     WHERE ca.id = ?`
  )
    .bind(id)
    .first<{ id: string; report_id: string; college_id: string; team_id: string; report_status: ReportStatus }>();

  if (!assignment) throw new HttpError(404, 'NOT_FOUND', 'Assignment not found.');
  if (assignment.college_id !== user.collegeId) {
    throw new HttpError(403, 'CROSS_COLLEGE_FORBIDDEN', 'Cross-college assignment access denied.');
  }

  if (user.role === 'student') {
    const member = await c.env.DB.prepare(
      `SELECT id FROM team_members WHERE team_id = ? AND user_id = ?`
    )
      .bind(assignment.team_id, user.id)
      .first();
    if (!member) throw new HttpError(403, 'FORBIDDEN', 'Not a member of this assigned team.');
  }

  const check = validateReportTransition({
    from: assignment.report_status,
    to: 'in_progress',
    actorRole: user.role,
  });
  if (!check.ok) {
    throw new HttpError(400, check.code, check.message);
  }

  await c.env.DB.prepare(
    `UPDATE cleanup_assignments SET status = 'in_progress', started_at = COALESCE(started_at, datetime('now')), updated_at = datetime('now') WHERE id = ?`
  )
    .bind(assignment.id)
    .run();

  await c.env.DB.prepare(
    `UPDATE waste_reports SET status = 'in_progress', updated_at = datetime('now') WHERE id = ?`
  )
    .bind(assignment.report_id)
    .run();

  await c.env.DB.prepare(
    `INSERT INTO report_status_events (id, report_id, from_status, to_status, actor_user_id, actor_role, reason, public_summary)
     VALUES (?, ?, ?, 'in_progress', ?, ?, 'Team started cleanup work', 'NSS volunteers have started cleanup work.')`
  )
    .bind(randomId('rse'), assignment.report_id, assignment.report_status, user.id, user.role)
    .run();

  return c.json({ ok: true, status: 'in_progress' });
});

assignmentRoutes.post('/:id/evidence', async (c) => {
  const user = requireRole(c, ['student', 'faculty']);
  if (!user.collegeId) throw new HttpError(403, 'NO_COLLEGE_SCOPE', 'College required.');
  const id = c.req.param('id');
  const body = submitEvidenceSchema.parse(await c.req.json());

  const assignment = await c.env.DB.prepare(
    `SELECT ca.id, ca.report_id, ca.college_id, ca.team_id, wr.status AS report_status, wr.tracking_code
     FROM cleanup_assignments ca
     JOIN waste_reports wr ON wr.id = ca.report_id
     WHERE ca.id = ?`
  )
    .bind(id)
    .first<{
      id: string;
      report_id: string;
      college_id: string;
      team_id: string;
      report_status: ReportStatus;
      tracking_code: string;
    }>();

  if (!assignment) throw new HttpError(404, 'NOT_FOUND', 'Assignment not found.');
  if (assignment.college_id !== user.collegeId) {
    throw new HttpError(403, 'CROSS_COLLEGE_FORBIDDEN', 'Cross-college access denied.');
  }

  if (user.role === 'student') {
    const member = await c.env.DB.prepare(
      `SELECT id FROM team_members WHERE team_id = ? AND user_id = ?`
    )
      .bind(assignment.team_id, user.id)
      .first();
    if (!member) throw new HttpError(403, 'FORBIDDEN', 'Not a member of this assigned team.');
  }

  // Verify evidence files exist and belong to submitter
  const afterEv = await c.env.DB.prepare(
    `SELECT id, owner_user_id FROM evidence_files WHERE id = ? AND deleted_at IS NULL`
  )
    .bind(body.afterEvidenceId)
    .first<{ id: string; owner_user_id: string }>();
  if (!afterEv || afterEv.owner_user_id !== user.id) {
    throw new HttpError(400, 'INVALID_EVIDENCE', 'After-cleanup photo evidence must be uploaded by your account.');
  }

  if (body.beforeEvidenceId) {
    const beforeEv = await c.env.DB.prepare(
      `SELECT id, owner_user_id FROM evidence_files WHERE id = ? AND deleted_at IS NULL`
    )
      .bind(body.beforeEvidenceId)
      .first<{ id: string; owner_user_id: string }>();
    if (!beforeEv || beforeEv.owner_user_id !== user.id) {
      throw new HttpError(400, 'INVALID_EVIDENCE', 'Before-cleanup photo evidence must be uploaded by your account.');
    }
  }

  const check = validateReportTransition({
    from: assignment.report_status,
    to: 'evidence_submitted',
    actorRole: user.role,
    hasEvidence: true,
  });
  if (!check.ok) {
    throw new HttpError(400, check.code, check.message);
  }

  // Attach college_id to evidence so faculty can view it cleanly
  await c.env.DB.prepare(
    `UPDATE evidence_files SET college_id = ? WHERE id IN (?, ?)`
  )
    .bind(assignment.college_id, body.afterEvidenceId, body.beforeEvidenceId ?? body.afterEvidenceId)
    .run();

  await c.env.DB.prepare(
    `UPDATE cleanup_assignments
     SET status = 'evidence_submitted',
         before_evidence_id = COALESCE(?, before_evidence_id),
         after_evidence_id = ?,
         student_note = ?,
         hazard_escalated = ?,
         submitted_at = datetime('now'),
         updated_at = datetime('now')
     WHERE id = ?`
  )
    .bind(
      body.beforeEvidenceId ?? null,
      body.afterEvidenceId,
      body.studentNote ?? '',
      body.hazardEscalated ? 1 : 0,
      assignment.id
    )
    .run();

  await c.env.DB.prepare(
    `UPDATE waste_reports
     SET status = 'evidence_submitted',
         hazards_flagged = CASE WHEN ? = 1 THEN 1 ELSE hazards_flagged END,
         updated_at = datetime('now')
     WHERE id = ?`
  )
    .bind(body.hazardEscalated ? 1 : 0, assignment.report_id)
    .run();

  await c.env.DB.prepare(
    `INSERT INTO report_status_events (id, report_id, from_status, to_status, actor_user_id, actor_role, reason, public_summary)
     VALUES (?, ?, ?, 'evidence_submitted', ?, ?, ?, 'Cleanup photos submitted for faculty verification.')`
  )
    .bind(
      randomId('rse'),
      assignment.report_id,
      assignment.report_status,
      user.id,
      user.role,
      body.studentNote ?? 'Submitted cleanup evidence'
    )
    .run();

  // Notify college faculty
  const facultyUsers = await c.env.DB.prepare(
    `SELECT id FROM users WHERE role = 'faculty' AND college_id = ? AND status = 'active'`
  )
    .bind(assignment.college_id)
    .all<{ id: string }>();

  for (const f of facultyUsers.results) {
    await createNotification({
      env: c.env,
      userId: f.id,
      kind: 'evidence_review',
      title: `Cleanup evidence ready (${assignment.tracking_code})`,
      body: body.hazardEscalated
        ? 'Team escalated a hazard warning and submitted photos for review.'
        : 'Team submitted before/after cleanup evidence for verification.',
      linkPath: '/app/faculty/verifications',
    });
  }

  return c.json({ ok: true, status: 'evidence_submitted' });
});

assignmentRoutes.post('/:id/verify', async (c) => {
  // Strictly faculty or admin ONLY — students can NEVER approve their own cleanup evidence!
  const user = requireRole(c, ['faculty', 'admin']);
  const id = c.req.param('id');
  const body = verifyCleanupSchema.parse(await c.req.json());

  const assignment = await c.env.DB.prepare(
    `SELECT ca.*, wr.status AS report_status, wr.reporter_user_id, wr.tracking_code, wr.area_label
     FROM cleanup_assignments ca
     JOIN waste_reports wr ON wr.id = ca.report_id
     WHERE ca.id = ?`
  )
    .bind(id)
    .first<{
      id: string;
      report_id: string;
      college_id: string;
      team_id: string;
      report_status: ReportStatus;
      reporter_user_id: string;
      tracking_code: string;
      area_label: string;
    }>();

  if (!assignment) throw new HttpError(404, 'NOT_FOUND', 'Assignment not found.');
  if (user.role === 'faculty' && assignment.college_id !== user.collegeId) {
    throw new HttpError(403, 'CROSS_COLLEGE_FORBIDDEN', 'Cannot verify cleanups for another college.');
  }

  let nextReportStatus: ReportStatus;
  let nextAssignmentStatus: string;
  switch (body.decision) {
    case 'approve':
      nextReportStatus = 'completed';
      nextAssignmentStatus = 'completed';
      break;
    case 'request_changes':
      nextReportStatus = 'in_progress';
      nextAssignmentStatus = 'changes_requested';
      break;
    case 'reopen':
      nextReportStatus = 'reopened';
      nextAssignmentStatus = 'reopened';
      break;
    case 'recheck':
      nextReportStatus = 'rechecked';
      nextAssignmentStatus = 'rechecked';
      break;
    case 'close':
      nextReportStatus = 'closed';
      nextAssignmentStatus = 'closed';
      break;
  }

  const check = validateReportTransition({
    from: assignment.report_status,
    to: nextReportStatus,
    actorRole: user.role,
    reason: body.note,
  });
  if (!check.ok) {
    throw new HttpError(400, check.code, check.message);
  }

  const safeSummary =
    body.publicSummary?.trim() ||
    (nextReportStatus === 'completed'
      ? `Cleanup verified complete by NSS faculty coordinator around ${assignment.area_label}.`
      : nextReportStatus === 'rechecked'
        ? `Follow-up recheck recorded around ${assignment.area_label}.`
        : nextReportStatus === 'closed'
          ? 'Cleanup loop verified and closed.'
          : body.note ?? `Updated to ${nextReportStatus}.`);

  await c.env.DB.prepare(
    `UPDATE cleanup_assignments
     SET status = ?,
         faculty_review_note = ?,
         verified_by_user_id = CASE WHEN ? IN ('completed', 'rechecked', 'closed') THEN ? ELSE verified_by_user_id END,
         verified_at = CASE WHEN ? = 'completed' THEN datetime('now') ELSE verified_at END,
         recheck_due_at = COALESCE(?, recheck_due_at),
         rechecked_at = CASE WHEN ? = 'rechecked' THEN datetime('now') ELSE rechecked_at END,
         updated_at = datetime('now')
     WHERE id = ?`
  )
    .bind(
      nextAssignmentStatus,
      body.note ?? '',
      nextReportStatus,
      user.id,
      nextReportStatus,
      body.recheckDueAt ?? null,
      nextReportStatus,
      assignment.id
    )
    .run();

  await c.env.DB.prepare(
    `UPDATE waste_reports
     SET status = ?,
         public_completion_summary = CASE WHEN ? IN ('completed', 'rechecked', 'closed') THEN ? ELSE public_completion_summary END,
         recheck_scheduled_at = COALESCE(?, recheck_scheduled_at),
         completed_at = CASE WHEN ? = 'completed' THEN COALESCE(completed_at, datetime('now')) ELSE completed_at END,
         closed_at = CASE WHEN ? = 'closed' THEN datetime('now') ELSE closed_at END,
         updated_at = datetime('now')
     WHERE id = ?`
  )
    .bind(
      nextReportStatus,
      nextReportStatus,
      safeSummary,
      body.recheckDueAt ?? null,
      nextReportStatus,
      nextReportStatus,
      assignment.report_id
    )
    .run();

  await c.env.DB.prepare(
    `INSERT INTO report_status_events (id, report_id, from_status, to_status, actor_user_id, actor_role, reason, public_summary)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  )
    .bind(
      randomId('rse'),
      assignment.report_id,
      assignment.report_status,
      nextReportStatus,
      user.id,
      user.role,
      body.note ?? '',
      safeSummary
    )
    .run();

  await createNotification({
    env: c.env,
    userId: assignment.reporter_user_id,
    kind: 'report_status',
    title: `Update on report ${assignment.tracking_code}`,
    body: safeSummary,
    linkPath: `/app/reports/${assignment.report_id}`,
  });

  await recordAuditLog({
    env: c.env,
    actorUserId: user.id,
    actorRole: user.role,
    action: `cleanup_${body.decision}`,
    targetType: 'cleanup_assignment',
    targetId: assignment.id,
    collegeId: assignment.college_id,
    reason: body.note ?? '',
  });

  return c.json({ ok: true, status: nextReportStatus });
});
