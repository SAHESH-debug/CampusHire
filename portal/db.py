"""Small SQL adapter. Transactions that can allocate slots take one writer lock."""

import json
import sqlite3
from contextlib import contextmanager

from flask import current_app

SCHEMA = """
CREATE TABLE IF NOT EXISTS accounts (
 id TEXT PRIMARY KEY, role TEXT NOT NULL, email TEXT UNIQUE NOT NULL,
 password_hash TEXT, name TEXT NOT NULL, company TEXT NOT NULL, demo INTEGER NOT NULL,
 profile TEXT NOT NULL DEFAULT '{}'
);
CREATE TABLE IF NOT EXISTS jobs (
 id TEXT PRIMARY KEY, owner TEXT NOT NULL REFERENCES accounts(id),
 title TEXT NOT NULL, company TEXT NOT NULL, location TEXT NOT NULL,
 description TEXT NOT NULL, required TEXT NOT NULL, preferred TEXT NOT NULL,
 min_cgpa REAL NOT NULL, max_backlogs INTEGER NOT NULL, duration INTEGER NOT NULL,
 live INTEGER NOT NULL DEFAULT 1, created BIGINT NOT NULL
);
CREATE TABLE IF NOT EXISTS applications (
 id TEXT PRIMARY KEY, job TEXT NOT NULL REFERENCES jobs(id),
 student TEXT NOT NULL REFERENCES accounts(id), created BIGINT NOT NULL,
 snapshot TEXT NOT NULL, report TEXT NOT NULL, status TEXT NOT NULL,
 start_at BIGINT, end_at BIGINT, confirmed INTEGER DEFAULT 0, revision INTEGER DEFAULT 0,
 UNIQUE(job,student)
);
CREATE TABLE IF NOT EXISTS windows (
 id TEXT PRIMARY KEY, owner TEXT NOT NULL REFERENCES accounts(id),
 start_at BIGINT NOT NULL, end_at BIGINT NOT NULL,
 UNIQUE(owner,start_at,end_at)
);
CREATE INDEX IF NOT EXISTS app_job ON applications (job);
CREATE INDEX IF NOT EXISTS app_student ON applications (student);
CREATE INDEX IF NOT EXISTS slot_owner ON windows (owner);
"""


def dump(value):
    return json.dumps(value, ensure_ascii=False, allow_nan=False)


class DB:
    def __init__(self, conn, pg):
        self.conn, self.pg = conn, pg

    def execute(self, sql, *args):
        return self.conn.execute(sql.replace("?", "%s") if self.pg else sql, args)

    def one(self, sql, *args):
        row = self.execute(sql, *args).fetchone()
        return dict(row) if row else None

    def all(self, sql, *args):
        return [dict(r) for r in self.execute(sql, *args).fetchall()]


@contextmanager
def database(write=False):
    path = current_app.config["DATABASE"]
    pg = path.startswith(("postgres://", "postgresql://"))
    if pg:
        import psycopg
        from psycopg.rows import dict_row

        connection = psycopg.connect(path, row_factory=dict_row, connect_timeout=5)
    else:
        connection = sqlite3.connect(path, timeout=15)
        connection.row_factory = sqlite3.Row
        connection.execute("PRAGMA foreign_keys = ON")
    db = DB(connection, pg)
    try:
        if write:
            db.execute("SELECT pg_advisory_xact_lock(737821636)" if pg else "BEGIN IMMEDIATE")
        yield db
        connection.commit()
    except Exception:
        connection.rollback()
        raise
    finally:
        connection.close()


def initialize():
    with database(True) as db:
        for sql in SCHEMA.split(";"):
            if sql.strip():
                db.execute(sql)
        if current_app.config["DEMO"] and not db.one("SELECT id FROM accounts WHERE demo=1"):
            from .sample import seed

            seed(db)
