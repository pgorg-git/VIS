-- Rep counter prototype: raw motion recordings for tuning the detection.
-- Only dev accounts can send (and read) them; normal users never see the option.
create table public.rep_recordings (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  exercise text not null default '',
  counted integer not null,
  actual integer,
  note text not null default '',
  -- { startedAt, samples: [[t, ax, ay, az], …], reps: [t, …], ua }
  data jsonb not null check (pg_column_size(data) < 2000000)
);

alter table public.rep_recordings enable row level security;
create policy "dev: insert recordings" on public.rep_recordings
  for insert to authenticated with check ((select auth.uid()) = user_id and public.ai_is_dev());
create policy "dev: read recordings" on public.rep_recordings
  for select to authenticated using (public.ai_is_dev());
grant select, insert on table public.rep_recordings to authenticated;
revoke all on table public.rep_recordings from anon;
