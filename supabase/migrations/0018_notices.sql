-- Pop-ups the developer sends to chosen users ("Neu in VIS", update notes, offers …).
-- The app asks for its open pop-ups when it starts / comes back and shows each one once.
--
-- Who sees a pop-up (all set conditions must hold; an empty / null field means "everyone"):
--   plans      plan of the user: 'guest' (not signed in), 'free', 'solo', 'soloplus', 'ultra', 'fam', 'dev'
--              ('free' also covers guests; an expired paid plan counts as 'free')
--   friend     true = only Friends, false = only non-Friends
--   emails     only these accounts (by sign-in e-mail)
--   platforms  'ios', 'android', 'web'
--   starts_at / ends_at, active
--
-- Examples (SQL editor):
--   insert into public.notices (title, body, plans) values ('Neu: Bibelverse', 'In den Einstellungen …', '{free}');
--   insert into public.notices (title, body, emails) values ('Hey!', 'Nur für dich …', '{name@mail.at}');
create table public.notices (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  active boolean not null default true,
  -- look: 'info' (default), 'update' ("Neu in VIS"), 'offer' (chrome, for plans / prices)
  kind text not null default 'info' check (kind in ('info', 'update', 'offer')),
  emoji text,
  title text not null check (length(title) between 1 and 120),
  body text not null default '' check (length(body) <= 2000),
  -- optional English texts (the app falls back to the German ones)
  title_en text,
  body_en text,
  -- main button: text and what it does: null = just close, 'paywall', 'settings', or an https:// link
  button text,
  button_en text,
  action text check (action is null or action in ('paywall', 'settings') or action like 'https://%'),
  -- audience
  plans text[] check (plans is null or plans <@ array['guest', 'free', 'solo', 'soloplus', 'ultra', 'fam', 'dev']),
  friend boolean,
  emails text[],
  platforms text[] check (platforms is null or platforms <@ array['ios', 'android', 'web']),
  starts_at timestamptz not null default now(),
  ends_at timestamptz
);
alter table public.notices enable row level security;
-- no policies: the app only reads through public.my_notices(); written in the dashboard / SQL editor
revoke all on public.notices from anon, authenticated;
grant all on public.notices to service_role;

-- who closed which pop-up (signed-in users; guests remember it on the device)
create table public.notice_seen (
  user_id uuid not null references auth.users (id) on delete cascade,
  notice_id bigint not null references public.notices (id) on delete cascade,
  seen_at timestamptz not null default now(),
  primary key (user_id, notice_id)
);
alter table public.notice_seen enable row level security;
revoke all on public.notice_seen from anon, authenticated;
grant all on public.notice_seen to service_role;

-- the caller's open pop-ups, oldest first
create or replace function public.my_notices(platform text default null)
returns table (
  id bigint, kind text, emoji text, title text, body text, title_en text, body_en text,
  button text, button_en text, action text
)
language sql
stable
security definer
set search_path = ''
as $$
  with me as (
    select
      u.id as uid,
      lower(u.email) as email,
      case
        when u.id is null then 'guest'
        when a.plan in ('dev', 'fam') then a.plan
        when a.plan in ('solo', 'soloplus', 'ultra') and coalesce(a.paid_until > now(), false) then a.plan
        else 'free'
      end as plan,
      coalesce(a.friend, false) as friend
    from (select 1) one
    left join auth.users u on u.id = (select auth.uid())
    left join public.ai_access a on a.user_id = u.id
  )
  select n.id, n.kind, n.emoji, n.title, n.body, n.title_en, n.body_en, n.button, n.button_en, n.action
  from public.notices n, me
  where n.active
    and n.starts_at <= now()
    and (n.ends_at is null or n.ends_at > now())
    and (n.plans is null or cardinality(n.plans) = 0 or me.plan = any (n.plans) or (me.plan = 'guest' and 'free' = any (n.plans)))
    and (n.friend is null or n.friend = me.friend)
    and (n.emails is null or cardinality(n.emails) = 0
         or (me.email is not null and me.email in (select lower(trim(e)) from unnest(n.emails) e)))
    and (n.platforms is null or cardinality(n.platforms) = 0 or platform = any (n.platforms))
    and (me.uid is null or not exists (select 1 from public.notice_seen s where s.user_id = me.uid and s.notice_id = n.id))
  order by n.starts_at, n.id
  limit 5
$$;

-- closed: not shown again on any of the user's devices
create or replace function public.notice_ack(notice bigint)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.notice_seen (user_id, notice_id)
  select (select auth.uid()), notice
  where (select auth.uid()) is not null and exists (select 1 from public.notices where id = notice)
  on conflict do nothing
$$;

revoke all on function public.my_notices(text) from public;
grant execute on function public.my_notices(text) to anon, authenticated;
revoke all on function public.notice_ack(bigint) from public, anon;
grant execute on function public.notice_ack(bigint) to authenticated;

-- overview for the developer: how many saw each pop-up
create or replace view app_private.notice_stats as
  select n.id, n.created_at, n.active, n.title, n.plans, n.emails, n.platforms,
    (select count(*) from public.notice_seen s where s.notice_id = n.id) as seen
  from public.notices n
  order by n.id desc;
