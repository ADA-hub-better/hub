-- Rostering by class, 30 Dec 2026 (Tate): build the week, submit it, a reviewer approves it, it goes into Deputy, then it is published.
-- Every step is checked here as well as on the screen. Staff only ever see published shifts. No pay is kept on a shift:
-- hourly rates are in staff_pay, which nobody can read without roster.money (owners only, until an owner gives it to someone).
-- The Deputy key is a Supabase secret read by supabase/functions/deputy; it is never in the database or this repository.
-- Checked by tests/features/roster-db.test.mjs.

-- ---------- 1. permissions (perm_defaults has to match PERMS in site/app.js) ----------
do $$ declare d text := pg_get_functiondef('public.perm_defaults()'::regprocedure); n text; begin
  n := replace(d, '"roster.hours":"w--"', '"roster.hours":"w--", "roster.submit":"w--", "roster.review":"---", "roster.money":"---"');
  if n = d then raise exception 'perm_defaults: place not found'; end if; execute n; end $$;

-- ---------- 2. shifts ----------
-- draft > review > approved (in Deputy, not published) > published. Shifts made before today were all visible, so they are published.
-- Changing a shift that is already approved or published adds a second row that 'replaces' it (or is 'removing' it) and goes through the same
-- steps. Staff keep seeing the old one until the change is published; then it is copied onto the original, which keeps its id.
alter table public.shifts
  add column status text not null default 'published' check (status in ('draft', 'review', 'approved', 'published')),
  add column class_ids uuid[] not null default '{}',
  add column break_min int not null default 0 check (break_min between 0 and 240),
  add column replaces uuid references public.shifts(id) on delete cascade,
  add column removing boolean not null default false,
  add column by uuid references public.staff(id) on delete set null,
  add column updated_at timestamptz not null default now(),
  add column deputy_id bigint, add column deputy_at timestamptz, add column deputy_error text,
  add constraint shifts_removing check (not removing or replaces is not null);
alter table public.shifts alter column status set default 'draft';
create unique index shifts_replaces on public.shifts (replaces) where replaces is not null;
create index shifts_staff on public.shifts (staff_id, date);

create or replace function public.shifts_guard() returns trigger language plpgsql set search_path = public as $$
begin
  if new.end_time <= new.start_time then raise exception 'The end time must be after the start time.'; end if;
  new.updated_at := now();
  if current_user = 'authenticated' then -- someone on the screen, not one of the functions below
    new.by := my_staff_id();
    if tg_op = 'INSERT' then
      new.deputy_id := null; new.deputy_at := null; new.deputy_error := null;
      if new.replaces is not null and not exists (select 1 from shifts where id = new.replaces and status in ('approved', 'published') and replaces is null) then raise exception 'That shift can''t be changed that way. Refresh and try again.'; end if;
    else
      new.deputy_id := old.deputy_id; new.deputy_at := old.deputy_at; new.deputy_error := old.deputy_error; new.replaces := old.replaces;
    end if;
  end if;
  -- a published shift changed some other way (the clock-in tablet: someone covering, or staying late) has to go to Deputy again
  if tg_op = 'UPDATE' and old.status = 'published' and new.status = 'published' and new.deputy_at is not distinct from old.deputy_at
    and (new.staff_id, new.date, new.start_time, new.end_time) is distinct from (old.staff_id, old.date, old.start_time, old.end_time) then new.deputy_at := null; end if;
  return new;
end $$;
revoke all on function public.shifts_guard() from public, anon;
create trigger shifts_guard before insert or update on public.shifts for each row execute function public.shifts_guard();

do $$ declare p record; c text := $c$((status = 'draft' and (select can_any('roster.shifts:write', 'roster.review:write'))) or (status = 'review' and (select can_do('roster.review', 'write'))))$c$; begin
  for p in select policyname n from pg_policies where schemaname = 'public' and tablename = 'shifts' loop execute format('drop policy %I on public.shifts', p.n); end loop;
  create policy perm_read on public.shifts for select to authenticated using ((select can_any('roster.shifts:write', 'roster.submit:write', 'roster.review:write'))
    or (status = 'published' and ((select can_do('roster.shifts', 'read')) or ((select is_staff()) and staff_id = (select my_staff_id())))));
  execute 'create policy perm_insert on public.shifts for insert to authenticated with check ' || c;
  execute 'create policy perm_update on public.shifts for update to authenticated using ' || c || ' with check ' || c;
  execute 'create policy perm_delete on public.shifts for delete to authenticated using ' || c;
end $$;

-- who can be put on the roster, separate from who can sign in: someone with no hub login still teaches classes
alter table public.staff add column on_roster boolean not null default true;

-- ---------- 3. the week's notes, pay rates, and what we know from Deputy ----------
create table public.roster_weeks (
  week date primary key check (extract(isodow from week) = 1),
  note text, submitted_by uuid references public.staff(id) on delete set null, submitted_at timestamptz,
  decision text check (decision in ('back', 'approved')), decision_note text, decided_by uuid references public.staff(id) on delete set null, decided_at timestamptz
);
create table public.staff_pay (staff_id uuid primary key references public.staff(id) on delete cascade, hourly numeric(8,2) not null check (hourly between 0 and 1000), updated_at timestamptz not null default now());
create table public.deputy_people (deputy_id bigint primary key, name text not null, active boolean not null default true, staff_id uuid unique references public.staff(id) on delete set null, pulled_at timestamptz not null default now());
-- approved leave and times someone said they can't work, one row a day; empty times mean all day. The reason is never copied.
create table public.deputy_away (id text primary key, staff_id uuid not null references public.staff(id) on delete cascade, date date not null, start_time time, end_time time, kind text not null check (kind in ('leave', 'unavailable')));
create index deputy_away_day on public.deputy_away (date);
do $$ declare t text; begin foreach t in array array['roster_weeks', 'staff_pay', 'deputy_people', 'deputy_away'] loop
  execute format('alter table public.%I enable row level security', t); execute format('revoke all on public.%I from anon', t); end loop; end $$;
-- (the roster screen asks for these four itself when it opens: hub_load has no room for more tables)
create policy perm_read on public.roster_weeks for select to authenticated using ((select can_any('roster.shifts:write', 'roster.submit:write', 'roster.review:write')));
create policy perm_read on public.deputy_away for select to authenticated using ((select can_any('roster.shifts:write', 'roster.submit:write', 'roster.review:write')));
create policy perm_read on public.deputy_people for select to authenticated using ((select can_any('roster.shifts:write', 'roster.submit:write', 'roster.review:write')));
create policy perm_update on public.deputy_people for update to authenticated using ((select can_do('roster.review', 'write'))) with check ((select can_do('roster.review', 'write')));
create policy perm_read on public.staff_pay for select to authenticated using ((select can_do('roster.money', 'read')));
create policy perm_insert on public.staff_pay for insert to authenticated with check ((select can_do('roster.money', 'write')));
create policy perm_update on public.staff_pay for update to authenticated using ((select can_do('roster.money', 'write'))) with check ((select can_do('roster.money', 'write')));
create policy perm_delete on public.staff_pay for delete to authenticated using ((select can_do('roster.money', 'write')));

-- who reviews, and the Deputy areas: settings key 'roster', for whoever may review
create policy roster_insert on public.settings for insert to authenticated with check (key = 'roster' and (select can_do('roster.review', 'write')));
create policy roster_update on public.settings for update to authenticated using (key = 'roster' and (select can_do('roster.review', 'write'))) with check (key = 'roster' and (select can_do('roster.review', 'write')));

-- ---------- 4. problems that stop a roster (the screen shows these and the softer warnings; ROSTER checks in site/app.js) ----------
create or replace function private.roster_errors(p_from date, p_to date) returns text[] language sql stable security definer set search_path = public as $$
  with x as (select s.*, st.name who, st.on_roster ok from shifts s join staff st on st.id = s.staff_id
      where s.date between p_from and p_to and not s.removing and not exists (select 1 from shifts r where r.replaces = s.id)),
  k as (select x.*, c.name class, c.start_time cs, c.end_time ce, c.day cday, c.active con, c.id cid from x cross join unnest(x.class_ids) i left join classes c on c.id = i),
  e as (
    select a.date d, a.who || ' is on two shifts at the same time on ' || to_char(a.date, 'FMDy FMDD FMMon') m from x a join x b on a.staff_id = b.staff_id and a.date = b.date and a.id < b.id and a.start_time < b.end_time and b.start_time < a.end_time
    union select date, 'The studio is closed on ' || to_char(date, 'FMDy FMDD FMMon') from x where studio_closed(date)
    union select date, who || ' isn''t on the roster list any more' from x where not ok
    union select date, who || ' has a class on ' || to_char(date, 'FMDy FMDD FMMon') || ' that isn''t on that day' from k where cid is null or not con or cday <> extract(isodow from date)::int - 1
    union select a.date, a.who || ' has two classes at the same time on ' || to_char(a.date, 'FMDy FMDD FMMon') || ': ' || a.class || ' and ' || b.class from k a join k b on a.id = b.id and a.cid < b.cid and a.cs < b.ce and b.cs < a.ce
      and (a.class, a.cs, a.ce) is distinct from (b.class, b.cs, b.ce)) -- one class for two age groups is fine
  select coalesce(array_agg(m order by d, m), '{}') from e
$$;
revoke all on function private.roster_errors(date, date) from public, anon, authenticated;

create or replace function private.roster_week(p_week date) returns date language plpgsql stable set search_path = public as $$
begin if p_week is null or extract(isodow from p_week) <> 1 then raise exception 'Pick a week that starts on a Monday.'; end if; return p_week + 6; end $$;
revoke all on function private.roster_week(date) from public, anon, authenticated;

-- ---------- 5. the steps ----------
create or replace function public.roster_submit(p_week date, p_note text default null) returns int language plpgsql security definer set search_path = public as $$
declare e text[]; n int; last date := private.roster_week(p_week);
begin
  if not can_do('roster.submit', 'write') then raise exception 'Your permissions don''t include submitting the roster.'; end if;
  e := private.roster_errors(p_week, last); if cardinality(e) > 0 then raise exception 'Fix this first: %', array_to_string(e[1:5], '. '); end if;
  update shifts set status = 'review' where status = 'draft' and date between p_week and last; get diagnostics n = row_count;
  if n = 0 then raise exception 'There is nothing new to submit for this week.'; end if;
  insert into roster_weeks (week, note, submitted_by, submitted_at) values (p_week, nullif(left(trim(p_note), 1000), ''), my_staff_id(), now())
    on conflict (week) do update set note = excluded.note, submitted_by = excluded.submitted_by, submitted_at = excluded.submitted_at, decision = null, decision_note = null, decided_by = null, decided_at = null;
  insert into audit (action, detail) values ('roster_submitted', jsonb_build_object('week', p_week, 'shifts', n, 'by', my_staff_id()));
  return n;
end $$;

-- the reviewer sends it back with a reason, or whoever submits takes it back to change something
create or replace function public.roster_back(p_week date, p_note text default null) returns int language plpgsql security definer set search_path = public as $$
declare n int; last date := private.roster_week(p_week); boss boolean := can_do('roster.review', 'write');
begin
  if not boss and not can_do('roster.submit', 'write') then raise exception 'Your permissions don''t include this.'; end if;
  update shifts set status = 'draft' where status = 'review' and date between p_week and last; get diagnostics n = row_count;
  if n = 0 then raise exception 'Nothing is waiting for review in this week.'; end if;
  if boss and nullif(trim(p_note), '') is not null then update roster_weeks set decision = 'back', decision_note = left(trim(p_note), 1000), decided_by = my_staff_id(), decided_at = now() where week = p_week;
    insert into tasks (title, assigned_to, created_by, due) select 'Roster for the week of ' || to_char(p_week, 'FMDD FMMon') || ' was sent back: ' || left(trim(p_note), 300), submitted_by, my_staff_id(), syd_today() from roster_weeks where week = p_week and submitted_by <> my_staff_id();
  end if;
  insert into audit (action, detail) values ('roster_sent_back', jsonb_build_object('week', p_week, 'shifts', n, 'by', my_staff_id()));
  return n;
end $$;

create or replace function public.roster_approve(p_week date) returns int language plpgsql security definer set search_path = public as $$
declare e text[]; n int; last date := private.roster_week(p_week);
begin
  if not can_do('roster.review', 'write') then raise exception 'Your permissions don''t include approving the roster.'; end if;
  e := private.roster_errors(p_week, last); if cardinality(e) > 0 then raise exception 'Fix this first: %', array_to_string(e[1:5], '. '); end if;
  update shifts set status = 'approved' where status = 'review' and date between p_week and last; get diagnostics n = row_count;
  if n = 0 then raise exception 'Nothing is waiting for review in this week.'; end if;
  insert into roster_weeks (week, decision, decided_by, decided_at) values (p_week, 'approved', my_staff_id(), now())
    on conflict (week) do update set decision = 'approved', decision_note = null, decided_by = excluded.decided_by, decided_at = excluded.decided_at;
  insert into audit (action, detail) values ('roster_approved', jsonb_build_object('week', p_week, 'shifts', n, 'by', my_staff_id()));
  return n;
end $$;

-- staff see them from here. With Deputy connected, the deputy function publishes there first and then calls this for the ones that worked.
create or replace function public.roster_publish(p_ids uuid[]) returns int language plpgsql security definer set search_path = public as $$
declare x shifts; n int := 0;
begin
  if not can_do('roster.review', 'write') then raise exception 'Your permissions don''t include publishing the roster.'; end if;
  for x in select * from shifts where id = any(p_ids) and status = 'approved' order by date for update loop
    if x.removing then delete from shifts where id = x.replaces;
    elsif x.replaces is not null then
      update shifts set staff_id = x.staff_id, date = x.date, start_time = x.start_time, end_time = x.end_time, note = x.note, class_ids = x.class_ids, break_min = x.break_min, by = x."by", status = 'published',
        deputy_id = coalesce(x.deputy_id, deputy_id), deputy_at = x.deputy_at, deputy_error = null where id = x.replaces;
      delete from shifts where id = x.id;
    else update shifts set status = 'published' where id = x.id; end if;
    n := n + 1;
  end loop;
  if n > 0 then insert into audit (action, detail) values ('roster_published', jsonb_build_object('shifts', n, 'by', my_staff_id())); end if;
  return n;
end $$;
revoke all on function public.roster_submit(date, text), public.roster_back(date, text), public.roster_approve(date), public.roster_publish(uuid[]) from public, anon;
grant execute on function public.roster_submit(date, text), public.roster_back(date, text), public.roster_approve(date), public.roster_publish(uuid[]) to authenticated;
