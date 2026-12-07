-- Smaller backups.
--
-- 1. Packed backups: the app gzips the snapshot before uploading and stores it in
--    `gz` (bytea) instead of `data` (jsonb). Lossless – restoring unpacks exactly the
--    same snapshot. Old rows keep their `data`; the app reads both. Every row has one.
-- 2. Inactive users: whoever has not uploaded for 30 days keeps only the newest
--    backup (that is all the app needs to restore or sync). Applied by the normal
--    prune after an upload and once a day by pg_cron for users who stay away.

alter table public.backups alter column data drop not null;
alter table public.backups add column if not exists gz bytea;
alter table public.backups add constraint backups_has_content check (data is not null or gz is not null);

-- the backup ids a user keeps (rule from 0016, plus: inactive for 30 days → only the newest)
create or replace function public.backups_to_keep(target uuid)
returns setof bigint
language sql
stable
security definer
set search_path = ''
as $$
  with last as (
    select max(x.created_at) > now() - interval '30 days' as active
    from public.backups x where x.user_id = target
  )
  (select x.id from public.backups x
   where x.user_id = target
   order by x.created_at desc, x.id desc
   limit (select case when active then 2 else 1 end from last))
  union
  (select distinct on ((x.created_at at time zone 'Europe/Vienna')::date) x.id
   from public.backups x
   where x.user_id = target
     and (select active from last)
     and (x.created_at at time zone 'Europe/Vienna')::date
         >= (now() at time zone 'Europe/Vienna')::date - public.backup_keep_days(target)
   order by (x.created_at at time zone 'Europe/Vienna')::date, x.created_at desc, x.id desc)
$$;

-- daily: trim users who stopped using the app (the upload trigger never runs for them)
create or replace function public.prune_inactive_backups()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  u uuid;
  n integer := 0;
  k integer;
begin
  for u in
    select b.user_id from public.backups b
    group by b.user_id
    having count(*) > 1 and max(b.created_at) <= now() - interval '30 days'
  loop
    delete from public.backups b
    where b.user_id = u
      and b.id not in (select public.backups_to_keep(u));
    get diagnostics k = row_count;
    n := n + k;
  end loop;
  return n;
end;
$$;

revoke all on function public.backups_to_keep(uuid) from public, anon, authenticated;
revoke all on function public.prune_inactive_backups() from public, anon, authenticated;

select cron.schedule('vis-prune-inactive-backups', '20 3 * * *', 'select public.prune_inactive_backups()');

-- admin overview: size of the newest backup, packed or not
create or replace function public.officium_users()
returns table (
  user_id uuid, email text, created_at timestamptz, last_sign_in_at timestamptz,
  plan text, friend boolean, backups bigint, last_backup timestamptz, workouts integer, backup_bytes integer,
  ai_month_usd numeric, ai_total_usd numeric, ai_uses bigint, feedback bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.ai_is_dev() then raise exception 'not allowed'; end if;
  return query
  select u.id, u.email::text, u.created_at, u.last_sign_in_at,
    a.plan, coalesce(a.friend, false),
    (select count(*) from public.backups b where b.user_id = u.id),
    (select max(b.created_at) from public.backups b where b.user_id = u.id),
    (select b.workouts from public.backups b where b.user_id = u.id order by b.id desc limit 1),
    (select coalesce(pg_column_size(b.gz), pg_column_size(b.data)) from public.backups b where b.user_id = u.id order by b.id desc limit 1),
    (select coalesce(sum(l.usd), 0) from public.ai_ledger l where l.user_id = u.id and l.kind = 'use' and l.created_at >= public.ai_month_start()),
    (select coalesce(sum(l.usd), 0) from public.ai_ledger l where l.user_id = u.id and l.kind = 'use'),
    (select count(*) from public.ai_ledger l where l.user_id = u.id and l.kind = 'use'),
    (select count(*) from public.feedback f where f.user_id = u.id)
  from auth.users u
  left join public.ai_access a on a.user_id = u.id
  order by coalesce((select max(b.created_at) from public.backups b where b.user_id = u.id), u.created_at) desc;
end;
$$;

-- apply to everyone once now
select public.prune_inactive_backups();
