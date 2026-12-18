-- Friend names are shown to other people. Strip invisible and control
-- characters (zero-width, bidi overrides that flip text) and refuse markup
-- characters, so a name can never smuggle in hidden text or HTML.
create or replace function public.friend_profile(new_name text)
 returns table(name text, code text)
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare
  me uuid := (select auth.uid());
  c text;
  alphabet text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
begin
  if me is null then raise exception 'not signed in'; end if;
  new_name := regexp_replace(coalesce(new_name, ''), '[\x01-\x1f\x7f\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff<>]', '', 'g');
  new_name := btrim(regexp_replace(new_name, '\s+', ' ', 'g'));
  if length(new_name) < 1 or length(new_name) > 40 then raise exception 'name'; end if;
  if exists (select 1 from public.friend_profiles p where p.user_id = me) then
    update public.friend_profiles p set name = new_name where p.user_id = me;
  else
    loop
      c := '';
      for i in 1..6 loop c := c || substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1); end loop;
      exit when not exists (select 1 from public.friend_profiles p where p.code = c);
    end loop;
    insert into public.friend_profiles (user_id, name, code) values (me, new_name, c);
  end if;
  return query select p.name, p.code from public.friend_profiles p where p.user_id = me;
end;
$function$;

alter table public.friend_profiles drop constraint if exists friend_profiles_name_clean;
alter table public.friend_profiles add constraint friend_profiles_name_clean check (
  length(name) between 1 and 40
  and name !~ '[\x01-\x1f\x7f\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff<>]'
);
