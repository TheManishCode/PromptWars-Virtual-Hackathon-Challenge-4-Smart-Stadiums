-- 005_venue_schema_cleanup.sql
-- Remove redundant indexes identified during the Session 1 audit.
-- venues_normalized_name_idx is covered by the leading column of
-- venues_identity_uk (normalized_name, coalesce(country_code, '')).
-- venue_aliases_lookup_idx is covered by the unique constraint
-- (normalized_alias, venue_id) which automatically creates a composite
-- B-tree index that Postgres can use for normalized_alias lookups.

drop index if exists venues_normalized_name_idx;
drop index if exists venue_aliases_lookup_idx;
