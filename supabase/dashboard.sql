-- Gavel & Key — seller dashboard update. Run this whole file once in the Supabase SQL Editor.
-- It turns on: live seller listings, view counts, and likes.

-- 1. A view counter for every property.
alter table properties add column if not exists views integer not null default 0;

-- 2. Sellers can publish a listing straight away. There is no admin panel in v1.
drop policy if exists "sellers insert own property" on properties;
create policy "sellers insert own property" on properties
  for insert to authenticated
  with check (seller_id = auth.uid());

-- 3. Listings already uploaded with status "pending" become live now, so they show on the site.
update properties set status = 'live' where status = 'pending';

-- 4. Add one view to a lot. Any visitor can call this, but nobody can edit the table directly.
create or replace function record_view(p_id bigint) returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  new_views integer;
begin
  update properties set views = views + 1 where id = p_id returning views into new_views;
  return coalesce(new_views, 0);
end;
$$;

grant execute on function record_view(bigint) to anon, authenticated;

-- 5. Likes ("save this lot"): one row per user per lot.
create table if not exists likes (
  property_id bigint not null references properties(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (property_id, user_id)
);

alter table likes enable row level security;

drop policy if exists "likes are public" on likes;
create policy "likes are public" on likes
  for select using (true);

drop policy if exists "users add own like" on likes;
create policy "users add own like" on likes
  for insert to authenticated
  with check (user_id = auth.uid());

drop policy if exists "users remove own like" on likes;
create policy "users remove own like" on likes
  for delete to authenticated
  using (user_id = auth.uid());
