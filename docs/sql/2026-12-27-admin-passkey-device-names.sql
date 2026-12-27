begin;

-- Device names are assigned by an administrator. A synced credential can be
-- used on multiple physical devices, and legacy credentials start unnamed.
alter table public.admin_passkeys
  add column device_name text
  check (char_length(device_name) between 1 and 60);

commit;
