CREATE TABLE IF NOT EXISTS interventions (
 id TEXT PRIMARY KEY, report_id TEXT NOT NULL REFERENCES reports(id), campus TEXT NOT NULL REFERENCES auth_colleges(id),
 student TEXT NOT NULL REFERENCES auth_users(id), kind TEXT NOT NULL CHECK(kind IN ('cleanup','bin')),
 state TEXT NOT NULL CHECK(state IN ('pending','approved','declined','installed')),
 plan TEXT NOT NULL,responsible TEXT,created TEXT NOT NULL,decided_at TEXT,decided_by TEXT,decision TEXT,
 bin_lat REAL,bin_lon REAL,installed_at TEXT,installed_by TEXT
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS intervention_pending_unique ON interventions(report_id,student,kind) WHERE state='pending';
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS intervention_by_campus ON interventions(campus,state,created DESC);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS intervention_by_student ON interventions(student,created DESC);
--> statement-breakpoint
CREATE TRIGGER IF NOT EXISTS intervention_cleanup_assign AFTER UPDATE OF state ON interventions
WHEN NEW.kind='cleanup' AND NEW.state='approved' AND OLD.state='pending'
BEGIN
 UPDATE reports SET status='assigned',assignee=NEW.student,updated=NEW.decided_at WHERE id=NEW.report_id AND status='verified';
 INSERT INTO activity_log (id,report_id,actor,action,note,at)
 VALUES(NEW.id,NEW.report_id,NEW.decided_by,'approve_student_cleanup',NEW.decision,NEW.decided_at);
END;
--> statement-breakpoint
CREATE TRIGGER IF NOT EXISTS intervention_publish_bin AFTER UPDATE OF state ON interventions
WHEN NEW.kind='bin' AND NEW.state='installed' AND OLD.state='approved'
BEGIN
 INSERT INTO bins(id,name,lat,lon,site_owner,created)
 VALUES(NEW.id,'NSS verified bin',NEW.bin_lat,NEW.bin_lon,NEW.responsible,NEW.installed_at);
 INSERT INTO activity_log(id,report_id,actor,action,note,at)
 VALUES(NEW.id,NEW.report_id,NEW.installed_by,'confirm_student_bin','Verified installation and collection plan',NEW.installed_at);
END;
