import { Hono } from 'hono';
import { z } from 'zod';
import { HttpError, requireRole } from '../lib/auth';
import type { AppVariables, Env } from '../types';

export const studentRoutes = new Hono<{ Bindings: Env; Variables: AppVariables }>();

studentRoutes.get('/dashboard', async (c) => {
  const user = requireRole(c, ['student']);
  if (!user.collegeId) {
    throw new HttpError(403, 'NO_COLLEGE_SCOPE', 'College membership required.');
  }

  const [membership, assignments, innovations, teamCount] = await Promise.all([
    c.env.DB.prepare(
      `SELECT sm.*, c.name AS college_name, c.nss_unit_code, t.name AS team_name, f.display_name AS faculty_name
       FROM student_memberships sm
       JOIN colleges c ON c.id = sm.college_id
       LEFT JOIN teams t ON t.id = sm.team_id
       LEFT JOIN users f ON f.id = COALESCE(sm.faculty_id, t.faculty_user_id)
       WHERE sm.user_id = ? AND sm.college_id = ?`
    )
      .bind(user.id, user.collegeId)
      .first(),
    c.env.DB.prepare(
      `SELECT ca.id, ca.status, ca.due_date, wr.tracking_code, wr.landmark, wr.waste_type
       FROM cleanup_assignments ca
       JOIN waste_reports wr ON wr.id = ca.report_id
       JOIN team_members tm ON tm.team_id = ca.team_id AND tm.user_id = ?
       WHERE ca.college_id = ?
       ORDER BY ca.created_at DESC LIMIT 10`
    )
      .bind(user.id, user.collegeId)
      .all(),
    c.env.DB.prepare(
      `SELECT id, title, status, progress_stage, updated_at
       FROM innovations WHERE creator_user_id = ? AND college_id = ? ORDER BY updated_at DESC LIMIT 5`
    )
      .bind(user.id, user.collegeId)
      .all(),
    c.env.DB.prepare(
      `SELECT COUNT(*) AS count FROM team_members WHERE user_id = ? AND college_id = ?`
    )
      .bind(user.id, user.collegeId)
      .first<{ count: number }>(),
  ]);

  return c.json({
    membership,
    assignments: assignments.results,
    innovations: innovations.results,
    hasTeam: (teamCount?.count ?? 0) > 0,
  });
});

studentRoutes.patch('/profile', async (c) => {
  const user = requireRole(c, ['student']);
  if (!user.collegeId) {
    throw new HttpError(403, 'NO_COLLEGE_SCOPE', 'College membership required.');
  }

  // Students can ONLY update allowed self-profile fields (never status, role, college_id, or faculty verification!)
  const body = z
    .object({
      studentUsn: z.string().trim().max(40).optional(),
      department: z.string().trim().max(100).optional(),
      academicYear: z.string().trim().max(30).optional(),
      nssUnit: z.string().trim().max(80).optional(),
    })
    .parse(await c.req.json());

  await c.env.DB.prepare(
    `UPDATE student_memberships
     SET student_usn = COALESCE(?, student_usn),
         department = COALESCE(?, department),
         academic_year = COALESCE(?, academic_year),
         nss_unit = COALESCE(?, nss_unit),
         updated_at = datetime('now')
     WHERE user_id = ? AND college_id = ? AND status = 'approved'`
  )
    .bind(
      body.studentUsn ?? null,
      body.department ?? null,
      body.academicYear ?? null,
      body.nssUnit ?? null,
      user.id,
      user.collegeId
    )
    .run();

  return c.json({ ok: true });
});

studentRoutes.get('/contributions', async (c) => {
  const user = requireRole(c, ['student']);
  if (!user.collegeId) {
    throw new HttpError(403, 'NO_COLLEGE_SCOPE', 'College membership required.');
  }

  const [verifiedCleanups, selfReportedActions, approvedInnovations, teamLogs] = await Promise.all([
    c.env.DB.prepare(
      `SELECT ca.id, wr.tracking_code, wr.area_label, wr.waste_type, ca.status, ca.verified_at, t.name AS team_name
       FROM cleanup_assignments ca
       JOIN waste_reports wr ON wr.id = ca.report_id
       JOIN teams t ON t.id = ca.team_id
       JOIN team_members tm ON tm.team_id = ca.team_id AND tm.user_id = ?
       WHERE ca.college_id = ? AND ca.status IN ('completed', 'rechecked', 'closed')
       ORDER BY ca.verified_at DESC`
    )
      .bind(user.id, user.collegeId)
      .all(),
    c.env.DB.prepare(
      `SELECT id, tracking_code, area_label, waste_type, status, created_at
       FROM waste_reports WHERE reporter_user_id = ? ORDER BY created_at DESC LIMIT 30`
    )
      .bind(user.id)
      .all(),
    c.env.DB.prepare(
      `SELECT id, title, category, progress_stage, reviewed_at, published_to_showcase
       FROM innovations WHERE creator_user_id = ? AND college_id = ? AND status = 'approved'
       ORDER BY reviewed_at DESC`
    )
      .bind(user.id, user.collegeId)
      .all(),
    c.env.DB.prepare(
      `SELECT tal.id, tal.entry_type, tal.content, tal.created_at, t.name AS team_name
       FROM team_activity_logs tal
       JOIN teams t ON t.id = tal.team_id
       WHERE tal.actor_user_id = ? AND tal.college_id = ?
       ORDER BY tal.created_at DESC LIMIT 20`
    )
      .bind(user.id, user.collegeId)
      .all(),
  ]);

  return c.json({
    verifiedCleanups: verifiedCleanups.results,
    approvedInnovations: approvedInnovations.results,
    selfReportedReports: selfReportedActions.results,
    selfReportedTeamNotes: teamLogs.results,
    disclaimer:
      'Faculty-verified cleanups and approved innovations are independently reviewed by your NSS faculty coordinator. Self-reported items are not verified hours or official university certificates.',
  });
});
