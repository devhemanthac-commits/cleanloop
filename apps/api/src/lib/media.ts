import { MAX_IMAGE_SIZE_BYTES, type AllowedImageMime } from '@cleanloop/shared';
import { randomId, sha256Hex, signToken, verifyToken } from './crypto';
import type { Env } from '../types';

export function detectImageMime(bytes: Uint8Array): AllowedImageMime | null {
  if (bytes.length < 4) return null;

  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'image/jpeg';
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return 'image/png';
  }

  // WEBP: "RIFF" .... "WEBP"
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return 'image/webp';
  }

  return null;
}

/**
 * Removes JPEG APP1..APP15 metadata segments (including EXIF GPS/camera tags)
 * server-side so raw uploads cannot leak personal GPS or device metadata.
 */
export function stripJpegMetadata(bytes: Uint8Array): Uint8Array {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) {
    return bytes;
  }

  const chunks: Uint8Array[] = [bytes.subarray(0, 2)];
  let offset = 2;

  while (offset < bytes.length - 1) {
    if (bytes[offset] !== 0xff) {
      chunks.push(bytes.subarray(offset));
      break;
    }

    const marker = bytes[offset + 1]!;
    // SOS (Start of Scan 0xDA) or EOI (0xD9): keep remaining image stream untouched
    if (marker === 0xda || marker === 0xd9) {
      chunks.push(bytes.subarray(offset));
      break;
    }

    // Standalone markers without length
    if (marker === 0x00 || (marker >= 0xd0 && marker <= 0xd7) || marker === 0x01) {
      chunks.push(bytes.subarray(offset, offset + 2));
      offset += 2;
      continue;
    }

    if (offset + 3 >= bytes.length) {
      chunks.push(bytes.subarray(offset));
      break;
    }

    const segLength = (bytes[offset + 2]! << 8) | bytes[offset + 3]!;
    if (segLength < 2 || offset + 2 + segLength > bytes.length) {
      chunks.push(bytes.subarray(offset));
      break;
    }

    // Strip APP1 (EXIF/XMP), APP2 (ICC/Flashpix), APP12/APP13/APP14 (IPTC/Photoshop), COM (0xFE)
    const isMetadataSegment =
      marker === 0xe1 ||
      marker === 0xfe ||
      (marker >= 0xe2 && marker <= 0xef);

    if (!isMetadataSegment) {
      chunks.push(bytes.subarray(offset, offset + 2 + segLength));
    }
    offset += 2 + segLength;
  }

  const total = chunks.reduce((acc, c) => acc + c.length, 0);
  const out = new Uint8Array(total);
  let pos = 0;
  for (const chunk of chunks) {
    out.set(chunk, pos);
    pos += chunk.length;
  }
  return out;
}

export function sanitizeExtensionForMime(mime: AllowedImageMime): string {
  switch (mime) {
    case 'image/jpeg':
      return 'jpg';
    case 'image/png':
      return 'png';
    case 'image/webp':
      return 'webp';
  }
}

export async function storePrivateEvidence(params: {
  env: Env;
  bytes: Uint8Array;
  ownerUserId: string;
  collegeId: string | null;
  evidenceKind: 'report_initial' | 'cleanup_before' | 'cleanup_after' | 'innovation_media' | 'faculty_proof';
  isSanitizedPublic?: boolean;
}): Promise<{ id: string; r2Key: string; mimeType: AllowedImageMime; sizeBytes: number; sha256Hex: string }> {
  if (params.bytes.byteLength === 0 || params.bytes.byteLength > MAX_IMAGE_SIZE_BYTES) {
    throw new Error('Image must be between 1 byte and 5 MB.');
  }

  const detectedMime = detectImageMime(params.bytes);
  if (!detectedMime) {
    throw new Error('Unsupported or invalid image signature. Only JPEG, PNG, and WebP are permitted.');
  }

  const cleanBytes = detectedMime === 'image/jpeg' ? stripJpegMetadata(params.bytes) : params.bytes;
  const hash = await sha256Hex(cleanBytes);
  const id = randomId('ev');
  const now = new Date();
  const ym = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}`;
  const ext = sanitizeExtensionForMime(detectedMime);
  const r2Key = `evidence/${ym}/${id}.${ext}`;

  await params.env.MEDIA_BUCKET.put(r2Key, cleanBytes, {
    httpMetadata: {
      contentType: detectedMime,
      cacheControl: 'private, no-store',
    },
    customMetadata: {
      ownerUserId: params.ownerUserId,
      evidenceKind: params.evidenceKind,
      sha256: hash,
    },
  });

  const retentionDaysRow = await params.env.DB.prepare(
    `SELECT value_json FROM app_settings WHERE key = 'evidence_retention_days'`
  ).first<{ value_json: string }>();
  const retentionDays = Math.max(30, Number(retentionDaysRow?.value_json ?? '180') || 180);
  const expiresAt = new Date(Date.now() + retentionDays * 86400_000).toISOString();

  await params.env.DB.prepare(
    `INSERT INTO evidence_files
      (id, owner_user_id, college_id, evidence_kind, r2_key, mime_type, size_bytes, sha256_hex, is_sanitized_public, retention_expires_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  )
    .bind(
      id,
      params.ownerUserId,
      params.collegeId,
      params.evidenceKind,
      r2Key,
      detectedMime,
      cleanBytes.byteLength,
      hash,
      params.isSanitizedPublic ? 1 : 0,
      expiresAt
    )
    .run();

  return {
    id,
    r2Key,
    mimeType: detectedMime,
    sizeBytes: cleanBytes.byteLength,
    sha256Hex: hash,
  };
}

export async function createSignedMediaPath(
  env: Env,
  evidenceId: string,
  viewerUserId: string,
  ttlSeconds = 900
): Promise<string> {
  const token = await signToken(
    {
      eid: evidenceId,
      uid: viewerUserId,
      exp: Date.now() + ttlSeconds * 1000,
    },
    env.MEDIA_TOKEN_SECRET
  );
  return `/api/media/${evidenceId}?token=${encodeURIComponent(token)}`;
}

export async function verifySignedMediaToken(
  env: Env,
  token: string
): Promise<{ eid: string; uid: string } | null> {
  const payload = await verifyToken<{ eid?: string; uid?: string; exp?: number }>(
    token,
    env.MEDIA_TOKEN_SECRET
  );
  if (!payload || !payload.eid || !payload.uid) return null;
  return { eid: payload.eid, uid: payload.uid };
}
