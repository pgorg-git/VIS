-- Legal: operator details, consent record, account deletion.
--
--   legal_info     the operator block shown in the imprint and privacy policy
--                  (name, address, e-mail – kept in the database, not in the public repo;
--                  readable by everyone because the law requires it to be public)
--   consent_log    append-only proof of what each account agreed to and when (Art. 7(1) GDPR).
--                  Filled by a trigger whenever the app writes `consent` into the user's
--                  metadata (at sign-up and when a new version of the texts is accepted).
--   delete_my_account()  deletes the caller's account; every table cascades from auth.users,
--                  so backups, friends, AI usage, push subscriptions, feedback … go with it.

create table public.legal_info (
  id integer primary key default 1 check (id = 1),
  name text not null default '',
  address text not null default '',
  email text not null default '',
  -- optional lines for the imprint (e.g. UID number, trade licence, company register)
  extra text not null default '',
  updated_at timestamptz not null default now()
);
insert into public.legal_info (id) values (1) on conflict do nothing;

alter table public.legal_info enable row level security;
create policy "legal info: public read" on public.legal_info for select to anon, authenticated using (true);
grant select on table public.legal_info to anon, authenticated;
revoke insert, update, delete, truncate, references, trigger on table public.legal_info from anon, authenticated;

create table public.consent_log (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  consent jsonb not null
);
create index consent_log_user_idx on public.consent_log (user_id, created_at desc);

alter table public.consent_log enable row level security;
create policy "own consent: read" on public.consent_log for select to authenticated using ((select auth.uid()) = user_id);
grant select on table public.consent_log to authenticated;
revoke insert, update, delete, truncate, references, trigger on table public.consent_log from anon, authenticated;

create or replace function public.log_consent()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.raw_user_meta_data ? 'consent'
     and (tg_op = 'INSERT' or (new.raw_user_meta_data -> 'consent') is distinct from (old.raw_user_meta_data -> 'consent')) then
    insert into public.consent_log (user_id, consent) values (new.id, new.raw_user_meta_data -> 'consent');
  end if;
  return null;
end;
$$;
revoke all on function public.log_consent() from public, anon, authenticated;

create trigger vis_log_consent
  after insert or update of raw_user_meta_data on auth.users
  for each row execute function public.log_consent();

create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  delete from auth.users where id = auth.uid();
end;
$$;
revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
