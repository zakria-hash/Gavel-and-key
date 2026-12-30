-- Gavel & Key — Version 2 update. Run this WHOLE file once in the Supabase SQL Editor.
-- It adds: live seller listings, views, likes (watchlist), bidder verification,
-- a staff table, private reserve prices, soft close, lot closing, and real-time bids.

-- ---------------------------------------------------------------
-- 1. Extra columns on properties
-- ---------------------------------------------------------------
alter table properties add column if not exists views integer not null default 0;
alter table properties add column if not exists property_type text not null default 'House';
alter table properties add column if not exists tenure text not null default 'Freehold';
alter table properties add column if not exists epc text not null default 'C';

-- New statuses: pending, live, rejected, sold, unsold.
alter table properties drop constraint if exists properties_status_check;
alter table properties add constraint properties_status_check
  check (status in ('pending', 'live', 'rejected', 'sold', 'unsold'));

-- Extra facts for the six sample lots (sellers set these in the sell form).
update properties set property_type = 'Townhouse', tenure = 'Freehold', epc = 'D' where name = 'The Georgian' and seller_id is null;
update properties set property_type = 'Cottage', tenure = 'Freehold', epc = 'E' where name = 'Orchard Cottage' and seller_id is null;
update properties set property_type = 'Apartment', tenure = 'Leasehold', epc = 'B' where name = 'Skyline Penthouse' and seller_id is null;
update properties set property_type = 'Terraced house', tenure = 'Freehold', epc = 'E' where name = '14 Marlborough Terrace' and seller_id is null;
update properties set property_type = 'Cottage', tenure = 'Freehold', epc = 'E' where name = 'Harbour Cottage' and seller_id is null;
update properties set property_type = 'Detached house', tenure = 'Freehold', epc = 'C' where name = 'Larchwood House' and seller_id is null;

-- ---------------------------------------------------------------
-- 2. Staff table and helper
-- ---------------------------------------------------------------
create table if not exists staff (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null default 'admin',
  created_at timestamptz not null default now()
);
alter table staff enable row level security;

drop policy if exists "staff read own row" on staff;
create policy "staff read own row" on staff
  for select to authenticated using (user_id = auth.uid());

-- True when the logged-in user is a staff member. Security definer avoids policy loops.
create or replace function is_staff() returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (select 1 from staff where user_id = auth.uid());
$$;
grant execute on function is_staff() to anon, authenticated;

-- ---------------------------------------------------------------
-- 3. Row-level security for properties
-- ---------------------------------------------------------------
drop policy if exists "sellers insert own property" on properties;
create policy "sellers insert own property" on properties
  for insert to authenticated
  with check (seller_id = auth.uid());

drop policy if exists "staff manage properties" on properties;
create policy "staff manage properties" on properties
  for update to authenticated
  using (is_staff()) with check (is_staff());

-- Listings uploaded before this update become live now.
update properties set status = 'live' where status = 'pending';

-- ---------------------------------------------------------------
-- 4. Views and likes (the buyer watchlist)
-- ---------------------------------------------------------------
create or replace function record_view(p_id bigint) returns integer
language plpgsql security definer set search_path = public
as $$
declare
  new_views integer;
begin
  update properties set views = views + 1 where id = p_id returning views into new_views;
  return coalesce(new_views, 0);
end;
$$;
grant execute on function record_view(bigint) to anon, authenticated;

create table if not exists likes (
  property_id bigint not null references properties(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (property_id, user_id)
);
alter table likes enable row level security;

drop policy if exists "likes are public" on likes;
create policy "likes are public" on likes for select using (true);
drop policy if exists "users add own like" on likes;
create policy "users add own like" on likes for insert to authenticated with check (user_id = auth.uid());
drop policy if exists "users remove own like" on likes;
create policy "users remove own like" on likes for delete to authenticated using (user_id = auth.uid());

-- ---------------------------------------------------------------
-- 5. Bidder verification (phone, address, ID photo)
-- ---------------------------------------------------------------
create table if not exists verifications (
  user_id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null,
  phone text not null,
  address text not null,
  id_path text not null,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table verifications enable row level security;

drop policy if exists "read own or staff verification" on verifications;
create policy "read own or staff verification" on verifications
  for select to authenticated using (user_id = auth.uid() or is_staff());

drop policy if exists "users submit own verification" on verifications;
create policy "users submit own verification" on verifications
  for insert to authenticated with check (user_id = auth.uid() and status = 'pending');

drop policy if exists "users remove rejected verification" on verifications;
create policy "users remove rejected verification" on verifications
  for delete to authenticated using (user_id = auth.uid() and status = 'rejected');

drop policy if exists "staff update verifications" on verifications;
create policy "staff update verifications" on verifications
  for update to authenticated using (is_staff()) with check (is_staff());

-- Private bucket for ID photos. Only the owner and staff can read them.
insert into storage.buckets (id, name, public)
values ('id-documents', 'id-documents', false)
on conflict do nothing;

drop policy if exists "users upload own id photo" on storage.objects;
create policy "users upload own id photo" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'id-documents' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "own id photo and staff can read" on storage.objects;
create policy "own id photo and staff can read" on storage.objects
  for select to authenticated
  using (bucket_id = 'id-documents'
    and ((storage.foldername(name))[1] = auth.uid()::text or is_staff()));

-- ---------------------------------------------------------------
-- 6. Private reserve price (seller and staff only; buyers never see it)
-- ---------------------------------------------------------------
create table if not exists listing_private (
  property_id bigint primary key references properties(id) on delete cascade,
  reserve integer not null default 0 check (reserve >= 0)
);
alter table listing_private enable row level security;

drop policy if exists "seller and staff read reserve" on listing_private;
create policy "seller and staff read reserve" on listing_private
  for select to authenticated
  using (is_staff() or exists (
    select 1 from properties p where p.id = property_id and p.seller_id = auth.uid()));

drop policy if exists "seller set own reserve" on listing_private;
create policy "seller set own reserve" on listing_private
  for insert to authenticated
  with check (exists (
    select 1 from properties p where p.id = property_id and p.seller_id = auth.uid()));

-- Sample lots get a reserve equal to their guide price.
insert into listing_private (property_id, reserve)
select p.id, p.price from properties p
where p.seller_id is null
  and not exists (select 1 from listing_private lp where lp.property_id = p.id);

-- ---------------------------------------------------------------
-- 7. Bid rules: verified bidder, minimum step, soft close
-- ---------------------------------------------------------------
create or replace function check_bid() returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  prop properties;
  high integer;
begin
  select * into prop from properties where id = new.property_id for update;
  if not found then
    raise exception 'Property not found.';
  end if;
  if prop.status <> 'live' then
    raise exception 'This property is not live.';
  end if;
  if prop.ends_at <= now() then
    raise exception 'This auction has ended. Bids are closed.';
  end if;
  if not exists (select 1 from verifications where user_id = new.bidder_id and status = 'approved') then
    raise exception 'Your bidder check is not approved yet. Staff must approve it before you can bid.';
  end if;
  select coalesce(max(amount), 0) into high from bids where property_id = new.property_id;
  high := greatest(high, prop.starting_bid);
  if new.amount < high + 2500 then
    raise exception 'Bid too low. The next bid must be at least % in pounds.', high + 2500;
  end if;
  -- Soft close: a bid in the last 10 minutes adds 10 minutes to the end time.
  if prop.ends_at - now() <= interval '10 minutes' then
    update properties set ends_at = prop.ends_at + interval '10 minutes' where id = prop.id;
  end if;
  return new;
end;
$$;

-- ---------------------------------------------------------------
-- 8. Close a lot: sold if the highest bid reaches the reserve, else unsold. Staff only.
-- ---------------------------------------------------------------
create or replace function close_lot(p_id bigint) returns text
language plpgsql security definer set search_path = public
as $$
declare
  prop properties;
  high integer;
  res integer;
begin
  if not is_staff() then
    raise exception 'Staff only.';
  end if;
  select * into prop from properties where id = p_id for update;
  if not found then
    raise exception 'Property not found.';
  end if;
  if prop.status <> 'live' then
    raise exception 'This lot is not live.';
  end if;
  if prop.ends_at > now() then
    raise exception 'The auction is still open.';
  end if;
  select coalesce(max(amount), 0) into high from bids where property_id = p_id;
  select coalesce(max(reserve), 0) into res from listing_private where property_id = p_id;
  if high > 0 and high >= res then
    update properties set status = 'sold' where id = p_id;
    return 'sold';
  end if;
  update properties set status = 'unsold' where id = p_id;
  return 'unsold';
end;
$$;
grant execute on function close_lot(bigint) to authenticated;

-- ---------------------------------------------------------------
-- 9. Real-time bids: let the website listen for new bids on a lot.
-- ---------------------------------------------------------------
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'bids'
  ) then
    alter publication supabase_realtime add table bids;
  end if;
end;
$$;

-- ---------------------------------------------------------------
-- 10. Staff access for the demo and your own account.
-- ---------------------------------------------------------------
-- The test account used to build this site becomes staff (for testing the admin panel).
insert into staff (user_id, role)
select id, 'admin' from auth.users where email = 'admin@example.com'
on conflict do nothing;

-- Add yourself as staff: copy the next line, put YOUR login email, remove the two dashes, and run it.
-- insert into staff (user_id, role) select id, 'admin' from auth.users where email = 'you@example.com' on conflict do nothing;
