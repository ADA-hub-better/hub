-- Money is its own permission, 30 Dec 2026. Nobody but an owner sees any until an owner switches it on for them:
--   money.prices  what things cost (memberships, shop, event fees, the class pass, joining fee)
--   money.paid    what families pay and owe (overdue amounts, booking and party amounts, print costs, takings)
-- It is kept out of reach here, not just hidden on the screens: staff can't read a money column from its table at all. The app reads those tables
-- through see_<table>, which has the same rows and columns with the money empty (null) unless that person may see it.
-- ADDING A COLUMN to one of those tables? End your migration with  select private.money_views();  or staff can't read the new column.
-- Also: a login with everything switched off can no longer read families, children or what they are in, and phone alerts follow permissions.
-- Checked by tests/security/money.test.mjs.

-- ---------- 1. the two switches, and the things that can't be done without knowing the price ----------
do $$ declare d text := pg_get_functiondef('public.perm_defaults()'::regprocedure); n text; begin
  n := replace(d, '"today.tasks":"www"', '"money.prices":"---", "money.paid":"---", "today.tasks":"www"');
  if n = d then raise exception 'perm_defaults: place not found'; end if; execute n; end $$;

/** These need "See prices" as well: every one of them shows or sets a price. Has to match NEEDS_PRICES in site/app.js. */
create or replace function public.perm_needs_prices() returns text[] language sql immutable set search_path = public as $$
  select array['memberships.changes', 'passes.joining', 'recommend.plans', 'settings.plans', 'shop.products', 'events.build'] $$;

/** May this person do this? For the server (phone alerts); can_do asks it about whoever is signed in. */
create or replace function public.staff_may(p_staff uuid, p_do text, p_level text default 'read') returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from staff s where s.id = p_staff and s.active and (s.role = 'owner' or (
    coalesce((select coalesce(value -> p_do ->> s.id::text, value -> p_do ->> s.role) from settings where key = 'access'),
      case substr(perm_defaults() ->> p_do, array_position(array['admin','desk','teacher'], s.role), 1) when 'w' then 'write' when 'r' then 'read' else 'none' end)
    = any(case p_level when 'read' then array['read','write'] when 'write' then array['write'] else '{}' end)
    and (not p_do = any(perm_needs_prices()) or staff_may(p_staff, 'money.prices', 'read')))))
$$;
create or replace function public.can_do(p_do text, p_level text default 'read') returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select staff_may(s.id, p_do, p_level) from staff s where s.user_id = auth.uid() and s.active), false)
$$;
revoke all on function public.perm_needs_prices(), public.staff_may(uuid, text, text) from public, anon, authenticated;
grant execute on function public.staff_may(uuid, text, text) to service_role;

-- ---------- 2. has a fee, owes money, took a deposit: yes or no, without the amount ----------
alter table public.event_groups add column if not exists has_fee boolean generated always as (coalesce(fee, 0) > 0) stored;
alter table public.parties add column if not exists has_deposit boolean generated always as (coalesce(deposit, 0) > 0) stored;
alter table public.efc_members add column if not exists owes boolean generated always as (coalesce(overdue, 0) > 0) stored;

-- ---------- 3. the money columns, and who may see each ----------
create schema if not exists masked; -- not one the API serves
grant usage on schema masked to authenticated, service_role;
create or replace function masked.money_cols() returns table (t text, col text, needs text) language sql immutable as $$
  values ('plans', 'weekly_price', 'money.prices:read'), ('products', 'price', 'money.prices:read'), ('event_groups', 'fee', 'money.prices:read'),
    ('efc_members', 'overdue', 'money.paid:read'), ('efc_members', 'next_amount', 'money.paid:read'),
    ('efc_members', 'owes', 'money.paid:read care.overdue:read'), -- the overdue list works without the amounts
    ('event_bookings', 'amount', 'money.paid:read'), ('pass_requests', 'amount', 'money.paid:read'),
    ('parties', 'total', 'money.paid:read'), ('parties', 'deposit', 'money.paid:read'),
    ('print_requests', 'cost', 'money.paid:read'), ('print_requests', 'est_cost', 'money.paid:read') $$;

/** The money in one table, by row id: only the columns this person may see, and no rows at all if that's none. */
create or replace function masked.money(p_t text) returns table (id text, v jsonb) language plpgsql stable security definer set search_path = public as $$
declare parts text;
begin
  select string_agg(format('%L, x.%I', m.col, m.col), ', ') into parts from masked.money_cols() m where m.t = p_t and can_any(variadic string_to_array(m.needs, ' '));
  if parts is null then return; end if;
  return query execute format('select x.id::text, jsonb_build_object(%s) from public.%I x', parts, p_t);
end $$;
revoke all on function masked.money(text), masked.money_cols() from public;
grant execute on function masked.money(text), masked.money_cols() to authenticated, service_role;

/** Makes see_<table> again for each table with money in it, and lets staff read every column but the money. Run it after adding a column. */
create or replace function private.money_views() returns void language plpgsql set search_path = public as $$
declare tb text; cols text; free text;
begin
  for tb in select distinct m.t from masked.money_cols() m loop
    select string_agg(case when m.col is null then format('x.%I', a.attname) else format('(m.v ->> %L)::%s as %I', a.attname, format_type(a.atttypid, a.atttypmod), a.attname) end, ', ' order by a.attnum),
      string_agg(quote_ident(a.attname), ', ') filter (where m.col is null)
      into cols, free from pg_attribute a left join masked.money_cols() m on m.t = tb and m.col = a.attname
      where a.attrelid = format('public.%I', tb)::regclass and a.attnum > 0 and not a.attisdropped;
    execute format('drop view if exists public.%I', 'see_' || tb);
    execute format('create view public.%I with (security_invoker = true) as select %s from public.%I x left join masked.money(%L) m on m.id = x.id::text', 'see_' || tb, cols, tb, tb);
    execute format('revoke all on public.%I from public, anon, authenticated', 'see_' || tb);
    execute format('grant select on public.%I to authenticated, service_role', 'see_' || tb);
    execute format('revoke select on public.%I from public, anon, authenticated', tb);
    execute format('grant select (%s) on public.%I to authenticated', free, tb);
  end loop;
end $$;
revoke all on function private.money_views() from public;
select private.money_views();

/** Someone who can't see money can't change it either. Only for staff writing directly: the parents' pages and the card payments go through functions of their own. */
create or replace function public.money_guard() returns trigger language plpgsql set search_path = public as $$
declare m record; n jsonb := to_jsonb(new); o jsonb := case when tg_op = 'UPDATE' then to_jsonb(old) end;
begin
  if current_user <> 'authenticated' then return new; end if;
  for m in select * from masked.money_cols() c where c.t = tg_table_name and c.col <> 'owes' loop
    if (case when o is null then coalesce((n ->> m.col)::numeric, 0) <> 0 else n -> m.col is distinct from o -> m.col end) and not can_any(variadic string_to_array(m.needs, ' ')) then
      raise exception 'Your permissions don''t include money. An owner can change that in Settings, Staff access.'; end if;
  end loop;
  return new;
end $$;
do $$ declare tb text; begin
  for tb in select distinct t from masked.money_cols() loop
    execute format('drop trigger if exists money_guard on public.%I', tb);
    execute format('create trigger money_guard before insert or update on public.%I for each row execute function public.money_guard()', tb);
  end loop;
end $$;

-- opening the hub reads the same way
do $$ declare d text := pg_get_functiondef('public.hub_load(date)'::regprocedure); n text; tb text; begin
  for tb in select distinct t from masked.money_cols() loop
    n := regexp_replace(d, 'from (public\.)?' || tb || ' x', 'from see_' || tb || ' x'); if n = d then raise exception 'hub_load: % not found', tb; end if; d := n;
  end loop; execute d; end $$;

-- ---------- 4. prices kept in settings: the class pass, and the joining fee (which moves out of the studio details everyone reads) ----------
insert into public.settings (key, value) select 'fees', jsonb_build_object('joining_fee', value -> 'joining_fee') from public.settings where key = 'studio' and coalesce(value ->> 'joining_fee', '') <> '' on conflict (key) do nothing;
create or replace function public.settings_fees_guard() returns trigger language plpgsql set search_path = public as $$
begin new.value := new.value - 'joining_fee'; return new; end $$; -- a tab opened before this change may still send it
drop trigger if exists settings_fees_guard on public.settings;
create trigger settings_fees_guard before insert or update on public.settings for each row when (new.key = 'studio' and jsonb_typeof(new.value) = 'object') execute function public.settings_fees_guard();
update public.settings set value = value where key = 'studio' and value ? 'joining_fee';
drop policy perm_read on public.settings;
create policy perm_read on public.settings for select to authenticated using ((select is_staff()) and (key not in ('pass', 'fees') or (select can_do('money.prices', 'read'))));
create policy fees_insert on public.settings for insert to authenticated with check (key = 'fees' and (select can_do('settings.studio', 'write')) and (select can_do('money.prices', 'read')));
create policy fees_update on public.settings for update to authenticated using (key = 'fees' and (select can_do('settings.studio', 'write')) and (select can_do('money.prices', 'read')))
  with check (key = 'fees' and (select can_do('settings.studio', 'write')) and (select can_do('money.prices', 'read')));

-- ---------- 5. a login with nothing to do with families can't read them ----------
-- Rolls, My Day, passes, holds and more all need names, so any of those permissions is enough. A permission not listed here counts as needing them.
create or replace function public.sees_people(p_families boolean default true) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from jsonb_object_keys(perm_defaults()) k
    where split_part(k, '.', 1) not in ('today', 'learn', 'roster', 'shop', 'prints', 'claude', 'money', 'workflows', 'automations')
      and k not in ('timetable.classes', 'progress.levels', 'progress.skills', 'events.approve', 'events.build', 'events.delete',
        'settings.studio', 'settings.closures', 'settings.staff', 'settings.plans', 'settings.scripts', 'settings.checklists', 'settings.ghl')
      and not (p_families and k in ('timetable.view', 'timetable.tv')) -- these show numbers and first names, never contact details
      and can_do(k)) or can_do('automations.queue')
$$;
revoke all on function public.sees_people(boolean) from public, anon; grant execute on function public.sees_people(boolean) to authenticated, service_role;
do $$ declare tb text; pn text; begin
  foreach tb in array array['families', 'mail_suppress', 'text_suppress', 'students', 'memberships', 'enrolments', 'attendance', 'makeups', 'trials', 'holds', 'event_entries', 'student_skills', 'pass_picks', 'game_state'] loop
    pn := case tb when 'game_state' then 'game_state_staff' else 'perm_read' end;
    execute format('alter policy %I on public.%I using ((select public.sees_people(%L)))', pn, tb, tb in ('families', 'mail_suppress', 'text_suppress'));
  end loop;
end $$;

-- ---------- 6. buttons that were on screen but refused here ----------
-- the fact find on a trial is saved as a note, and a recommendation can add the family, the child and who referred them
alter policy perm_insert on public.notes with check ((select can_any('families.notes:write', 'care.missing:write', 'care.fresh:write', 'care.overdue:write', 'memberships.cancels:write', 'events.students:write', 'incidents.reports:write', 'passes.list:write')));
do $$ declare r record; n text; begin
  for r in select tablename t, policyname p, cmd, coalesce(with_check, qual) q from pg_policies where schemaname = 'public' and tablename in ('families', 'students', 'referrals') and cmd in ('INSERT', 'UPDATE') loop
    if r.t = 'referrals' and r.cmd = 'UPDATE' then continue; end if;
    n := replace(r.q, 'ARRAY[', 'ARRAY[''recommend.plans:write''::text, '); if n = r.q then raise exception '% %: place not found', r.t, r.cmd; end if;
    if r.cmd = 'INSERT' then execute format('alter policy %I on public.%I with check (%s)', r.p, r.t, n); else execute format('alter policy %I on public.%I using (%s) with check (%s)', r.p, r.t, n, n); end if;
  end loop;
end $$;
-- starting a membership from the family page marks the class pass joined and the friend's reward earned
do $$ declare r record; n text; begin
  for r in select tablename t, policyname p, qual q from pg_policies where schemaname = 'public' and tablename in ('trials', 'referrals') and cmd = 'UPDATE' loop
    n := replace(r.q, 'ARRAY[', 'ARRAY[''families.membership:write''::text, '); if n = r.q then raise exception '%: place not found', r.t; end if;
    execute format('alter policy %I on public.%I using (%s) with check (%s)', r.p, r.t, n, n);
  end loop;
end $$;
-- a recommendation fills in the parent's details and the child's name and birthday
do $$ declare d text := pg_get_functiondef('public.parts_guard()'::regprocedure); n text; begin
  n := replace(d, '''families.list:write'', ''memberships.holds:write'', ''memberships.cancels:write''', '''families.list:write'', ''memberships.holds:write'', ''memberships.cancels:write'', ''recommend.plans:write''');
  if n = d then raise exception 'parts_guard: families not found'; end if; d := n;
  n := replace(d, 'and not can_do(''families.children'', ''write'')', 'and not (can_do(''families.children'', ''write'') or (can_do(''recommend.plans'', ''write'') and (new.first, new.last, new.school_year, new.medical, new.media_ok) is not distinct from (old.first, old.last, old.school_year, old.medical, old.media_ok)))');
  if n = d then raise exception 'parts_guard: students not found'; end if; execute n; end $$;

-- ---------- 7. the activity log holds payment amounts and everyone's actions: owners, and your own lines ----------
alter policy audit_read on public.audit using ((select is_owner()) or by = (select my_staff_id()));

-- ---------- 8. "Card payment to check" to-dos say how much was paid (event_paid and pass_paid make them) ----------
do $$ declare r record; c text := ' and (title not like ''Card payment to check:%'' or (select can_do(''money.paid'', ''read'')))'; begin
  for r in select policyname p, cmd, qual q from pg_policies where schemaname = 'public' and tablename = 'tasks' and cmd in ('SELECT', 'UPDATE', 'DELETE') loop
    if r.cmd = 'UPDATE' then execute format('alter policy %I on public.tasks using ((%s)%s) with check ((%s)%s)', r.p, r.q, c, r.q, c);
    else execute format('alter policy %I on public.tasks using ((%s)%s)', r.p, r.q, c); end if;
  end loop;
end $$;
