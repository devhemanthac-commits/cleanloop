import type { LanguageCode, UserRole } from '@cleanloop/shared';

export interface Env {
  DB: D1Database;
  MEDIA_BUCKET: R2Bucket;
  AI?: {
    run(model: string, inputs: unknown): Promise<unknown>;
  };
  ENVIRONMENT: string;
  ALLOWED_ORIGINS: string;
  PUBLIC_APP_URL?: string;
  FIREBASE_PROJECT_ID?: string;
  SESSION_SECRET: string;
  MEDIA_TOKEN_SECRET: string;
  REQUIRE_ADMIN_MFA?: string;
  ENABLE_LOCAL_DEV_AUTH?: string;
}

export interface AuthUser {
  id: string;
  email: string;
  emailVerified: boolean;
  displayName: string;
  city: string;
  language: LanguageCode;
  theme: 'light' | 'dark' | 'system';
  role: UserRole;
  status: 'active' | 'suspended';
  collegeId: string | null;
  mfaEnrolled: boolean;
  mfaVerifiedInSession: boolean;
  onboardingCompleted: boolean;
  sessionId: string;
}

export interface AppVariables {
  user: AuthUser | null;
  requestId: string;
}
