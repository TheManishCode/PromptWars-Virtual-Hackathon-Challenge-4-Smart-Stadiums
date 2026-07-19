alter table account_invitations
  add constraint account_invitations_created_by_fk
  foreign key (created_by) references accounts(id) on delete set null;

alter table account_invitations
  add constraint account_invitations_role_volunteer_id_check
  check (
    (role = 'volunteer' and volunteer_id is not null)
    or (role in ('supervisor', 'ops_lead') and volunteer_id is null)
  );

create index if not exists account_invitations_created_at_idx
  on account_invitations (created_at desc);
create index if not exists ticket_registrations_expiry_idx
  on ticket_registrations (expires_at);
create index if not exists auth_sessions_account_expiry_idx
  on auth_sessions (account_id, expires_at desc);
create index if not exists audit_events_created_idx
  on audit_events (created_at desc);
