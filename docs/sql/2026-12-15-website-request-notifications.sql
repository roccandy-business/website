-- Add the configurable recipient for website feature/fix request notifications.
-- Apply with:
-- npm run db:apply-sql -- docs/sql/2026-12-15-website-request-notifications.sql

begin;

create table if not exists public.website_request_notification_settings (
  singleton boolean primary key default true check (singleton),
  recipient_email text not null,
  updated_at timestamptz not null default now(),
  updated_by text
);

insert into public.website_request_notification_settings (singleton, recipient_email)
values (true, 'joe.conlin@icloud.com')
on conflict (singleton) do nothing;

alter table public.website_request_notification_settings enable row level security;
revoke all on public.website_request_notification_settings from anon, authenticated;
grant all on public.website_request_notification_settings to service_role;

commit;
