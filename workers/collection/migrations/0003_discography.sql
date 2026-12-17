-- One row per artist: their albums and EPs from MusicBrainz, for the discography grid.
-- The page looks them up (MusicBrainz throttles Cloudflare's shared IPs) and stores them
-- here; records point at them through artist_mbid and release_group_mbid.
CREATE TABLE discography (
  id TEXT PRIMARY KEY,          -- MusicBrainz artist id
  name TEXT NOT NULL,           -- MusicBrainz's name for the artist
  groups TEXT NOT NULL,         -- JSON [{ id, title, date, type, sec }], see match.js
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  deleted_at INTEGER
);
CREATE INDEX discography_updated ON discography (updated_at);
CREATE INDEX record_artist_mbid ON record (artist_mbid);
