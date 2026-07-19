-- 004_venues.sql
-- Canonical venue registry: enrich a never-seen stadium ONCE from external
-- sources (OSM + Zyla + Wikidata), store it permanently, then serve every
-- later occurrence from these tables with zero external calls.
--
-- Identity is deliberately NOT the display name: FIFA calls MetLife Stadium
-- "New York New Jersey Stadium", OSM calls it "MetLife Stadium". Matching goes
-- through venue_external_ids (FIFA/OSM/Wikidata ids) and venue_aliases
-- (normalized names), with a (normalized_name, country) uniqueness backstop so
-- concurrent resolution of the same venue can't create duplicates.

create table if not exists venues (
  id                text primary key,
  canonical_name    text not null,
  normalized_name   text not null,
  fifa_display_name text,
  city              text,
  country_code      text,
  latitude          double precision,
  longitude         double precision,
  capacity          integer,
  opening_year      integer,
  surface           text,
  address           text,
  image_url         text,
  boundary_geojson  jsonb,
  gates             jsonb not null default '[]'::jsonb,
  enrichment_status text not null default 'pending'
                    check (enrichment_status in ('pending', 'partial', 'complete')),
  provenance        jsonb not null default '{}'::jsonb,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  last_enriched_at  timestamptz
);

-- Concurrency backstop: one venue per (normalized name, country). country_code
-- may be null, so coalesce it — otherwise Postgres treats nulls as distinct and
-- two null-country same-name rows would both insert.
create unique index if not exists venues_identity_uk
  on venues (normalized_name, coalesce(country_code, ''));

create index if not exists venues_normalized_name_idx
  on venues (normalized_name);

create table if not exists venue_aliases (
  id               text primary key,
  venue_id         text not null references venues(id) on delete cascade,
  alias            text not null,
  normalized_alias text not null,
  source           text not null,
  created_at       timestamptz not null default now(),
  unique (normalized_alias, venue_id)
);

create index if not exists venue_aliases_lookup_idx
  on venue_aliases (normalized_alias);

create table if not exists venue_external_ids (
  id          text primary key,
  venue_id    text not null references venues(id) on delete cascade,
  provider    text not null,
  external_id text not null,
  created_at  timestamptz not null default now(),
  unique (provider, external_id)
);

create index if not exists venue_external_ids_venue_idx
  on venue_external_ids (venue_id);
