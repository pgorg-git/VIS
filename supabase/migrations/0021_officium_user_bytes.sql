-- Officium › storage per user: only what users themselves take up, averaged over all users.
-- Adds up the stored size of every row that belongs to a user (each column as stored,
-- packed values included): every public table with a user_id column (backups with their
-- whole history, AI ledger, recordings, …) plus the user's own auth rows. The fixed base
-- (empty tables, indexes, free pages) doesn't grow per user and is left out; it is
-- returned on its own as `base` (database size minus the user data).
create or replace function public.officium_user_bytes()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  t record;
  expr text;
  part bigint;
  total bigint := 0;
  users bigint;
begin
  if not public.ai_is_dev() then raise exception 'not allowed'; end if;
  select count(*) into users from auth.users;

  for t in
    select c.table_schema as s, c.table_name as n
    from information_schema.columns c
    join information_schema.tables tb on tb.table_schema = c.table_schema and tb.table_name = c.table_name and tb.table_type = 'BASE TABLE'
    where (c.table_schema = 'public' and c.column_name = 'user_id' and c.table_name not in ('food_overrides', 'notices'))
       or (c.table_schema = 'auth' and c.table_name = 'users' and c.column_name = 'id')
       or (c.table_schema = 'auth' and c.table_name in ('identities', 'sessions', 'mfa_factors') and c.column_name = 'user_id')
       or (c.table_schema = 'auth' and c.table_name = 'refresh_tokens' and c.column_name = 'user_id')
  loop
    select string_agg(format('coalesce(pg_column_size(x.%I), 0)', column_name), ' + ')
      into expr
      from information_schema.columns where table_schema = t.s and table_name = t.n;
    execute format('select coalesce(sum(%s), 0) from %I.%I x', expr, t.s, t.n) into part;
    total := total + part;
  end loop;

  return jsonb_build_object(
    'users', users,
    'total', total,
    'perUser', case when users > 0 then total / users else 0 end,
    'base', greatest(0, pg_database_size(current_database()) - total)
  );
end;
$$;

revoke all on function public.officium_user_bytes() from public, anon;
grant execute on function public.officium_user_bytes() to authenticated;
