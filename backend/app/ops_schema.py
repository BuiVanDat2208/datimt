"""Additive migration shared by PostgreSQL production and disposable test databases."""

DDL = """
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
CREATE INDEX IF NOT EXISTS op_images_ticket ON op_images(ticket,created)
"""
