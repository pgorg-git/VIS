-- Fewer backups per user, but reaching further back (replaces "latest 30"):
--   * the 5 newest uploads           ("oops, just deleted that")
--   * the newest upload of each day of the last 7 days
-- That is at most 12 rows per user (fewer when they overlap) instead of 30,
-- and a restore can go back a whole week instead of only the last few hours.
-- The cloud sync only ever needs the newest row, so it is not affected.

create or replace function public.prune_backups()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.backups b
  where b.user_id = new.user_id
    and b.id not in (
      select r.id from (
        select x.id from public.backups x
        where x.user_id = new.user_id
        order by x.created_at desc, x.id desc
        limit 5
      ) r
      union
      select d.id from (
        select distinct on ((x.created_at at time zone 'Europe/Vienna')::date) x.id
        from public.backups x
        where x.user_id = new.user_id and x.created_at > now() - interval '7 days'
        order by (x.created_at at time zone 'Europe/Vienna')::date, x.created_at desc, x.id desc
      ) d
    );
  return null;
end;
$$;
revoke execute on function public.prune_backups() from public, anon, authenticated;

-- apply the new rule to everyone once now (the trigger only runs on the next upload)
delete from public.backups b
where b.id not in (
  select r.id from (
    select x.id, row_number() over (partition by x.user_id order by x.created_at desc, x.id desc) n
    from public.backups x
  ) r
  where r.n <= 5
  union
  select d.id from (
    select distinct on (x.user_id, (x.created_at at time zone 'Europe/Vienna')::date) x.id
    from public.backups x
    where x.created_at > now() - interval '7 days'
    order by x.user_id, (x.created_at at time zone 'Europe/Vienna')::date, x.created_at desc, x.id desc
  ) d
);
