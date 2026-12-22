import { randomId } from './crypto';
import type { Env } from '../types';

export async function createNotification(params: {
  env: Env;
  userId: string;
  kind: string;
  title: string;
  body: string;
  linkPath?: string;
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
}
