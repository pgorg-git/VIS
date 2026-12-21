-- Recipes shared between friends: the sender puts a copy of the recipe here, the
-- receiver accepts (the app saves it locally) or declines; either way the row is
-- removed. Only friends can send; sending and answering go through functions.

create table public.recipe_shares (
  id bigint generated always as identity primary key,
  sender uuid not null references auth.users (id) on delete cascade,
  receiver uuid not null references auth.users (id) on delete cascade,
  recipe jsonb not null check (pg_column_size(recipe) < 48000),
  created_at timestamptz not null default now(),
  check (sender <> receiver)
);
create index recipe_shares_receiver_idx on public.recipe_shares (receiver, created_at desc);
create index recipe_shares_sender_idx on public.recipe_shares (sender, created_at desc);

alter table public.recipe_shares enable row level security;
create policy "recipe shares: own" on public.recipe_shares for select to authenticated
  using (sender = (select auth.uid()) or receiver = (select auth.uid()));
grant select on public.recipe_shares to authenticated;
revoke all on public.recipe_shares from anon;

-- send a recipe to a friend: 'sent', 'not_friends', 'limit' or 'invalid'
create or replace function public.recipe_share_send(other uuid, r jsonb)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
begin
  if me is null then raise exception 'not signed in'; end if;
  if jsonb_typeof(r) <> 'object' or jsonb_typeof(r -> 'items') <> 'array'
    or jsonb_array_length(r -> 'items') = 0 or jsonb_array_length(r -> 'items') > 80
    or length(coalesce(r ->> 'name', '')) = 0 or length(r ->> 'name') > 80
    or pg_column_size(r) >= 48000 then return 'invalid'; end if;
  if not public.friend_link(other, true) then return 'not_friends'; end if;
  if (select count(*) from public.recipe_shares s where s.sender = me and s.created_at > now() - interval '1 day') >= 30 then return 'limit'; end if;
  if (select count(*) from public.recipe_shares s where s.receiver = other) >= 50 then return 'limit'; end if;
  insert into public.recipe_shares (sender, receiver, recipe) values (me, other, r);
  return 'sent';
end;
$$;

-- answer (receiver) or withdraw (sender): the share is removed
create or replace function public.recipe_share_done(share_id bigint)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.recipe_shares s
  where s.id = share_id and (s.receiver = (select auth.uid()) or s.sender = (select auth.uid()))
$$;

-- unfriending removes open shares between the two
create or replace function public.recipe_shares_unfriend()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.recipe_shares s
  where (s.sender = old.requester and s.receiver = old.addressee) or (s.sender = old.addressee and s.receiver = old.requester);
  return old;
end;
$$;
create trigger friendships_end_recipe_shares after delete on public.friendships
  for each row execute function public.recipe_shares_unfriend();

revoke all on function public.recipe_share_send(uuid, jsonb) from public, anon;
revoke all on function public.recipe_share_done(bigint) from public, anon;
revoke all on function public.recipe_shares_unfriend() from public, anon, authenticated;
grant execute on function public.recipe_share_send(uuid, jsonb) to authenticated;
grant execute on function public.recipe_share_done(bigint) to authenticated;
