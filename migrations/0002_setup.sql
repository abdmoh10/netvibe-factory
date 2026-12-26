CREATE TABLE workplaces(
 tenant TEXT NOT NULL,branch TEXT NOT NULL,company TEXT NOT NULL,location TEXT NOT NULL,
 owner TEXT NOT NULL,industry TEXT NOT NULL,PRIMARY KEY(tenant,branch),
 UNIQUE(tenant,location));
CREATE UNIQUE INDEX one_start_per_owner ON workplaces(owner) WHERE branch='main';
CREATE TRIGGER create_workplace AFTER INSERT ON workplaces BEGIN
 INSERT INTO sites VALUES(NEW.tenant,NEW.branch,NEW.industry);
 INSERT INTO members VALUES(NEW.owner,NEW.tenant,NEW.branch,'owner');
END;
CREATE TABLE invitations(
 id TEXT PRIMARY KEY,tenant TEXT NOT NULL,branch TEXT NOT NULL,email TEXT NOT NULL,
 role TEXT NOT NULL CHECK(role IN ('store','operator','quality','sales')),
 expires INTEGER NOT NULL,accepted TEXT,
 UNIQUE(tenant,branch,email),FOREIGN KEY(tenant,branch) REFERENCES sites);
CREATE TRIGGER grant_staff AFTER UPDATE OF accepted ON invitations
WHEN OLD.accepted IS NULL AND NEW.accepted IS NOT NULL BEGIN
 INSERT INTO members VALUES(NEW.accepted,NEW.tenant,NEW.branch,NEW.role);
END;
CREATE TRIGGER revoke_staff AFTER DELETE ON invitations WHEN OLD.accepted IS NOT NULL BEGIN
 DELETE FROM members WHERE uid=OLD.accepted AND tenant=OLD.tenant AND branch=OLD.branch AND role=OLD.role AND role!='owner';
END;
