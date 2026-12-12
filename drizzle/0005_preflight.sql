CREATE TABLE IF NOT EXISTS photo_preflights (
 owner TEXT NOT NULL, digest TEXT NOT NULL, token TEXT NOT NULL, status TEXT NOT NULL,
 category TEXT NOT NULL, expires INTEGER NOT NULL,
 PRIMARY KEY(owner,digest)
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS photo_preflights_expires ON photo_preflights(expires);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS photo_preflight_quota (
 day TEXT NOT NULL, bucket TEXT NOT NULL, used INTEGER NOT NULL,
 PRIMARY KEY(day,bucket)
);
