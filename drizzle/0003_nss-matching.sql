CREATE TABLE IF NOT EXISTS nss_service_areas (
 campus TEXT PRIMARY KEY REFERENCES auth_colleges(id),
 lat REAL NOT NULL CHECK (lat >= -90 AND lat <= 90),
 lon REAL NOT NULL CHECK (lon >= -180 AND lon <= 180),
 radius_km REAL NOT NULL CHECK (radius_km >= 0.1 AND radius_km <= 25),
 active INTEGER NOT NULL CHECK (active IN (0,1)),
 updated_at TEXT NOT NULL
);
