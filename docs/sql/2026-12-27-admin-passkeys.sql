-- Apply once in the intended project after a backup and staging rehearsal.
begin;
alter table public.admin_users add column auth_version uuid not null default gen_random_uuid();

create function public.rotate_admin_auth_version() returns trigger language plpgsql
set search_path = '' as $$
begin
  if (new.password_hash, new.role, new.email, new.is_active) is distinct from
     (old.password_hash, old.role, old.email, old.is_active) then
    new.auth_version := gen_random_uuid();
  end if;
  return new;
end $$;
create trigger rotate_admin_auth_version before update on public.admin_users
for each row execute function public.rotate_admin_auth_version();

create table public.admin_passkeys (
  credential_id text primary key,
  user_id uuid not null references public.admin_users(id) on delete cascade,
  public_key text not null,
  counter bigint not null check (counter >= 0),
  created_at timestamptz not null default now(),
  last_used_at timestamptz
);
create index admin_passkeys_by_user on public.admin_passkeys(user_id);
create table public.admin_passkey_invites (
  user_id uuid primary key references public.admin_users(id) on delete cascade,
  auth_version uuid not null,
  code uuid not null default gen_random_uuid(),
  expires_at timestamptz not null default now() + interval '10 minutes'
);
create table public.admin_passkey_challenges (
  user_id uuid not null references public.admin_users(id) on delete cascade,
  purpose text not null check (purpose in ('register','login')),
  auth_version uuid not null,
  challenge text not null,
  expires_at timestamptz not null,
  primary key (user_id, purpose)
);

alter table public.admin_passkeys enable row level security;
alter table public.admin_passkey_invites enable row level security;
alter table public.admin_passkey_challenges enable row level security;
revoke all on public.admin_passkeys, public.admin_passkey_invites, public.admin_passkey_challenges
  from public, anon, authenticated;
grant select, insert, update, delete on public.admin_passkeys, public.admin_passkey_invites,
  public.admin_passkey_challenges to service_role;
-- Keep the one-time code out of PostgREST URLs.
create function public.consume_admin_passkey_invite(p_user_id uuid, p_version uuid, p_code uuid)
returns boolean language sql security invoker set search_path = '' as $$
  with used as (
    delete from public.admin_passkey_invites
    where user_id = p_user_id and auth_version = p_version and code = p_code and expires_at > now()
    returning user_id
  )
  select exists(select from used)
$$;
revoke execute on function public.consume_admin_passkey_invite(uuid, uuid, uuid)
  from public, anon, authenticated;
grant execute on function public.consume_admin_passkey_invite(uuid, uuid, uuid) to service_role;
commit;
