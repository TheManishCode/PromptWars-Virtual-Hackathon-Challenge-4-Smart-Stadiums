create table if not exists zone_occupancy_current (
  zone_id text primary key,
  occupancy_percent numeric(5,2) not null check (occupancy_percent between 0 and 100),
  source text not null,
  observed_at timestamptz not null,
  received_at timestamptz not null default now()
);

create index if not exists zone_occupancy_observed_idx
  on zone_occupancy_current (observed_at desc);
