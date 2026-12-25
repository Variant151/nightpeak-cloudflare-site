-- Story views by day and by where the reader came from. Nothing about the reader is stored.
CREATE TABLE IF NOT EXISTS views (day TEXT NOT NULL, id TEXT NOT NULL, source TEXT NOT NULL, n INTEGER NOT NULL DEFAULT 1, PRIMARY KEY (day, id, source)) WITHOUT ROWID;

-- How often each video is played with sound on the site, by day.
CREATE TABLE IF NOT EXISTS plays (day TEXT NOT NULL, key TEXT NOT NULL, n INTEGER NOT NULL DEFAULT 1, PRIMARY KEY (day, key));
