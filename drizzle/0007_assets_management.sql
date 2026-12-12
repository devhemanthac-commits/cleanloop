CREATE TABLE IF NOT EXISTS adopted_zones (
 id TEXT PRIMARY KEY, campus TEXT NOT NULL REFERENCES auth_colleges(id), student TEXT NOT NULL REFERENCES auth_users(id),
 name TEXT NOT NULL, center_lat REAL NOT NULL, center_lon REAL NOT NULL, radius_m INTEGER NOT NULL CHECK(radius_m BETWEEN 50 AND 750),
 south REAL NOT NULL, west REAL NOT NULL, north REAL NOT NULL, east REAL NOT NULL,
 plan TEXT NOT NULL, status TEXT NOT NULL CHECK(status IN ('proposed','adopted','declined','ended')),
 decision_reason TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS adopted_zones_scope ON adopted_zones(campus,status,student);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS zone_checks (
 id TEXT PRIMARY KEY, zone_id TEXT NOT NULL REFERENCES adopted_zones(id),
 actor TEXT NOT NULL REFERENCES auth_users(id), note TEXT NOT NULL, created_at TEXT NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS zone_checks_recent ON zone_checks(zone_id,created_at DESC);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS bin_registry (
 bin_id TEXT PRIMARY KEY REFERENCES bins(id),capacity_litres INTEGER CHECK(capacity_litres BETWEEN 1 AND 5000),
 status TEXT NOT NULL CHECK(status IN ('active','needs_service','inactive')),
 maintenance_plan TEXT NOT NULL,updated_at TEXT NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS bin_inspections (
 id TEXT PRIMARY KEY,bin_id TEXT NOT NULL REFERENCES bins(id),actor TEXT NOT NULL REFERENCES auth_users(id),
 condition TEXT NOT NULL CHECK(condition IN ('clear','overflowing','damaged','missing')),
 note TEXT NOT NULL,created_at TEXT NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS bin_inspections_recent ON bin_inspections(bin_id,created_at DESC);
