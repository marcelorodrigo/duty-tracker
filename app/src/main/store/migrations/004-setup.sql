-- 004-setup.sql
-- Where the app records what it has done to itself, as opposed to what the engineer did (#504).
--
-- The first row is `setup_completed_at`: the Amsterdam wall clock's minute in which the first-run
-- wizard was finished or skipped. It has to live in the store rather than in a settings file, so that
-- "the wizard has run" and the data it wrote survive or are lost together, and so that resetting the
-- store can clear it in the same transaction.
--
-- The five Java tables are untouched: this table is the app's own bookkeeping, and neither the legacy
-- export nor its import reads or writes it.

CREATE TABLE app_setting (
    key   TEXT PRIMARY KEY,
    value TEXT NOT NULL
);
