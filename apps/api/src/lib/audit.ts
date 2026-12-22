import { randomId } from './crypto';
import type { Env } from '../types';

export async function recordAuditLog(params: {
  env: Env;
  actorUserId: string | null;
  actorRole: string;
  action: string;
  targetType: string;
  targetId: string;
  collegeId?: string | null;
  reason?: string;
  metadata?: Record<string, unknown>;
}): Promise<void> {
  await params.env.DB.prepare(
    `INSERT INTO audit_logs
      (id, actor_user_id, actor_role, action, target_type, target_id, college_id, reason, metadata_json)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  )
    .bind(
      randomId('aud'),
      params.actorUserId,
      params.actorRole,
      params.action,
      params.targetType,
      params.targetId,
      params.collegeId ?? null,
      params.reason ?? '',
      JSON.stringify(params.metadata ?? {})
    )
    .run();
}
