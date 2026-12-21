begin;
alter table public.orders
  add column if not exists po_number text,
  add column if not exists invoice_retry_group uuid[],
  add column if not exists website_paid_total numeric(12,2),
  add column if not exists balance_request uuid,
  add column if not exists balance_invoice_id text,
  add column if not exists balance_invoice_url text,
  add column if not exists balance_payments jsonb not null default '[]'::jsonb,
  add column if not exists balance_confirmation_pending boolean not null default false;
create unique index if not exists orders_balance_invoice_unique on public.orders(balance_invoice_id) where balance_invoice_id is not null;
create or replace function public.preserve_website_payment() returns trigger language plpgsql set search_path = '' as $$
begin
  if old.balance_request is not null and
     (new.total_price is distinct from old.total_price or new.customer_email is distinct from old.customer_email) then
    raise exception 'Resolve the outstanding Square balance invoice before changing price or recipient.';
  end if;
  if old.paid_at is not null and old.payment_provider in ('square','paypal','woocommerce')
    and old.square_invoice_id is null and old.website_paid_total is null and old.total_price is distinct from new.total_price then
    new.website_paid_total := old.total_price;
  end if;
  return new;
end $$;
drop trigger if exists preserve_website_payment on public.orders;
create trigger preserve_website_payment before update on public.orders for each row execute function public.preserve_website_payment();
commit;
