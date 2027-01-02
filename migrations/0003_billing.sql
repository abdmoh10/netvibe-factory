CREATE TABLE reviewers(uid TEXT PRIMARY KEY);
CREATE TABLE offers(id TEXT PRIMARY KEY,name TEXT NOT NULL,months INTEGER NOT NULL CHECK(months>0),cents INTEGER NOT NULL CHECK(cents>0),active INTEGER NOT NULL DEFAULT 1);
CREATE TABLE transfers(
 id TEXT PRIMARY KEY,tenant TEXT NOT NULL,owner TEXT NOT NULL,plan TEXT NOT NULL,
 months INTEGER NOT NULL,cents INTEGER NOT NULL,method TEXT NOT NULL,reference TEXT NOT NULL,
 status TEXT NOT NULL DEFAULT 'pending',submitted TEXT NOT NULL,reviewer TEXT,reviewed TEXT,until_day TEXT);
CREATE UNIQUE INDEX active_reference ON transfers(method,reference) WHERE status!='rejected';
CREATE UNIQUE INDEX one_pending ON transfers(tenant) WHERE status='pending';
