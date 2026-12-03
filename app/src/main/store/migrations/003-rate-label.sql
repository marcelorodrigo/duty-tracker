-- 003-rate-label.sql
-- Puts the correct en dash in the first base rate's label.
--
-- The Java seed (`V2__seed_data.sql`) labels that row "On-call Monday–Saturday"; the app's port of
-- the seed wrote a hyphen, and nothing noticed until the rate table became visible with #490 and its
-- golden fixtures compared the label. `002-seed.sql` carries the correction for a store migrated from
-- now on; this migration repairs a store that already ran the hyphenated version, which an edit to an
-- applied migration cannot reach. The WHERE matches the old spelling exactly, so a fresh store — by
-- then already correct — is left untouched.

UPDATE compensation_rate
   SET label = 'On-call Monday–Saturday'
 WHERE rate_category = 'ONCALL_WEEKDAY_SATURDAY'
   AND label = 'On-call Monday-Saturday';
