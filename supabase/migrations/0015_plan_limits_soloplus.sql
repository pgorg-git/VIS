-- Plans, round three: lower monthly AI limits and a third paid plan.
--   solo     - 0.80 $ a month ("limit for normal use"), friend 0.64 $
--   soloplus - Solo+: everything from Solo with 150 % of its limit, 1.20 $ (friend 0.96 $)
--   ultra    - 200 % of Solo, 1.60 $ (friend 1.28 $), plus the coach
-- dev and fam stay without a limit. Friends keep 80 % of the limit at half the price.
alter table public.ai_access drop constraint ai_access_plan_check;
alter table public.ai_access
  add constraint ai_access_plan_check check (plan in ('dev', 'fam', 'free', 'solo', 'soloplus', 'ultra'));

create or replace function public.ai_plan_limit(p text, friend boolean default false)
returns numeric
language sql
immutable
set search_path = ''
as $$
  select case p
    when 'solo' then case when friend then 0.64 else 0.80 end
    when 'soloplus' then case when friend then 0.96 else 1.20 end
    when 'ultra' then case when friend then 1.28 else 1.60 end
  end
$$;

-- developer: hand out a plan by e-mail (now also soloplus)
create or replace function public.ai_set_plan(target_email text, new_plan text, new_period text default 'month')
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  target uuid;
  span interval := case when new_period = 'year' then interval '1 year' else interval '1 month' end;
  was_fam boolean;
  was_friend boolean;
begin
  if not public.ai_is_dev() then raise exception 'not allowed'; end if;
  select id into target from auth.users where lower(email) = lower(trim(target_email));
  if target is null then raise exception 'unknown user'; end if;
  if exists (select 1 from public.ai_access where user_id = target and plan = 'dev') then raise exception 'is dev'; end if;
  select plan = 'fam', friend into was_fam, was_friend from public.ai_access where user_id = target;

  if new_plan = 'none' then
    delete from public.ai_access where user_id = target;
    return;
  elsif new_plan = 'friend' then
    insert into public.ai_access (user_id, plan, friend) values (target, 'free', true)
    on conflict (user_id) do update set friend = true;
    if not coalesce(was_friend, false) then
      update public.ai_access set welcome = 'friend' where user_id = target;
      perform app_private.push_now(target, 'Du bist jetzt Friend ✦', 'Alle VIS-Pro-Abos für dich zum halben Preis. Öffne die App!');
    end if;
  elsif new_plan = 'fam' then
    insert into public.ai_access (user_id, plan, period, paid_until) values (target, 'fam', null, null)
    on conflict (user_id) do update set plan = 'fam', period = null, paid_until = null;
    if not coalesce(was_fam, false) then
      update public.ai_access set welcome = 'fam' where user_id = target;
      perform app_private.push_now(target, 'Willkommen in der Family ✦', 'Du hast jetzt alle KI-Funktionen von VIS. Öffne die App!');
    end if;
  elsif new_plan in ('solo', 'soloplus', 'ultra') then
    insert into public.ai_access (user_id, plan, period, paid_until)
    values (target, new_plan, coalesce(new_period, 'month'), now() + span)
    on conflict (user_id) do update set
      plan = excluded.plan,
      period = excluded.period,
      paid_until = greatest(coalesce(public.ai_access.paid_until, now()), now()) + span;
  else
    raise exception 'bad plan';
  end if;
end
$$;
