-- 001-schema.sql
-- The Java schema (`V1__create_schema.sql`) plus its `V3` column, ported to SQLite.
--
-- Every value Postgres typed as DECIMAL, NUMERIC, DATE, TIME or TIMESTAMP is TEXT in this database,
-- in one agreed format: money and percentages as exact decimals at their stored scale ('0.06700'),
-- times 'HH:MM:SS', dates 'YYYY-MM-DD', timestamps Europe/Amsterdam wall-clock 'YYYY-MM-DDTHH:MM'.
-- There is no REAL column and no datetime column, so nothing can round a percentage or shift an
-- instant by the machine's time zone.
--
-- `created_at` has no DEFAULT. The Java column defaulted to now(), which in Postgres was the
-- server's clock in the business time zone; SQLite's now() is UTC, so a DEFAULT here would store
-- a different instant than the column means. The caller writes the clock's value instead.

CREATE TABLE engineer_profile (
    id                           INTEGER PRIMARY KEY,
    working_days                 TEXT NOT NULL,
    work_start_time              TEXT NOT NULL,
    work_end_time                TEXT NOT NULL,
    hourly_rate                  TEXT NOT NULL DEFAULT '1.00',
    standby_weekday_saturday_pct TEXT NOT NULL DEFAULT '0.06700',
    standby_sunday_holiday_pct   TEXT NOT NULL DEFAULT '0.08400',
    calendar_feed_url            TEXT,
    created_at                   TEXT NOT NULL
);

CREATE TABLE compensation_rate (
    id                INTEGER PRIMARY KEY,
    rate_category     TEXT NOT NULL CHECK (rate_category IN
                      ('ONCALL_WEEKDAY_SATURDAY','ONCALL_SUNDAY_HOLIDAY','OVERTIME_BASE','OVERTIME_ALLOWANCE')),
    overtime_day_type TEXT CHECK (overtime_day_type IN ('WEEKDAY', 'SATURDAY', 'SUNDAY_HOLIDAY')),
    label             TEXT NOT NULL,
    time_from         TEXT,
    time_to           TEXT,
    percentage        TEXT NOT NULL
);

-- The Java table had `UNIQUE NULLS NOT DISTINCT (rate_category, overtime_day_type, time_from,
-- time_to)`. SQLite compares NULLs as distinct, so a plain unique index would accept a second copy
-- of a base rate (both rows NULL in the time columns). Folding NULL to '' reproduces the Postgres
-- behaviour, and '' is not a legal value for any of these columns, so it cannot collide with one.
CREATE UNIQUE INDEX uq_compensation_rate ON compensation_rate (
    rate_category,
    COALESCE(overtime_day_type, ''),
    COALESCE(time_from, ''),
    COALESCE(time_to, '')
);

CREATE TABLE on_call_period (
    id              INTEGER PRIMARY KEY,
    start_date_time TEXT NOT NULL,
    end_date_time   TEXT NOT NULL,
    created_at      TEXT NOT NULL
);

CREATE TABLE holiday (
    id                INTEGER PRIMARY KEY,
    on_call_period_id INTEGER NOT NULL REFERENCES on_call_period (id) ON DELETE CASCADE,
    name              TEXT NOT NULL,
    date              TEXT NOT NULL,
    UNIQUE (on_call_period_id, date)
);

CREATE TABLE incident (
    id                INTEGER PRIMARY KEY,
    on_call_period_id INTEGER NOT NULL REFERENCES on_call_period (id) ON DELETE CASCADE,
    name              TEXT NOT NULL,
    start_date_time   TEXT NOT NULL,
    end_date_time     TEXT NOT NULL,
    created_at        TEXT NOT NULL
);
