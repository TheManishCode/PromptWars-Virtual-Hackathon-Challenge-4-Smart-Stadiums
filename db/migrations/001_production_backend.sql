create table if not exists accounts (
  id text primary key,
  email text not null,
  display_name text not null,
  role text not null check (role in ('volunteer', 'supervisor', 'ops_lead')),
  account_status text not null default 'active' check (account_status in ('active', 'suspended', 'revoked')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists accounts_email_lower_unique on accounts (lower(email));

create table if not exists volunteer_profiles (
  account_id text primary key references accounts(id) on delete cascade,
  volunteer_id text not null unique,
  phone text not null default '',
  languages jsonb not null default '[]'::jsonb,
  verification_status text not null check (verification_status in ('invited', 'verified', 'suspended', 'revoked', 'expired')),
  verification_method text not null default 'organizer_roster',
  verified_at timestamptz,
  updated_at timestamptz not null default now()
);

create table if not exists account_invitations (
  token_hash char(64) primary key,
  email text not null,
  display_name text not null,
  role text not null check (role in ('volunteer', 'supervisor', 'ops_lead')),
  volunteer_id text,
  phone text not null default '',
  languages jsonb not null default '[]'::jsonb,
  expires_at timestamptz not null,
  redeemed_at timestamptz,
  created_at timestamptz not null default now(),
  created_by text
);
create index if not exists account_invitations_expiry_idx on account_invitations (expires_at) where redeemed_at is null;

create table if not exists auth_sessions (
  token_hash char(64) primary key,
  account_id text not null references accounts(id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);
create index if not exists auth_sessions_account_idx on auth_sessions (account_id);
create index if not exists auth_sessions_expiry_idx on auth_sessions (expires_at);

create table if not exists volunteer_tasks (
  id text primary key,
  zone_id text not null,
  title text not null,
  description text not null default '',
  languages_needed jsonb not null default '[]'::jsonb,
  status text not null default 'open' check (status in ('open', 'claimed', 'done')),
  created_by text not null references accounts(id),
  claimed_by text references accounts(id),
  created_at timestamptz not null default now(),
  claimed_at timestamptz,
  completed_at timestamptz,
  version integer not null default 1
);
create index if not exists volunteer_tasks_status_created_idx on volunteer_tasks (status, created_at desc);

create table if not exists ticket_registrations (
  id text primary key,
  name text not null,
  phone text not null,
  seat_details text not null,
  order_ref text not null,
  management_token_hash char(64) not null,
  consented_at timestamptz not null,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
create index if not exists ticket_registrations_order_ref_idx on ticket_registrations (lower(order_ref));

create table if not exists incidents (
  id text primary key,
  zone_id text not null,
  severity text not null check (severity in ('low', 'medium', 'high', 'critical', 'unknown')),
  category text not null,
  summary text not null,
  recommended_action text not null,
  rationale text not null,
  status text not null default 'open' check (status in ('open', 'acknowledged', 'resolved')),
  created_by text references accounts(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists incidents_created_idx on incidents (created_at desc);

create table if not exists advisories (
  id text primary key,
  zone_id text not null,
  severity text not null check (severity in ('notice', 'elevated', 'critical')),
  translations jsonb not null,
  active boolean not null default true,
  created_by text references accounts(id),
  created_at timestamptz not null default now(),
  cleared_at timestamptz
);
create index if not exists advisories_active_created_idx on advisories (active, created_at desc);

create table if not exists audit_events (
  id text primary key,
  actor_account_id text references accounts(id),
  action text not null,
  entity_type text not null,
  entity_id text not null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists audit_events_entity_idx on audit_events (entity_type, entity_id, created_at desc);

create table if not exists api_rate_limits (
  subject_key text primary key,
  window_start timestamptz not null,
  request_count integer not null,
  last_request_at timestamptz not null
);
create index if not exists api_rate_limits_last_request_idx on api_rate_limits (last_request_at);
