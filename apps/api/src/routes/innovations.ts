import { Hono } from 'hono';
import { createInnovationSchema, reviewInnovationSchema } from '@cleanloop/shared';
import { HttpError, requireRole } from '../lib/auth';
import { randomId } from '../lib/crypto';
import { recordAuditLog } from '../lib/audit';
import type { AppVariables, Env } from '../types';

export const innovationRoutes = new Hono<{ Bindings: Env; Variables: AppVariables }>();

innovationRoutes.get('/public', async (c) => {
  const category = c.req.query('category');
  let sql = `
    SELECT i.id, i.title, i.category, i.problem_statement, i.proposed_solution, i.approach,
           i.sustainability_impact, i.materials_used, i.progress_stage, i.project_url,
           i.contributor_credits, i.reviewed_at, c.name AS college_name, c.city
    FROM innovations i
    JOIN colleges c ON c.id = i.college_id
    WHERE i.status = 'approved' AND i.published_to_showcase = 1 AND i.admin_moderated = 'approved'
  `;
  const binds: unknown[] = [];
  if (category && category !== 'all') {
    sql += ` AND i.category = ?`;
    binds.push(category);
  }
  sql += ` ORDER BY i.reviewed_at DESC LIMIT 60`;

  const rows = await c.env.DB.prepare(sql).bind(...binds).all();
  return c.json({ innovations: rows.results });
});

innovationRoutes.get('/mine', async (c) => {
  const user = requireRole(c, ['student']);
  if (!user.collegeId) throw new HttpError(403, 'NO_COLLEGE_SCOPE', 'College membership required.');

  const rows = await c.env.DB.prepare(
    `SELECT * FROM innovations WHERE creator_user_id = ? AND college_id = ? ORDER BY updated_at DESC`
  )
    .bind(user.id, user.collegeId)
    .all();

  return c.json({ innovations: rows.results });
});

innovationRoutes.post('/', async (c) => {
  const user = requireRole(c, ['student']);
  if (!user.collegeId) throw new HttpError(403, 'NO_COLLEGE_SCOPE', 'College membership required.');

  const body = createInnovationSchema.parse(await c.req.json());
  const membership = await c.env.DB.prepare(
    `SELECT team_id FROM student_memberships WHERE user_id = ? AND college_id = ? AND status = 'approved'`
  )
    .bind(user.id, user.collegeId)
    .first<{ team_id: string | null }>();

  const id = randomId('inn');
  const status = body.submitForReview ? 'submitted' : 'draft';

  await c.env.DB.prepare(
    `INSERT INTO innovations (
      id, college_id, team_id, creator_user_id, title, category, problem_statement,
      proposed_solution, approach, sustainability_impact, materials_used, progress_stage,
      project_url, contributor_credits, evidence_id, status, public_opt_in
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  )
    .bind(
      id,
      user.collegeId,
      membership?.team_id ?? null,
      user.id,
      body.title,
      body.category,
      body.problemStatement,
      body.proposedSolution,
      body.approach,
      body.sustainabilityImpact,
      body.materialsUsed,
      body.progressStage,
      body.projectUrl ?? '',
      body.contributorCredits || user.displayName,
      body.evidenceId ?? null,
      status,
      body.publicOptIn ? 1 : 0
    )
    .run();

  return c.json({ ok: true, id, status }, 201);
});

innovationRoutes.patch('/:id', async (c) => {
  const user = requireRole(c, ['student']);
  if (!user.collegeId) throw new HttpError(403, 'NO_COLLEGE_SCOPE', 'College membership required.');
  const id = c.req.param('id');

  const existing = await c.env.DB.prepare(
    `SELECT id, creator_user_id, college_id, status FROM innovations WHERE id = ?`
  )
    .bind(id)
    .first<{ id: string; creator_user_id: string; college_id: string; status: string }>();

  if (!existing) throw new HttpError(404, 'NOT_FOUND', 'Innovation not found.');
  if (existing.creator_user_id !== user.id || existing.college_id !== user.collegeId) {
    throw new HttpError(403, 'FORBIDDEN', 'You cannot edit another student or college innovation.');
  }
  if (!['draft', 'revision_requested'].includes(existing.status)) {
    throw new HttpError(400, 'LOCKED', 'Only drafts or items with requested revisions can be edited.');
  }

  const body = createInnovationSchema.parse(await c.req.json());
  const nextStatus = body.submitForReview ? 'submitted' : 'draft';

  await c.env.DB.prepare(
    `UPDATE innovations
     SET title = ?, category = ?, problem_statement = ?, proposed_solution = ?,
         approach = ?, sustainability_impact = ?, materials_used = ?, progress_stage = ?,
         project_url = ?, contributor_credits = ?, evidence_id = COALESCE(?, evidence_id),
         status = ?, public_opt_in = ?, updated_at = datetime('now')
     WHERE id = ?`
  )
    .bind(
      body.title,
      body.category,
      body.problemStatement,
      body.proposedSolution,
      body.approach,
      body.sustainabilityImpact,
      body.materialsUsed,
      body.progressStage,
      body.projectUrl ?? '',
      body.contributorCredits || user.displayName,
      body.evidenceId ?? null,
      nextStatus,
      body.publicOptIn ? 1 : 0,
      id
    )
    .run();

  return c.json({ ok: true, status: nextStatus });
});

innovationRoutes.get('/faculty', async (c) => {
  const user = requireRole(c, ['faculty']);
  if (!user.collegeId) throw new HttpError(403, 'NO_COLLEGE_SCOPE', 'College required.');

  const rows = await c.env.DB.prepare(
    `SELECT i.*, u.display_name AS creator_name
     FROM innovations i
     JOIN users u ON u.id = i.creator_user_id
     WHERE i.college_id = ?
     ORDER BY i.updated_at DESC`
  )
    .bind(user.collegeId)
    .all();

  return c.json({ innovations: rows.results });
});

innovationRoutes.post('/:id/review', async (c) => {
  const user = requireRole(c, ['faculty']);
  if (!user.collegeId) throw new HttpError(403, 'NO_COLLEGE_SCOPE', 'College required.');
  const id = c.req.param('id');
  const body = reviewInnovationSchema.parse(await c.req.json());

  const existing = await c.env.DB.prepare(
    `SELECT id, college_id, public_opt_in FROM innovations WHERE id = ?`
  )
    .bind(id)
    .first<{ id: string; college_id: string; public_opt_in: number }>();

  if (!existing) throw new HttpError(404, 'NOT_FOUND', 'Innovation not found.');
  if (existing.college_id !== user.collegeId) {
    throw new HttpError(403, 'CROSS_COLLEGE_FORBIDDEN', 'Cannot review innovations from another college.');
  }

  const nextStatus =
    body.decision === 'approve'
      ? 'approved'
      : body.decision === 'request_revision'
        ? 'revision_requested'
        : 'rejected';

  const canPublish = nextStatus === 'approved' && existing.public_opt_in === 1 && Boolean(body.publishToShowcase);

  await c.env.DB.prepare(
    `UPDATE innovations
     SET status = ?,
         faculty_feedback = ?,
         reviewed_by_user_id = ?,
         reviewed_at = datetime('now'),
         published_to_showcase = ?,
         updated_at = datetime('now')
     WHERE id = ?`
  )
    .bind(nextStatus, body.feedback, user.id, canPublish ? 1 : 0, id)
    .run();

  await recordAuditLog({
    env: c.env,
    actorUserId: user.id,
    actorRole: user.role,
    action: `innovation_${body.decision}`,
    targetType: 'innovation',
    targetId: id,
    collegeId: user.collegeId,
    reason: body.feedback,
  });

  return c.json({ ok: true, status: nextStatus, publishedToShowcase: canPublish });
});
