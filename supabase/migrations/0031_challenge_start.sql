-- A challenge starts on the day the challenged friend accepts it (Vienna time) and
-- runs to the end of its week / month. An invitation whose period is already over can
-- no longer be accepted: answering it removes it.

alter table public.friend_challenges add column started_on date;

create or replace function public.challenge_respond(challenge_id bigint, accept boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  today date := (now() at time zone 'Europe/Vienna')::date;
begin
  if accept then
    update public.friend_challenges c set status = 'active', started_on = today
    where c.id = challenge_id and c.opponent = me and c.status = 'pending'
      and today < case
        when c.period_key like 'w:%' then substr(c.period_key, 3)::date + 7
        else ((substr(c.period_key, 3) || '-01')::date + interval '1 month')::date
      end;
    if found then return; end if;
  end if;
  delete from public.friend_challenges c
  where c.id = challenge_id and c.opponent = me and c.status = 'pending';
end;
$$;
revoke all on function public.challenge_respond(bigint, boolean) from public, anon;
grant execute on function public.challenge_respond(bigint, boolean) to authenticated;
