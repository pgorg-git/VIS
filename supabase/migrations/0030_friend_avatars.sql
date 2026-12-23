-- Profile pictures for friends: a small JPEG (data URL, about 96 px) that only
-- the owner and accepted friends can read. Removing the picture deletes the row.
create table public.friend_avatars (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  updated_at timestamptz not null default now(),
  img text not null check (length(img) < 24000 and img ~ '^data:image/jpeg;base64,[A-Za-z0-9+/]+={0,2}$')
);

alter table public.friend_avatars enable row level security;

create policy "avatars: own or friends" on public.friend_avatars for select to authenticated
  using (user_id = (select auth.uid()) or public.friend_link(user_id, true));
create policy "avatars: write own" on public.friend_avatars for insert to authenticated with check (user_id = (select auth.uid()));
create policy "avatars: update own" on public.friend_avatars for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "avatars: delete own" on public.friend_avatars for delete to authenticated using (user_id = (select auth.uid()));

grant select, insert, update, delete on public.friend_avatars to authenticated;
revoke all on public.friend_avatars from anon;
