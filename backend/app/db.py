"""One database per team. Files remain in the same transaction as their metadata."""

import os
import sqlite3
from contextlib import contextmanager
from pathlib import Path
from time import monotonic

from . import ops_schema

DDL = (
    """
CREATE TABLE IF NOT EXISTS people (
 id TEXT PRIMARY KEY, account TEXT UNIQUE NOT NULL, name TEXT NOT NULL,
 pwd TEXT NOT NULL, role TEXT NOT NULL CHECK(role IN ('admin','member')),
 enabled INTEGER NOT NULL DEFAULT 1, reset INTEGER NOT NULL DEFAULT 0
);
CREATE UNIQUE INDEX IF NOT EXISTS one_admin ON people(role) WHERE role='admin';
CREATE TABLE IF NOT EXISTS sessions (
 digest TEXT PRIMARY KEY, uid TEXT REFERENCES people(id) ON DELETE CASCADE, expires BIGINT NOT NULL
);
CREATE TABLE IF NOT EXISTS limits (
 bucket TEXT PRIMARY KEY, hits INTEGER NOT NULL, until_ts BIGINT NOT NULL
);
CREATE TABLE IF NOT EXISTS documents (
 id TEXT PRIMARY KEY, title TEXT NOT NULL, owner TEXT REFERENCES people(id), filename TEXT NOT NULL,
 original BYTEA NOT NULL, layout TEXT NOT NULL, entries TEXT NOT NULL DEFAULT '{}',
 rev INTEGER NOT NULL DEFAULT 1, closed INTEGER DEFAULT 0,
 modified BIGINT NOT NULL, editor TEXT REFERENCES people(id)
);
CREATE TABLE IF NOT EXISTS grants_doc (
 doc TEXT REFERENCES documents(id) ON DELETE CASCADE, uid TEXT REFERENCES people(id),
 permission TEXT NOT NULL CHECK(permission IN ('edit','view')), PRIMARY KEY(doc,uid)
);
CREATE TABLE IF NOT EXISTS history (
 id TEXT PRIMARY KEY, doc TEXT REFERENCES documents(id) ON DELETE CASCADE,
 actor TEXT REFERENCES people(id), action TEXT NOT NULL, created BIGINT NOT NULL,
 rev INTEGER NOT NULL, changes TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS history_rev ON history(doc,rev);
CREATE TABLE IF NOT EXISTS config (k TEXT PRIMARY KEY, v TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS folders (
 id TEXT PRIMARY KEY, name TEXT NOT NULL, owner TEXT NOT NULL REFERENCES people(id), created BIGINT NOT NULL,
 UNIQUE(owner,name)
);
CREATE TABLE IF NOT EXISTS folder_members (
 folder TEXT REFERENCES folders(id), uid TEXT REFERENCES people(id), permission TEXT NOT NULL CHECK(permission IN ('view','edit')), PRIMARY KEY(folder,uid)
);
CREATE TABLE IF NOT EXISTS document_folder (
 doc TEXT PRIMARY KEY REFERENCES documents(id), folder TEXT NOT NULL REFERENCES folders(id)
);
CREATE TABLE IF NOT EXISTS scan_events (
 id TEXT PRIMARY KEY, doc TEXT NOT NULL REFERENCES documents(id), actor TEXT NOT NULL REFERENCES people(id),
 created BIGINT NOT NULL, kind TEXT NOT NULL, page_no INTEGER NOT NULL, outcome TEXT NOT NULL, proposed INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS scan_reviews (
 event TEXT PRIMARY KEY REFERENCES scan_events(id) ON DELETE CASCADE,
 photo BYTEA, proposal TEXT NOT NULL, applied TEXT, revision INTEGER
);
CREATE INDEX IF NOT EXISTS scans_by_doc ON scan_events(doc,created);
CREATE INDEX IF NOT EXISTS docs_in_folder ON document_folder(folder);
CREATE TABLE IF NOT EXISTS fault_reports (
 id TEXT PRIMARY KEY, doc TEXT NOT NULL REFERENCES documents(id), actor TEXT NOT NULL REFERENCES people(id),
 created BIGINT NOT NULL, page_no INTEGER NOT NULL, sheet_name TEXT NOT NULL, line_no INTEGER NOT NULL,
 machine TEXT NOT NULL, note TEXT NOT NULL, photo BYTEA NOT NULL
);
CREATE INDEX IF NOT EXISTS fault_doc_time ON fault_reports(doc,created);
CREATE TABLE IF NOT EXISTS attendance (
 id TEXT PRIMARY KEY, actor TEXT NOT NULL REFERENCES people(id), created BIGINT NOT NULL,
 action TEXT NOT NULL, site TEXT NOT NULL, lat DOUBLE PRECISION NOT NULL, lng DOUBLE PRECISION NOT NULL, accuracy DOUBLE PRECISION NOT NULL,
 photo BYTEA NOT NULL, ai_count INTEGER, ai_note TEXT NOT NULL, state TEXT NOT NULL DEFAULT 'draft',
 members TEXT NOT NULL DEFAULT '[]', note TEXT NOT NULL DEFAULT '', submitted BIGINT,
 reviewer TEXT REFERENCES people(id), reviewed BIGINT, decision TEXT NOT NULL DEFAULT ''
);
CREATE TABLE IF NOT EXISTS attendance_context (
 attendance_id TEXT PRIMARY KEY REFERENCES attendance(id) ON DELETE CASCADE, details TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS attendance_time ON attendance(state,created);
CREATE INDEX IF NOT EXISTS attendance_actor ON attendance(actor,created);
"""
    + ops_schema.DDL
)


class Tx:
    def __init__(self, conn, pg):
        self.conn, self.pg = conn, pg

    def run(self, sql, params=()):
        return self.conn.execute(sql.replace("?", "%s") if self.pg else sql, params)

    def one(self, sql, params=(), lock=False):
        suffix = " FOR UPDATE" if lock and self.pg else ""
        row = self.run(sql + suffix, params).fetchone()
        return dict(row) if row else None

    def all(self, sql, params=()):
        return [dict(row) for row in self.run(sql, params).fetchall()]


class Database:
    def __init__(self):
        self.url = os.getenv("DATABASE_URL")
        self.pool = None
        if self.url:
            from psycopg.rows import dict_row
            from psycopg_pool import ConnectionPool

            def check_idle(conn):
                last = getattr(conn, "_datimt_used", None)
                if last is not None and monotonic() - last >= 20:
                    ConnectionPool.check_connection(conn)

            self.pool = ConnectionPool(
                self.url,
                min_size=0,
                max_size=5,
                max_idle=60,
                check=check_idle,
                timeout=15,
                kwargs={"row_factory": dict_row, "prepare_threshold": None},
                open=True,
            )
        else:
            if os.getenv("REQUIRE_POSTGRES") or os.getenv("RENDER"):
                raise RuntimeError(
                    "Thiếu DATABASE_URL. Dừng để tránh lưu dữ liệu lên đĩa tạm."
                )
            self.path = Path(os.getenv("DATIMT_DATA", "data")).resolve()
            self.path.mkdir(mode=0o700, parents=True, exist_ok=True)
            self.path = self.path / "datimt.db"
            with sqlite3.connect(self.path) as c:
                c.execute("PRAGMA journal_mode=WAL")
            c.close()
        try:
            self.validate()
        except Exception:
            self.close()
            raise

    def validate(self):
        with self.tx(True) as tx:
            if self.pool:
                # A provisioned production role needs DML only. Refuse incomplete schemas.
                if not tx.one(
                    "SELECT has_schema_privilege(current_schema(), 'CREATE') AS allowed"
                )["allowed"]:
                    # Validate all relations in a single round trip, without reading team data.
                    tables = (
                        "notices",
                        "upload_teams",
                        "push_devices",
                        "supervisors",
                        "op_history",
                        "tickets",
                        "assets",
                        "op_images",
                        "project_info",
                        "loan_projects",
                        "project_reports",
                        "people",
                        "sessions",
                        "limits",
                        "documents",
                        "grants_doc",
                        "history",
                        "scan_reviews",
                        "fault_reports",
                        "attendance",
                        "attendance_context",
                        "folders",
                        "folder_members",
                        "document_folder",
                        "scan_events",
                        "config",
                    )
                    tx.run(
                        " UNION ALL ".join(
                            f"SELECT 1 FROM {name} WHERE FALSE" for name in tables
                        )
                    )
                    return
                tx.run("SELECT pg_advisory_xact_lock(18340827)")
            for statement in DDL.split(";"):
                if statement.strip():
                    tx.run(statement)

    @contextmanager
    def tx(self, write=False):
        if self.pool:
            with self.pool.connection() as c:
                try:
                    yield Tx(c, True)
                finally:
                    c._datimt_used = monotonic()
        else:
            c = sqlite3.connect(self.path, timeout=12)
            c.row_factory = sqlite3.Row
            try:
                c.execute("PRAGMA foreign_keys=ON")
                c.execute("BEGIN IMMEDIATE" if write else "BEGIN")
                with c:
                    yield Tx(c, False)
            finally:
                c.close()

    def close(self):
        if self.pool:
            self.pool.close()
