-- "Starts with: Nothing" in Staff access. Someone set to it has only what is switched on for them, whatever their role has, so a feature
-- added later stays off for them too. Saved in settings 'access' as {"*": {"<staff id>": "none"}}.
-- The order everywhere: their own switch, then nothing (if set), then their role's switch, then perm_defaults(). Has to match permSet in site/app.js.

/** What one person's switch is set to: 'write', 'read' or 'none'. Owners aren't looked at here: they always have everything. */
create or replace function private.saved_level(p_staff uuid, p_role text, p_do text) returns text language sql stable security definer set search_path = public as $$
  select coalesce(
    (select coalesce(value -> p_do ->> p_staff::text, case when value -> '*' ->> p_staff::text = 'none' then 'none' end, value -> p_do ->> p_role) from settings where key = 'access'),
    case substr(perm_defaults() ->> p_do, array_position(array['admin','desk','teacher'], p_role), 1) when 'w' then 'write' when 'r' then 'read' else 'none' end)
$$;
revoke all on function private.saved_level(uuid, text, text) from public, anon, authenticated;

create or replace function public.staff_may(p_staff uuid, p_do text, p_level text default 'read') returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from staff s where s.id = p_staff and s.active and (s.role = 'owner' or (
    private.saved_level(s.id, s.role, p_do) = any(case p_level when 'read' then array['read','write'] when 'write' then array['write'] else '{}' end)
    and (not p_do = any(perm_needs_prices()) or staff_may(p_staff, 'money.prices', 'read')))))
$$;

create or replace function private.level_of(s public.staff, p_do text) returns int language sql stable security definer set search_path = public as $$
  select case when s.role = 'owner' then 2 else case private.saved_level(s.id, s.role, p_do) when 'write' then 2 when 'read' then 1 else 0 end end
$$;

-- Staff who can't sign in and had everything switched off one switch at a time now start with nothing instead.
-- Only people with 50 or more switches of their own, every one of them off.
do $$ declare ids text[]; begin
  select array_agg(id) into ids from (
    select s.id::text id from staff s, settings t, jsonb_each(t.value) e
    where t.key = 'access' and not s.active and s.role <> 'owner' and jsonb_typeof(t.value) = 'object' and e.key <> '*' and e.value ? s.id::text
    group by s.id having count(*) >= 50 and bool_and(e.value ->> s.id::text = 'none')) x;
  if ids is null then return; end if;
  update settings set value =
    coalesce((select jsonb_object_agg(k, v - ids) from jsonb_each(value) e(k, v) where v - ids <> '{}'), '{}')
    || jsonb_build_object('*', coalesce(value -> '*', '{}') || (select jsonb_object_agg(i, 'none') from unnest(ids) i))
  where key = 'access';
end $$;
