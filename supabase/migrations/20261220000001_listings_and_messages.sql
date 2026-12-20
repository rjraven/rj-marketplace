-- RJ's Marketplace: listings + messages, with Row Level Security.
--
--   listings : anyone can READ and ADD (with checks). Nobody can edit or delete.
--   messages : anyone can ADD. Nobody can READ, edit or delete them through the API
--              (buyer emails stay private). seller_email is copied from the listing
--              by a trigger, so the browser can never choose where a message goes.

-- The API roles may use the public schema (only the grants below decide what they can do).
-- Needed when "Grant API access to new tables automatically" was left off for the project.
grant usage on schema public to anon, authenticated;

-- ============================================================
-- listings
-- ============================================================
create table if not exists public.listings (
  id            uuid          primary key default gen_random_uuid(),
  title         varchar(255)  not null,
  description   text,
  price         numeric(10,2) not null check (price >= 0),
  category      varchar(100)  not null,
  seller_email  varchar(255)  not null,
  image_url     text,
  location      varchar(255)  default 'Toledo City, Cebu',
  created_at    timestamptz   default now(),
  updated_at    timestamptz   default now(),

  constraint listings_title_not_blank   check (char_length(btrim(title)) >= 1),
  constraint listings_description_size  check (description is null or char_length(description) <= 5000),
  constraint listings_category_valid    check (category in (
    'Vehicles', 'Property Rentals', 'Apparel', 'Electronics', 'Entertainment', 'Family',
    'Free Stuff', 'Garden & Outdoor', 'Hobbies', 'Home Goods', 'Home Improvement',
    'Musical Instruments', 'Office Supplies', 'Pet Supplies', 'Sporting Goods', 'Toys & Games'
  )),
  constraint listings_seller_email_format check (
    seller_email ~ '^[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}$'
    and seller_email not like '%..%'
  ),
  constraint listings_image_url_https   check (image_url is null or image_url ~ '^https://[^[:space:]<>"]+$')
);

comment on table public.listings is 'Marketplace listings. Public read + insert, no update/delete.';

create index if not exists listings_created_at_idx on public.listings (created_at desc);
create index if not exists listings_category_idx   on public.listings (category, created_at desc);

-- Tidy every new listing and set the times on the server (visitors cannot fake them).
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
  return new;
end;
$$;

drop trigger if exists listings_before_insert on public.listings;
create trigger listings_before_insert
  before insert on public.listings
  for each row execute function public.listings_before_insert();

-- Keep updated_at right if the owner ever edits a row in the dashboard.
create or replace function public.touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists listings_touch_updated_at on public.listings;
create trigger listings_touch_updated_at
  before update on public.listings
  for each row execute function public.touch_updated_at();

alter table public.listings enable row level security;

drop policy if exists "Anyone can read listings" on public.listings;
create policy "Anyone can read listings"
  on public.listings for select
  to anon, authenticated
  using (true);

drop policy if exists "Anyone can add a listing" on public.listings;
create policy "Anyone can add a listing"
  on public.listings for insert
  to anon, authenticated
  with check (
    price >= 0
    and char_length(btrim(title)) between 3 and 255
    and seller_email ~ '^[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}$'
    -- Photos must come from this app's own bucket.
    and (image_url is null
         or image_url ~ '^https://[a-z0-9-]+\.supabase\.co/storage/v1/object/public/listing-images/listings/[A-Za-z0-9._-]+$')
  );

-- No UPDATE/DELETE policies = nobody can change listings. Belt and braces: remove the permissions too.
revoke all on public.listings from anon, authenticated;
grant select on public.listings to anon, authenticated;
-- Visitors may only fill these columns (not id, created_at, updated_at).
grant insert (title, description, price, category, seller_email, image_url, location)
  on public.listings to anon, authenticated;

-- ============================================================
-- messages
-- ============================================================
create table if not exists public.messages (
  id            uuid         primary key default gen_random_uuid(),
  listing_id    uuid         not null references public.listings(id) on delete cascade,
  buyer_email   varchar(255) not null,
  seller_email  varchar(255) not null,
  message       text         not null,
  created_at    timestamptz  default now(),

  constraint messages_message_length check (char_length(message) between 1 and 1000 and char_length(btrim(message)) >= 1),
  constraint messages_buyer_email_format check (
    buyer_email ~ '^[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}$'
    and buyer_email not like '%..%'
  )
);

comment on table public.messages is 'Buyer -> seller messages. Insert only from the API; nobody can read them with the anon key.';

create index if not exists messages_rate_idx on public.messages (listing_id, buyer_email, created_at desc);

-- Runs before every new message:
--   1. copies seller_email from the listing (the browser cannot choose it),
--   2. tidies the text and sets the time on the server,
--   3. rate limit: the same buyer may send at most 3 messages about one listing in 10 minutes.
-- SECURITY DEFINER so it can count messages, which visitors themselves can never read.
create or replace function public.messages_before_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_seller varchar(255);
  v_recent integer;
begin
  select l.seller_email into v_seller from public.listings l where l.id = new.listing_id;
  if v_seller is null then
    raise exception 'This listing does not exist.' using errcode = '23503';
  end if;

  new.seller_email := v_seller;
  new.buyer_email  := lower(btrim(new.buyer_email));
  new.message      := btrim(new.message);
  new.created_at   := now();

  -- One buyer + listing at a time, so two fast requests cannot both slip through.
  perform pg_advisory_xact_lock(hashtextextended(new.buyer_email || '|' || new.listing_id::text, 0));
  select count(*) into v_recent
  from public.messages m
  where m.listing_id = new.listing_id
    and m.buyer_email = new.buyer_email
    and m.created_at > now() - interval '10 minutes';
  if v_recent >= 3 then
    -- PTxyz codes become HTTP status xyz in the Supabase API (here: 429 Too Many Requests).
    raise exception 'Too many messages. Please wait a few minutes before sending more.' using errcode = 'PT429';
  end if;

  return new;
end;
$$;

revoke all on function public.messages_before_insert() from public, anon, authenticated;

drop trigger if exists messages_before_insert on public.messages;
create trigger messages_before_insert
  before insert on public.messages
  for each row execute function public.messages_before_insert();

alter table public.messages enable row level security;

drop policy if exists "Anyone can send a message" on public.messages;
create policy "Anyone can send a message"
  on public.messages for insert
  to anon, authenticated
  with check (char_length(btrim(message)) between 1 and 1000);

-- No SELECT, UPDATE or DELETE policies: messages cannot be read or changed with the public key.
revoke all on public.messages from anon, authenticated;
-- Visitors may only fill these three columns (seller_email comes from the trigger).
grant insert (listing_id, buyer_email, message) on public.messages to anon, authenticated;

-- The trigger functions are not meant to be called directly.
revoke all on function public.listings_before_insert() from public, anon, authenticated;
revoke all on function public.touch_updated_at() from public, anon, authenticated;
