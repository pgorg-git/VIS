-- Storage guard: the database must never run over the plan's size limit.
--  * warn_pct (80 %): the developer gets a push (dev devices) and an email (edge function
--    storage-alert, Resend) – at most once a day, again when the level rises.
--  * block_pct (90 %): new cloud backups are refused ('storage_full'); the app keeps
--    everything on the device and shows "backup paused" until there is room again.
-- Plus abuse limits on backups: a single backup at most 10 MB, at most 60 per user in 10 minutes.

create table if not exists app_private.storage_limits (
  id boolean primary key default true check (id),
  limit_bytes bigint not null default 500 * 1024 * 1024, -- Supabase Free: 500 MB database
  warn_pct int not null default 80,
  block_pct int not null default 90,
  alerted_at timestamptz,
  alerted_level int not null default 0 -- 0 none, 1 warned, 2 blocked
);
insert into app_private.storage_limits default values on conflict do nothing;

-- current use, for the guard, the cron job and the storage-alert function
create or replace function public.storage_status()
returns table (db_bytes bigint, limit_bytes bigint, pct numeric, warn_pct int, block_pct int, level int, alerted_at timestamptz, alerted_level int)
language sql
security definer
set search_path = ''
stable
as $$
  select s.size, l.limit_bytes, round(s.size * 100.0 / l.limit_bytes, 1), l.warn_pct, l.block_pct,
    case when s.size * 100 >= l.block_pct * l.limit_bytes then 2 when s.size * 100 >= l.warn_pct * l.limit_bytes then 1 else 0 end,
    l.alerted_at, l.alerted_level
  from (select pg_database_size(current_database()) as size) s, app_private.storage_limits l
$$;
revoke execute on function public.storage_status() from public, anon, authenticated;
grant execute on function public.storage_status() to service_role;

create or replace function public.storage_mark_alerted(lvl int)
returns void
language sql
security definer
set search_path = ''
as $$
  update app_private.storage_limits set alerted_at = now(), alerted_level = lvl where id -- PostgREST: no UPDATE without WHERE
$$;
revoke execute on function public.storage_mark_alerted(int) from public, anon, authenticated;
grant execute on function public.storage_mark_alerted(int) to service_role;

-- per-user upload rate
create table if not exists app_private.backup_rate (
  user_id uuid primary key references auth.users (id) on delete cascade,
  window_start timestamptz not null default now(),
  n int not null default 0
);

create or replace function public.backups_guard()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  lim app_private.storage_limits;
  used int;
begin
  -- 10 MB per backup (hex text of the gzip, or the plain json)
  if coalesce(octet_length(new.gz::text), 0) + coalesce(octet_length(new.data::text), 0) > 10 * 1024 * 1024 then
    raise exception 'backup_too_large' using errcode = 'P0001';
  end if;

  select * into lim from app_private.storage_limits;
  if pg_database_size(current_database()) * 100 >= lim.block_pct * lim.limit_bytes then
    raise exception 'storage_full' using errcode = 'P0001';
  end if;

  insert into app_private.backup_rate as r (user_id, window_start, n) values (new.user_id, now(), 1)
  on conflict (user_id) do update set
    window_start = case when r.window_start < now() - interval '10 minutes' then now() else r.window_start end,
    n = case when r.window_start < now() - interval '10 minutes' then 1 else r.n + 1 end
  returning n into used;
  if used > 60 then
    raise exception 'backup_rate_limit' using errcode = 'P0001';
  end if;
  return new;
end;
$$;
revoke execute on function public.backups_guard() from public, anon, authenticated;

drop trigger if exists backups_guard on public.backups;
create trigger backups_guard before insert on public.backups
  for each row execute function public.backups_guard();

-- hourly: push to the developer's devices and ask storage-alert to send the email
create or replace function app_private.storage_watch()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  st record;
  url text;
begin
  select * into st from public.storage_status();
  if st.level = 0 then
    if st.alerted_level > 0 then update app_private.storage_limits set alerted_level = 0 where id; end if;
    return;
  end if;
  -- once a day, or right away when it got worse
  if st.level <= st.alerted_level and st.alerted_at > now() - interval '1 day' then
    return;
  end if;

  insert into public.rest_pushes (user_id, send_at, title, body)
  select a.user_id, now(),
    case when st.level = 2 then 'VIS: Datenbank voll – Backups pausiert' else 'VIS: Datenbank fast voll' end,
    st.pct || ' % von ' || (st.limit_bytes / 1024 / 1024) || ' MB belegt – Supabase-Plan upgraden'
  from public.ai_access a where a.plan = 'dev';

  url := (select decrypted_secret from vault.decrypted_secrets where name = 'storage_alert_url');
  if url is not null then
    perform net.http_post(url := url, body := '{}'::jsonb, headers := '{"Content-Type": "application/json"}'::jsonb, timeout_milliseconds := 10000);
  else
    perform public.storage_mark_alerted(st.level);
  end if;
end;
$$;
revoke execute on function app_private.storage_watch() from public, anon, authenticated;

select cron.schedule('vis-storage-watch', '11 * * * *', 'select app_private.storage_watch()');
