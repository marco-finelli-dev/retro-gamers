-- AUTH-ANTI-BOT-01: proposed additive migration, NOT applied automatically.
-- Apply only after review. No backfill: never send registration emails for old accounts.
begin;
create table public.auth_registration_notifications (
  user_id uuid primary key references auth.users(id) on delete cascade,
  state text not null default 'pending' check (state in ('pending','sending','sent','failed')),
  created_at timestamptz not null default now(),
  claimed_at timestamptz,
  completed_at timestamptz
);
alter table public.auth_registration_notifications enable row level security;
revoke all on public.auth_registration_notifications from public, anon, authenticated;
grant select, insert, update on public.auth_registration_notifications to service_role;
-- No client policies. The service role is the sole writer/reader.
notify pgrst, 'reload schema';
commit;

-- Pending means the user has not yet completed a confirmed login.
-- Sending/failed rows must NEVER be reset blindly: reconcile with the mail
-- provider first. This deliberately guarantees at-most-once dispatch, not
-- guaranteed delivery across process crashes/provider timeouts.
-- Rollback: disable AUTH_REGISTRATION_NOTIFICATIONS_ENABLED. Retain this ledger.
