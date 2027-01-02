"""Additive migration shared by PostgreSQL production and disposable test databases."""

DDL = (
    """
CREATE TABLE IF NOT EXISTS supervisors (
 uid TEXT PRIMARY KEY REFERENCES people(id), granted_by TEXT NOT NULL REFERENCES people(id), granted BIGINT NOT NULL
);
CREATE TABLE IF NOT EXISTS op_history (
 id TEXT PRIMARY KEY, target TEXT NOT NULL, actor TEXT NOT NULL REFERENCES people(id), action TEXT NOT NULL, created BIGINT NOT NULL
);
CREATE INDEX IF NOT EXISTS op_history_target ON op_history(target,created);
CREATE TABLE IF NOT EXISTS assets (
 id TEXT PRIMARY KEY, actor TEXT NOT NULL REFERENCES people(id), created BIGINT NOT NULL, details BYTEA NOT NULL
);
CREATE TABLE IF NOT EXISTS tickets (
 id TEXT PRIMARY KEY, actor TEXT NOT NULL REFERENCES people(id), created BIGINT NOT NULL,
 project TEXT REFERENCES folders(id), asset TEXT REFERENCES assets(id), due BIGINT,
 kind TEXT NOT NULL CHECK(kind IN ('loan','advance','expense','income','refund')),
 state TEXT NOT NULL CHECK(state IN ('out','returning','returned','pending','accepted','rejected')),
 details BYTEA NOT NULL, reviewer TEXT REFERENCES people(id), reviewed BIGINT, feedback BYTEA,
 CHECK((kind='loan' AND asset IS NOT NULL AND project IS NULL AND due IS NOT NULL)
 OR (kind<>'loan' AND asset IS NULL AND project IS NOT NULL AND due IS NULL))
);
CREATE INDEX IF NOT EXISTS tickets_user ON tickets(actor,created);
CREATE INDEX IF NOT EXISTS tickets_stock ON tickets(asset,state);
CREATE INDEX IF NOT EXISTS tickets_project ON tickets(project,created);
CREATE TABLE IF NOT EXISTS op_images (
 id TEXT PRIMARY KEY, ticket TEXT NOT NULL REFERENCES tickets(id), created BIGINT NOT NULL,
 phase TEXT NOT NULL, photo BYTEA NOT NULL
);
CREATE INDEX IF NOT EXISTS op_images_ticket ON op_images(ticket,created);
"""
    + """
CREATE TABLE IF NOT EXISTS project_info (
 project TEXT PRIMARY KEY REFERENCES folders(id), profile BYTEA NOT NULL
);
CREATE TABLE IF NOT EXISTS loan_projects (
 ticket TEXT PRIMARY KEY REFERENCES tickets(id), project TEXT NOT NULL REFERENCES folders(id),
 actor TEXT NOT NULL REFERENCES people(id), created BIGINT NOT NULL
);
CREATE INDEX IF NOT EXISTS loans_by_project ON loan_projects(project,ticket);
CREATE TABLE IF NOT EXISTS project_reports (
 id TEXT PRIMARY KEY, project TEXT NOT NULL REFERENCES folders(id), actor TEXT NOT NULL REFERENCES people(id),
 created BIGINT NOT NULL, personal INTEGER NOT NULL, summary BYTEA NOT NULL, snapshot BYTEA NOT NULL
);
CREATE INDEX IF NOT EXISTS reports_by_project ON project_reports(project,created)
"""
)
DDL += """;
CREATE TABLE IF NOT EXISTS notices (
 id TEXT PRIMARY KEY, person TEXT NOT NULL REFERENCES people(id), kind TEXT NOT NULL, created BIGINT NOT NULL,
 seen INTEGER NOT NULL DEFAULT 0, dispatched INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS inbox_by_person ON notices(person,created);
CREATE INDEX IF NOT EXISTS notices_waiting ON notices(dispatched,created);
CREATE TABLE IF NOT EXISTS push_devices (
 id TEXT PRIMARY KEY, person TEXT NOT NULL REFERENCES people(id), session_id TEXT NOT NULL REFERENCES sessions(digest) ON DELETE CASCADE,
 registered BIGINT NOT NULL, subscription BYTEA NOT NULL
);
CREATE INDEX IF NOT EXISTS devices_by_person ON push_devices(person)
"""
DDL += """;
CREATE TABLE IF NOT EXISTS upload_teams (
 actor TEXT NOT NULL REFERENCES people(id), since_ms BIGINT NOT NULL, team TEXT NOT NULL,
 assigned_by TEXT NOT NULL REFERENCES people(id), PRIMARY KEY(actor,since_ms)
);
CREATE INDEX IF NOT EXISTS reports_by_actor ON project_reports(actor,created);
CREATE INDEX IF NOT EXISTS scans_by_actor ON scan_events(actor,created);
CREATE INDEX IF NOT EXISTS project_actions ON op_history(action,created)
"""
