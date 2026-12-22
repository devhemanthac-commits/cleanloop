import { Hono } from 'hono';
import { haversineDistanceKm, MAX_IMAGE_SIZE_BYTES } from '@cleanloop/shared';
import { HttpError, requireAuth } from '../lib/auth';
import { storePrivateEvidence, verifySignedMediaToken } from '../lib/media';
import { checkRateLimit } from '../lib/rate-limit';
import type { AppVariables, Env } from '../types';

export const mediaRoutes = new Hono<{ Bindings: Env; Variables: AppVariables }>();

const ALLOWED_KINDS = new Set([
  'report_initial',
  'cleanup_before',
  'cleanup_after',
  'innovation_media',
  'faculty_proof',
]);

mediaRoutes.post('/upload', async (c) => {
  const user = requireAuth(c);
  const rl = checkRateLimit(`upload:${user.id}`, 25, 60_000);
  if (!rl.allowed) {
    throw new HttpError(429, 'RATE_LIMITED', 'Upload limit exceeded. Please wait briefly.');
  }

  const form = await c.req.formData();
  const file = form.get('file');
  const kind = String(form.get('kind') ?? 'report_initial');

  if (!ALLOWED_KINDS.has(kind)) {
    throw new HttpError(400, 'INVALID_KIND', 'Invalid evidence kind specified.');
  }
  if (!file || !(file instanceof File)) {
    throw new HttpError(400, 'MISSING_FILE', 'An image file is required.');
  }
  if (file.size === 0 || file.size > MAX_IMAGE_SIZE_BYTES) {
    throw new HttpError(400, 'FILE_TOO_LARGE', 'Image file must be under 5 MB.');
  }

  const bytes = new Uint8Array(await file.arrayBuffer());
  let stored;
  try {
    stored = await storePrivateEvidence({
      env: c.env,
      bytes,
      ownerUserId: user.id,
      collegeId: user.collegeId,
      evidenceKind: kind as
        | 'report_initial'
        | 'cleanup_before'
        | 'cleanup_after'
        | 'innovation_media'
        | 'faculty_proof',
    });
  } catch (err) {
    throw new HttpError(400, 'INVALID_IMAGE', (err as Error).message);
  }

  return c.json(
    {
      evidenceId: stored.id,
      mimeType: stored.mimeType,
      sizeBytes: stored.sizeBytes,
      sha256Hex: stored.sha256Hex,
    },
    201
  );
});

/**
 * Private signed media retrieval endpoint.
 * Never exposes public bucket URLs; enforces short-lived HMAC token AND active authorization.
 */
mediaRoutes.get('/:id', async (c) => {
  const user = requireAuth(c);
  const id = c.req.param('id');
  const token = c.req.query('token');
  if (!token) {
    throw new HttpError(401, 'MISSING_MEDIA_TOKEN', 'Expiring media access token is required.');
  }

  const verified = await verifySignedMediaToken(c.env, token);
  if (!verified || verified.eid !== id || verified.uid !== user.id) {
    throw new HttpError(403, 'INVALID_MEDIA_TOKEN', 'Media access token is invalid or expired.');
  }

  const fileRow = await c.env.DB.prepare(
    `SELECT id, owner_user_id, college_id, evidence_kind, r2_key, mime_type, deleted_at
     FROM evidence_files WHERE id = ?`
  )
    .bind(id)
    .first<{
      id: string;
      owner_user_id: string;
      college_id: string | null;
      evidence_kind: string;
      r2_key: string;
      mime_type: string;
      deleted_at: string | null;
    }>();

  if (!fileRow || fileRow.deleted_at) {
    throw new HttpError(404, 'NOT_FOUND', 'Evidence file not found.');
  }

  // Authorization check: owner, admin, or authorized same-college faculty/student
  let authorized = fileRow.owner_user_id === user.id || user.role === 'admin';
  if (!authorized && user.role === 'faculty' && user.collegeId) {
    if (fileRow.college_id === user.collegeId) {
      authorized = true;
    } else if (fileRow.evidence_kind === 'report_initial') {
      // Faculty may review queued/unscoped reports within their authorized service area
      const linked = await c.env.DB.prepare(
        `SELECT id, college_id, status, exact_lat, exact_lng FROM waste_reports WHERE evidence_id = ?`
      )
        .bind(id)
        .first<{
          id: string;
          college_id: string | null;
          status: string;
          exact_lat: number;
          exact_lng: number;
        }>();
      if (linked && linked.college_id === user.collegeId) {
        authorized = true;
      } else if (linked && linked.college_id === null && linked.status === 'queued') {
        const col = await c.env.DB.prepare(
          `SELECT service_area_center_lat, service_area_center_lng, service_area_radius_km FROM colleges WHERE id = ?`
        )
          .bind(user.collegeId)
          .first<{
            service_area_center_lat: number | null;
            service_area_center_lng: number | null;
            service_area_radius_km: number;
          }>();
        if (
          col?.service_area_center_lat !== null &&
          col?.service_area_center_lat !== undefined &&
          col?.service_area_center_lng !== null &&
          col?.service_area_center_lng !== undefined
        ) {
          authorized =
            haversineDistanceKm(
              linked.exact_lat,
              linked.exact_lng,
              col.service_area_center_lat,
              col.service_area_center_lng
            ) <= col.service_area_radius_km;
        } else {
          authorized = true;
        }
      }
    }
  }
  if (!authorized && user.role === 'student' && user.collegeId) {
    // Student can view evidence only for assignments assigned to their team
    const linkedAssignment = await c.env.DB.prepare(
      `SELECT ca.id
       FROM cleanup_assignments ca
       JOIN team_members tm ON tm.team_id = ca.team_id AND tm.user_id = ?
       LEFT JOIN waste_reports wr ON wr.id = ca.report_id
       WHERE ca.college_id = ?
         AND (ca.before_evidence_id = ? OR ca.after_evidence_id = ? OR wr.evidence_id = ?)`
    )
      .bind(user.id, user.collegeId, id, id, id)
      .first();
    if (linkedAssignment) {
      authorized = true;
    }
  }

  if (!authorized) {
    throw new HttpError(403, 'FORBIDDEN', 'You are not authorized to view this evidence.');
  }

  const obj = await c.env.MEDIA_BUCKET.get(fileRow.r2_key);
  if (!obj) {
    throw new HttpError(404, 'OBJECT_MISSING', 'Stored media object is unavailable.');
  }

  const buf = await obj.arrayBuffer();
  return new Response(buf, {
    status: 200,
    headers: {
      'Content-Type': fileRow.mime_type,
      'Cache-Control': 'private, no-store, max-age=0',
      'X-Content-Type-Options': 'nosniff',
    },
  });
});
