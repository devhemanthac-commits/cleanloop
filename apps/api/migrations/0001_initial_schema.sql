-- CleanLoop 2.0 Initial Database Schema (Cloudflare D1 / SQLite)
PRAGMA foreign_keys = ON;

-- 1. Colleges & NSS Units
CREATE TABLE IF NOT EXISTS colleges (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  code TEXT NOT NULL UNIQUE,
  nss_unit_code TEXT NOT NULL,
  city TEXT NOT NULL,
  state TEXT NOT NULL,
  service_area_center_lat REAL,
  service_area_center_lng REAL,
  service_area_radius_km REAL NOT NULL DEFAULT 15,
  auto_assignment_enabled INTEGER NOT NULL DEFAULT 0 CHECK (auto_assignment_enabled IN (0, 1)),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 2. Users & Core Identities
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  firebase_uid TEXT UNIQUE,
  email TEXT NOT NULL UNIQUE,
  email_verified INTEGER NOT NULL DEFAULT 0 CHECK (email_verified IN (0, 1)),
  display_name TEXT NOT NULL,
  city TEXT NOT NULL DEFAULT '',
  language TEXT NOT NULL DEFAULT 'en' CHECK (language IN ('en', 'kn', 'hi', 'mr', 'gu', 'bn')),
  theme TEXT NOT NULL DEFAULT 'system' CHECK (theme IN ('light', 'dark', 'system')),
  role TEXT NOT NULL DEFAULT 'contributor' CHECK (role IN ('contributor', 'student', 'faculty', 'admin')),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended')),
  college_id TEXT REFERENCES colleges(id) ON DELETE SET NULL,
  mfa_enrolled INTEGER NOT NULL DEFAULT 0 CHECK (mfa_enrolled IN (0, 1)),
  onboarding_completed INTEGER NOT NULL DEFAULT 0 CHECK (onboarding_completed IN (0, 1)),
  notification_prefs_json TEXT NOT NULL DEFAULT '{"reportUpdates":true,"teamUpdates":true,"communityDigest":false}',
  privacy_consent_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_users_role_college ON users(role, college_id);

-- 3. Server-Backed Sessions (instant revocation & expiry enforcement)
CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  auth_provider TEXT NOT NULL CHECK (auth_provider IN ('firebase', 'local_dev')),
  mfa_verified INTEGER NOT NULL DEFAULT 0 CHECK (mfa_verified IN (0, 1)),
  ip_hash TEXT,
  user_agent TEXT,
  expires_at TEXT NOT NULL,
  revoked_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_sessions_user_id ON sessions(user_id);

-- 4. Verified Institutional Email Domains
CREATE TABLE IF NOT EXISTS college_domains (
  id TEXT PRIMARY KEY,
  college_id TEXT NOT NULL REFERENCES colleges(id) ON DELETE CASCADE,
  domain TEXT NOT NULL UNIQUE,
  verified INTEGER NOT NULL DEFAULT 0 CHECK (verified IN (0, 1)),
  auto_enroll_students INTEGER NOT NULL DEFAULT 0 CHECK (auto_enroll_students IN (0, 1)),
  requested_by_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  verified_by_admin_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  verified_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 5. NSS Faculty Coordinator Applications (Admin verified)
CREATE TABLE IF NOT EXISTS faculty_applications (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  college_id TEXT REFERENCES colleges(id) ON DELETE SET NULL,
  college_name TEXT NOT NULL,
  department TEXT NOT NULL,
  position TEXT NOT NULL,
  official_email TEXT NOT NULL,
  official_domain TEXT NOT NULL,
  verification_proof_evidence_id TEXT,
  verification_note TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'clarification_needed', 'approved', 'rejected', 'revoked')),
  reviewed_by_admin_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  decision_reason TEXT,
  reviewed_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_faculty_apps_user_status ON faculty_applications(user_id, status);

-- 6. NSS Teams (scoped to a single college)
CREATE TABLE IF NOT EXISTS teams (
  id TEXT PRIMARY KEY,
  college_id TEXT NOT NULL REFERENCES colleges(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  mission TEXT NOT NULL,
  leader_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  faculty_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  schedule_note TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'archived')),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_teams_college ON teams(college_id, status);

-- 7. NSS Student Memberships (scoped to a single college)
CREATE TABLE IF NOT EXISTS student_memberships (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  college_id TEXT NOT NULL REFERENCES colleges(id) ON DELETE CASCADE,
  institutional_email TEXT NOT NULL,
  student_usn TEXT NOT NULL DEFAULT '',
  department TEXT NOT NULL DEFAULT '',
  academic_year TEXT NOT NULL DEFAULT '',
  nss_unit TEXT NOT NULL DEFAULT '',
  faculty_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  team_id TEXT REFERENCES teams(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'revoked')),
  enrollment_method TEXT NOT NULL DEFAULT 'faculty_approved' CHECK (enrollment_method IN ('auto_domain', 'faculty_approved')),
  reviewed_by_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  decision_reason TEXT,
  reviewed_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(user_id, college_id)
);

CREATE INDEX IF NOT EXISTS idx_student_memberships_college_status ON student_memberships(college_id, status);

-- 8. Team Members & Activity Board
CREATE TABLE IF NOT EXISTS team_members (
  id TEXT PRIMARY KEY,
  team_id TEXT NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  college_id TEXT NOT NULL REFERENCES colleges(id) ON DELETE CASCADE,
  role_in_team TEXT NOT NULL DEFAULT 'member' CHECK (role_in_team IN ('leader', 'member')),
  responsibilities TEXT NOT NULL DEFAULT '',
  joined_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(team_id, user_id)
);

CREATE TABLE IF NOT EXISTS team_activity_logs (
  id TEXT PRIMARY KEY,
  team_id TEXT NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  college_id TEXT NOT NULL REFERENCES colleges(id) ON DELETE CASCADE,
  actor_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  entry_type TEXT NOT NULL DEFAULT 'note' CHECK (entry_type IN ('note', 'schedule', 'checklist', 'system')),
  content TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 9. Private Media Evidence Registry (stored in private R2 only)
CREATE TABLE IF NOT EXISTS evidence_files (
  id TEXT PRIMARY KEY,
  owner_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  college_id TEXT REFERENCES colleges(id) ON DELETE SET NULL,
  evidence_kind TEXT NOT NULL CHECK (evidence_kind IN ('report_initial', 'cleanup_before', 'cleanup_after', 'innovation_media', 'faculty_proof')),
  r2_key TEXT NOT NULL UNIQUE,
  mime_type TEXT NOT NULL CHECK (mime_type IN ('image/jpeg', 'image/png', 'image/webp')),
  size_bytes INTEGER NOT NULL,
  sha256_hex TEXT NOT NULL,
  is_sanitized_public INTEGER NOT NULL DEFAULT 0 CHECK (is_sanitized_public IN (0, 1)),
  retention_expires_at TEXT NOT NULL,
  deleted_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_evidence_owner ON evidence_files(owner_user_id);

-- 10. Waste Reports (exact coordinates private; coarse_cell_id/lat/lng public-safe after verification)
CREATE TABLE IF NOT EXISTS waste_reports (
  id TEXT PRIMARY KEY,
  tracking_code TEXT NOT NULL UNIQUE,
  reporter_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  idempotency_key TEXT NOT NULL,
  college_id TEXT REFERENCES colleges(id) ON DELETE SET NULL,
  assigned_team_id TEXT REFERENCES teams(id) ON DELETE SET NULL,
  evidence_id TEXT NOT NULL REFERENCES evidence_files(id) ON DELETE RESTRICT,
  waste_type TEXT NOT NULL CHECK (waste_type IN ('plastic', 'organic', 'paper', 'metal', 'glass', 'e_waste', 'mixed', 'other')),
  severity TEXT NOT NULL CHECK (severity IN ('low', 'medium', 'high')),
  estimated_volume TEXT NOT NULL CHECK (estimated_volume IN ('small_bag', 'multiple_bags', 'cart_load', 'large_dump')),
  landmark TEXT NOT NULL,
  area_label TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL,
  exact_lat REAL NOT NULL,
  exact_lng REAL NOT NULL,
  gps_accuracy_m REAL,
  location_source TEXT NOT NULL CHECK (location_source IN ('gps', 'manual')),
  coarse_cell_id TEXT NOT NULL,
  coarse_lat REAL NOT NULL,
  coarse_lng REAL NOT NULL,
  photo_consent INTEGER NOT NULL DEFAULT 1 CHECK (photo_consent = 1),
  ai_opt_in INTEGER NOT NULL DEFAULT 0 CHECK (ai_opt_in IN (0, 1)),
  ai_advisory_label TEXT,
  ai_advisory_confidence REAL,
  ai_advisory_note TEXT,
  status TEXT NOT NULL DEFAULT 'queued' CHECK (status IN (
    'queued', 'verified', 'rejected', 'duplicate', 'assigned',
    'in_progress', 'evidence_submitted', 'completed', 'rechecked', 'closed', 'reopened'
  )),
  duplicate_of_report_id TEXT REFERENCES waste_reports(id) ON DELETE SET NULL,
  hazards_flagged INTEGER NOT NULL DEFAULT 0 CHECK (hazards_flagged IN (0, 1)),
  hazard_note TEXT NOT NULL DEFAULT '',
  public_completion_summary TEXT NOT NULL DEFAULT '',
  recheck_scheduled_at TEXT,
  completed_at TEXT,
  closed_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(reporter_user_id, idempotency_key)
);

CREATE INDEX IF NOT EXISTS idx_reports_status_college ON waste_reports(status, college_id);
CREATE INDEX IF NOT EXISTS idx_reports_coarse_cell ON waste_reports(coarse_cell_id, status);
CREATE INDEX IF NOT EXISTS idx_reports_reporter ON waste_reports(reporter_user_id, created_at);

-- 11. Immutable Report Status History
CREATE TABLE IF NOT EXISTS report_status_events (
  id TEXT PRIMARY KEY,
  report_id TEXT NOT NULL REFERENCES waste_reports(id) ON DELETE CASCADE,
  from_status TEXT,
  to_status TEXT NOT NULL,
  actor_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  actor_role TEXT NOT NULL,
  reason TEXT NOT NULL DEFAULT '',
  public_summary TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_report_events_report_id ON report_status_events(report_id, created_at);

-- 12. Cleanup Assignments & Before/After Evidence
CREATE TABLE IF NOT EXISTS cleanup_assignments (
  id TEXT PRIMARY KEY,
  report_id TEXT NOT NULL REFERENCES waste_reports(id) ON DELETE CASCADE,
  college_id TEXT NOT NULL REFERENCES colleges(id) ON DELETE CASCADE,
  team_id TEXT NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  assigned_by_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  instructions TEXT NOT NULL DEFAULT '',
  safety_checklist_json TEXT NOT NULL DEFAULT '["gloves","closed_shoes","mask","hazard_check"]',
  due_date TEXT,
  status TEXT NOT NULL DEFAULT 'assigned' CHECK (status IN (
    'assigned', 'in_progress', 'evidence_submitted', 'changes_requested',
    'completed', 'rechecked', 'closed', 'reopened', 'cancelled'
  )),
  student_note TEXT NOT NULL DEFAULT '',
  faculty_review_note TEXT NOT NULL DEFAULT '',
  before_evidence_id TEXT REFERENCES evidence_files(id) ON DELETE SET NULL,
  after_evidence_id TEXT REFERENCES evidence_files(id) ON DELETE SET NULL,
  hazard_escalated INTEGER NOT NULL DEFAULT 0 CHECK (hazard_escalated IN (0, 1)),
  started_at TEXT,
  submitted_at TEXT,
  verified_by_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  verified_at TEXT,
  recheck_due_at TEXT,
  rechecked_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_assignments_team_college ON cleanup_assignments(team_id, college_id, status);

-- 13. Zones, Verified Public Bins & Inspection Logs
CREATE TABLE IF NOT EXISTS zones (
  id TEXT PRIMARY KEY,
  college_id TEXT NOT NULL REFERENCES colleges(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  area_label TEXT NOT NULL,
  center_lat REAL NOT NULL,
  center_lng REAL NOT NULL,
  radius_m INTEGER NOT NULL DEFAULT 1000,
  assigned_team_id TEXT REFERENCES teams(id) ON DELETE SET NULL,
  recurrence_notes TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS public_bins (
  id TEXT PRIMARY KEY,
  bin_code TEXT NOT NULL UNIQUE,
  college_id TEXT NOT NULL REFERENCES colleges(id) ON DELETE CASCADE,
  zone_id TEXT REFERENCES zones(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  bin_type TEXT NOT NULL CHECK (bin_type IN ('dry_wet_twin', 'plastic_only', 'ewaste_drop', 'compost_bin', 'general_public')),
  capacity_liters INTEGER NOT NULL,
  lat REAL NOT NULL,
  lng REAL NOT NULL,
  area_label TEXT NOT NULL,
  installation_approval_ref TEXT NOT NULL,
  maintenance_party TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'installed' CHECK (status IN ('planned', 'installed', 'needs_maintenance', 'decommissioned')),
  last_inspected_at TEXT,
  created_by_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS bin_inspections (
  id TEXT PRIMARY KEY,
  bin_id TEXT NOT NULL REFERENCES public_bins(id) ON DELETE CASCADE,
  inspector_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  status_observed TEXT NOT NULL,
  notes TEXT NOT NULL DEFAULT '',
  inspected_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 14. Student Innovations & Public Showcase Moderation
CREATE TABLE IF NOT EXISTS innovations (
  id TEXT PRIMARY KEY,
  college_id TEXT NOT NULL REFERENCES colleges(id) ON DELETE CASCADE,
  team_id TEXT REFERENCES teams(id) ON DELETE SET NULL,
  creator_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN (
    'edible_tableware', 'biodegradable_packaging', 'smart_sorting',
    'composting', 'recycling_device', 'methodology', 'other'
  )),
  problem_statement TEXT NOT NULL,
  proposed_solution TEXT NOT NULL,
  approach TEXT NOT NULL,
  sustainability_impact TEXT NOT NULL,
  materials_used TEXT NOT NULL,
  progress_stage TEXT NOT NULL CHECK (progress_stage IN ('concept', 'prototype', 'tested', 'deployed')),
  project_url TEXT NOT NULL DEFAULT '',
  contributor_credits TEXT NOT NULL DEFAULT '',
  evidence_id TEXT REFERENCES evidence_files(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'submitted', 'revision_requested', 'approved', 'rejected')),
  faculty_feedback TEXT NOT NULL DEFAULT '',
  reviewed_by_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  reviewed_at TEXT,
  public_opt_in INTEGER NOT NULL DEFAULT 0 CHECK (public_opt_in IN (0, 1)),
  published_to_showcase INTEGER NOT NULL DEFAULT 0 CHECK (published_to_showcase IN (0, 1)),
  admin_moderated TEXT NOT NULL DEFAULT 'approved' CHECK (admin_moderated IN ('pending', 'approved', 'hidden')),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 15. Sponsorships, Dustbin Donations & Volunteer Requests
CREATE TABLE IF NOT EXISTS sponsorships (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  support_type TEXT NOT NULL CHECK (support_type IN ('financial_pledge', 'dustbin_donation')),
  college_id TEXT REFERENCES colleges(id) ON DELETE SET NULL,
  project_title TEXT NOT NULL,
  pledge_amount_inr INTEGER,
  payment_status TEXT NOT NULL DEFAULT 'pledged_unpaid' CHECK (payment_status IN ('pledged_unpaid', 'gateway_not_configured', 'verified_paid', 'cancelled')),
  payment_provider_ref TEXT,
  item_type TEXT,
  item_quantity INTEGER,
  preferred_area TEXT,
  delivery_preference TEXT CHECK (delivery_preference IN ('pickup', 'dropoff')),
  maintenance_confirmed INTEGER NOT NULL DEFAULT 0 CHECK (maintenance_confirmed IN (0, 1)),
  contact_consent INTEGER NOT NULL DEFAULT 0 CHECK (contact_consent IN (0, 1)),
  fulfillment_status TEXT NOT NULL DEFAULT 'pending_review' CHECK (fulfillment_status IN ('pending_review', 'accepted', 'scheduled', 'fulfilled', 'declined', 'cancelled')),
  admin_notes TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS volunteer_requests (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  college_id TEXT REFERENCES colleges(id) ON DELETE SET NULL,
  team_id TEXT REFERENCES teams(id) ON DELETE SET NULL,
  drive_title TEXT NOT NULL,
  availability TEXT NOT NULL,
  skills TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'declined', 'cancelled')),
  reviewed_by_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  decision_note TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 16. Notifications, Audit Logs, Privacy Requests, Contact & App Settings
CREATE TABLE IF NOT EXISTS notifications (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  link_path TEXT NOT NULL DEFAULT '',
  is_read INTEGER NOT NULL DEFAULT 0 CHECK (is_read IN (0, 1)),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_notifications_user_read ON notifications(user_id, is_read, created_at);

CREATE TABLE IF NOT EXISTS audit_logs (
  id TEXT PRIMARY KEY,
  actor_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  actor_role TEXT NOT NULL,
  action TEXT NOT NULL,
  target_type TEXT NOT NULL,
  target_id TEXT NOT NULL,
  college_id TEXT REFERENCES colleges(id) ON DELETE SET NULL,
  reason TEXT NOT NULL DEFAULT '',
  metadata_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_logs(created_at DESC);

CREATE TABLE IF NOT EXISTS privacy_requests (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  request_type TEXT NOT NULL CHECK (request_type IN ('export', 'deletion')),
  reason TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'completed', 'rejected')),
  handled_by_admin_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  handled_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS contact_messages (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  topic TEXT NOT NULL,
  message TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'reviewed')),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS app_settings (
  key TEXT PRIMARY KEY,
  value_json TEXT NOT NULL,
  updated_by_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Default safe platform settings
INSERT OR IGNORE INTO app_settings (key, value_json) VALUES
  ('payments_enabled', 'false'),
  ('ai_screening_enabled', 'true'),
  ('evidence_retention_days', '180'),
  ('maintenance_notice', '{"enabled":false,"message":""}');
