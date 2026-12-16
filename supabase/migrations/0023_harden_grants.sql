-- Security review: least privilege for the API roles.
-- TRUNCATE ignores row level security, TRIGGER / REFERENCES are never needed by the app.
-- (Not reachable through the REST API, but nothing should rely on that.)
do $$
declare t text;
begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('revoke truncate, trigger, references on public.%I from anon, authenticated', t);
  end loop;
end $$;
alter default privileges in schema public revoke truncate, trigger, references on tables from anon, authenticated;
