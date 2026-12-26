CREATE TABLE sites(
 tenant TEXT NOT NULL, branch TEXT NOT NULL,
 industry TEXT NOT NULL CHECK(industry IN ('mill','bakery','dairy')),
 PRIMARY KEY(tenant,branch));
CREATE TABLE members(
 uid TEXT NOT NULL,tenant TEXT NOT NULL, branch TEXT NOT NULL,
 role TEXT NOT NULL CHECK(role IN ('owner','operator','quality','store','sales')),
 PRIMARY KEY(uid,tenant,branch), FOREIGN KEY(tenant,branch) REFERENCES sites);
CREATE TABLE journal(
 tenant TEXT NOT NULL, branch TEXT NOT NULL, seq INTEGER NOT NULL,
 id TEXT NOT NULL, actor TEXT NOT NULL, time TEXT NOT NULL, payload TEXT NOT NULL,
 PRIMARY KEY(tenant,branch,seq), UNIQUE(tenant,branch,id),
 FOREIGN KEY(tenant,branch) REFERENCES sites);
