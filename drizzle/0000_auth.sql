CREATE TABLE IF NOT EXISTS auth_colleges (
 id TEXT PRIMARY KEY, name TEXT NOT NULL, domain TEXT NOT NULL UNIQUE
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS auth_users (
 id TEXT PRIMARY KEY, email TEXT NOT NULL, hd TEXT,
 name TEXT NOT NULL DEFAULT '', city TEXT NOT NULL DEFAULT '',
 role TEXT NOT NULL CHECK(role IN ('public','student','faculty','admin')),
 campus TEXT REFERENCES auth_colleges(id)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS auth_sessions (
 digest TEXT PRIMARY KEY, uid TEXT NOT NULL REFERENCES auth_users(id), expiry INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS auth_sessions_expiry ON auth_sessions(expiry);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS auth_oauth (
 state_digest TEXT PRIMARY KEY,binding_digest TEXT NOT NULL,nonce TEXT NOT NULL,verifier TEXT NOT NULL,expiry INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS auth_oauth_expiry ON auth_oauth(expiry);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS auth_invites (
 digest TEXT PRIMARY KEY,campus TEXT NOT NULL REFERENCES auth_colleges(id),email TEXT NOT NULL,
 role TEXT NOT NULL CHECK(role IN ('student','faculty')),created_by TEXT NOT NULL REFERENCES auth_users(id),
 expiry INTEGER NOT NULL,accepted_by TEXT REFERENCES auth_users(id)
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS auth_invites_expiry ON auth_invites(expiry);
--> statement-breakpoint
CREATE TRIGGER IF NOT EXISTS auth_invite_grant AFTER UPDATE OF accepted_by ON auth_invites
WHEN NEW.accepted_by IS NOT NULL AND OLD.accepted_by IS NULL
BEGIN
 UPDATE auth_users SET role=NEW.role,campus=NEW.campus
 WHERE id=NEW.accepted_by AND role='public' AND campus IS NULL;
END;
