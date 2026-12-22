-- 22 Dec 2026 (Mark): the info@ Gmail inbox inside the hub (owners, managers and front desk; not teachers).
-- Connected once by an owner through Google's own sign-in. The access it gives is kept here, out of reach of the app:
-- only the gmail function (service role) reads it.
create table if not exists private.connections (
  name text primary key,
  value text not null,
  set_by text,
  at timestamptz not null default now()
);
revoke all on private.connections from public, anon, authenticated;

create or replace function public.is_inbox_staff() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from staff where user_id = auth.uid() and active and role in ('owner','admin','desk'))
$$;

-- only the server (service role) can read or write a connection
create or replace function public.conn_get(p_name text) returns text
language sql stable security definer set search_path = public as $$ select value from private.connections where name = p_name $$;
create or replace function public.conn_set(p_name text, p_value text, p_by text) returns void
language sql security definer set search_path = public as $$
  insert into private.connections (name, value, set_by, at) values (p_name, p_value, p_by, now())
  on conflict (name) do update set value = excluded.value, set_by = excluded.set_by, at = now() $$;
revoke all on function public.conn_get(text) from public, anon, authenticated;
revoke all on function public.conn_set(text, text, text) from public, anon, authenticated;
grant execute on function public.conn_get(text) to service_role;
grant execute on function public.conn_set(text, text, text) to service_role;
