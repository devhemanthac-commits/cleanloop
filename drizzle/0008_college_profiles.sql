CREATE TABLE IF NOT EXISTS auth_college_profiles (
 uid TEXT PRIMARY KEY REFERENCES auth_users(id) ON DELETE CASCADE,
 name TEXT NOT NULL CHECK(length(name) BETWEEN 1 AND 120),
 group_key TEXT NOT NULL CHECK(length(group_key) BETWEEN 1 AND 120)
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS auth_college_profiles_group ON auth_college_profiles(group_key);
