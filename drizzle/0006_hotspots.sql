CREATE TABLE IF NOT EXISTS hotspot_sites (
 id TEXT PRIMARY KEY,campus TEXT,lat REAL NOT NULL,lon REAL NOT NULL,first_seen TEXT NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS hotspot_sites_campus ON hotspot_sites(campus,first_seen);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS hotspot_incidents (
 report_id TEXT PRIMARY KEY,site_id TEXT NOT NULL REFERENCES hotspot_sites(id),
 observed_at TEXT NOT NULL,verified_at TEXT NOT NULL,complete_at TEXT
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS hotspot_incidents_site ON hotspot_incidents(site_id,observed_at);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS hotspot_observations (
 id TEXT PRIMARY KEY,site_id TEXT NOT NULL REFERENCES hotspot_sites(id),actor TEXT NOT NULL,
 condition TEXT NOT NULL CHECK(condition IN ('bin_missing','bin_overflowing','collection_gap_reported','mixed_waste_observed','inspection_clear','inspection_waste','other_uncertain')),
 note TEXT NOT NULL, at TEXT NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS hotspot_observations_site ON hotspot_observations(site_id,at);
--> statement-breakpoint
CREATE TRIGGER IF NOT EXISTS hotspot_attach_insert AFTER INSERT ON reports
WHEN NEW.verified_at IS NOT NULL AND NEW.duplicate_of IS NULL
  AND NEW.status IN ('verified','assigned','evidence_submitted','completed','closed')
BEGIN
 INSERT INTO hotspot_sites(id,campus,lat,lon,first_seen)
 VALUES('hs-'||CASE WHEN NEW.campus IS NULL THEN 'none' ELSE lower(hex(NEW.campus)) END||'-'||
  CAST(min(17999,max(-18000,(CAST(NEW.lat*200 AS INTEGER)-CASE WHEN NEW.lat*200<CAST(NEW.lat*200 AS INTEGER) THEN 1 ELSE 0 END))) AS INTEGER)||'-'||
  CAST(min(35999,max(-36000,(CAST(NEW.lon*200 AS INTEGER)-CASE WHEN NEW.lon*200<CAST(NEW.lon*200 AS INTEGER) THEN 1 ELSE 0 END))) AS INTEGER),NEW.campus,
  (min(17999,max(-18000,(CAST(NEW.lat*200 AS INTEGER)-CASE WHEN NEW.lat*200<CAST(NEW.lat*200 AS INTEGER) THEN 1 ELSE 0 END)))+0.5)/200.0,
  (min(35999,max(-36000,(CAST(NEW.lon*200 AS INTEGER)-CASE WHEN NEW.lon*200<CAST(NEW.lon*200 AS INTEGER) THEN 1 ELSE 0 END)))+0.5)/200.0,NEW.created)
 ON CONFLICT(id) DO UPDATE SET first_seen=min(first_seen,excluded.first_seen);
 INSERT INTO hotspot_incidents(report_id,site_id,observed_at,verified_at,complete_at)
 VALUES(NEW.id,'hs-'||CASE WHEN NEW.campus IS NULL THEN 'none' ELSE lower(hex(NEW.campus)) END||'-'||
  CAST(min(17999,max(-18000,(CAST(NEW.lat*200 AS INTEGER)-CASE WHEN NEW.lat*200<CAST(NEW.lat*200 AS INTEGER) THEN 1 ELSE 0 END))) AS INTEGER)||'-'||
  CAST(min(35999,max(-36000,(CAST(NEW.lon*200 AS INTEGER)-CASE WHEN NEW.lon*200<CAST(NEW.lon*200 AS INTEGER) THEN 1 ELSE 0 END))) AS INTEGER),NEW.created,NEW.verified_at,NEW.completed)
 ON CONFLICT(report_id) DO UPDATE SET
 site_id=excluded.site_id,observed_at=excluded.observed_at,verified_at=min(verified_at,excluded.verified_at),
 complete_at=CASE WHEN excluded.complete_at IS NULL THEN complete_at
                  WHEN complete_at IS NULL THEN excluded.complete_at
                  ELSE max(complete_at,excluded.complete_at) END;
END;
--> statement-breakpoint
CREATE TRIGGER IF NOT EXISTS hotspot_attach_update AFTER UPDATE OF status,campus,lat,lon,created,verified_at,completed,duplicate_of ON reports
WHEN NEW.verified_at IS NOT NULL AND NEW.duplicate_of IS NULL
  AND NEW.status IN ('verified','assigned','evidence_submitted','completed','closed')
BEGIN
 INSERT INTO hotspot_sites(id,campus,lat,lon,first_seen)
 VALUES('hs-'||CASE WHEN NEW.campus IS NULL THEN 'none' ELSE lower(hex(NEW.campus)) END||'-'||
  CAST(min(17999,max(-18000,(CAST(NEW.lat*200 AS INTEGER)-CASE WHEN NEW.lat*200<CAST(NEW.lat*200 AS INTEGER) THEN 1 ELSE 0 END))) AS INTEGER)||'-'||
  CAST(min(35999,max(-36000,(CAST(NEW.lon*200 AS INTEGER)-CASE WHEN NEW.lon*200<CAST(NEW.lon*200 AS INTEGER) THEN 1 ELSE 0 END))) AS INTEGER),NEW.campus,
  (min(17999,max(-18000,(CAST(NEW.lat*200 AS INTEGER)-CASE WHEN NEW.lat*200<CAST(NEW.lat*200 AS INTEGER) THEN 1 ELSE 0 END)))+0.5)/200.0,
  (min(35999,max(-36000,(CAST(NEW.lon*200 AS INTEGER)-CASE WHEN NEW.lon*200<CAST(NEW.lon*200 AS INTEGER) THEN 1 ELSE 0 END)))+0.5)/200.0,NEW.created)
 ON CONFLICT(id) DO UPDATE SET first_seen=min(first_seen,excluded.first_seen);
 INSERT INTO hotspot_incidents(report_id,site_id,observed_at,verified_at,complete_at)
 VALUES(NEW.id,'hs-'||CASE WHEN NEW.campus IS NULL THEN 'none' ELSE lower(hex(NEW.campus)) END||'-'||
  CAST(min(17999,max(-18000,(CAST(NEW.lat*200 AS INTEGER)-CASE WHEN NEW.lat*200<CAST(NEW.lat*200 AS INTEGER) THEN 1 ELSE 0 END))) AS INTEGER)||'-'||
  CAST(min(35999,max(-36000,(CAST(NEW.lon*200 AS INTEGER)-CASE WHEN NEW.lon*200<CAST(NEW.lon*200 AS INTEGER) THEN 1 ELSE 0 END))) AS INTEGER),NEW.created,NEW.verified_at,NEW.completed)
 ON CONFLICT(report_id) DO UPDATE SET
 site_id=excluded.site_id,observed_at=excluded.observed_at,verified_at=min(verified_at,excluded.verified_at),
 complete_at=CASE WHEN excluded.complete_at IS NULL THEN complete_at
                  WHEN complete_at IS NULL THEN excluded.complete_at
                  ELSE max(complete_at,excluded.complete_at) END;
END;
--> statement-breakpoint
CREATE TRIGGER IF NOT EXISTS hotspot_remove_noncandidate AFTER UPDATE OF status,verified_at,duplicate_of ON reports
WHEN NEW.verified_at IS NULL OR NEW.duplicate_of IS NOT NULL
 OR NEW.status NOT IN ('verified','assigned','evidence_submitted','completed','closed')
BEGIN DELETE FROM hotspot_incidents WHERE report_id=NEW.id; END;
--> statement-breakpoint
CREATE TRIGGER IF NOT EXISTS hotspot_remove_deleted AFTER DELETE ON reports
BEGIN DELETE FROM hotspot_incidents WHERE report_id=OLD.id; END;
--> statement-breakpoint
INSERT INTO hotspot_sites(id,campus,lat,lon,first_seen)
SELECT 'hs-'||CASE WHEN r.campus IS NULL THEN 'none' ELSE lower(hex(r.campus)) END||'-'||
  CAST(min(17999,max(-18000,(CAST(r.lat*200 AS INTEGER)-CASE WHEN r.lat*200<CAST(r.lat*200 AS INTEGER) THEN 1 ELSE 0 END))) AS INTEGER)||'-'||
  CAST(min(35999,max(-36000,(CAST(r.lon*200 AS INTEGER)-CASE WHEN r.lon*200<CAST(r.lon*200 AS INTEGER) THEN 1 ELSE 0 END))) AS INTEGER),r.campus,
  (min(17999,max(-18000,(CAST(r.lat*200 AS INTEGER)-CASE WHEN r.lat*200<CAST(r.lat*200 AS INTEGER) THEN 1 ELSE 0 END)))+0.5)/200.0,
  (min(35999,max(-36000,(CAST(r.lon*200 AS INTEGER)-CASE WHEN r.lon*200<CAST(r.lon*200 AS INTEGER) THEN 1 ELSE 0 END)))+0.5)/200.0,min(r.created)
FROM reports r WHERE r.verified_at IS NOT NULL AND r.duplicate_of IS NULL
  AND r.status IN ('verified','assigned','evidence_submitted','completed','closed') GROUP BY 1,2,3,4
ON CONFLICT(id) DO UPDATE SET first_seen=min(first_seen,excluded.first_seen);
--> statement-breakpoint
INSERT INTO hotspot_incidents(report_id,site_id,observed_at,verified_at,complete_at)
SELECT r.id,'hs-'||CASE WHEN r.campus IS NULL THEN 'none' ELSE lower(hex(r.campus)) END||'-'||
  CAST(min(17999,max(-18000,(CAST(r.lat*200 AS INTEGER)-CASE WHEN r.lat*200<CAST(r.lat*200 AS INTEGER) THEN 1 ELSE 0 END))) AS INTEGER)||'-'||
  CAST(min(35999,max(-36000,(CAST(r.lon*200 AS INTEGER)-CASE WHEN r.lon*200<CAST(r.lon*200 AS INTEGER) THEN 1 ELSE 0 END))) AS INTEGER),r.created,r.verified_at,
 nullif(max(coalesce(r.completed,''),coalesce((SELECT MAX(a.at) FROM activity_log a WHERE a.report_id=r.id AND a.action='complete'),'')),'')
FROM reports r WHERE r.verified_at IS NOT NULL AND r.duplicate_of IS NULL
 AND r.status IN ('verified','assigned','evidence_submitted','completed','closed')
ON CONFLICT(report_id) DO UPDATE SET
 site_id=excluded.site_id,observed_at=excluded.observed_at,verified_at=min(verified_at,excluded.verified_at),
 complete_at=CASE WHEN excluded.complete_at IS NULL THEN complete_at
                  WHEN complete_at IS NULL THEN excluded.complete_at
                  ELSE max(complete_at,excluded.complete_at) END;
