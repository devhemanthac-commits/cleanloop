import type { Context } from 'hono';
import { getCookie, setCookie, deleteCookie } from 'hono/cookie';
import type { LanguageCode, UserRole } from '@cleanloop/shared';
import { randomId, sha256Hex, signToken, verifyToken } from './crypto';
import type { AppVariables, AuthUser, Env } from '../types';

export const SESSION_COOKIE_NAME = 'cleanloop_session';
export const SESSION_TTL_SECONDS = 7 * 24 * 60 * 60;

interface SessionCookiePayload {
  sid: string;
  uid: string;
  exp: number;
}

interface GoogleJwk {
  kid: string;
  kty: string;
  alg?: string;
  use?: string;
  n: string;
  e: string;
}

let cachedJwks: { keys: GoogleJwk[]; fetchedAt: number } | null = null;

function decodeBase64UrlToBytes(input: string): Uint8Array {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((input.length + 3) % 4);
  const bin = atob(padded);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) {
    bytes[i] = bin.charCodeAt(i);
  }
  return bytes;
}

function decodeBase64UrlJson<T>(input: string): T {
  const bytes = decodeBase64UrlToBytes(input);
  return JSON.parse(new TextDecoder().decode(bytes)) as T;
}

async function fetchGoogleJwks(): Promise<GoogleJwk[]> {
  if (cachedJwks && Date.now() - cachedJwks.fetchedAt < 3600_000) {
    return cachedJwks.keys;
  }
  const resp = await fetch(
    'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com'
  );
  if (!resp.ok) {
    throw new Error('Unable to fetch Firebase JWKS.');
  }
  const body = (await resp.json()) as { keys?: GoogleJwk[] };
  if (!Array.isArray(body.keys) || body.keys.length === 0) {
    throw new Error('Empty Firebase JWKS response.');
  }
  cachedJwks = { keys: body.keys, fetchedAt: Date.now() };
  return body.keys;
}

export interface VerifiedFirebaseToken {
  uid: string;
  email: string;
  emailVerified: boolean;
  name: string;
  mfaVerified: boolean;
}

export async function verifyFirebaseIdToken(
  idToken: string,
  projectId: string
): Promise<VerifiedFirebaseToken> {
  const parts = idToken.split('.');
  if (parts.length !== 3) {
    throw new Error('Malformed Firebase ID token.');
  }
  const [headerB64, payloadB64, sigB64] = parts as [string, string, string];
  const header = decodeBase64UrlJson<{ alg?: string; kid?: string }>(headerB64);
  if (header.alg !== 'RS256' || !header.kid) {
    throw new Error('Invalid Firebase token header.');
  }

  const keys = await fetchGoogleJwks();
  const jwk = keys.find((k) => k.kid === header.kid);
  if (!jwk) {
    // Force cache refresh once in case of key rotation
    cachedJwks = null;
    const refreshed = await fetchGoogleJwks();
    const retryJwk = refreshed.find((k) => k.kid === header.kid);
    if (!retryJwk) {
      throw new Error('Signing key not found for Firebase token.');
    }
    return verifyFirebaseWithJwk(retryJwk, headerB64, payloadB64, sigB64, projectId);
  }

  return verifyFirebaseWithJwk(jwk, headerB64, payloadB64, sigB64, projectId);
}

async function verifyFirebaseWithJwk(
  jwk: GoogleJwk,
  headerB64: string,
  payloadB64: string,
  sigB64: string,
  projectId: string
): Promise<VerifiedFirebaseToken> {
  const cryptoKey = await crypto.subtle.importKey(
    'jwk',
    { kty: jwk.kty, n: jwk.n, e: jwk.e, alg: 'RS256', ext: true },
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['verify']
  );

  const valid = await crypto.subtle.verify(
    'RSASSA-PKCS1-v1_5',
    cryptoKey,
    decodeBase64UrlToBytes(sigB64) as BufferSource,
    new TextEncoder().encode(`${headerB64}.${payloadB64}`)
  );
  if (!valid) {
    throw new Error('Invalid Firebase ID token signature.');
  }

  const claims = decodeBase64UrlJson<{
    iss?: string;
    aud?: string;
    sub?: string;
    exp?: number;
    iat?: number;
    auth_time?: number;
    email?: string;
    email_verified?: boolean;
    name?: string;
    firebase?: { sign_in_second_factor?: string };
  }>(payloadB64);

  const nowSec = Math.floor(Date.now() / 1000);
  if (claims.iss !== `https://securetoken.google.com/${projectId}`) {
    throw new Error('Invalid Firebase token issuer.');
  }
  if (claims.aud !== projectId) {
    throw new Error('Invalid Firebase token audience.');
  }
  if (!claims.sub || claims.sub.length > 128) {
    throw new Error('Invalid Firebase subject.');
  }
  if (typeof claims.exp !== 'number' || claims.exp <= nowSec) {
    throw new Error('Firebase token has expired.');
  }
  if (typeof claims.iat !== 'number' || claims.iat > nowSec + 300) {
    throw new Error('Invalid Firebase token issued-at timestamp.');
  }
  if (!claims.email) {
    throw new Error('Verified email address is required.');
  }

  return {
    uid: claims.sub,
    email: claims.email.trim().toLowerCase(),
    emailVerified: Boolean(claims.email_verified),
    name: claims.name?.trim() || claims.email.split('@')[0] || 'CleanLoop Member',
    mfaVerified: Boolean(claims.firebase?.sign_in_second_factor),
  };
}

export function isLocalDevAuthEnabled(env: Env): boolean {
  return env.ENVIRONMENT === 'local' && env.ENABLE_LOCAL_DEV_AUTH === 'true';
}

export async function createSessionForUser(params: {
  c: Context<{ Bindings: Env; Variables: AppVariables }>;
  userId: string;
  authProvider: 'firebase' | 'local_dev';
  mfaVerified: boolean;
}): Promise<string> {
  const sessionId = randomId('sess');
  const expiresAt = new Date(Date.now() + SESSION_TTL_SECONDS * 1000).toISOString();
  const userAgent = (params.c.req.header('user-agent') ?? '').slice(0, 200);
  const ip = params.c.req.header('cf-connecting-ip') ?? params.c.req.header('x-forwarded-for') ?? 'local';
  const ipHash = await sha256Hex(ip);

  await params.c.env.DB.prepare(
    `INSERT INTO sessions (id, user_id, auth_provider, mfa_verified, ip_hash, user_agent, expires_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  )
    .bind(
      sessionId,
      params.userId,
      params.authProvider,
      params.mfaVerified ? 1 : 0,
      ipHash,
      userAgent,
      expiresAt
    )
    .run();

  const token = await signToken<SessionCookiePayload>(
    {
      sid: sessionId,
      uid: params.userId,
      exp: Date.now() + SESSION_TTL_SECONDS * 1000,
    },
    params.c.env.SESSION_SECRET
  );

  const isHttps = new URL(params.c.req.url).protocol === 'https:';
  setCookie(params.c, SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    secure: isHttps,
    sameSite: 'Lax',
    path: '/',
    maxAge: SESSION_TTL_SECONDS,
  });

  return sessionId;
}

export async function clearSessionCookie(
  c: Context<{ Bindings: Env; Variables: AppVariables }>
): Promise<void> {
  const isHttps = new URL(c.req.url).protocol === 'https:';
  deleteCookie(c, SESSION_COOKIE_NAME, {
    path: '/',
    secure: isHttps,
    sameSite: 'Lax',
  });
}

export async function revokeAllUserSessions(env: Env, userId: string): Promise<void> {
  await env.DB.prepare(
    `UPDATE sessions SET revoked_at = datetime('now') WHERE user_id = ? AND revoked_at IS NULL`
  )
    .bind(userId)
    .run();
}

export async function loadSessionUser(
  c: Context<{ Bindings: Env; Variables: AppVariables }>
): Promise<AuthUser | null> {
  const cookieVal = getCookie(c, SESSION_COOKIE_NAME);
  if (!cookieVal) return null;

  const payload = await verifyToken<SessionCookiePayload>(cookieVal, c.env.SESSION_SECRET);
  if (!payload?.sid || !payload?.uid) return null;

  const row = await c.env.DB.prepare(
    `SELECT
       s.id AS session_id,
       s.mfa_verified AS session_mfa_verified,
       s.expires_at,
       s.revoked_at,
       u.id,
       u.email,
       u.email_verified,
       u.display_name,
       u.city,
       u.language,
       u.theme,
       u.role,
       u.status,
       u.college_id,
       u.mfa_enrolled,
       u.onboarding_completed
     FROM sessions s
     JOIN users u ON u.id = s.user_id
     WHERE s.id = ? AND s.user_id = ?`
  )
    .bind(payload.sid, payload.uid)
    .first<{
      session_id: string;
      session_mfa_verified: number;
      expires_at: string;
      revoked_at: string | null;
      id: string;
      email: string;
      email_verified: number;
      display_name: string;
      city: string;
      language: LanguageCode;
      theme: 'light' | 'dark' | 'system';
      role: UserRole;
      status: 'active' | 'suspended';
      college_id: string | null;
      mfa_enrolled: number;
      onboarding_completed: number;
    }>();

  if (!row || row.revoked_at !== null || row.status !== 'active') {
    return null;
  }

  if (Date.parse(row.expires_at) <= Date.now()) {
    return null;
  }

  let effectiveRole: UserRole = row.role;
  let effectiveCollegeId = row.college_id;

  // Defense-in-depth: verify active membership on every request for students and faculty
  if (effectiveRole === 'student') {
    const activeMembership = await c.env.DB.prepare(
      `SELECT college_id FROM student_memberships
       WHERE user_id = ? AND status = 'approved'
       ORDER BY updated_at DESC LIMIT 1`
    )
      .bind(row.id)
      .first<{ college_id: string }>();

    if (!activeMembership) {
      effectiveRole = 'contributor';
      effectiveCollegeId = null;
    } else {
      effectiveCollegeId = activeMembership.college_id;
    }
  } else if (effectiveRole === 'faculty') {
    const activeFaculty = await c.env.DB.prepare(
      `SELECT college_id FROM faculty_applications
       WHERE user_id = ? AND status = 'approved'
       ORDER BY updated_at DESC LIMIT 1`
    )
      .bind(row.id)
      .first<{ college_id: string | null }>();

    if (!activeFaculty?.college_id) {
      effectiveRole = 'contributor';
      effectiveCollegeId = null;
    } else {
      effectiveCollegeId = activeFaculty.college_id;
    }
  }

  return {
    id: row.id,
    email: row.email,
    emailVerified: row.email_verified === 1,
    displayName: row.display_name,
    city: row.city,
    language: row.language,
    theme: row.theme,
    role: effectiveRole,
    status: row.status,
    collegeId: effectiveCollegeId,
    mfaEnrolled: row.mfa_enrolled === 1,
    mfaVerifiedInSession: row.session_mfa_verified === 1,
    onboardingCompleted: row.onboarding_completed === 1,
    sessionId: row.session_id,
  };
}

export function requireAuth(c: Context<{ Bindings: Env; Variables: AppVariables }>): AuthUser {
  const user = c.get('user');
  if (!user) {
    throw new HttpError(401, 'UNAUTHORIZED', 'Authentication is required.');
  }
  return user;
}

export function requireRole(
  c: Context<{ Bindings: Env; Variables: AppVariables }>,
  roles: readonly UserRole[]
): AuthUser {
  const user = requireAuth(c);
  if (!roles.includes(user.role)) {
    throw new HttpError(403, 'FORBIDDEN', 'You do not have permission to access this resource.');
  }
  if (user.role === 'admin' && c.env.REQUIRE_ADMIN_MFA === 'true' && !user.mfaVerifiedInSession) {
    throw new HttpError(403, 'MFA_REQUIRED', 'Multi-factor authentication is required for admin operations.');
  }
  return user;
}

export class HttpError extends Error {
  constructor(
    public readonly statusCode: number,
    public readonly code: string,
    message: string
  ) {
    super(message);
  }
}
