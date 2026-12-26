-- Requests from the Business page, businesses worth approaching, and the company checklist.
-- Kept in its own database because it holds people's contact details.
CREATE TABLE IF NOT EXISTS leads (
  id TEXT PRIMARY KEY,
  origin TEXT NOT NULL,                 -- website, prospect or manual
  status TEXT NOT NULL DEFAULT 'new',
  priority INTEGER NOT NULL DEFAULT 2,  -- 1 first, 2 normal, 3 later
  business TEXT NOT NULL DEFAULT '', person TEXT NOT NULL DEFAULT '', email TEXT NOT NULL DEFAULT '', phone TEXT NOT NULL DEFAULT '',
  website TEXT NOT NULL DEFAULT '', town TEXT NOT NULL DEFAULT '', state TEXT NOT NULL DEFAULT '', industry TEXT NOT NULL DEFAULT '',
  idea TEXT NOT NULL DEFAULT '',        -- what to pitch
  seen TEXT NOT NULL DEFAULT '',        -- what was noticed about their site
  message TEXT NOT NULL DEFAULT '', needs TEXT NOT NULL DEFAULT '', budget TEXT NOT NULL DEFAULT '', timing TEXT NOT NULL DEFAULT '',
  value INTEGER NOT NULL DEFAULT 0, next TEXT NOT NULL DEFAULT '', follow TEXT NOT NULL DEFAULT '',
  checked TEXT NOT NULL DEFAULT '',     -- the last website check, as JSON
  created TEXT NOT NULL, updated TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS leads_created ON leads (origin, created);
CREATE TABLE IF NOT EXISTS lead_events (id INTEGER PRIMARY KEY AUTOINCREMENT, lead TEXT NOT NULL, at TEXT NOT NULL, kind TEXT NOT NULL, words TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS events_lead ON lead_events (lead, at);
CREATE TABLE IF NOT EXISTS setup (id TEXT PRIMARY KEY, place INTEGER NOT NULL, title TEXT NOT NULL, detail TEXT NOT NULL DEFAULT '', cost TEXT NOT NULL DEFAULT '', url TEXT NOT NULL DEFAULT '', note TEXT NOT NULL DEFAULT '', done TEXT NOT NULL DEFAULT '');
