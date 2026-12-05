-- Officium › Business: money and capacity numbers for the owner (dev account only).
--   subs      paid plans (active, or ended in the last 30 days) with period / friend / end
--   aiByPlan  AI cost this month grouped by the user's current plan
--   aiLastMonth, storage per user (latest backup), MAU and edge-function calls
-- Prices live in the app (src/components/AiCredit.tsx PLANS); the page does the money maths.
create or replace function public.officium_business()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  out jsonb;
  m0 timestamptz := public.ai_month_start();
  m1 timestamptz := (date_trunc('month', (now() at time zone 'Europe/Vienna') - interval '1 month')) at time zone 'Europe/Vienna';
begin
  if not public.ai_is_dev() then raise exception 'not allowed'; end if;
  with eff as (
    select u.id,
      case
        when a.plan in ('dev', 'fam') then a.plan
        when a.plan in ('solo', 'soloplus', 'ultra') and coalesce(a.paid_until > now(), false) then a.plan
        else 'free'
      end as plan
    from auth.users u left join public.ai_access a on a.user_id = u.id
  ),
  latest as (
    select distinct on (b.user_id) b.user_id, pg_column_size(b.data) as bytes
    from public.backups b order by b.user_id, b.id desc
  ),
  per_user as (
    select b.user_id, sum(pg_column_size(b.data)) as bytes, count(*) as n from public.backups b group by b.user_id
  )
  select jsonb_build_object(
    'subs', (select coalesce(jsonb_agg(jsonb_build_object(
        'email', u.email, 'plan', a.plan, 'period', a.period, 'friend', a.friend, 'paidUntil', a.paid_until,
        'active', coalesce(a.paid_until > now(), false)) order by a.paid_until), '[]')
      from public.ai_access a join auth.users u on u.id = a.user_id
      where a.plan in ('solo', 'soloplus', 'ultra') and a.paid_until > now() - interval '30 days'),
    'aiByPlan', (select coalesce(jsonb_object_agg(plan, jsonb_build_object('users', users, 'usd', usd)), '{}') from (
      select e.plan, count(*) as users,
        coalesce(sum((select sum(l.usd) from public.ai_ledger l where l.user_id = e.id and l.kind = 'use' and l.created_at >= m0)), 0) as usd
      from eff e group by e.plan) x),
    'aiLastMonth', (select coalesce(sum(usd), 0) from public.ai_ledger where kind = 'use' and created_at >= m1 and created_at < m0),
    'callsMonth', (select count(*) from public.ai_ledger where kind = 'use' and created_at >= m0),
    'mau', (select count(*) from auth.users u where u.last_sign_in_at > now() - interval '30 days'
             or exists (select 1 from public.backups b where b.user_id = u.id and b.created_at > now() - interval '30 days')),
    'withBackup', (select count(*) from latest),
    'latestAvg', (select coalesce(avg(bytes), 0)::bigint from latest),
    'latestP90', (select coalesce(percentile_cont(0.9) within group (order by bytes), 0)::bigint from latest),
    'latestMax', (select coalesce(max(bytes), 0) from latest),
    'storedAvg', (select coalesce(avg(bytes), 0)::bigint from per_user),
    'storedP90', (select coalesce(percentile_cont(0.9) within group (order by bytes), 0)::bigint from per_user),
    'backupsAvg', (select coalesce(avg(n), 0) from per_user),
    -- everything that grows with users (all public tables + the auth tables) vs. the fixed rest
    'userBytes', (select coalesce(sum(pg_total_relation_size(c.oid)), 0) from pg_class c join pg_namespace n on n.oid = c.relnamespace
      where c.relkind = 'r' and ((n.nspname = 'public' and c.relname not in ('food_overrides', 'notices')) or (n.nspname = 'auth' and c.relname in ('users', 'identities', 'sessions', 'refresh_tokens', 'mfa_amr_claims', 'one_time_tokens', 'audit_log_entries'))))
  ) into out;
  return out;
end;
$$;

revoke all on function public.officium_business() from public, anon;
grant execute on function public.officium_business() to authenticated;
