-- Two more challenge disciplines: weigh-ins and food tracking (days with a weigh-in /
-- with food logged in the period). The numbers come from friend_stats like the others.

alter table public.friend_challenges drop constraint friend_challenges_metric_check;
alter table public.friend_challenges add constraint friend_challenges_metric_check
  check (metric in ('workouts', 'records', 'progress', 'volume', 'sets', 'score', 'weighins', 'fooddays'));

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
  if metric_id not in ('workouts', 'records', 'progress', 'volume', 'sets', 'score', 'weighins', 'fooddays') then raise exception 'metric'; end if;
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
