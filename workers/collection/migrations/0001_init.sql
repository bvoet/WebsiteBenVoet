-- Collection: Ben's gear (with maintenance and known problems) and records (vinyl and CD).
-- Every row has a client-made id (UUID), updated_at (ms) and a deleted_at tombstone,
-- so the iPhone app can sync later by asking for rows changed since its last sync.

CREATE TABLE gear (
  id TEXT PRIMARY KEY,
  category TEXT NOT NULL,          -- guitar bass amp effects synth other
  make TEXT NOT NULL,
  model TEXT NOT NULL,
  year INTEGER,
  serial TEXT,
  finish TEXT,
  strings TEXT,                    -- brand and gauge on it now
  tuning TEXT,
  notes TEXT,
  is_public INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  deleted_at INTEGER
);

CREATE TABLE maintenance (
  id TEXT PRIMARY KEY,
  gear_id TEXT NOT NULL,
  date TEXT NOT NULL,              -- YYYY-MM-DD
  type TEXT NOT NULL,              -- strings setup cleaning frets electronics tubes repair other
  notes TEXT,
  cost REAL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  deleted_at INTEGER
);

CREATE TABLE issue (
  id TEXT PRIMARY KEY,
  gear_id TEXT NOT NULL,
  title TEXT NOT NULL,
  notes TEXT,
  severity TEXT NOT NULL,          -- low medium high
  status TEXT NOT NULL,            -- open resolved
  opened TEXT,                     -- YYYY-MM-DD
  resolved TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  deleted_at INTEGER
);

-- One row per copy you own. The same album on vinyl and CD is two rows.
-- The MusicBrainz ids stay empty until the discography view (phase 3) fills them.
CREATE TABLE record (
  id TEXT PRIMARY KEY,
  artist TEXT NOT NULL,
  title TEXT NOT NULL,
  format TEXT NOT NULL,            -- vinyl cd
  year INTEGER,                    -- original release
  pressing_year INTEGER,
  label TEXT,
  catno TEXT,
  barcode TEXT,
  genre TEXT,
  condition TEXT,                  -- Goldmine grade: M NM VG+ VG G+ G F P
  notes TEXT,
  artist_mbid TEXT,
  release_group_mbid TEXT,
  discogs_id INTEGER,
  is_public INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  deleted_at INTEGER
);

CREATE TABLE session (
  token_hash TEXT PRIMARY KEY,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);

-- Failed sign-ins per IP, to slow down password guessing.
CREATE TABLE login_fail (
  ip TEXT PRIMARY KEY,
  count INTEGER NOT NULL,
  since INTEGER NOT NULL
);

CREATE INDEX gear_updated ON gear (updated_at);
CREATE INDEX maintenance_updated ON maintenance (updated_at);
CREATE INDEX maintenance_gear ON maintenance (gear_id);
CREATE INDEX issue_updated ON issue (updated_at);
CREATE INDEX issue_gear ON issue (gear_id);
CREATE INDEX record_updated ON record (updated_at);
CREATE INDEX record_artist ON record (artist);
