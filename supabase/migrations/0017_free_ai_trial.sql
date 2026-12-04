-- Free users get a taste of the AI each month (Vienna time):
--   1 × phase planner (food-photo mode 'plan', ledger note "Phase · …")
--   2 × food text entry (mode 'text', ledger note "Text · …")
-- The edge function books every use in ai_ledger as before; these functions only
-- count this month's rows. Paid / fam / dev users are not limited by this.

create or replace function public.ai_free_left(target uuid)
returns table (text_left integer, plan_left integer)
language sql
stable
security definer
set search_path = ''
as $$
  select
    greatest(0, 2 - count(*) filter (where l.note like 'Text ·%'))::integer,
    greatest(0, 1 - count(*) filter (where l.note like 'Phase ·%'))::integer
  from public.ai_ledger l
  where l.user_id = target and l.kind = 'use' and l.created_at >= public.ai_month_start()
$$;

-- the caller's own free uses (for the app)
create or replace function public.ai_my_free()
returns table (text_left integer, plan_left integer)
language sql
stable
security definer
set search_path = ''
as $$
  select * from public.ai_free_left((select auth.uid()))
$$;

revoke all on function public.ai_free_left(uuid) from public, anon, authenticated;
grant execute on function public.ai_free_left(uuid) to service_role;
revoke all on function public.ai_my_free() from public, anon;
grant execute on function public.ai_my_free() to authenticated;
