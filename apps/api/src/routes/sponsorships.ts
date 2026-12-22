import { Hono } from 'hono';
import { sponsorshipSchema, volunteerRequestSchema } from '@cleanloop/shared';
import { HttpError, requireAuth } from '../lib/auth';
import { randomId } from '../lib/crypto';
import { recordAuditLog } from '../lib/audit';
import type { AppVariables, Env } from '../types';

export const sponsorshipRoutes = new Hono<{ Bindings: Env; Variables: AppVariables }>();

sponsorshipRoutes.get('/status-info', async (c) => {
  const setting = await c.env.DB.prepare(
    `SELECT value_json FROM app_settings WHERE key = 'payments_enabled'`
  ).first<{ value_json: string }>();
  return c.json({
    paymentsEnabled: setting?.value_json === 'true',
    note:
      setting?.value_json === 'true'
        ? 'Verified hosted payment checkout is enabled.'
        : 'Online card/UPI payment processing is not yet enabled. Financial entries are recorded as non-binding pledges pending operator payment onboarding.',
  });
});

sponsorshipRoutes.get('/mine', async (c) => {
  const user = requireAuth(c);
  const [pledges, volunteerRequests] = await Promise.all([
    c.env.DB.prepare(
      `SELECT s.*, c.name AS college_name
       FROM sponsorships s
       LEFT JOIN colleges c ON c.id = s.college_id
       WHERE s.user_id = ? ORDER BY s.created_at DESC`
    )
      .bind(user.id)
      .all(),
    c.env.DB.prepare(
      `SELECT vr.*, c.name AS college_name
       FROM volunteer_requests vr
       LEFT JOIN colleges c ON c.id = vr.college_id
       WHERE vr.user_id = ? ORDER BY vr.created_at DESC`
    )
      .bind(user.id)
      .all(),
  ]);

  return c.json({
    sponsorships: pledges.results,
    volunteerRequests: volunteerRequests.results,
  });
});

sponsorshipRoutes.post('/', async (c) => {
  const user = requireAuth(c);
  const body = sponsorshipSchema.parse(await c.req.json());

  if (body.collegeId) {
    const col = await c.env.DB.prepare(`SELECT id FROM colleges WHERE id = ? AND status = 'active'`)
      .bind(body.collegeId)
      .first();
    if (!col) throw new HttpError(404, 'COLLEGE_NOT_FOUND', 'Selected college unit not found.');
  }

  const id = randomId('spn');
  if (body.supportType === 'financial_pledge') {
    const paymentsSetting = await c.env.DB.prepare(
      `SELECT value_json FROM app_settings WHERE key = 'payments_enabled'`
    ).first<{ value_json: string }>();
    const paymentStatus = paymentsSetting?.value_json === 'true' ? 'pledged_unpaid' : 'gateway_not_configured';

    await c.env.DB.prepare(
      `INSERT INTO sponsorships (
        id, user_id, support_type, college_id, project_title, pledge_amount_inr,
        payment_status, contact_consent, fulfillment_status
      ) VALUES (?, ?, 'financial_pledge', ?, ?, ?, ?, ?, 'pending_review')`
    )
      .bind(
        id,
        user.id,
        body.collegeId ?? null,
        body.projectTitle,
        body.pledgeAmountInr,
        paymentStatus,
        body.contactConsent ? 1 : 0
      )
      .run();

    await recordAuditLog({
      env: c.env,
      actorUserId: user.id,
      actorRole: user.role,
      action: 'financial_pledge_recorded',
      targetType: 'sponsorship',
      targetId: id,
      collegeId: body.collegeId ?? null,
    });

    return c.json({ ok: true, id, paymentStatus, fulfillmentStatus: 'pending_review' }, 201);
  }

  await c.env.DB.prepare(
    `INSERT INTO sponsorships (
      id, user_id, support_type, college_id, project_title,
      item_type, item_quantity, preferred_area, delivery_preference,
      maintenance_confirmed, contact_consent, fulfillment_status
    ) VALUES (?, ?, 'dustbin_donation', ?, ?, ?, ?, ?, ?, 1, 1, 'pending_review')`
  )
    .bind(
      id,
      user.id,
      body.collegeId ?? null,
      body.projectTitle,
      body.itemType,
      body.itemQuantity,
      body.preferredArea,
      body.deliveryPreference
    )
    .run();

  await recordAuditLog({
    env: c.env,
    actorUserId: user.id,
    actorRole: user.role,
    action: 'dustbin_donation_submitted',
    targetType: 'sponsorship',
    targetId: id,
    collegeId: body.collegeId ?? null,
  });

  return c.json({ ok: true, id, fulfillmentStatus: 'pending_review' }, 201);
});

export const volunteerRoutes = new Hono<{ Bindings: Env; Variables: AppVariables }>();

volunteerRoutes.post('/', async (c) => {
  const user = requireAuth(c);
  const body = volunteerRequestSchema.parse(await c.req.json());

  const id = randomId('vol');
  await c.env.DB.prepare(
    `INSERT INTO volunteer_requests (id, user_id, college_id, drive_title, availability, skills, notes, status)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'pending')`
  )
    .bind(
      id,
      user.id,
      body.collegeId ?? null,
      body.driveTitle,
      body.availability,
      body.skills ?? '',
      body.notes ?? ''
    )
    .run();

  return c.json({ ok: true, id, status: 'pending' }, 201);
});

sponsorshipRoutes.post('/volunteer', async (c) => {
  const user = requireAuth(c);
  const body = volunteerRequestSchema.parse(await c.req.json());

  const id = randomId('vol');
  await c.env.DB.prepare(
    `INSERT INTO volunteer_requests (id, user_id, college_id, drive_title, availability, skills, notes, status)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'pending')`
  )
    .bind(
      id,
      user.id,
      body.collegeId ?? null,
      body.driveTitle,
      body.availability,
      body.skills ?? '',
      body.notes ?? ''
    )
    .run();

  return c.json({ ok: true, id, status: 'pending' }, 201);
});
