import { Hono } from 'hono';
import { contactMessageSchema } from '@cleanloop/shared';
import { HttpError, requireAuth } from '../lib/auth';
import { randomId } from '../lib/crypto';
import { checkRateLimit } from '../lib/rate-limit';
import type { AppVariables, Env } from '../types';

export const notificationRoutes = new Hono<{ Bindings: Env; Variables: AppVariables }>();

notificationRoutes.get('/', async (c) => {
  const user = requireAuth(c);
  const rows = await c.env.DB.prepare(
    `SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 40`
  )
    .bind(user.id)
    .all();

  return c.json({ notifications: rows.results });
});

notificationRoutes.post('/:id/read', async (c) => {
  const user = requireAuth(c);
  const id = c.req.param('id');
  await c.env.DB.prepare(`UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?`)
    .bind(id, user.id)
    .run();
  return c.json({ ok: true });
});

notificationRoutes.post('/read-all', async (c) => {
  const user = requireAuth(c);
  await c.env.DB.prepare(`UPDATE notifications SET is_read = 1 WHERE user_id = ?`)
    .bind(user.id)
    .run();
  return c.json({ ok: true });
});

export const contactRoutes = new Hono<{ Bindings: Env; Variables: AppVariables }>();

contactRoutes.post('/', async (c) => {
  const ip = c.req.header('cf-connecting-ip') ?? 'local';
  const rl = checkRateLimit(`contact:${ip}`, 10, 60_000);
  if (!rl.allowed) {
    throw new HttpError(429, 'RATE_LIMITED', 'Too many messages sent. Please wait briefly.');
  }

  const body = contactMessageSchema.parse(await c.req.json());
  const id = randomId('msg');
  await c.env.DB.prepare(
    `INSERT INTO contact_messages (id, name, email, topic, message) VALUES (?, ?, ?, ?, ?)`
  )
    .bind(id, body.name, body.email.toLowerCase(), body.topic, body.message)
    .run();

  return c.json({ ok: true, id }, 201);
});
