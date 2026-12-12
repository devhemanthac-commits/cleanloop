CREATE TABLE IF NOT EXISTS cleanloop_evidence (
  object_key TEXT PRIMARY KEY, body BLOB NOT NULL,
  bytes INTEGER NOT NULL CHECK(bytes = length(body) AND bytes BETWEEN 1 AND 1500000),
  expires INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS cleanloop_evidence_expires ON cleanloop_evidence(expires);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS cleanloop_evidence_budget (
 singleton INTEGER PRIMARY KEY CHECK(singleton=1), used INTEGER NOT NULL CHECK(used>=0)
);
--> statement-breakpoint
INSERT OR IGNORE INTO cleanloop_evidence_budget VALUES(1,0);
--> statement-breakpoint
CREATE TRIGGER IF NOT EXISTS cleanloop_evidence_limit BEFORE INSERT ON cleanloop_evidence
 WHEN ((SELECT used FROM cleanloop_evidence_budget WHERE singleton=1)+new.bytes)>100000000
 BEGIN SELECT RAISE(ABORT,'Evidence capacity reached'); END;
--> statement-breakpoint
CREATE TRIGGER IF NOT EXISTS cleanloop_evidence_add AFTER INSERT ON cleanloop_evidence
 BEGIN UPDATE cleanloop_evidence_budget SET used=used+new.bytes WHERE singleton=1; END;
--> statement-breakpoint
CREATE TRIGGER IF NOT EXISTS cleanloop_evidence_remove AFTER DELETE ON cleanloop_evidence
 BEGIN UPDATE cleanloop_evidence_budget SET used=used-old.bytes WHERE singleton=1; END;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS cleanloop_maintenance (
  key TEXT PRIMARY KEY, checked INTEGER NOT NULL
);
