import { randomId } from './crypto';
import { sendAwsSesNotificationEmail } from './aws';
import type { Env } from '../types';

export async function createNotification(params: {
  env: Env;
  userId: string;
  kind: string;
  title: string;
  body: string;
  linkPath?: string;
  sendEmail?: boolean;
}): Promise<void> {
  await params.env.DB.prepare(
    `INSERT INTO notifications (id, user_id, kind, title, body, link_path)
     VALUES (?, ?, ?, ?, ?, ?)`
  )
    .bind(
      randomId('ntf'),
      params.userId,
      params.kind,
      params.title,
      params.body,
      params.linkPath ?? ''
    )
    .run();

  if (params.sendEmail) {
    const userRow = await params.env.DB.prepare(
      `SELECT email, email_verified FROM users WHERE id = ?`
    )
      .bind(params.userId)
      .first<{ email: string; email_verified: number }>();

    if (userRow?.email && userRow.email_verified === 1) {
      await sendAwsSesNotificationEmail({
        env: params.env,
        toEmail: userRow.email,
        subject: `[CleanLoop] ${params.title}`,
        textBody: `${params.body}\n\nOpen CleanLoop: ${params.env.PUBLIC_APP_URL || ''}${params.linkPath || ''}`,
      });
    }
  }
}
