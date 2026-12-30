-- The event planner, 30 Dec 2026 (Tate). One screen to plan, book and run camps, workshops, shows and exams.
--  1. An event without a booking page can still be shown on the public calendar (an owner decides).
--  2. Children are signed in and out on the day, with who did it and who collected them.
--  3. Each event has its own list of things to get done.
--  4. Staff can take a child off a day or move them to another one, and the online booking follows, so the place is really free.
--  5. The booking page: each child can come on different days, and a show's routines are never offered as days to book.
-- Safe to run twice.

-- ---------- 1. on the public calendar ----------
alter table public.events add column if not exists show_public boolean not null default false;
create or replace function public.events_public_guard() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or public.can_do('events.approve', 'write') then return new; end if;
  if new.show_public and (tg_op = 'INSERT' or not old.show_public) then raise exception 'Only an owner can put an event on the public calendar.'; end if;
  if tg_op = 'UPDATE' and old.show_public and not new.show_public then raise exception 'Only an owner can take an event off the public calendar.'; end if;
  return new;
end $$;
revoke all on function public.events_public_guard() from public, anon, authenticated;
drop trigger if exists events_public_guard on public.events;
create trigger events_public_guard before insert or update of show_public on public.events for each row execute function public.events_public_guard();

-- someone who can't see prices can plan an event, but it can't take bookings as "free" by accident
create or replace function public.events_price_guard() returns trigger language plpgsql set search_path = public as $$
begin
  if new.pack = 'live' and new.details ->> 'price_unset' = 'true' then raise exception 'Set the price first, or 0 if it is free.'; end if;
  return new;
end $$;
revoke all on function public.events_price_guard() from public, anon, authenticated;
drop trigger if exists events_price_guard on public.events;
create trigger events_price_guard before insert or update on public.events for each row execute function public.events_price_guard();

-- ---------- 2. signing in and out ----------
alter table public.event_entries add column if not exists in_at timestamptz, add column if not exists in_by uuid references public.staff(id) on delete set null,
  add column if not exists out_at timestamptz, add column if not exists out_by uuid references public.staff(id) on delete set null, add column if not exists out_to text check (length(out_to) <= 80);
-- the server writes the time and the name of whoever is signed in, so neither can be made up. parts_guard already asks for events.students.
create or replace function public.event_entries_stamp() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return new; end if;
  if tg_op = 'INSERT' then new.in_by := null; new.out_by := null;
    if new.in_at is not null then new.in_at := now(); new.in_by := my_staff_id(); end if;
    if new.out_at is not null then new.out_at := now(); new.out_by := my_staff_id(); end if;
    return new; end if;
  if new.in_at is distinct from old.in_at then new.in_at := case when new.in_at is null then null else now() end; new.in_by := case when new.in_at is null then null else my_staff_id() end; else new.in_by := old.in_by; end if;
  if new.out_at is distinct from old.out_at then new.out_at := case when new.out_at is null then null else now() end; new.out_by := case when new.out_at is null then null else my_staff_id() end; else new.out_by := old.out_by; end if;
  if new.out_at is not null and new.in_at is null then raise exception 'Sign them in first.'; end if;
  if new.out_at is null then new.out_to := null; end if;
  return new;
end $$;
revoke all on function public.event_entries_stamp() from public, anon, authenticated;
drop trigger if exists event_entries_stamp on public.event_entries;
create trigger event_entries_stamp before insert or update on public.event_entries for each row execute function public.event_entries_stamp();

-- ---------- 3. things to get done for an event ----------
create table if not exists public.event_todos (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  title text not null check (length(trim(title)) between 1 and 200),
  due date, who uuid references public.staff(id) on delete set null,
  done_at timestamptz, done_by uuid references public.staff(id) on delete set null,
  sort int not null default 0, created_at timestamptz not null default now()
);
create index if not exists event_todos_event on public.event_todos (event_id);
alter table public.event_todos enable row level security;
revoke all on public.event_todos from anon;
drop policy if exists perm_read on public.event_todos; drop policy if exists perm_insert on public.event_todos; drop policy if exists perm_update on public.event_todos; drop policy if exists perm_delete on public.event_todos;
create policy perm_read on public.event_todos for select to authenticated using ((select can_do('events.list', 'read')));
create policy perm_insert on public.event_todos for insert to authenticated with check ((select can_any('events.list:write', 'events.build:write')));
create policy perm_update on public.event_todos for update to authenticated using ((select can_do('events.list', 'write'))) with check ((select can_do('events.list', 'write')));
create policy perm_delete on public.event_todos for delete to authenticated using ((select can_do('events.list', 'write')));

-- who ticked it and when come from the server
create or replace function public.event_todos_stamp() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return new; end if;
  if tg_op = 'UPDATE' and new.done_at is not distinct from old.done_at then new.done_by := old.done_by; return new; end if;
  new.done_at := case when new.done_at is null then null else now() end; new.done_by := case when new.done_at is null then null else my_staff_id() end;
  return new;
end $$;
revoke all on function public.event_todos_stamp() from public, anon, authenticated;
drop trigger if exists event_todos_stamp on public.event_todos;
create trigger event_todos_stamp before insert or update on public.event_todos for each row execute function public.event_todos_stamp();

-- ---------- 4. taking a child off, or moving them ----------
-- how many places are left on a day (null = no limit). Children staff added count too, once each.
create or replace function public.event_left(p_group uuid) returns int language sql stable security definer set search_path = public as $$
  select case when g.capacity is null then null else greatest(0, g.capacity
    - (select count(*) from event_bookings b where b.group_id = g.id and (b.status in ('paid', 'pay_at_studio') or b.status = 'pending' and b.held_until > now()))
    - (select count(*) from event_entries en where en.group_id = g.id and not exists (select 1 from event_bookings b2 where b2.group_id = g.id and b2.student_id = en.student_id and (b2.status in ('paid', 'pay_at_studio') or b2.status = 'pending' and b2.held_until > now()))))::int end
  from event_groups g where g.id = p_group
$$;
revoke all on function public.event_left(uuid) from public, anon, authenticated;

-- p_entry: a child on the day. p_booking: an online booking that was never paid, so there's no child on the day yet.
create or replace function public.event_take_off(p_entry uuid default null, p_booking uuid default null) returns jsonb language plpgsql security definer set search_path = public as $$
declare en event_entries; b event_bookings; was_paid boolean := false; kid text; day text; ev text; fid uuid; r text; note text;
begin
  if not can_do('events.students', 'write') then raise exception 'Your permissions don''t include changing who is in an event.'; end if;
  if p_entry is not null then
    select * into en from event_entries where id = p_entry for update;
    if en.id is null then return jsonb_build_object('ok', true, 'refund', false); end if;
    select * into b from event_bookings where group_id = en.group_id and student_id = en.student_id and status in ('paid', 'pay_at_studio') order by created_at desc limit 1 for update;
    was_paid := en.paid or coalesce(b.status = 'paid', false); r := b.ref;
    select first || ' ' || last, family_id into kid, fid from students where id = en.student_id;
    update event_bookings set status = 'cancelled' where group_id = en.group_id and student_id = en.student_id and status in ('paid', 'pay_at_studio', 'pending');
    delete from event_entries where id = en.id;
  else
    select * into b from event_bookings where id = p_booking for update;
    if b.id is null then raise exception 'That booking isn''t there any more.'; end if;
    if b.status <> 'pending' then raise exception 'That booking has changed. Refresh and try again.'; end if;
    if b.held_until > now() then raise exception 'They are on the payment page now. Try again in half an hour.'; end if;
    update event_bookings set status = 'cancelled' where id = b.id;
    return jsonb_build_object('ok', true, 'refund', false);
  end if;
  select g.name, e.name into day, ev from event_groups g join events e on e.id = g.event_id where g.id = en.group_id;
  if was_paid then -- the hub never moves money: someone checks it
    note := left('Refund or credit to check: ' || kid || ' was taken off ' || ev || ' (' || day || ')' || coalesce(', booking ' || r, ''), 300);
    insert into tasks (title, due, family_id, created_by) values (note, syd_today(), fid, my_staff_id());
  end if;
  insert into audit (action, detail) values ('event_take_off', jsonb_build_object('event', ev, 'day', day, 'student', en.student_id, 'paid', was_paid, 'by', my_staff_id()));
  return jsonb_build_object('ok', true, 'refund', was_paid);
end $$;

create or replace function public.event_move(p_entry uuid, p_group uuid) returns void language plpgsql security definer set search_path = public as $$
declare en event_entries; a event_groups; z event_groups; l int;
begin
  if not can_do('events.students', 'write') then raise exception 'Your permissions don''t include changing who is in an event.'; end if;
  select * into en from event_entries where id = p_entry for update; if en.id is null then raise exception 'They aren''t on that day any more.'; end if;
  select * into a from event_groups where id = en.group_id;
  select * into z from event_groups where id = p_group and event_id = en.event_id for update; if z.id is null then raise exception 'Pick another day of the same event.'; end if;
  if z.id = a.id then return; end if;
  if z.date is not null and z.date < syd_today() then raise exception 'That day has already been.'; end if;
  if exists (select 1 from event_entries where group_id = z.id and student_id = en.student_id) then raise exception 'They are already on that day.'; end if;
  if (en.paid or exists (select 1 from event_bookings where group_id = a.id and student_id = en.student_id and status = 'paid')) and a.fee <> z.fee then raise exception 'That day has a different price and this one is paid. Take them off and add them again, so the payment gets checked.'; end if;
  l := event_left(z.id); if l is not null and l < 1 then raise exception 'That day is full.'; end if;
  -- an unpaid try left over for the new day goes; the real booking moves with the child
  update event_bookings set status = 'cancelled' where group_id = z.id and student_id = en.student_id and status = 'pending';
  update event_bookings set group_id = z.id, amount = case when status = 'pay_at_studio' then z.fee else amount end where group_id = a.id and student_id = en.student_id and status in ('paid', 'pay_at_studio');
  update event_entries set group_id = z.id, in_at = null, out_at = null where id = en.id;
end $$;
revoke all on function public.event_take_off(uuid, uuid), public.event_move(uuid, uuid) from public, anon;
grant execute on function public.event_take_off(uuid, uuid), public.event_move(uuid, uuid) to authenticated;

-- a day with children booked online can't be deleted from under them (deleting the event is checked the same way)
create or replace function public.event_groups_keep() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and exists (select 1 from event_bookings where group_id = old.id and (status in ('paid', 'pay_at_studio') or status = 'pending' and held_until > now())) then
    raise exception 'Families have booked %. Move the children or take them off first.', old.name; end if;
  return old;
end $$;
revoke all on function public.event_groups_keep() from public, anon, authenticated;
drop trigger if exists event_groups_keep on public.event_groups;
create trigger event_groups_keep before delete on public.event_groups for each row execute function public.event_groups_keep();

-- ---------- 5. the booking page ----------
-- changed in place, so other changes to these functions are kept
do $$ declare d text; n text; begin
  d := pg_get_functiondef('public.event_public(text,text)'::regprocedure);
  if d not like '%per_child%' then
    n := replace(d, $a$'live', e.pack = 'live',$a$, $b$'live', e.pack = 'live', 'per_child', true,$b$); if n = d then raise exception 'event_public: start not found'; end if; d := n;
    -- a child whose booking was cancelled and who was added again still takes a place
    n := replace(d, 'where b2.group_id = g.id and b2.student_id = en.student_id)', $b$where b2.group_id = g.id and b2.student_id = en.student_id and (b2.status in ('paid','pay_at_studio') or b2.status = 'pending' and b2.held_until > now()))$b$); if n = d then raise exception 'event_public: places not found'; end if; d := n;
    n := replace(d, '(g.date is null or g.date >= syd_today())', $b$(g.date >= syd_today() or g.date is null and e.kind not in ('concert', 'exam', 'competition', 'other'))$b$); if n = d then raise exception 'event_public: days not found'; end if;
    execute n;
  end if;
  d := pg_get_functiondef('public.event_book(jsonb)'::regprocedure);
  if d not like '%kid->''sessions''%' then
    n := replace(d, 'if g.id is null then continue; end if;', $b$if g.id is null or (jsonb_typeof(kid->'sessions') = 'array' and not (kid->'sessions') ? g.id::text) or (g.date is null and e.kind in ('concert', 'exam', 'competition', 'other')) then continue; end if;$b$);
    if n = d then raise exception 'event_book: day check not found'; end if; execute n;
  end if;
  -- the money permissions (0070) keep a list of columns staff may read: tell it about the new ones
  if to_regprocedure('private.money_views()') is not null then perform private.money_views(); end if;
end $$;
