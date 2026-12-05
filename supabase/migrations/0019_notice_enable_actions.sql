-- pop-up buttons that switch a setting on right away (handled in components/Notices.tsx)
alter table public.notices drop constraint notices_action_check;
alter table public.notices add constraint notices_action_check
  check (action is null or action in ('paywall', 'settings', 'enable:verse') or action like 'https://%');
