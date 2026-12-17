-- Server-side input limits for the tables normal users can write directly
-- (everything else goes through edge functions that cut their inputs, or is
-- dev-only). Without these a user could fill the database with huge or endless
-- rows, or point a push subscription at any URL and have send-push call it.

-- push subscriptions: only real web-push services, sane sizes, at most 10 per user
alter table public.push_subscriptions
  add constraint push_endpoint_host check (
    length(endpoint) <= 1000 and endpoint ~ '^https://(web\.push\.apple\.com|[a-z0-9.-]*\.push\.apple\.com|fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|[a-z0-9.-]+\.notify\.windows\.com)/'
  ),
  add constraint push_keys_len check (length(p256dh) between 1 and 200 and length(auth) between 1 and 100);

-- rest pushes: short texts, due within the next hour, at most 5 waiting per user
alter table public.rest_pushes
  add constraint rest_push_text_len check (length(title) <= 120 and length(body) <= 500);

create or replace function app_private.rest_push_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  -- the storage watch (no auth.uid()) inserts its own alerts
  if auth.uid() is null then return new; end if;
  if new.send_at > now() + interval '1 hour' or new.send_at < now() - interval '5 minutes' then
    raise exception 'send_at out of range' using errcode = 'check_violation';
  end if;
  if tg_op = 'INSERT' and (select count(*) from public.rest_pushes where user_id = new.user_id) >= 5 then
    raise exception 'too many pushes' using errcode = 'check_violation';
  end if;
  return new;
end $$;
revoke all on function app_private.rest_push_guard() from public, anon, authenticated;
create trigger rest_push_guard before insert or update on public.rest_pushes
  for each row execute function app_private.rest_push_guard();

create or replace function app_private.push_sub_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  -- an upsert of an existing endpoint also runs this: don't count that one
  if (select count(*) from public.push_subscriptions where user_id = new.user_id and endpoint <> new.endpoint) >= 10 then
    raise exception 'too many subscriptions' using errcode = 'check_violation';
  end if;
  return new;
end $$;
revoke all on function app_private.push_sub_guard() from public, anon, authenticated;
create trigger push_sub_guard before insert on public.push_subscriptions
  for each row execute function app_private.push_sub_guard();

-- food corrections: small value objects (the 30-per-day guard exists since 0013)
alter table public.food_corrections
  add constraint corr_values_size check (pg_column_size(new_values) < 4000 and pg_column_size(old_values) < 4000);
