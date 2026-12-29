-- Permissions for one person, 29 Dec 2026. Everyone starts with what their role can do; an owner can set any action differently for one person.
-- Saved beside the roles in settings 'access', under the person's staff id: {"families.notes":{"desk":"read","<staff id>":"write"}}.
-- The person's own setting comes first, then their role's, then the default. Checked by tests/security/db.test.mjs.
create or replace function public.can_do(p_do text, p_level text default 'read') returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from staff s where s.user_id = auth.uid() and s.active and (s.role = 'owner' or
    coalesce((select coalesce(value -> p_do ->> s.id::text, value -> p_do ->> s.role) from settings where key = 'access'),
      case substr(perm_defaults() ->> p_do, array_position(array['admin','desk','teacher'], s.role), 1) when 'w' then 'write' when 'r' then 'read' else 'none' end)
    = any(case p_level when 'read' then array['read','write'] when 'write' then array['write'] else '{}' end)))
$$;
