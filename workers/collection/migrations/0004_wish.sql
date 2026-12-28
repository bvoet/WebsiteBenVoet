-- The wishlist: records Ben doesn't have yet. Not a flag on record, so a wish never counts as
-- owned (the app, the gaps on the shelf, the numbers, the Discogs import).
CREATE TABLE wish (
  id TEXT PRIMARY KEY,
  artist TEXT NOT NULL,
  title TEXT NOT NULL,
  year INTEGER,                 -- original release
  genre TEXT,
  notes TEXT,                   -- which pressing, what to pay; private
  artist_mbid TEXT,
  release_group_mbid TEXT,
  is_public INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  deleted_at INTEGER
);
CREATE INDEX wish_updated ON wish (updated_at);
