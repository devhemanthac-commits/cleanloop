CREATE TABLE IF NOT EXISTS heatmap_snapshot (
 id INTEGER PRIMARY KEY CHECK(id=1), change_number INTEGER NOT NULL DEFAULT 0,
 scanned_number INTEGER NOT NULL DEFAULT -1, version INTEGER NOT NULL DEFAULT 0,
 last_slot INTEGER NOT NULL DEFAULT -1, published_at TEXT,
 body TEXT NOT NULL DEFAULT '{"cells":[],"bins":[]}'
);
--> statement-breakpoint
INSERT OR IGNORE INTO heatmap_snapshot(id) VALUES(1);
--> statement-breakpoint
CREATE TRIGGER IF NOT EXISTS heat_report_insert AFTER INSERT ON reports
WHEN NEW.status IN ('verified','assigned','evidence_submitted')
BEGIN
 UPDATE heatmap_snapshot SET change_number=change_number+1 WHERE id=1;
END;
--> statement-breakpoint
CREATE TRIGGER IF NOT EXISTS heat_report_update AFTER UPDATE OF status,lat,lon,created ON reports
WHEN (OLD.status IN ('verified','assigned','evidence_submitted') AND NEW.status NOT IN ('verified','assigned','evidence_submitted'))
 OR (NEW.status IN ('verified','assigned','evidence_submitted') AND (OLD.status NOT IN ('verified','assigned','evidence_submitted')
   OR OLD.lat<>NEW.lat OR OLD.lon<>NEW.lon OR substr(OLD.created,1,10)<>substr(NEW.created,1,10)))
BEGIN
 UPDATE heatmap_snapshot SET change_number=change_number+1 WHERE id=1;
END;
--> statement-breakpoint
CREATE TRIGGER IF NOT EXISTS heat_report_delete AFTER DELETE ON reports
WHEN OLD.status IN ('verified','assigned','evidence_submitted')
BEGIN
 UPDATE heatmap_snapshot SET change_number=change_number+1 WHERE id=1;
END;
--> statement-breakpoint
CREATE TRIGGER IF NOT EXISTS heat_bin_insert AFTER INSERT ON bins BEGIN
 UPDATE heatmap_snapshot SET change_number=change_number+1 WHERE id=1;
END;
--> statement-breakpoint
CREATE TRIGGER IF NOT EXISTS heat_bin_update AFTER UPDATE OF name,lat,lon ON bins
WHEN OLD.name<>NEW.name OR OLD.lat<>NEW.lat OR OLD.lon<>NEW.lon
BEGIN UPDATE heatmap_snapshot SET change_number=change_number+1 WHERE id=1; END;
--> statement-breakpoint
CREATE TRIGGER IF NOT EXISTS heat_bin_delete AFTER DELETE ON bins BEGIN
 UPDATE heatmap_snapshot SET change_number=change_number+1 WHERE id=1;
END;
