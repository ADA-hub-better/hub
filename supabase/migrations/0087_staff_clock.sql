-- Staff clock in and out the way AMA OS does it, 30 Dec 2026: on My Day, or on the check-in tablet with their own PIN.
-- Times are always the database's, never the phone's, so nobody can clock themselves in earlier or change their own hours afterwards.
-- On the tablet someone can cover another person's shift. With no shift, a manager's own PIN adds an extra one, or the person sends it to the
-- managers: their time starts, and it only counts once a manager approves it on My Day. Clocking in on My Day with no shift asks the same way.
-- A manager's PIN also confirms extended hours or sets a start that was missed. Finishing late on My Day is marked for a manager to check.
-- No pay rates or money anywhere in here. Checked by tests/features/clock.test.mjs.
alter table public.time_entries add column shift_id uuid references public.shifts(id) on delete set null,
  add column flag text check (flag in ('asked', 'declined', 'over')), -- asked: an extra shift waiting for a manager; declined: not approved, so it doesn't count; over: finished late, a manager checks it
  add column extra boolean not null default false, -- not on the roster when they started
  add column ends timestamptz, -- when someone asking for an extra shift expects to finish
  add column by uuid references public.staff(id) on delete set null, -- the manager who did it for them, or decided
  add column deputy_id bigint; -- filled in once hours are sent to Deputy
create index time_entries_shift on public.time_entries (shift_id);
create index time_entries_open on public.time_entries (staff_id) where clock_out is null;

-- perm_defaults() has to match PERMS in site/app.js; tests/security/db.test.mjs checks that.
do $$ declare d text := pg_get_functiondef('public.perm_defaults()'::regprocedure); n text; begin
  n := replace(d, '"roster.clock":"www"', '"roster.clock":"www", "roster.clockfor":"w--"');
  if n = d then raise exception 'perm_defaults: place not found'; end if; execute n; end $$;

-- Only someone who looks after everyone's hours changes the records directly. Everyone else goes through the functions below.
drop policy perm_insert on public.time_entries; drop policy perm_update on public.time_entries;
create policy perm_insert on public.time_entries for insert to authenticated with check ((select can_do('roster.hours', 'write')));
create policy perm_update on public.time_entries for update to authenticated using ((select can_do('roster.hours', 'write'))) with check ((select can_do('roster.hours', 'write')));

-- ---------- helpers ----------
create or replace function private.clock_now() returns timestamptz language sql stable as $$ select now() $$;
create or replace function private.t12(t timestamptz) returns text language sql stable as $$ select to_char(t at time zone 'Australia/Sydney', 'FMHH12:MIam') $$;
/** Today's shifts that staff can see. A roster still being written (draft, review, approved) doesn't count. */
create or replace function private.clock_shifts() returns table (id uuid, staff_id uuid, note text, a timestamptz, b timestamptz) language sql stable security definer set search_path = public, private as $$
  select s.id, s.staff_id, s.note, (s.date + s.start_time) at time zone 'Australia/Sydney', (s.date + s.end_time) at time zone 'Australia/Sydney'
  from shifts s where s.date = (clock_now() at time zone 'Australia/Sydney')::date and coalesce(to_jsonb(s) ->> 'status', 'published') = 'published'
$$;
/** What this person can do now: clock out (they're in), or clock in, to a shift that hasn't finished or to none. */
create or replace function private.clock_of(p_staff uuid) returns jsonb language plpgsql stable security definer set search_path = public, private as $$
declare e time_entries; s record; t timestamptz := clock_now(); over int := 0;
begin
  -- left open for 16 hours or more: they forgot. A manager fixes it on Hours, and it doesn't stop them starting today.
  select * into e from time_entries where staff_id = p_staff and clock_out is null and clock_in > t - interval '16 hours' order by clock_in desc limit 1;
  if e.id is not null then
    select x.id, x.note, x.a, x.b into s from clock_shifts() x where x.staff_id = p_staff and (x.id = e.shift_id or (e.shift_id is null and e.flag is null and e."by" is null and x.a <= e.clock_in + interval '3 hours' and x.b >= e.clock_in)) order by (x.id = e.shift_id) desc nulls last, x.a limit 1;
    if s.b is not null and t > s.b + interval '10 minutes' and s.b > e.clock_in then over := round(extract(epoch from t - s.b) / 60); end if;
    return jsonb_build_object('can', 'out', 'entry', e.id, 'since', e.clock_in, 'shift', s.id, 'a', s.a, 'b', s.b, 'note', s.note, 'rostered', s.id is not null, 'over', over, 'asked', coalesce(e.flag = 'asked', false));
  end if;
  select x.id, x.note, x.a, x.b into s from clock_shifts() x where x.staff_id = p_staff and x.b > t and not exists (select 1 from time_entries y where y.shift_id = x.id) order by x.a limit 1;
  return jsonb_build_object('can', 'in', 'shift', s.id, 'a', s.a, 'b', s.b, 'note', s.note, 'rostered', s.id is not null, 'late', coalesce(s.a < t, false), 'early', coalesce(s.a > t + interval '3 hours', false)); -- early: that shift isn't what they're here for
end $$;
/** Who the tablet knows: staff with a sign-in, and people without one while they have a shift today or are clocked in (a manager clocks those). */
create or replace function private.clock_who(s public.staff) returns boolean language sql stable security definer set search_path = public, private as $$
  select s.active or (coalesce((to_jsonb(s) ->> 'on_roster')::boolean, true) and (exists (select 1 from clock_shifts() x where x.staff_id = s.id) or clock_of(s.id) ->> 'can' = 'out'))
$$;
/** Put an extra shift a manager agreed to on the roster. */
create or replace function private.clock_extra(p_staff uuid, p_a timestamptz, p_b timestamptz, p_by uuid) returns uuid language plpgsql security definer set search_path = public, private as $$
declare a timestamp := date_trunc('minute', p_a at time zone 'Australia/Sydney'); b timestamp := date_trunc('minute', p_b at time zone 'Australia/Sydney'); id uuid;
begin
  if b::date > a::date then b := a::date + time '23:59'; end if; -- a shift stays within its day
  if b <= a then return null; end if;
  perform set_config('hub.clock', 'on', true); -- the roster lets these changes to today's shifts through
  insert into shifts (staff_id, date, start_time, end_time, note) values (p_staff, a::date, a::time, b::time, 'Extra shift, added by ' || (select name from staff where staff.id = p_by)) returning shifts.id into id;
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'shifts' and column_name = 'status') then execute 'update public.shifts set status = ''published'' where id = $1' using id; end if;
  insert into audit (action, detail, by) values ('clock_extra', jsonb_build_object('staff', p_staff, 'shift', id), p_by);
  return id;
end $$;
/** Clock out: now, or at the rostered finish when they forgot. */
create or replace function private.clock_end(p_staff uuid, c jsonb, p_why text, p_by uuid) returns text language plpgsql security definer set search_path = public, private as $$
declare t timestamptz := clock_now(); fin timestamptz := (c ->> 'b')::timestamptz; forgot boolean := (c ->> 'over')::int > 0 and p_why = 'forgot'; e time_entries;
begin
  update time_entries set clock_out = case when forgot then fin else greatest(t, clock_in) end, by = coalesce(p_by, by),
    note = nullif(concat_ws('. ', note, case when forgot then 'Forgot to clock out: finished at the rostered time' when (c ->> 'over')::int > 0 then 'Finished ' || (c ->> 'over') || ' min after the rostered ' || t12(fin) end), ''),
    flag = case when (c ->> 'over')::int > 0 and not forgot and p_by is null then 'over' else flag end
    where id = (c ->> 'entry')::uuid returning * into e;
  -- an extra shift a manager agreed to with no finish time: now there is one
  if e.shift_id is null and e.flag is null and e."by" is not null then update time_entries set shift_id = clock_extra(p_staff, e.clock_in, e.clock_out, e."by") where id = e.id; end if;
  return case when forgot then 'Clocked out at your rostered finish, ' || t12(fin) || '.' else 'Clocked out at ' || t12(t) || '.' end;
end $$;

-- ---------- My Day: your own clock ----------
create or replace function public.clock_me(p_op text, p_why text default null) returns jsonb language plpgsql security definer set search_path = public, private as $$
declare me uuid := my_staff_id(); c jsonb; t timestamptz := clock_now(); msg text;
begin
  if me is null or not can_do('roster.clock', 'write') then return jsonb_build_object('ok', false, 'error', 'Your permissions don''t include clocking in and out.'); end if;
  perform 1 from staff where id = me for update; -- two taps, or a phone and the tablet at once, can't both start
  c := clock_of(me);
  if p_op = 'out' then
    if c ->> 'can' <> 'out' then return jsonb_build_object('ok', false, 'error', 'You aren''t clocked in.'); end if;
    if (c ->> 'over')::int > 0 and coalesce(p_why, '') not in ('forgot', 'extended') then return jsonb_build_object('ok', false, 'ask', true, 'end', t12((c ->> 'b')::timestamptz), 'over', c -> 'over'); end if;
    msg := clock_end(me, c, p_why, null);
    insert into audit (action, detail, by) values ('clock_out', jsonb_build_object('on', 'my day', 'why', p_why), me);
    return jsonb_build_object('ok', true, 'msg', msg);
  elsif p_op = 'in' then
    if c ->> 'can' = 'out' then return jsonb_build_object('ok', true, 'msg', 'You''re already clocked in, since ' || t12((c ->> 'since')::timestamptz) || '.'); end if;
    if (c ->> 'a')::timestamptz > t + interval '30 minutes' then return jsonb_build_object('ok', false, 'error', 'Your shift starts at ' || t12((c ->> 'a')::timestamptz) || '. You can clock in from ' || t12((c ->> 'a')::timestamptz - interval '30 minutes') || '.'); end if;
    insert into time_entries (staff_id, clock_in, shift_id, flag, extra) values (me, t, (c ->> 'shift')::uuid, case when c ->> 'shift' is null then 'asked' end, c ->> 'shift' is null);
    insert into audit (action, detail, by) values ('clock_in', jsonb_build_object('on', 'my day', 'shift', c -> 'shift'), me);
    return jsonb_build_object('ok', true, 'msg', 'Clocked in at ' || t12(t) || case when c ->> 'shift' is null then '. You aren''t on the roster now, so a manager needs to approve it.' else '. Have a great shift!' end);
  end if;
  return jsonb_build_object('ok', false, 'error', 'Clock in or out?');
end $$;
/** For My Day: my own clock, who is on today, the extra shifts waiting for a manager, and the ones running now. When someone arrived is only for people who can see everyone's hours. */
create or replace function public.clock_day() returns jsonb language sql stable security definer set search_path = public, private as $$
  select case when not is_staff() then '{}'::jsonb else jsonb_build_object('me', clock_of(my_staff_id()), 'team', case when can_do('roster.shifts', 'read') then coalesce((
    select jsonb_agg(jsonb_build_object('shift', x.id, 'in', e.id is not null and e.clock_out is null) || case when can_do('roster.hours', 'read') and e.id is not null then jsonb_build_object('arrived', e.clock_in) else '{}' end)
    from clock_shifts() x left join lateral (select y.* from time_entries y where y.shift_id = x.id and y.staff_id = x.staff_id order by y.clock_in desc limit 1) e on true where x.staff_id <> my_staff_id()), '[]') else '[]'::jsonb end,
    'asks', case when can_do('roster.clockfor', 'write') then coalesce((select jsonb_agg(jsonb_build_object('id', e.id, 'name', s.name, 'in', e.clock_in, 'out', e.clock_out, 'ends', e.ends) order by e.clock_in)
      from time_entries e join staff s on s.id = e.staff_id where e.flag = 'asked'), '[]') else '[]'::jsonb end,
    'extras', case when can_do('roster.clockfor', 'write') then coalesce((select jsonb_agg(jsonb_build_object('id', e.id, 'name', s.name, 'in', e.clock_in, 'ends', x.b) order by e.clock_in)
      from time_entries e join staff s on s.id = e.staff_id left join clock_shifts() x on x.id = e.shift_id
      where e.extra and e.flag is null and e.clock_out is null and (e.clock_in at time zone 'Australia/Sydney')::date = (clock_now() at time zone 'Australia/Sydney')::date), '[]') else '[]'::jsonb end) end
$$;

/** A manager approves or declines an extra shift someone asked for. Approved, it goes on the roster (at clock-out if there's no finish time).
 *  p_until: the finish the manager picked; empty keeps the one they asked for, and 'infinity' means not known yet. */
create or replace function public.clock_decide(p_entry uuid, p_ok boolean, p_until timestamptz default null) returns jsonb language plpgsql security definer set search_path = public, private as $$
declare e time_entries; me uuid := my_staff_id(); who text; fin timestamptz;
begin
  if me is null or not can_do('roster.clockfor', 'write') then return jsonb_build_object('ok', false, 'error', 'Your permissions don''t include approving extra shifts.'); end if;
  select * into e from time_entries where id = p_entry for update; select split_part(trim(name), ' ', 1) into who from staff where id = e.staff_id;
  if e.flag is distinct from 'asked' then return jsonb_build_object('ok', false, 'error', 'Someone has already decided this one.'); end if;
  if p_ok and e.clock_out is null and p_until is not null and p_until <> 'infinity' and (p_until <= clock_now() or (p_until at time zone 'Australia/Sydney')::date <> (clock_now() at time zone 'Australia/Sydney')::date) then
    return jsonb_build_object('ok', false, 'error', 'The finish time has to be later today.'); end if;
  insert into audit (action, detail, by) values ('clock_decide', jsonb_build_object('entry', e.id, 'staff', e.staff_id, 'ok', p_ok, 'asked', e.ends, 'until', p_until), me);
  if p_ok is not true then
    update time_entries set flag = 'declined', by = me, clock_out = coalesce(clock_out, clock_now()) where id = e.id;
    return jsonb_build_object('ok', true, 'msg', 'Declined. ' || who || '''s time isn''t counted.');
  end if;
  fin := coalesce(e.clock_out, nullif(p_until, 'infinity'), case when p_until is null and e.ends > clock_now() then e.ends end);
  update time_entries set flag = null, by = me, shift_id = case when fin is not null then clock_extra(e.staff_id, e.clock_in, fin, me) end where id = e.id;
  return jsonb_build_object('ok', true, 'msg', 'Approved. ' || who || case when fin is null then '''s shift goes on the roster when they clock out.' else '''s shift is on the roster.' end);
end $$;
/** A manager extends or shortens an extra shift that is running now. The hours still come from the clock. */
create or replace function public.clock_finish(p_entry uuid, p_until timestamptz) returns jsonb language plpgsql security definer set search_path = public, private as $$
declare e time_entries; me uuid := my_staff_id(); d date := (clock_now() at time zone 'Australia/Sydney')::date; was time;
begin
  if me is null or not can_do('roster.clockfor', 'write') then return jsonb_build_object('ok', false, 'error', 'Your permissions don''t include changing extra shifts.'); end if;
  select * into e from time_entries where id = p_entry for update;
  if e.id is null or not e.extra or e.flag is not null or e.clock_out is not null or (e.clock_in at time zone 'Australia/Sydney')::date <> d then return jsonb_build_object('ok', false, 'error', 'That extra shift isn''t running now. Refresh and check.'); end if;
  if p_until is null or p_until <= clock_now() or p_until = 'infinity' or (p_until at time zone 'Australia/Sydney')::date <> d then return jsonb_build_object('ok', false, 'error', 'The finish time has to be later today.'); end if;
  if e.shift_id is null then update time_entries set shift_id = clock_extra(e.staff_id, e.clock_in, p_until, me) where id = e.id;
  else
    perform set_config('hub.clock', 'on', true);
    select end_time into was from shifts where id = e.shift_id;
    update shifts set end_time = date_trunc('minute', p_until at time zone 'Australia/Sydney')::time where id = e.shift_id;
  end if;
  insert into audit (action, detail, by) values ('clock_finish', jsonb_build_object('entry', e.id, 'staff', e.staff_id, 'was', was, 'until', p_until), me);
  return jsonb_build_object('ok', true, 'msg', (select split_part(trim(name), ' ', 1) from staff where id = e.staff_id) || ' now finishes at ' || t12(p_until) || '.');
end $$;
/** For the phone alerts function: what is waiting, and which staff can approve it. */
create or replace function public.clock_alerts() returns table (id uuid, name text, started text, managers uuid[]) language sql stable security definer set search_path = public, private as $$
  select e.id, s.name, t12(e.clock_in), array(select m.id from staff m where m.active and m.id <> e.staff_id and level_of(m, 'roster.clockfor') = 2)
  from time_entries e join staff s on s.id = e.staff_id where e.flag = 'asked' and e.clock_in > clock_now() - interval '1 day'
$$;

-- ---------- the check-in tablet ----------
/** Everyone who could clock in or out on the tablet, the shifts someone could cover, and the managers who can do it for others. */
create or replace function public.clock_board() returns jsonb language plpgsql stable security definer set search_path = public, private as $$
begin
  if not can_do('timetable.kiosk', 'write') then return jsonb_build_object('ok', false, 'error', 'Your permissions don''t include the check-in tablet.'); end if;
  return jsonb_build_object('ok', true,
    'people', (select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'name', s.name, 'pin', s.active and p.staff_id is not null and length(mob9(s.mobile)) = 9 and level_of(s, 'roster.clock') = 2)
        || case when can_do('roster.hours', 'read') then c.j else c.j - 'since' end - 'entry' order by s.name), '[]')
      from staff s left join staff_pins p on p.staff_id = s.id cross join lateral (select clock_of(s.id) j) c where clock_who(s)),
    'cover', (select coalesce(jsonb_agg(jsonb_build_object('shift', x.id, 'staff', x.staff_id, 'name', s.name, 'a', x.a, 'b', x.b, 'note', x.note) order by x.a, s.name), '[]')
      from clock_shifts() x join staff s on s.id = x.staff_id where x.b > clock_now() and not exists (select 1 from time_entries y where y.shift_id = x.id) and clock_of(x.staff_id) ->> 'can' = 'in'),
    'managers', (select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'name', s.name) order by s.name), '[]') from staff s join staff_pins p on p.staff_id = s.id where s.active and length(mob9(s.mobile)) = 9 and level_of(s, 'roster.clockfor') = 2));
end $$;

/** Their own PIN, with the same locks as signing in (0050), so the tablet is no easier to guess on. */
create or replace function private.pin_is(p_staff uuid, p_pin text) returns text language plpgsql security definer set search_path = public, private as $$
declare r jsonb;
begin
  r := pin_try((select mobile from staff where id = p_staff and active), p_pin, 'tablet:' || my_staff_id());
  if (r ->> 'ok')::boolean and (r ->> 'staff')::uuid = p_staff then return null; end if;
  return case when r ->> 'error' like 'Too many%' then replace(r ->> 'error', ', or sign in with your email', '') else 'That PIN isn''t right.' end;
end $$;

/** Clock in or out on the tablet. p: staff, op (in, out), pin, why (forgot, extended), cover (a shift to take over),
 *  ask (send an extra shift to the managers), until (when an extra shift finishes), check (only check the PIN),
 *  and for a manager doing it: mgr, start (when they really started). */
create or replace function public.clock_tablet(p jsonb) returns jsonb language plpgsql security definer set search_path = public, private as $$
declare who staff; boss staff; c jsonb; t timestamptz := clock_now(); why text := p ->> 'why'; bad text; x record; sid uuid; st timestamptz; fin timestamptz; nt text; first text; done text; msg text; was text; extra boolean; ask boolean := coalesce((p ->> 'ask')::boolean, false) and p ->> 'mgr' is null and p ->> 'cover' is null;
begin
  if not can_do('timetable.kiosk', 'write') then return jsonb_build_object('ok', false, 'error', 'Your permissions don''t include the check-in tablet.'); end if;
  select * into who from staff where id = (p ->> 'staff')::uuid; if who.id is null or not clock_who(who) then return jsonb_build_object('ok', false, 'error', 'That person isn''t on the staff list.'); end if;
  if p ->> 'mgr' is not null then
    select * into boss from staff where id = (p ->> 'mgr')::uuid and active;
    if boss.id is null or level_of(boss, 'roster.clockfor') < 2 then return jsonb_build_object('ok', false, 'error', 'Only a manager can clock other people in or out.'); end if;
  elsif not who.active then return jsonb_build_object('ok', false, 'error', 'You don''t have a hub sign-in yet, so a manager needs to clock you in or out.');
  elsif level_of(who, 'roster.clock') < 2 then return jsonb_build_object('ok', false, 'error', 'Clocking in isn''t switched on for you. Ask a manager.'); end if;
  bad := pin_is(coalesce(boss.id, who.id), p ->> 'pin'); if bad is not null then return jsonb_build_object('ok', false, 'pin', bad); end if;
  if (p ->> 'check')::boolean then return jsonb_build_object('ok', true); end if;

  perform 1 from staff where id = who.id for update;
  c := clock_of(who.id); first := split_part(trim(who.name), ' ', 1); done := case when boss.id is not null then ' Done by ' || split_part(trim(boss.name), ' ', 1) || '.' else '' end;
  perform set_config('hub.clock', 'on', true); -- the roster lets these changes to today's shifts through

  if p ->> 'op' = 'out' then
    if c ->> 'can' <> 'out' then return jsonb_build_object('ok', false, 'error', first || ' isn''t clocked in.'); end if;
    if (c ->> 'over')::int > 0 then
      if coalesce(why, '') not in ('forgot', 'extended') then return jsonb_build_object('ok', false, 'error', 'The shift has finished. Search the name again and say what happened.'); end if;
      if why = 'extended' then
        if boss.id is null then return jsonb_build_object('ok', false, 'error', 'A manager needs to confirm extended hours.'); end if;
        -- the shift now finishes when they did (a shift stays within its day)
        update shifts set end_time = case when (t at time zone 'Australia/Sydney')::date = date then date_trunc('minute', t at time zone 'Australia/Sydney')::time else time '23:59' end where id = (c ->> 'shift')::uuid;
        insert into audit (action, detail, by) values ('clock_extend', jsonb_build_object('staff', who.id, 'shift', c -> 'shift', 'was', c -> 'b', 'min', c -> 'over'), boss.id);
      end if;
    end if;
    msg := clock_end(who.id, c, why, boss.id);
    insert into audit (action, detail, by) values ('clock_out', jsonb_build_object('on', 'tablet', 'staff', who.id, 'why', why), coalesce(boss.id, who.id));
    return jsonb_build_object('ok', true, 'msg', case when boss.id is null then msg || ' See you next time, ' || first || '.' else replace(msg, 'your rostered', 'the rostered') || done end);
  elsif coalesce(p ->> 'op', '') <> 'in' then return jsonb_build_object('ok', false, 'error', 'Clock in or out?'); end if;

  if c ->> 'can' = 'out' then return jsonb_build_object('ok', true, 'msg', first || ' is already clocked in.'); end if;
  if not (c ->> 'early')::boolean then sid := (c ->> 'shift')::uuid; fin := (c ->> 'b')::timestamptz; end if; st := t;
  if ask and sid is not null then return jsonb_build_object('ok', false, 'error', 'You have a shift on the roster now. Search your name again and clock in to it.'); end if;
  if p ->> 'cover' is not null then
    perform 1 from shifts where id = (p ->> 'cover')::uuid for update;
    select y.*, s.name into x from clock_shifts() y join staff s on s.id = y.staff_id where y.id = (p ->> 'cover')::uuid and y.b > t and y.staff_id <> who.id and not exists (select 1 from time_entries z where z.shift_id = y.id) and clock_of(y.staff_id) ->> 'can' = 'in';
    if x.id is null then return jsonb_build_object('ok', false, 'error', 'That shift can''t be taken over now. Someone may have just clocked in to it. Search the name again.'); end if;
    update shifts set staff_id = who.id where id = x.id;
    insert into audit (action, detail, by) values ('clock_cover', jsonb_build_object('staff', who.id, 'shift', x.id, 'was', x.staff_id), coalesce(boss.id, who.id));
    sid := x.id; fin := x.b; was := x.name; nt := 'Covering ' || x.name;
  elsif boss.id is null and sid is null and not ask then return jsonb_build_object('ok', false, 'error', 'You aren''t on the roster now, so a manager needs to approve it.');
  end if;
  if boss.id is not null and p ->> 'start' is not null then
    st := least((p ->> 'start')::timestamptz, t);
    if st < t - interval '10 hours' then return jsonb_build_object('ok', false, 'error', 'The start time has to be within the last 10 hours.'); end if;
    if exists (select 1 from time_entries where staff_id = who.id and flag is distinct from 'declined' and clock_out > st and clock_in < t) then return jsonb_build_object('ok', false, 'error', first || ' was already clocked in for part of that time. Pick a later start.'); end if;
  end if;
  extra := sid is null;
  if sid is null and p ->> 'until' is not null then
    fin := (p ->> 'until')::timestamptz;
    if fin < t + interval '10 minutes' then return jsonb_build_object('ok', false, 'error', 'The finish time has to be later than now.'); end if;
    if (st at time zone 'Australia/Sydney')::date <> (t at time zone 'Australia/Sydney')::date or (fin at time zone 'Australia/Sydney')::date <> (t at time zone 'Australia/Sydney')::date then return jsonb_build_object('ok', false, 'error', 'The shift has to start and finish today.'); end if;
    if not ask then sid := clock_extra(who.id, st, fin, boss.id); end if;
  end if;
  if ask then
    insert into time_entries (staff_id, clock_in, flag, ends, extra) values (who.id, t, 'asked', fin, true);
    insert into audit (action, detail, by) values ('clock_ask', jsonb_build_object('on', 'tablet', 'staff', who.id), who.id);
    return jsonb_build_object('ok', true, 'asked', true, 'msg', 'Thanks, ' || first || '. Your time starts at ' || t12(t) || ' and counts once a manager approves it. Clock out here when you finish.');
  end if;
  insert into time_entries (staff_id, clock_in, shift_id, by, note, extra) values (who.id, st, sid, boss.id, nt, extra);
  insert into audit (action, detail, by) values ('clock_in', jsonb_build_object('on', 'tablet', 'staff', who.id, 'shift', sid, 'start', st), coalesce(boss.id, who.id));
  return jsonb_build_object('ok', true, 'msg', case when boss.id is null then 'Clocked in at ' || t12(st) else first || ' is clocked in from ' || t12(st) end
    || case when was is not null then ', covering ' || was else '' end || case when fin is not null then ', on until ' || t12(fin) || '.' else '.' end
    || case when boss.id is null then ' Have a great shift, ' || first || '!' else done end);
end $$;

do $$ declare f text; begin
  foreach f in array array['private.clock_now()', 'private.t12(timestamptz)', 'private.clock_shifts()', 'private.clock_of(uuid)', 'private.clock_who(public.staff)', 'private.clock_extra(uuid,timestamptz,timestamptz,uuid)', 'private.clock_end(uuid,jsonb,text,uuid)', 'private.pin_is(uuid,text)', 'public.clock_me(text,text)', 'public.clock_day()', 'public.clock_decide(uuid,boolean,timestamptz)', 'public.clock_finish(uuid,timestamptz)', 'public.clock_alerts()', 'public.clock_board()', 'public.clock_tablet(jsonb)']
    loop execute 'revoke all on function ' || f || ' from public, anon, authenticated'; end loop;
end $$;
grant execute on function public.clock_me(text, text), public.clock_day(), public.clock_decide(uuid, boolean, timestamptz), public.clock_finish(uuid, timestamptz), public.clock_board(), public.clock_tablet(jsonb) to authenticated;
grant execute on function public.clock_alerts() to service_role;
