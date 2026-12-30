-- Private lessons, 31 Dec 2026 (Tate). Teachers give the times they are free, the office books a student into one, and each lesson is marked done and paid.
-- Nothing here texts or emails a family. Checked by tests/features/privates.test.mjs.
--   privates.book   everyone's lessons and free times    privates.mine  only your own    privates.types  lesson types and prices (needs See prices too)
-- Prices follow the two money switches: a type's price is money.prices, what a booking costs is money.paid (0070).
do $$ declare d text := pg_get_functiondef('public.perm_defaults()'::regprocedure); n text; begin
  n := replace(d, '"problems.report":"www"', '"problems.report":"www", "privates.book":"ww-", "privates.mine":"www", "privates.types":"w--"');
  if n = d then raise exception 'perm_defaults: place not found'; end if; execute n;
  d := pg_get_functiondef('public.perm_needs_prices()'::regprocedure); n := replace(d, '''events.build''', '''events.build'', ''privates.types''');
  if n = d then raise exception 'perm_needs_prices: place not found'; end if; execute n;
  -- being able to report a problem, see certificates or set lesson types is no reason to read families
  d := pg_get_functiondef('public.sees_people(boolean)'::regprocedure); n := replace(replace(d, '''automations'')', '''automations'', ''problems'')'), '''settings.ghl'')', '''settings.ghl'', ''settings.certs'', ''privates.types'')');
  if n = d or n not like '%''problems''%' or n not like '%''privates.types''%' then raise exception 'sees_people: place not found'; end if; execute n;
end $$;

create table public.private_types (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(btrim(name)) between 1 and 80),
  mins int not null check (mins between 15 and 180),
  price numeric(8,2) check (price >= 0), -- null: not set yet
  active boolean not null default true,
  sort int not null default 0
);
insert into public.private_types (name, mins, sort) values ('30 minutes', 30, 1), ('45 minutes', 45, 2), ('1 hour', 60, 3);

create table public.private_times ( -- when a teacher is free to give one
  id uuid primary key default gen_random_uuid(),
  staff_id uuid not null references public.staff(id) on delete cascade,
  date date not null,
  start_time time not null,
  end_time time not null,
  check (end_time > start_time),
  unique (staff_id, date, start_time)
);

create table public.private_bookings (
  id uuid primary key default gen_random_uuid(),
  staff_id uuid not null references public.staff(id),
  student_id uuid not null references public.students(id) on delete cascade,
  type_name text not null,
  date date not null,
  start_time time not null,
  end_time time not null,
  price numeric(8,2),
  status text not null default 'booked' check (status in ('booked', 'done', 'no_show', 'cancelled')),
  paid boolean not null default false,
  notes text check (length(notes) <= 1000),
  booked_by uuid references public.staff(id),
  created_at timestamptz not null default now()
);
create index on public.private_bookings (staff_id, date);
create index on public.private_bookings (student_id);
create index on public.private_bookings (date);

alter table public.private_types enable row level security; alter table public.private_times enable row level security; alter table public.private_bookings enable row level security;
revoke all on public.private_types, public.private_times, public.private_bookings from anon;
create policy perm_read on public.private_types for select to authenticated using ((select can_any('privates.book:read', 'privates.mine:write', 'privates.types:write')));
create policy perm_insert on public.private_types for insert to authenticated with check ((select can_do('privates.types', 'write')));
create policy perm_update on public.private_types for update to authenticated using ((select can_do('privates.types', 'write'))) with check ((select can_do('privates.types', 'write')));
create policy perm_read on public.private_times for select to authenticated using ((select can_do('privates.book', 'read')) or ((select can_do('privates.mine', 'write')) and staff_id = (select my_staff_id())));
create policy perm_insert on public.private_times for insert to authenticated with check ((select can_do('privates.book', 'write')) or ((select can_do('privates.mine', 'write')) and staff_id = (select my_staff_id())));
create policy perm_delete on public.private_times for delete to authenticated using ((select can_do('privates.book', 'write')) or ((select can_do('privates.mine', 'write')) and staff_id = (select my_staff_id())));
-- bookings are made by private_book below, never put in directly, and are cancelled, never deleted
create policy perm_read on public.private_bookings for select to authenticated using ((select can_do('privates.book', 'read')) or ((select can_do('privates.mine', 'write')) and staff_id = (select my_staff_id())));
create policy perm_update on public.private_bookings for update to authenticated using ((select can_do('privates.book', 'write')) or ((select can_do('privates.mine', 'write')) and staff_id = (select my_staff_id())))
  with check ((select can_do('privates.book', 'write')) or ((select can_do('privates.mine', 'write')) and staff_id = (select my_staff_id())));

/** Books a student into a teacher's free time. One at a time for each teacher, so two people can't take the same slot. */
create function public.private_book(p_staff uuid, p_type uuid, p_date date, p_start time, p_student uuid, p_notes text default null) returns uuid language plpgsql security definer set search_path = public as $$
declare ty private_types; fin time; st students; new_id uuid; who uuid := my_staff_id();
begin
  if not can_do('privates.book', 'write') then raise exception 'Your permissions don''t include booking private lessons.'; end if;
  select * into ty from private_types where id = p_type and active; if ty.id is null then raise exception 'Choose the lesson length again.'; end if;
  select * into st from students where id = p_student; if st.id is null then raise exception 'Choose a student from the list.'; end if;
  if not exists (select 1 from staff where id = p_staff and active) then raise exception 'That teacher isn''t on the staff list any more.'; end if;
  if p_date is null or p_start is null or extract(epoch from p_start)::int % 900 <> 0 or extract(epoch from p_start) + ty.mins * 60 >= 86400 then raise exception 'Choose a time from the list.'; end if;
  fin := p_start + make_interval(mins => ty.mins);
  perform pg_advisory_xact_lock(hashtext('private_book'), hashtext(p_staff::text));
  if (p_date + p_start) at time zone 'Australia/Sydney' < now() + interval '24 hours' then raise exception 'Private lessons need at least 24 hours'' notice.'; end if;
  if exists (select 1 from settings, jsonb_array_elements(case when jsonb_typeof(value) = 'array' then value else '[]' end) c where key = 'closures' and p_date::text between c ->> 'from' and c ->> 'to') then raise exception 'The studio is closed that day.'; end if;
  if not exists (select 1 from private_times where staff_id = p_staff and date = p_date and start_time <= p_start and end_time >= fin)
    or exists (select 1 from private_bookings where staff_id = p_staff and date = p_date and status <> 'cancelled' and start_time < fin and end_time > p_start)
    -- their classes: from the published roster (0072), or the usual teacher in a week with no classes rostered yet. The same as takers() in site/app.js.
    or exists (select 1 from classes c where c.active and c.day = extract(isodow from p_date) - 1 and c.start_time < fin and c.end_time > p_start and case
      when exists (select 1 from shifts where date between date_trunc('week', p_date)::date and date_trunc('week', p_date)::date + 5 and status = 'published' and replaces is null and class_ids <> '{}')
        then exists (select 1 from shifts where date = p_date and staff_id = p_staff and status = 'published' and replaces is null and c.id = any(class_ids))
      else c.teacher_id = p_staff end) then
    raise exception 'That time isn''t free any more. Choose another.'; end if;
  insert into private_bookings (staff_id, student_id, type_name, date, start_time, end_time, price, notes, booked_by) values (p_staff, p_student, ty.name, p_date, p_start, fin, ty.price, nullif(btrim(p_notes), ''), who) returning id into new_id;
  if p_staff is distinct from who then insert into tasks (title, family_id, assigned_to, created_by)
    values ('New private lesson: ' || st.first || ' ' || st.last || ', ' || to_char(p_date, 'FMDy FMDD Mon') || ' at ' || to_char(p_date + p_start, 'FMHH12:MIam'), st.family_id, p_staff, who); end if;
  return new_id;
end $$;
revoke all on function public.private_book(uuid, uuid, date, time, uuid, text) from public, anon;
grant execute on function public.private_book(uuid, uuid, date, time, uuid, text) to authenticated;

-- after booking, only where it's up to, paid and the notes change. A teacher marks their own done or not; cancelling and paid are the office's.
create function public.private_guard() returns trigger language plpgsql security definer set search_path = public as $$
declare st students;
begin
  if auth.uid() is null then return new; end if;
  if to_jsonb(new) - '{status,paid,notes}'::text[] is distinct from to_jsonb(old) - '{status,paid,notes}'::text[] then raise exception 'To change the time, teacher or student, cancel this lesson and book it again.'; end if;
  if old.status = 'cancelled' and new.status <> 'cancelled' then raise exception 'This lesson was cancelled. Book it again instead.'; end if;
  if not can_do('privates.book', 'write') and (new.paid is distinct from old.paid or new.notes is distinct from old.notes or (new.status = 'cancelled' and old.status <> 'cancelled')) then raise exception 'Ask the office to change that.'; end if;
  if new.status = 'cancelled' and old.status = 'booked' and old.date >= (now() at time zone 'Australia/Sydney')::date and old.staff_id is distinct from my_staff_id() then
    select * into st from students where id = old.student_id;
    insert into tasks (title, family_id, assigned_to, created_by) values ('Private lesson cancelled: ' || st.first || ' ' || st.last || ', ' || to_char(old.date, 'FMDy FMDD Mon') || ' at ' || to_char(old.date + old.start_time, 'FMHH12:MIam'), st.family_id, old.staff_id, my_staff_id());
  end if;
  return new;
end $$;
revoke all on function public.private_guard() from public, anon;
create trigger private_guard before update on public.private_bookings for each row execute function public.private_guard();

-- money: the same two switches as everything else
do $$ declare d text := pg_get_functiondef('masked.money_cols()'::regprocedure); n text; tb text; begin
  n := replace(d, '(''print_requests'', ''cost'', ''money.paid:read'')', '(''print_requests'', ''cost'', ''money.paid:read''), (''private_types'', ''price'', ''money.prices:read''), (''private_bookings'', ''price'', ''money.paid:read'')');
  if n = d then raise exception 'money_cols: place not found'; end if; execute n;
  foreach tb in array array['private_types', 'private_bookings'] loop execute format('create trigger money_guard before insert or update on public.%I for each row execute function public.money_guard()', tb); end loop;
end $$;
select private.money_views();

/** The tables hub_load has no room for (Postgres stops at 50 in one go), in one request. Each keeps its own access rules. */
create function public.hub_more(p_today date) returns jsonb language sql stable set search_path = public as $$
  select jsonb_build_object(
    'problems', (select coalesce(jsonb_agg(x), '[]') from problems x),
    'staff_certs', (select coalesce(jsonb_agg(x), '[]') from staff_certs x),
    'private_types', (select coalesce(jsonb_agg(x), '[]') from see_private_types x),
    'private_times', (select coalesce(jsonb_agg(x), '[]') from private_times x where x.date >= p_today),
    'private_bookings', (select coalesce(jsonb_agg(x), '[]') from see_private_bookings x where x.date >= p_today - 92))
$$;
revoke all on function public.hub_more(date) from public, anon; grant execute on function public.hub_more(date) to authenticated;

-- deleting a family's data: lessons that were paid for stay with the name only, like other payments
do $$ declare d text := pg_get_functiondef('public.family_erase(uuid)'::regprocedure); n text; r record; begin
  for r in select * from (values
    ('delete from parties where family_id = f.id and coalesce(deposit, 0) = 0 and coalesce(total, 0) = 0;', E'delete from parties where family_id = f.id and coalesce(deposit, 0) = 0 and coalesce(total, 0) = 0;\n  delete from private_bookings where student_id = any(ks) and not paid;'),
    ('(select count(*) from parties where family_id = f.id)', '(select count(*) from parties where family_id = f.id) + (select count(*) from private_bookings where student_id = any(ks))'),
    ('update parties set mobile = null, email = null, notes = null where family_id = f.id;', E'update parties set mobile = null, email = null, notes = null where family_id = f.id;\n    update private_bookings set notes = null where student_id = any(ks);'),
    ('union select student_id from incidents where student_id = any(ks)', 'union select student_id from private_bookings where student_id = any(ks) union select student_id from incidents where student_id = any(ks)')) v(a, b) loop
    n := replace(d, r.a, r.b); if n = d then raise exception 'family_erase: place not found: %', r.a; end if; d := n;
  end loop; execute d; end $$;
