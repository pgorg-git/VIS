-- Friend challenges: one friend challenges another for the current week or month
-- in one discipline (gym visits, records, progress, score, volume, sets). The
-- numbers come from friend_stats.stats.periods, which each app publishes; this
-- table only holds who plays against whom, in what, and for which period.
-- Creating, answering and withdrawing go through security-definer functions.

create table public.friend_challenges (
  id bigint generated always as identity primary key,
  creator uuid not null references auth.users (id) on delete cascade,
  opponent uuid not null references auth.users (id) on delete cascade,
  metric text not null check (metric in ('workouts', 'records', 'progress', 'volume', 'sets', 'score')),
  period text not null check (period in ('week', 'month')),
  -- 'w:YYYY-MM-DD' (Monday) or 'm:YYYY-MM'
  period_key text not null check (period_key ~ '^(w:\d{4}-\d{2}-\d{2}|m:\d{4}-\d{2})$'),
  status text not null default 'pending' check (status in ('pending', 'active')),
  created_at timestamptz not null default now(),
  check (creator <> opponent)
);
create index friend_challenges_creator_idx on public.friend_challenges (creator, created_at desc);
create index friend_challenges_opponent_idx on public.friend_challenges (opponent, status);

alter table public.friend_challenges enable row level security;
create policy "challenges: own" on public.friend_challenges for select to authenticated
  using (creator = (select auth.uid()) or opponent = (select auth.uid()));
grant select on public.friend_challenges to authenticated;
revoke all on public.friend_challenges from anon;

-- new challenge for the period that contains today (the app sends its local
-- Monday / month, accepted when it contains today ± 1 day in Vienna time)
create or replace function public.challenge_create(other uuid, metric_id text, period_kind text, key text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  today date := (now() at time zone 'Europe/Vienna')::date;
  first_day date;
  last_day date;
  pk text;
begin
  if me is null then raise exception 'not signed in'; end if;
  if metric_id not in ('workouts', 'records', 'progress', 'volume', 'sets', 'score') then raise exception 'metric'; end if;
  if not public.friend_link(other, true) then return 'not_friends'; end if;
  if period_kind = 'week' then
    first_day := key::date;
    if extract(isodow from first_day) <> 1 then raise exception 'period'; end if;
    last_day := first_day + 6;
    pk := 'w:' || to_char(first_day, 'YYYY-MM-DD');
  elsif period_kind = 'month' then
    first_day := (key || '-01')::date;
    last_day := (first_day + interval '1 month')::date - 1;
    pk := 'm:' || to_char(first_day, 'YYYY-MM');
  else
    raise exception 'period';
  end if;
  if today + 1 < first_day or today - 1 > last_day then raise exception 'period'; end if;
  -- the same duel (either direction) only once per period
  if exists (
    select 1 from public.friend_challenges c
    where c.period_key = pk and c.metric = metric_id
      and ((c.creator = me and c.opponent = other) or (c.creator = other and c.opponent = me))
  ) then return 'exists'; end if;
  if (select count(*) from public.friend_challenges c where c.creator = me and c.created_at > now() - interval '1 day') >= 20 then return 'limit'; end if;
  insert into public.friend_challenges (creator, opponent, metric, period, period_key) values (me, other, metric_id, period_kind, pk);
  return 'sent';
end;
$$;

-- accept (becomes active) or decline (removed); only the challenged one
create or replace function public.challenge_respond(challenge_id bigint, accept boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if accept then
    update public.friend_challenges set status = 'active'
    where id = challenge_id and opponent = (select auth.uid()) and status = 'pending';
  else
    delete from public.friend_challenges
    where id = challenge_id and opponent = (select auth.uid()) and status = 'pending';
  end if;
end;
$$;

-- withdraw an unanswered challenge (creator), or remove one from the own list once its period is over
create or replace function public.challenge_cancel(challenge_id bigint)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  today date := (now() at time zone 'Europe/Vienna')::date;
begin
  delete from public.friend_challenges c
  where c.id = challenge_id
    and ((c.creator = me and c.status = 'pending')
      or (me in (c.creator, c.opponent) and today >= case
            when c.period_key like 'w:%' then substr(c.period_key, 3)::date + 7
            else ((substr(c.period_key, 3) || '-01')::date + interval '1 month')::date
          end));
end;
$$;

-- unfriending ends the challenges between the two
create or replace function public.friend_challenges_unfriend()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.friend_challenges c
  where (c.creator = old.requester and c.opponent = old.addressee) or (c.creator = old.addressee and c.opponent = old.requester);
  return old;
end;
$$;
create trigger friendships_end_challenges after delete on public.friendships
  for each row execute function public.friend_challenges_unfriend();

revoke all on function public.challenge_create(uuid, text, text, text) from public, anon;
revoke all on function public.challenge_respond(bigint, boolean) from public, anon;
revoke all on function public.challenge_cancel(bigint) from public, anon;
revoke all on function public.friend_challenges_unfriend() from public, anon, authenticated;
grant execute on function public.challenge_create(uuid, text, text, text) to authenticated;
grant execute on function public.challenge_respond(bigint, boolean) to authenticated;
grant execute on function public.challenge_cancel(bigint) to authenticated;
