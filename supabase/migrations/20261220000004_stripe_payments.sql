-- RJ's Marketplace: Stripe Connect payments (SANDBOX / test mode).
--
--   sellers  : email -> Stripe connected account (Standard). PRIVATE (server only).
--   orders   : one row per paid Stripe Checkout Session. PRIVATE (server only).
--   listings : + status ('available' | 'sold') and sold_at. Still public to read.
--
-- Visitors (anon key) can NOT read or write sellers or orders at all, and can not change a
-- listing's status. The website asks "can this listing be bought?" through the function
-- listing_purchasable(), which only answers true/false per listing (no emails, no account ids).
-- Only server code (service role key, never in the browser) writes sellers, orders and status.

-- ============================================================
-- listings: status + sold_at
-- ============================================================
alter table public.listings add column if not exists status text not null default 'available';
alter table public.listings add column if not exists sold_at timestamptz;

do $$
begin
  alter table public.listings
    add constraint listings_status_valid check (status in ('available', 'sold'));
exception when duplicate_object then null;
end $$;

-- New listings always start as available (visitors still cannot send status or sold_at:
-- the column grants from the first migration do not include them).
create or replace function public.listings_before_insert()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.title        := regexp_replace(btrim(new.title), '\s+', ' ', 'g');
  new.description  := nullif(btrim(coalesce(new.description, '')), '');
  new.seller_email := lower(btrim(new.seller_email));
  new.location     := coalesce(nullif(regexp_replace(btrim(coalesce(new.location, '')), '\s+', ' ', 'g'), ''), 'Toledo City, Cebu');
  new.created_at   := now();
  new.updated_at   := now();
  new.status       := 'available';
  new.sold_at      := null;
  return new;
end;
$$;
revoke all on function public.listings_before_insert() from public, anon, authenticated;

-- ============================================================
-- sellers (private)
-- ============================================================
create table if not exists public.sellers (
  id                 uuid         primary key default gen_random_uuid(),
  email              varchar(255) not null unique,
  stripe_account_id  text         not null unique,
  charges_enabled    boolean      not null default false,
  created_at         timestamptz  not null default now(),
  updated_at         timestamptz  not null default now(),

  constraint sellers_email_format check (
    email ~ '^[a-z0-9._%+-]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$' and email not like '%..%'
  ),
  constraint sellers_account_format check (stripe_account_id ~ '^acct_[A-Za-z0-9]+$')
);

comment on table public.sellers is 'Seller email -> Stripe connected account. Server only (no anon access).';

drop trigger if exists sellers_touch_updated_at on public.sellers;
create trigger sellers_touch_updated_at
  before update on public.sellers
  for each row execute function public.touch_updated_at();

-- ============================================================
-- orders (private)
-- ============================================================
create table if not exists public.orders (
  id                 uuid         primary key default gen_random_uuid(),
  listing_id         uuid         references public.listings(id) on delete set null,
  stripe_session_id  text         not null unique,
  stripe_account_id  text         not null,
  amount_total       integer      not null check (amount_total >= 0),   -- minor units (centavos / cents)
  application_fee    integer      not null default 0 check (application_fee >= 0),
  currency           text         not null check (currency ~ '^[a-z]{3}$'),
  buyer_email        varchar(255),
  status             text         not null default 'paid',
  created_at         timestamptz  not null default now()
);

comment on table public.orders is 'Paid Stripe Checkout Sessions. Server only (no anon access).';

create index if not exists orders_listing_idx on public.orders (listing_id);

-- ============================================================
-- Lock sellers + orders: RLS on, no policies, no grants for visitors.
-- ============================================================
alter table public.sellers enable row level security;
alter table public.orders  enable row level security;

revoke all on public.sellers from anon, authenticated;
revoke all on public.orders  from anon, authenticated;

-- The server (service role) needs these. Given explicitly because the project was created
-- without "grant API access to new tables automatically".
grant usage on schema public to service_role;
grant select, insert, update, delete on public.sellers  to service_role;
grant select, insert, update, delete on public.orders   to service_role;
grant select, insert, update          on public.listings to service_role;
grant select, insert                  on public.messages to service_role;

-- ============================================================
-- "Can this listing be bought?" — safe for visitors: only listing id -> true/false.
-- ============================================================
create or replace function public.listing_purchasable(listing_ids uuid[])
returns table (listing_id uuid, purchasable boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select l.id,
         (l.status = 'available'
          and l.price > 0
          and exists (
            select 1 from public.sellers s
            where s.email = lower(l.seller_email) and s.charges_enabled
          )) as purchasable
  from public.listings l
  where l.id = any (listing_ids[1:200]);
$$;

revoke all on function public.listing_purchasable(uuid[]) from public;
grant execute on function public.listing_purchasable(uuid[]) to anon, authenticated, service_role;

-- ============================================================
-- Record a paid order (idempotent) and mark the listing sold, in one step.
-- Returns true only the FIRST time a Stripe session is recorded. Server only.
-- ============================================================
create or replace function public.record_paid_order(
  p_stripe_session_id text,
  p_listing_id        uuid,
  p_stripe_account_id text,
  p_amount_total      integer,
  p_application_fee   integer,
  p_currency          text,
  p_buyer_email       text
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_inserted uuid;
begin
  insert into public.orders
    (listing_id, stripe_session_id, stripe_account_id, amount_total, application_fee, currency, buyer_email, status)
  values
    (p_listing_id, p_stripe_session_id, p_stripe_account_id, p_amount_total, coalesce(p_application_fee, 0),
     lower(p_currency), nullif(lower(btrim(coalesce(p_buyer_email, ''))), ''), 'paid')
  on conflict (stripe_session_id) do nothing
  returning id into v_inserted;

  if v_inserted is null then
    return false; -- already recorded (same webhook delivered twice, or success page + webhook)
  end if;

  update public.listings
  set status = 'sold', sold_at = coalesce(sold_at, now())
  where id = p_listing_id;

  return true;
end;
$$;

revoke all on function public.record_paid_order(text, uuid, text, integer, integer, text, text) from public, anon, authenticated;
grant execute on function public.record_paid_order(text, uuid, text, integer, integer, text, text) to service_role;
