-- Cloud versions per plan (replaces "latest 30"). Kept per user:
--   * the 2 newest uploads                           (every plan)
--   * the newest upload of each day, going back
--       Free                 1 day   (today + yesterday)
--       Solo / Solo+         3 days
--       Ultra, Fam, Dev     14 days
-- A paid plan counts while it is paid (paid_until in the future); after that
-- the user is treated as Free. Days are counted in Vienna time. The cloud sync
-- only ever needs the newest row, so it is not affected.

-- how many days of daily versions a user keeps
create or replace function public.backup_keep_days(target uuid)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((
    select case
      when a.plan in ('dev', 'fam') then 14
      when a.plan = 'ultra' and a.paid_until > now() then 14
      when a.plan in ('solo', 'soloplus') and a.paid_until > now() then 3
      else 1
    end
    from public.ai_access a where a.user_id = target
  ), 1)
$$;

-- the backup ids a user keeps
create or replace function public.backups_to_keep(target uuid)
returns setof bigint
language sql
stable
security definer
set search_path = ''
as $$
  (select x.id from public.backups x
   where x.user_id = target
   order by x.created_at desc, x.id desc
   limit 2)
  union
  (select distinct on ((x.created_at at time zone 'Europe/Vienna')::date) x.id
   from public.backups x
   where x.user_id = target
     and (x.created_at at time zone 'Europe/Vienna')::date
         >= (now() at time zone 'Europe/Vienna')::date - public.backup_keep_days(target)
   order by (x.created_at at time zone 'Europe/Vienna')::date, x.created_at desc, x.id desc)
$$;

-- runs after every upload (trigger backups_prune from migration 0001)
create or replace function public.prune_backups()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.backups b
  where b.user_id = new.user_id
    and b.id not in (select public.backups_to_keep(new.user_id));
  return null;
end;
$$;

revoke all on function public.backup_keep_days(uuid) from public, anon, authenticated;
revoke all on function public.backups_to_keep(uuid) from public, anon, authenticated;
revoke execute on function public.prune_backups() from public, anon, authenticated;

-- apply the new rule to everyone once now (the trigger only runs on the next upload)
do $$
declare
  u uuid;
begin
  for u in select distinct user_id from public.backups loop
    delete from public.backups b
    where b.user_id = u
      and b.id not in (select public.backups_to_keep(u));
  end loop;
end;
$$;
