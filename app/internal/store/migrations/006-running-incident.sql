-- 006-running-incident.sql
-- A running incident has no end yet: end_date_time is NULL until the user stops it.
-- SQLite cannot drop NOT NULL in place, so the table is rebuilt with the same rows and cascade.
CREATE TABLE incident_new (
    id                INTEGER PRIMARY KEY,
    on_call_period_id INTEGER NOT NULL REFERENCES on_call_period (id) ON DELETE CASCADE,
    name              TEXT NOT NULL,
    start_date_time   TEXT NOT NULL,
    end_date_time     TEXT,
    created_at        TEXT NOT NULL
);

INSERT INTO incident_new (id, on_call_period_id, name, start_date_time, end_date_time, created_at)
SELECT id, on_call_period_id, name, start_date_time, end_date_time, created_at FROM incident;

DROP TABLE incident;

ALTER TABLE incident_new RENAME TO incident;

-- At most one incident can be running at a time.
CREATE UNIQUE INDEX uq_incident_running ON incident ((1)) WHERE end_date_time IS NULL;
