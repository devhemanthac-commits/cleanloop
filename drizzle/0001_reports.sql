CREATE TABLE IF NOT EXISTS reports (
 id TEXT PRIMARY KEY, owner TEXT NOT NULL, nonce TEXT NOT NULL, campus TEXT,
 lat REAL NOT NULL, lon REAL NOT NULL, note TEXT NOT NULL,
 photo_key TEXT NOT NULL, after_key TEXT, status TEXT NOT NULL,
 screening TEXT NOT NULL DEFAULT 'pending', screened_at TEXT,
 created TEXT NOT NULL, updated TEXT NOT NULL, verified_at TEXT, completed TEXT, followup_at TEXT, assignee TEXT, duplicate_of TEXT,
 UNIQUE(owner, nonce)
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS reports_owner_created ON reports(owner,created DESC);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS reports_campus_status ON reports(campus,status,created DESC);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS reports_screen_queue ON reports(screening,created);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS reports_assignee_status ON reports(assignee,status);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS activity_log (
 id TEXT PRIMARY KEY, report_id TEXT NOT NULL, actor TEXT NOT NULL, action TEXT NOT NULL, note TEXT NOT NULL, at TEXT NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS bins (
 id TEXT PRIMARY KEY, name TEXT NOT NULL, lat REAL NOT NULL, lon REAL NOT NULL, site_owner TEXT NOT NULL, created TEXT NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS screening_budget (
 day TEXT PRIMARY KEY, used INTEGER NOT NULL CHECK(used>=0)
);
