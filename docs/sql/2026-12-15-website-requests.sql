-- Add the private admin request board and its optional screenshots.
-- Apply with:
-- npm run db:apply-sql -- docs/sql/2026-12-15-website-requests.sql

begin;

create table if not exists public.website_requests (
  id uuid primary key default gen_random_uuid(),
  request_type text not null check (request_type in ('feature', 'fix')),
  status text not null default 'open' check (status in ('open', 'in-progress', 'done')),
  title text not null,
  details text not null default '',
  screenshot_path text,
  created_by_name text,
  created_by_email text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists website_requests_status_updated_at_idx
  on public.website_requests (status, updated_at desc);

alter table public.website_requests enable row level security;
revoke all on public.website_requests from anon, authenticated;
grant all on public.website_requests to service_role;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'website-request-screenshots',
  'website-request-screenshots',
  false,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
set public = false,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

commit;
