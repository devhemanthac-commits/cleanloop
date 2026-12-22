import { Hono } from 'hono';
import { z } from 'zod';
import { createTeamSchema } from '@cleanloop/shared';
import { HttpError, requireRole } from '../lib/auth';
import { randomId } from '../lib/crypto';
import { recordAuditLog } from '../lib/audit';
import type { AppVariables, Env } from '../types';

export const teamRoutes = new Hono<{ Bindings: Env; Variables: AppVariables }>();

teamRoutes.get('/mine', async (c) => {
  const user = requireRole(c, ['student', 'faculty']);
  if (!user.collegeId) {
    throw new HttpError(403, 'NO_COLLEGE_SCOPE', 'College membership required.');
  }

  const teams = await c.env.DB.prepare(
    `SELECT t.*, f.display_name AS faculty_name, l.display_name AS leader_name, tm.role_in_team
     FROM team_members tm
     JOIN teams t ON t.id = tm.team_id
     LEFT JOIN users f ON f.id = t.faculty_user_id
     LEFT JOIN users l ON l.id = t.leader_user_id
     WHERE tm.user_id = ? AND t.college_id = ? AND t.status = 'active'`
  )
    .bind(user.id, user.collegeId)
    .all<{
      id: string;
      college_id: string;
      name: string;
      mission: string;
      leader_user_id: string | null;
      faculty_user_id: string;
      schedule_note: string;
      faculty_name: string | null;
      leader_name: string | null;
      role_in_team: string;
    }>();

  const enriched = await Promise.all(
    teams.results.map(async (team) => {
      const [members, activity, stats] = await Promise.all([
        c.env.DB.prepare(
          `SELECT tm.user_id, u.display_name, tm.role_in_team, tm.responsibilities
           FROM team_members tm
           JOIN users u ON u.id = tm.user_id
           WHERE tm.team_id = ? AND tm.college_id = ?`
        )
          .bind(team.id, user.collegeId!)
          .all(),
        c.env.DB.prepare(
          `SELECT tal.id, tal.entry_type, tal.content, tal.created_at, u.display_name AS actor_name
           FROM team_activity_logs tal
           JOIN users u ON u.id = tal.actor_user_id
           WHERE tal.team_id = ? ORDER BY tal.created_at DESC LIMIT 25`
        )
          .bind(team.id)
          .all(),
        c.env.DB.prepare(
          `SELECT
             COUNT(*) AS total_assignments,
             SUM(CASE WHEN status IN ('completed', 'rechecked', 'closed') THEN 1 ELSE 0 END) AS verified_cleanups
           FROM cleanup_assignments WHERE team_id = ?`
        )
          .bind(team.id)
          .first<{ total_assignments: number; verified_cleanups: number }>(),
      ]);

      return {
        ...team,
        members: members.results,
        activity: activity.results,
        stats: stats ?? { total_assignments: 0, verified_cleanups: 0 },
      };
    })
  );

  return c.json({ teams: enriched });
});

teamRoutes.post('/:id/activity', async (c) => {
  const user = requireRole(c, ['student', 'faculty']);
  if (!user.collegeId) throw new HttpError(403, 'NO_COLLEGE_SCOPE', 'College membership required.');

  const teamId = c.req.param('id');
  const body = z
    .object({
      entryType: z.enum(['note', 'schedule', 'checklist']).default('note'),
      content: z.string().trim().min(2).max(500),
    })
    .parse(await c.req.json());

  const team = await c.env.DB.prepare(
    `SELECT id, college_id FROM teams WHERE id = ? AND status = 'active'`
  )
    .bind(teamId)
    .first<{ id: string; college_id: string }>();

  if (!team || team.college_id !== user.collegeId) {
    throw new HttpError(403, 'FORBIDDEN', 'Team is outside your college scope.');
  }

  if (user.role === 'student') {
    const membership = await c.env.DB.prepare(
      `SELECT id FROM team_members WHERE team_id = ? AND user_id = ?`
    )
      .bind(teamId, user.id)
      .first();
    if (!membership) {
      throw new HttpError(403, 'FORBIDDEN', 'You are not a member of this NSS team.');
    }
  }

  const logId = randomId('tact');
  await c.env.DB.prepare(
    `INSERT INTO team_activity_logs (id, team_id, college_id, actor_user_id, entry_type, content)
     VALUES (?, ?, ?, ?, ?, ?)`
  )
    .bind(logId, teamId, user.collegeId, user.id, body.entryType, body.content)
    .run();

  return c.json({ ok: true, id: logId }, 201);
});

teamRoutes.get('/', async (c) => {
  const user = requireRole(c, ['faculty', 'admin']);
  const collegeId = user.role === 'admin' ? c.req.query('collegeId') : user.collegeId;
  if (!collegeId) {
    throw new HttpError(400, 'COLLEGE_REQUIRED', 'College ID is required.');
  }

  const teams = await c.env.DB.prepare(
    `SELECT t.*, l.display_name AS leader_name,
            (SELECT COUNT(*) FROM team_members tm WHERE tm.team_id = t.id) AS member_count,
            (SELECT COUNT(*) FROM cleanup_assignments ca WHERE ca.team_id = t.id AND ca.status IN ('completed', 'rechecked', 'closed')) AS verified_cleanups
     FROM teams t
     LEFT JOIN users l ON l.id = t.leader_user_id
     WHERE t.college_id = ?
     ORDER BY t.created_at DESC`
  )
    .bind(collegeId)
    .all();

  return c.json({ teams: teams.results });
});

teamRoutes.post('/', async (c) => {
  const user = requireRole(c, ['faculty']);
  if (!user.collegeId) throw new HttpError(403, 'NO_COLLEGE_SCOPE', 'Faculty college required.');

  const body = createTeamSchema.parse(await c.req.json());
  const teamId = randomId('tm');

  // Verify every member belongs to THIS college and is an approved student
  const memberIds = Array.from(new Set(body.memberUserIds ?? []));
  if (body.leaderUserId && !memberIds.includes(body.leaderUserId)) {
    memberIds.push(body.leaderUserId);
  }

  for (const uid of memberIds) {
    const validStudent = await c.env.DB.prepare(
      `SELECT id FROM student_memberships WHERE user_id = ? AND college_id = ? AND status = 'approved'`
    )
      .bind(uid, user.collegeId)
      .first();
    if (!validStudent) {
      throw new HttpError(
        403,
        'CROSS_COLLEGE_OR_UNAPPROVED_STUDENT',
        `User ${uid} is not an approved NSS student in your college.`
      );
    }
  }

  await c.env.DB.prepare(
    `INSERT INTO teams (id, college_id, name, mission, leader_user_id, faculty_user_id, schedule_note, status)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'active')`
  )
    .bind(
      teamId,
      user.collegeId,
      body.name,
      body.mission,
      body.leaderUserId ?? null,
      user.id,
      body.scheduleNote ?? ''
    )
    .run();

  for (const uid of memberIds) {
    const roleInTeam = uid === body.leaderUserId ? 'leader' : 'member';
    await c.env.DB.prepare(
      `INSERT INTO team_members (id, team_id, user_id, college_id, role_in_team)
       VALUES (?, ?, ?, ?, ?)`
    )
      .bind(randomId('tmem'), teamId, uid, user.collegeId, roleInTeam)
      .run();

    await c.env.DB.prepare(
      `UPDATE student_memberships SET team_id = ?, updated_at = datetime('now')
       WHERE user_id = ? AND college_id = ?`
    )
      .bind(teamId, uid, user.collegeId)
      .run();
  }

  await recordAuditLog({
    env: c.env,
    actorUserId: user.id,
    actorRole: user.role,
    action: 'team_created',
    targetType: 'team',
    targetId: teamId,
    collegeId: user.collegeId,
  });

  return c.json({ ok: true, id: teamId }, 201);
});

teamRoutes.patch('/:id', async (c) => {
  const user = requireRole(c, ['faculty']);
  if (!user.collegeId) throw new HttpError(403, 'NO_COLLEGE_SCOPE', 'College required.');
  const teamId = c.req.param('id');

  const existing = await c.env.DB.prepare(
    `SELECT id, college_id FROM teams WHERE id = ?`
  )
    .bind(teamId)
    .first<{ id: string; college_id: string }>();

  if (!existing) throw new HttpError(404, 'NOT_FOUND', 'Team not found.');
  if (existing.college_id !== user.collegeId) {
    throw new HttpError(403, 'CROSS_COLLEGE_FORBIDDEN', 'Cannot edit a team from another college.');
  }

  const body = z
    .object({
      name: z.string().trim().min(2).max(100).optional(),
      mission: z.string().trim().min(5).max(500).optional(),
      scheduleNote: z.string().trim().max(300).optional(),
      leaderUserId: z.string().trim().max(100).nullable().optional(),
      status: z.enum(['active', 'archived']).optional(),
      addMemberUserId: z.string().trim().max(100).optional(),
    })
    .parse(await c.req.json());

  if (body.addMemberUserId) {
    const validStudent = await c.env.DB.prepare(
      `SELECT id FROM student_memberships WHERE user_id = ? AND college_id = ? AND status = 'approved'`
    )
      .bind(body.addMemberUserId, user.collegeId)
      .first();

    if (!validStudent) {
      throw new HttpError(403, 'CROSS_COLLEGE_FORBIDDEN', 'Student is not approved in your college.');
    }

    await c.env.DB.prepare(
      `INSERT OR IGNORE INTO team_members (id, team_id, user_id, college_id, role_in_team)
       VALUES (?, ?, ?, ?, 'member')`
    )
      .bind(randomId('tmem'), teamId, body.addMemberUserId, user.collegeId)
      .run();

    await c.env.DB.prepare(
      `UPDATE student_memberships SET team_id = ?, updated_at = datetime('now')
       WHERE user_id = ? AND college_id = ?`
    )
      .bind(teamId, body.addMemberUserId, user.collegeId)
      .run();
  }

  await c.env.DB.prepare(
    `UPDATE teams
     SET name = COALESCE(?, name),
         mission = COALESCE(?, mission),
         schedule_note = COALESCE(?, schedule_note),
         leader_user_id = COALESCE(?, leader_user_id),
         status = COALESCE(?, status),
         updated_at = datetime('now')
     WHERE id = ? AND college_id = ?`
  )
    .bind(
      body.name ?? null,
      body.mission ?? null,
      body.scheduleNote ?? null,
      body.leaderUserId ?? null,
      body.status ?? null,
      teamId,
      user.collegeId
    )
    .run();

  return c.json({ ok: true });
});
